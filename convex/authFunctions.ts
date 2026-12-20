import { query, mutation, action, internalQuery, internalMutation } from "./_generated/server";
import { internal } from "./_generated/api";
// Mismo hash que usa el proveedor Password de Convex Auth (formato de lucia Scrypt, con WebAssembly: #100), para que el reset pueda cambiar el secreto
import { hashClave } from "./_helpers/clave";
import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";
import { Id } from "./_generated/dataModel";
import { getUserRoles } from "./_helpers/auth";
import { SERVICE_TYPES, SIGNUP_SERVICE_DEFAULTS } from "../src/lib/services-config";
import { refrescarExplorar } from "./explorar";

// Get current authenticated user
export const getCurrentUser = query({
  args: {},
  handler: async (ctx) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) return null;

    // Primary: getAuthUserId returns users._id directly (via createOrUpdateUser callback)
    const userById = await ctx.db.get(authUserId as Id<"users">);
    if (userById && "role" in userById) {
      // Deleted account: behave as logged out (the app then clears the old login)
      if ((userById as any).deletedAt) return null;
      const { verificationDniFront, verificationDniBack, verificationSelfie, ...safe } = userById as any;
      return safe;
    }

    // Legacy fallback: look up by stored authId field
    const userByAuthId = await ctx.db
      .query("users")
      .withIndex("by_authId", (q) => q.eq("authId", authUserId))
      .unique();

    if (userByAuthId) {
      if ((userByAuthId as any).deletedAt) return null;
      const { verificationDniFront, verificationDniBack, verificationSelfie, ...safe } = userByAuthId as any;
      return safe;
    }

    return null;
  },
});

// Link existing user to auth (for migration)
export const linkAuthToUser = mutation({
  args: {},
  handler: async (ctx) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) return null;

    // Check if already linked
    const existingByAuthId = await ctx.db
      .query("users")
      .withIndex("by_authId", (q) => q.eq("authId", authUserId))
      .unique();

    if (existingByAuthId) return existingByAuthId._id;

    // Find by email and link
    const authUser = await ctx.db.get(authUserId);
    if (authUser?.email) {
      const userByEmail = await ctx.db
        .query("users")
        .withIndex("email", (q) => q.eq("email", authUser.email as string))
        .unique();

      if (userByEmail) {
        await ctx.db.patch(userByEmail._id, {
          authId: authUserId,
          updatedAt: Date.now(),
        });
        return userByEmail._id;
      }
    }

    return null;
  },
});

// Create user profile after signup - FIXED to link authId
export const createUserProfile = mutation({
  args: {
    name: v.string(),
    email: v.string(),
    role: v.union(v.literal("owner"), v.literal("sitter")),
    phone: v.optional(v.string()),
    city: v.optional(v.string()),
    address: v.optional(v.string()),
    latitude: v.optional(v.number()),
    longitude: v.optional(v.number()),
    // Sitter-specific fields
    bio: v.optional(v.string()),
    headline: v.optional(v.string()),
    experienceYears: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) throw new Error("Please sign in to continue");

    // Check if user already exists by authId
    const existingByAuthId = await ctx.db
      .query("users")
      .withIndex("by_authId", (q) => q.eq("authId", authUserId))
      .unique();

    if (existingByAuthId) {
      return existingByAuthId._id;
    }

    // Check if user exists by email (migration case)
    const existingByEmail = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", args.email))
      .unique();

    if (existingByEmail) {
      // Link existing user to auth
      await ctx.db.patch(existingByEmail._id, {
        authId: authUserId,
        updatedAt: Date.now(),
      });
      return existingByEmail._id;
    }

    const now = Date.now();

    // Create new user with all required fields
    const userId = await ctx.db.insert("users", {
      authId: authUserId,
      email: args.email,
      name: args.name,
      role: args.role,
      phone: args.phone,
      city: args.city,
      address: args.address,
      latitude: args.latitude,
      longitude: args.longitude,
      isActive: true,
      isEmailVerified: false,
      isPhoneVerified: false,
      updatedAt: now,
    });

    // Create role-specific profile (use args.role for INSERT — this is the selected signup role)
    if (args.role === "owner") {
      await ctx.db.insert("ownerProfiles", {
        userId,
        totalBookings: 0,
        totalSpent: 0,
        updatedAt: now,
      });
    } else if (args.role === "sitter") {
      await ctx.db.insert("sitterProfiles", {
        userId,
        bio: args.bio,
        headline: args.headline,
        experienceYears: args.experienceYears ?? 0,
        serviceRadius: 10,
        isAvailable: true,
        instantBooking: false,
        acceptsDogs: true,
        acceptsCats: true,
        acceptsOtherPets: false,
        acceptsSmallDogs: true,
        acceptsMediumDogs: true,
        acceptsLargeDogs: true,
        maxPetsPerBooking: 3,
        hasYard: false,
        hasOtherPets: false,
        rating: 0,
        reviewCount: 0,
        responseRate: 100,
        completedBookings: 0,
        repeatClientRate: 0,
        totalEarnings: 0,
        galleryUrls: [],
        updatedAt: now,
      });
    }
    await refrescarExplorar(ctx, userId);

    return userId;
  },
});

// Check if user profile exists (for post-signup check)
export const hasUserProfile = query({
  args: {},
  handler: async (ctx) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) return false;

    const userById = await ctx.db.get(authUserId as Id<"users">);
    if (userById && "role" in userById) return true;

    const userByAuthId = await ctx.db
      .query("users")
      .withIndex("by_authId", (q) => q.eq("authId", authUserId))
      .unique();

    return userByAuthId !== null;
  },
});

// Get user role (for routing after login)
export const getUserRole = query({
  args: {},
  handler: async (ctx) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) return null;

    const userById = await ctx.db.get(authUserId as Id<"users">);
    if (userById && "role" in userById) return userById.role;

    const userByAuthId = await ctx.db
      .query("users")
      .withIndex("by_authId", (q) => q.eq("authId", authUserId))
      .unique();

    return userByAuthId?.role ?? null;
  },
});

// Add a new role to an existing user (for users who want both owner + sitter roles)
export const addRoleToUser = mutation({
  args: {
    role: v.union(v.literal("owner"), v.literal("sitter")),
    bio: v.optional(v.string()),
    experienceYears: v.optional(v.number()),
    services: v.optional(v.array(v.string())),
    acceptsDogs: v.optional(v.boolean()),
    acceptsCats: v.optional(v.boolean()),
    acceptsOtherPets: v.optional(v.boolean()),
    acceptsSmallDogs: v.optional(v.boolean()),
    acceptsMediumDogs: v.optional(v.boolean()),
    acceptsLargeDogs: v.optional(v.boolean()),
    serviceRadius: v.optional(v.number()),
    basePrice: v.optional(v.number()),
    availability: v.optional(v.array(v.string())),
    // One price per service picked at signup, in the sitter's local currency
    servicePrices: v.optional(v.array(v.object({ type: v.string(), price: v.number() }))),
  },
  handler: async (ctx, args) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) throw new Error("Please sign in to continue");

    // Resolve user (primary lookup then legacy fallback)
    let user = await ctx.db.get(authUserId as Id<"users">);
    if (!user || !("role" in user)) {
      user = await ctx.db
        .query("users")
        .withIndex("by_authId", (q) => q.eq("authId", authUserId))
        .unique();
    }
    if (!user) throw new Error("User not found");

    const now = Date.now();
    const existingRoles: string[] = getUserRoles(user);

    const newRoles = existingRoles.includes(args.role)
      ? existingRoles
      : [...existingRoles, args.role];

    if (!existingRoles.includes(args.role)) {
      // Quien activa un modo nuevo pasa a ese modo (#56): antes quedaba en el modo anterior y Mensajes, Perfil
      // y la app al volver a abrirla lo devolvían ahí.
      await ctx.db.patch(user._id, { roles: newRoles as any, activeMode: args.role, updatedAt: now } as any);
    }

    if (args.role === "owner") {
      const existing = await ctx.db
        .query("ownerProfiles")
        .withIndex("by_userId", (q) => q.eq("userId", user._id))
        .first();
      if (!existing) {
        await ctx.db.insert("ownerProfiles", {
          userId: user._id,
          totalBookings: 0,
          totalSpent: 0,
          updatedAt: now,
        });
      }
    } else if (args.role === "sitter") {
      const existing = await ctx.db
        .query("sitterProfiles")
        .withIndex("by_userId", (q) => q.eq("userId", user._id))
        .first();

      // Perros sin ningún tamaño marcado ("si aplica" vacío) = acepta todos los tamaños
      const noDogSize = args.acceptsSmallDogs === false && args.acceptsMediumDogs === false && args.acceptsLargeDogs === false;
      const sitterData = {
        bio: args.bio,
        experienceYears: args.experienceYears ?? 0,
        serviceRadius: args.serviceRadius ?? 10,
        acceptsDogs: args.acceptsDogs ?? true,
        acceptsCats: args.acceptsCats ?? true,
        acceptsOtherPets: args.acceptsOtherPets ?? false,
        acceptsSmallDogs: noDogSize ? true : args.acceptsSmallDogs ?? true,
        acceptsMediumDogs: noDogSize ? true : args.acceptsMediumDogs ?? true,
        acceptsLargeDogs: noDogSize ? true : args.acceptsLargeDogs ?? true,
        ...(args.basePrice !== undefined ? { basePrice: args.basePrice } : {}),
        ...(args.availability ? { availability: args.availability } : {}),
        updatedAt: now,
      };

      if (!existing) {
        await ctx.db.insert("sitterProfiles", {
          userId: user._id,
          ...sitterData,
          isAvailable: true,
          instantBooking: false,
          maxPetsPerBooking: 3,
          hasYard: false,
          hasOtherPets: false,
          rating: 0,
          reviewCount: 0,
          responseRate: 100,
          completedBookings: 0,
          repeatClientRate: 0,
          totalEarnings: 0,
          galleryUrls: [],
        });
      } else {
        await ctx.db.patch(existing._id, sitterData);
      }

      // The services picked in signup become real services, so the sitter shows up in Explorar.
      // Older app versions send one basePrice for all of them; newer ones send a price per service.
      const prices = new Map<string, number>();
      for (const sp of args.servicePrices ?? []) prices.set(sp.type, sp.price);
      if (prices.size === 0 && args.basePrice && args.basePrice > 0) {
        for (const type of args.services ?? []) prices.set(type, args.basePrice);
      }
      if (prices.size > 0) {
        const existingServices = await ctx.db
          .query("sitterServices")
          .withIndex("by_sitterId", (q) => q.eq("sitterId", user._id))
          .collect();
        // Each service accepts the pets the sitter said they take
        const petTypesAccepted: ("dog" | "cat" | "other")[] = [];
        if (args.acceptsDogs ?? true) petTypesAccepted.push("dog");
        if (args.acceptsCats ?? true) petTypesAccepted.push("cat");
        if (args.acceptsOtherPets) petTypesAccepted.push("other");
        const petSizesAccepted: ("small" | "medium" | "large")[] = [];
        if (args.acceptsSmallDogs ?? true) petSizesAccepted.push("small");
        if (args.acceptsMediumDogs ?? true) petSizesAccepted.push("medium");
        if (args.acceptsLargeDogs ?? true) petSizesAccepted.push("large");
        // No size ticked ("si aplica" left empty) means no size restriction
        if (petSizesAccepted.length === 0) petSizesAccepted.push("small", "medium", "large");
        if (petTypesAccepted.length === 0) petTypesAccepted.push("dog", "cat");
        for (const [type, price] of prices) {
          const defaults = SIGNUP_SERVICE_DEFAULTS[type];
          const config = SERVICE_TYPES[type];
          if (!defaults || !config || !(price > 0)) continue;
          if (existingServices.some((sv) => sv.type === type)) continue;
          await ctx.db.insert("sitterServices", {
            sitterId: user._id,
            type: type as any,
            ...(defaults.subcategory ? { subcategory: defaults.subcategory } : {}),
            name: config.name,
            description: config.description,
            basePrice: price,
            duration: defaults.duration,
            petTypesAccepted,
            petSizesAccepted,
            isEnabled: true,
            updatedAt: now,
          });
        }
      }

      // The days picked in signup become real weekly slots (the calendar and bookings
      // read sitterAvailability), unless the sitter already has a schedule.
      if (args.availability && args.availability.length > 0) {
        const hasSchedule = await ctx.db
          .query("sitterAvailability")
          .withIndex("by_sitterId", (q) => q.eq("sitterId", user._id))
          .first();
        if (!hasSchedule) {
          const dayNumbers: Record<string, number> = { dom: 0, lun: 1, mar: 2, mie: 3, jue: 4, vie: 5, sab: 6 };
          for (const day of args.availability) {
            const dayOfWeek = dayNumbers[day];
            if (dayOfWeek === undefined) continue;
            await ctx.db.insert("sitterAvailability", {
              sitterId: user._id,
              dayOfWeek,
              startTime: "09:00",
              endTime: "18:00",
              isRecurring: true,
              isAvailable: true,
              updatedAt: now,
            });
          }
        }
      }
    }
    // Alta de cuidador con todo completo: aparece en Explorar en el momento, como antes
    await refrescarExplorar(ctx, user._id);

    return user._id;
  },
});

// Correct the role for a Google OAuth signup where the intended role was lost during redirect
export const correctGoogleSignupRole = mutation({
  args: { intendedRole: v.union(v.literal("owner"), v.literal("sitter")) },
  handler: async (ctx, args) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) throw new Error("Please sign in to continue");

    let user = await ctx.db.get(authUserId as Id<"users">);
    if (!user || !("role" in user)) {
      user = await ctx.db
        .query("users")
        .withIndex("by_authId", (q) => q.eq("authId", authUserId))
        .unique();
    }
    if (!user) throw new Error("User not found");

    // Guards: only Google users who never confirmed their role
    if ((user as any).authProvider !== "google") return;
    if (!(user as any).needsRoleConfirmation) return;
    if (user.role === args.intendedRole) return;

    const now = Date.now();

    // #94 (03/12): si ya tiene ese rol (por ejemplo se sumó como cuidador desde "Sumate como cuidador"), no hay nada que
    // corregir: solo se marca el rol. Antes se borraba el otro perfil y se creaba un perfil de cuidador vacío además del
    // que ya tenía, y como Perfil edita uno e Inicio y Explorar miran el otro, el cuidador no aparecía nunca.
    if (getUserRoles(user).includes(args.intendedRole)) {
      await ctx.db.patch(user._id, { role: args.intendedRole, activeMode: args.intendedRole, needsRoleConfirmation: false, updatedAt: now } as any);
      await refrescarExplorar(ctx, user._id);
      return;
    }

    if (args.intendedRole === "sitter") {
      await ctx.db.patch(user._id, {
        role: "sitter",
        roles: ["sitter"],
        activeMode: "sitter",
        needsRoleConfirmation: false,
        updatedAt: now,
      } as any);

      const ownerProfile = await ctx.db
        .query("ownerProfiles")
        .withIndex("by_userId", (q) => q.eq("userId", user!._id))
        .first();
      if (ownerProfile) await ctx.db.delete(ownerProfile._id);

      // #94: nunca un segundo perfil de cuidador
      const yaTiene = await ctx.db
        .query("sitterProfiles")
        .withIndex("by_userId", (q) => q.eq("userId", user!._id))
        .first();
      if (!yaTiene) await ctx.db.insert("sitterProfiles", {
        userId: user._id,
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
    } else if (args.intendedRole === "owner") {
      await ctx.db.patch(user._id, {
        role: "owner",
        roles: ["owner"],
        activeMode: "owner",
        needsRoleConfirmation: false,
        updatedAt: now,
      } as any);

      const sitterProfile = await ctx.db
        .query("sitterProfiles")
        .withIndex("by_userId", (q) => q.eq("userId", user!._id))
        .first();
      if (sitterProfile) await ctx.db.delete(sitterProfile._id);

      await ctx.db.insert("ownerProfiles", {
        userId: user._id,
        totalBookings: 0,
        totalSpent: 0,
        updatedAt: now,
      });
    }
    await refrescarExplorar(ctx, user._id);
  },
});

// Dismiss the role confirmation banner (for Google users who signed up from /login)
export const dismissRoleConfirmation = mutation({
  args: {},
  handler: async (ctx) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) throw new Error("Please sign in to continue");

    let user = await ctx.db.get(authUserId as Id<"users">);
    if (!user || !("role" in user)) {
      user = await ctx.db
        .query("users")
        .withIndex("by_authId", (q) => q.eq("authId", authUserId))
        .unique();
    }
    if (!user) throw new Error("User not found");

    await ctx.db.patch(user._id, {
      needsRoleConfirmation: false,
      updatedAt: Date.now(),
    });
  },
});

// How an email can sign in, so signup and password recovery can show a clear message.
// "password": has an email+password account. "google": only Google. "none": no account.
export const emailAccountStatus = query({
  args: { email: v.string() },
  handler: async (ctx, args): Promise<"password" | "google" | "none"> => {
    const raw = args.email.trim();
    const candidates = Array.from(new Set([raw, raw.toLowerCase()]));
    for (const email of candidates) {
      const passwordAccount = await ctx.db
        .query("authAccounts")
        .withIndex("providerAndAccountId", (q) => q.eq("provider", "password").eq("providerAccountId", email))
        .first();
      if (passwordAccount) return "password";
    }
    for (const email of candidates) {
      const user = await ctx.db
        .query("users")
        .withIndex("email", (q) => q.eq("email", email))
        .first();
      if (user) return "google";
    }
    return "none";
  },
});

// ── #89 (28/11): cuentas creadas con Google que quieren entrar con contraseña ──
// La app de iPhone no muestra el botón de Google (regla 4.8 de Apple), así que una cuenta creada con Google no tenía
// cómo entrar ahí: no tiene contraseña y "Olvidé mi contraseña" la rechazaba. Antes de pedir el reset, la web llama a
// prepararContrasenaGoogle: si el correo es de una cuenta sin contraseña, le crea la cuenta de contraseña con un secreto
// al azar que nadie conoce. Después corre el reset de siempre (mismo mail, mismo código) y la persona elige su
// contraseña. Esto no le da acceso a nadie: para entrar hace falta el código que llega a ese correo.
export const cuentaSinContrasena = internalQuery({
  args: { email: v.string() },
  handler: async (ctx, args): Promise<
    { estado: "con-contrasena"; email: string } | { estado: "no" } | { estado: "sin-contrasena"; userId: Id<"users">; email: string }
  > => {
    const raw = args.email.trim();
    const candidates = Array.from(new Set([raw, raw.toLowerCase()]));
    for (const email of candidates) {
      const cuenta = await ctx.db
        .query("authAccounts")
        .withIndex("providerAndAccountId", (q) => q.eq("provider", "password").eq("providerAccountId", email))
        .first();
      if (cuenta) return { estado: "con-contrasena", email };
    }
    for (const email of candidates) {
      const users = await ctx.db
        .query("users")
        .withIndex("email", (q) => q.eq("email", email))
        .take(5);
      const user = users.find((u) => !(u as any).deletedAt && u.email);
      if (user && user.email) {
        return { estado: "sin-contrasena", userId: user._id, email: user.email };
      }
    }
    return { estado: "no" };
  },
});

export const crearCuentaContrasena = internalMutation({
  args: { userId: v.id("users"), email: v.string(), secret: v.string() },
  handler: async (ctx, args): Promise<"lista" | "ya-tiene" | "no"> => {
    const ya = await ctx.db
      .query("authAccounts")
      .withIndex("providerAndAccountId", (q) => q.eq("provider", "password").eq("providerAccountId", args.email))
      .first();
    if (ya) return "ya-tiene";
    const user = await ctx.db.get(args.userId);
    if (!user || (user as any).deletedAt || user.email !== args.email) return "no";
    await ctx.db.insert("authAccounts", {
      userId: args.userId,
      provider: "password",
      providerAccountId: args.email,
      secret: args.secret,
    });
    // Mientras la cuenta de Google no confirmó su rol, queda "google": correctGoogleSignupRole solo corrige esas cuentas
    if (((user as any).authProvider === "google" || !(user as any).authProvider) && !(user as any).needsRoleConfirmation) {
      await ctx.db.patch(args.userId, { authProvider: "both", updatedAt: Date.now() } as any);
    }
    return "lista";
  },
});

/** Público: lo llama "Olvidé mi contraseña" cuando el correo es de una cuenta sin contraseña (creada con Google). */
export const prepararContrasenaGoogle = action({
  args: { email: v.string() },
  handler: async (ctx, args): Promise<{ resultado: "lista" | "ya-tiene" | "no"; email?: string }> => {
    const r: any = await ctx.runQuery(internal.authFunctions.cuentaSinContrasena, { email: args.email });
    if (r.estado === "con-contrasena") return { resultado: "ya-tiene", email: r.email };
    if (r.estado !== "sin-contrasena") return { resultado: "no" };
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    const azar = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    const secret = await hashClave(azar);
    const resultado: "lista" | "ya-tiene" | "no" = await ctx.runMutation(internal.authFunctions.crearCuentaContrasena, {
      userId: r.userId,
      email: r.email,
      secret,
    });
    // El reset se pide con el correo tal como quedó guardado en la cuenta
    return resultado === "no" ? { resultado } : { resultado, email: r.email };
  },
});
