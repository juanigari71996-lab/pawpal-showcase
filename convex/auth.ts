import { convexAuth } from "@convex-dev/auth/server";
import { Password } from "@convex-dev/auth/providers/Password";
import Google from "@auth/core/providers/google";
import { ConvexCredentials } from "@convex-dev/auth/providers/ConvexCredentials";
import { createAccount } from "@convex-dev/auth/server";
import { ConvexError } from "convex/values";
import { Id } from "./_generated/dataModel";
import { PasswordResetEmail } from "./_helpers/passwordReset";
import { hashClave, verificarClave } from "./_helpers/clave";
import { verificarTokenApple, clavesApple, kidDelToken, TokenAppleInvalido } from "./_helpers/apple";

const googleId = process.env.AUTH_GOOGLE_ID;
const googleSecret = process.env.AUTH_GOOGLE_SECRET;
const googleConfigured = googleId && googleSecret && googleId !== "placeholder" && googleSecret !== "placeholder";

const providers = [
  Password({
    reset: PasswordResetEmail as any,
    // Contraseñas con WebAssembly: el Scrypt de JavaScript de Lucia ya no entra en el límite de 1 s de Convex (#100).
    // Mismo formato: las contraseñas guardadas siguen sirviendo.
    crypto: { hashSecret: hashClave, verifySecret: verificarClave },
    profile(params) {
      return {
        email: params.email as string,
        ...(params.name != null ? { name: params.name as string } : {}),
        ...(params.role != null ? { role: params.role as string } : {}),
        ...(params.city != null ? { city: params.city as string } : {}),
        ...(params.phone != null ? { phone: params.phone as string } : {}),
        ...(params.bio != null ? { bio: params.bio as string } : {}),
        ...(params.experienceYears != null ? { experienceYears: params.experienceYears as number } : {}),
      };
    },
  }),
  ...(googleConfigured
    ? [Google({
        clientId: googleId,
        clientSecret: googleSecret,
        allowDangerousEmailAccountLinking: true,
      })]
    : []),
  // Iniciar sesión con Apple (app de iPhone, 01/12): la app manda el token que le dio Apple y acá se verifica
  ConvexCredentials({
    id: "apple",
    authorize: async (credentials, ctx) => {
      const token = typeof credentials.identityToken === "string" ? credentials.identityToken : "";
      const nonce = typeof credentials.nonce === "string" ? credentials.nonce : "";
      if (!token || !nonce || token.length > 10000 || nonce.length > 200) {
        throw new ConvexError("No pudimos iniciar sesión con Apple. Probá de nuevo.");
      }
      let datos;
      try {
        datos = await verificarTokenApple(token, { nonce, claves: await clavesApple(kidDelToken(token)), ahoraMs: Date.now() });
      } catch (e) {
        console.warn("apple signIn:", e instanceof TokenAppleInvalido ? e.message : String(e));
        throw new ConvexError("No pudimos iniciar sesión con Apple. Probá de nuevo.");
      }
      if (!datos.email) {
        throw new ConvexError("Apple no nos pasó tu correo. Probá de nuevo o entrá con tu correo y contraseña.");
      }
      const rol = credentials.role === "sitter" || credentials.role === "owner" ? (credentials.role as string) : undefined;
      // Apple manda el nombre solo la primera vez que la persona entra
      const nombre = typeof credentials.name === "string" ? credentials.name.replace(/\s+/g, " ").trim().slice(0, 80) : "";
      const { user } = await createAccount(ctx, {
        provider: "apple",
        account: { id: datos.sub },
        profile: {
          email: datos.email,
          emailVerificado: datos.emailVerificado,
          ...(nombre ? { name: nombre } : {}),
          ...(rol ? { role: rol } : {}),
        },
      });
      // Una cuenta eliminada no se puede volver a usar (si ya tenía Apple, createAccount la devuelve sin pasar por el callback)
      if (!user || (user as any).deletedAt) throw new ConvexError("Esta cuenta fue eliminada");
      return { userId: user._id as Id<"users"> };
    },
  }),
];

// The Android app opens Google in the phone's browser; Google sends the user back through this scheme
const APP_REDIRECT_PREFIX = "lat.pawpal.app://";
// Page on the site (public/volver-a-la-app.html) that hands the Google code back to the app
const APP_RETURN_PAGE = "/volver-a-la-app.html";

/**
 * Where Google sends the person after signing in. Convex Auth adds the one-time code to the URL returned here.
 * #62 (09/11): in the Android app, jumping straight from Google to lat.pawpal.app:// without a tap is sometimes
 * blocked by Chrome and the person stays in the browser, outside the app. So the app goes through a page on the
 * site that opens the app and has a "Volver a la app" button (the page only sends the code to lat.pawpal.app://auth).
 */
export function redirectAfterSignIn(redirectTo: string, siteUrl: string): string {
  const baseUrl = siteUrl.replace(/\/$/, "");
  if (redirectTo.startsWith(APP_REDIRECT_PREFIX)) {
    return baseUrl ? `${baseUrl}${APP_RETURN_PAGE}?destino=${encodeURIComponent(redirectTo)}` : redirectTo;
  }
  // Same rules as Convex Auth's default: relative paths or URLs on SITE_URL
  if (redirectTo.startsWith("?") || redirectTo.startsWith("/")) return `${baseUrl}${redirectTo}`;
  if (redirectTo.startsWith(baseUrl)) {
    const after = redirectTo[baseUrl.length];
    if (after === undefined || after === "?" || after === "/") return redirectTo;
  }
  throw new Error(`Invalid redirectTo ${redirectTo}`);
}

export const { auth, signIn, signOut, store, isAuthenticated } = convexAuth({
  providers,
  callbacks: {
    async redirect({ redirectTo }) {
      return redirectAfterSignIn(redirectTo, process.env.SITE_URL ?? "");
    },
    async createOrUpdateUser(ctx, args) {
      const { existingUserId, profile } = args as {
        existingUserId: Id<"users"> | null;
        provider: { id: string; type: string };
        profile: Record<string, unknown>;
      };
      const providerType = (args as any).provider?.id as string | undefined;
      const isGoogle = providerType === "google";
      const isApple = providerType === "apple";

      // ── Returning user OR account linking ──
      if (existingUserId) {
        // A deleted account can't be entered again (its logins are removed on delete;
        // this also covers accounts deleted before that cleanup existed)
        const existing = await ctx.db.get(existingUserId);
        if (existing && (existing as any).deletedAt) {
          throw new Error("Esta cuenta fue eliminada");
        }
        if (isGoogle) {
          const user = await ctx.db.get(existingUserId);
          if (user) {
            const patch: Record<string, unknown> = {};
            // Import avatar if user has none
            if (!user.avatarUrl && profile.image) {
              patch.avatarUrl = profile.image as string;
            }
            // Import name if user has none
            if ((!user.name || user.name === (user.email as string).split("@")[0]) && profile.name) {
              patch.name = profile.name as string;
            }
            // Update authProvider to reflect linked state
            if ((user as any).authProvider === "password" || !(user as any).authProvider) {
              patch.authProvider = "both";
            }
            if (Object.keys(patch).length > 0) {
              patch.updatedAt = Date.now();
              await ctx.db.patch(existingUserId, patch);
            }
          }
        }
        return existingUserId;
      }

      // ── New Apple sign-in (app de iPhone) ──
      if (isApple) {
        const email = String(profile.email);
        const candidatos = Array.from(new Set([email, email.toLowerCase()]));
        let eliminada = false;
        for (const e of candidatos) {
          const users = await (ctx.db as any).query("users").withIndex("email", (q: any) => q.eq("email", e)).take(5);
          const activa = users.find((u: any) => !u.deletedAt);
          if (activa) {
            // Ya tiene cuenta en PawPal con ese correo (con contraseña o con Google). Apple confirmó que el correo es
            // suyo, así que entra a esa misma cuenta; si Apple no lo confirmó, no se mezcla con la cuenta de otro.
            if (profile.emailVerificado === true) return activa._id as Id<"users">;
            throw new ConvexError("Ya hay una cuenta con ese correo. Entrá con tu correo y contraseña o con Google.");
          }
          if (users.length > 0) eliminada = true;
        }
        if (eliminada) throw new ConvexError("Esta cuenta fue eliminada");

        const now = Date.now();
        const rawRole = profile.role as string | undefined;
        // SECURITY: Never allow privileged roles from client signup
        const role: "owner" | "sitter" = rawRole === "sitter" ? "sitter" : "owner";
        // Sin rol (entró desde "Iniciar sesión"): se le pregunta después, como con Google
        const needsRoleConfirmation = rawRole === undefined;
        const userId = await ctx.db.insert("users", {
          email,
          name: (profile.name as string | undefined) || email.split("@")[0],
          role,
          roles: [role],
          authProvider: "apple",
          needsRoleConfirmation,
          isActive: true,
          isEmailVerified: profile.emailVerificado === true,
          isPhoneVerified: false,
          updatedAt: now,
        });
        if (role === "owner") {
          await ctx.db.insert("ownerProfiles", { userId, totalBookings: 0, totalSpent: 0, updatedAt: now });
        } else {
          await ctx.db.insert("sitterProfiles", {
            userId,
            bio: undefined,
            experienceYears: 0,
            serviceRadius: 10,
            isAvailable: true,
            acceptsDogs: true,
            acceptsCats: true,
            acceptsSmallDogs: true,
            acceptsMediumDogs: true,
            acceptsLargeDogs: true,
            rating: 0,
            reviewCount: 0,
            completedBookings: 0,
            repeatClientRate: 0,
            galleryUrls: [],
            updatedAt: now,
          });
        }
        return userId;
      }

      // ── New Google signup ──
      if (isGoogle) {
        const existingByEmail = await (ctx.db as any)
          .query("users")
          .withIndex("email", (q: any) => q.eq("email", profile.email as string))
          .first();
        if (existingByEmail) {
          throw new Error("Email already exists");
        }

        const now = Date.now();
        const rawRole = profile.role as string | undefined;
        // SECURITY: Never allow privileged roles from client signup
        const role: "owner" | "sitter" = rawRole === "sitter" ? "sitter" : "owner";
        // If no role was passed, user came from login page — flag for confirmation
        const needsRoleConfirmation = rawRole === undefined;

        const userId = await ctx.db.insert("users", {
          email: profile.email as string,
          name: (profile.name as string | undefined) ?? (profile.email as string).split("@")[0],
          role,
          roles: [role],
          avatarUrl: (profile.image as string | undefined) ?? undefined,
          authProvider: "google",
          needsRoleConfirmation,
          isActive: true,
          isEmailVerified: true,
          isPhoneVerified: false,
          updatedAt: now,
        });

        if (role === "owner") {
          await ctx.db.insert("ownerProfiles", {
            userId,
            totalBookings: 0,
            totalSpent: 0,
            updatedAt: now,
          });
        } else if (role === "sitter") {
          await ctx.db.insert("sitterProfiles", {
            userId,
            bio: undefined,
            experienceYears: 0,
            serviceRadius: 10,
            isAvailable: true,
            acceptsDogs: true,
            acceptsCats: true,
            acceptsSmallDogs: true,
            acceptsMediumDogs: true,
            acceptsLargeDogs: true,
            rating: 0,
            reviewCount: 0,
            completedBookings: 0,
            repeatClientRate: 0,
            galleryUrls: [],
            updatedAt: now,
          });
        }

        return userId;
      }

      // ── New Password signup ──
      const existingByEmail = await (ctx.db as any)
        .query("users")
        .withIndex("email", (q: any) => q.eq("email", profile.email as string))
        .first();
      if (existingByEmail) {
        throw new Error("Email already exists");
      }

      const now = Date.now();
      const rawRole = profile.role as string | undefined;
      const role: "owner" | "sitter" = rawRole === "sitter" ? "sitter" : "owner";

      const userId = await ctx.db.insert("users", {
        email: profile.email as string,
        name: (profile.name as string | undefined) ?? (profile.email as string).split("@")[0],
        role,
        phone: profile.phone as string | undefined,
        city: profile.city as string | undefined,
        authProvider: "password",
        isActive: true,
        isEmailVerified: false,
        isPhoneVerified: false,
        updatedAt: now,
      });

      if (role === "owner") {
        await ctx.db.insert("ownerProfiles", {
          userId,
          totalBookings: 0,
          totalSpent: 0,
          updatedAt: now,
        });
      } else if (role === "sitter") {
        await ctx.db.insert("sitterProfiles", {
          userId,
          bio: profile.bio as string | undefined,
          experienceYears: (profile.experienceYears as number | undefined) ?? 0,
          serviceRadius: 10,
          isAvailable: true,
          acceptsDogs: true,
          acceptsCats: true,
          acceptsSmallDogs: true,
          acceptsMediumDogs: true,
          acceptsLargeDogs: true,
          rating: 0,
          reviewCount: 0,
          completedBookings: 0,
          repeatClientRate: 0,
          galleryUrls: [],
          updatedAt: now,
        });
      }

      return userId;
    },
  },
});
