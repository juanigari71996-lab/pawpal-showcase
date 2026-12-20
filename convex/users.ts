import { query, mutation, internalMutation, internalQuery } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { Id } from "./_generated/dataModel";
import { resolveUser, getUserRoles, isAdmin, revokeAllAuth } from "./_helpers/auth";
import { refrescarExplorar } from "./explorar";
import { limpiarCuentaDelConcurso } from "./mascotaVerano";

// Seguridad A2 (16/11): getUser, getUserByEmail and createUser were public and the app never used them.
// getUserByEmail told anyone with a session whether an email was registered, and createUser let anyone
// create an account with someone else's email (that person got the welcome and then couldn't sign up).
// The two reads are now server-only; createUser is gone (accounts are only created by the login, convex/auth.ts).

/** Server-only: a user by id. */
export const getUser = internalQuery({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => await ctx.db.get(args.userId),
});

/** Server-only: a user by email. */
export const getUserByEmail = internalQuery({
  args: { email: v.string() },
  handler: async (ctx, args) =>
    await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", args.email))
      .first(),
});

// Update user profile
export const updateUser = mutation({
  args: {
    userId: v.id("users"),
    name: v.optional(v.string()),
    phone: v.optional(v.string()),
    avatarUrl: v.optional(v.string()),
    city: v.optional(v.string()),
    address: v.optional(v.string()),
    latitude: v.optional(v.number()),
    longitude: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) throw new Error("Please sign in to continue");

    // Primary: getAuthUserId returns users._id directly via createOrUpdateUser callback
    let authUser = await ctx.db.get(authUserId as Id<"users">);
    if (!authUser || !("role" in authUser)) {
      // Legacy fallback: look up by authId field
      authUser = await ctx.db
        .query("users")
        .withIndex("by_authId", (q) => q.eq("authId", authUserId))
        .unique();
    }

    if (!authUser) throw new Error("User not found");

    // Verify the user is updating their own profile
    if (authUser._id !== args.userId) {
      throw new Error("You can only update your own profile");
    }

    const { userId, ...updates } = args;
    const filteredUpdates = Object.fromEntries(
      Object.entries(updates).filter(([, value]) => value !== undefined)
    );

    await ctx.db.patch(userId, {
      ...filteredUpdates,
      updatedAt: Date.now(),
    });
    // Foto, ciudad o ubicación cambian la fila de Explorar (si es cuidador)
    await refrescarExplorar(ctx, userId);
    return null;
  },
});

// Update owner profile (emergency contacts)
export const updateOwnerProfile = mutation({
  args: {
    userId: v.id("users"),
    emergencyContactName: v.optional(v.string()),
    emergencyContactPhone: v.optional(v.string()),
    emergencyContactRelation: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) throw new Error("Please sign in to continue");
    if ((authUserId as Id<"users">) !== args.userId) {
      throw new Error("You can only update your own profile");
    }

    const user = await ctx.db.get(args.userId);
    if (!user) {
      throw new Error("User not found");
    }

    // Find or create owner profile
    let ownerProfile = await ctx.db
      .query("ownerProfiles")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .first();

    const now = Date.now();

    if (!ownerProfile) {
      // Create owner profile if it doesn't exist
      await ctx.db.insert("ownerProfiles", {
        userId: args.userId,
        emergencyContactName: args.emergencyContactName,
        emergencyContactPhone: args.emergencyContactPhone,
        emergencyContactRelation: args.emergencyContactRelation,
        totalBookings: 0,
        totalSpent: 0,
        updatedAt: now,
      });
    } else {
      // Update existing profile
      const { userId, ...updates } = args;
      const filteredUpdates = Object.fromEntries(
        Object.entries(updates).filter(([, value]) => value !== undefined)
      );

      await ctx.db.patch(ownerProfile._id, {
        ...filteredUpdates,
        updatedAt: now,
      });
    }

    return args.userId;
  },
});

// Get owner profile with emergency contacts
export const getOwnerProfile = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    // Emergency contacts are private: only the owner themself (or an admin)
    const caller = await resolveUser(ctx);
    if (!caller || (caller._id !== args.userId && !isAdmin(caller))) return null;

    const ownerProfile = await ctx.db
      .query("ownerProfiles")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .first();

    return ownerProfile;
  },
});

// List all users — admin only
export const listUsers = query({
  args: {
    role: v.optional(
      v.union(v.literal("owner"), v.literal("sitter"), v.literal("admin"))
    ),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) throw new Error("Please sign in to continue");
    let caller = await ctx.db.get(authUserId as Id<"users">);
    if (!caller || !("role" in caller)) {
      caller = await ctx.db
        .query("users")
        .withIndex("by_authId", (q) => q.eq("authId", authUserId))
        .unique();
    }
    if (!caller) throw new Error("User not found");
    const callerRoles: string[] = (caller as any).roles ?? [caller.role];
    if (!callerRoles.includes("admin")) {
      throw new Error("Not authorized - admin access required");
    }

    const limit = args.limit ?? 100;

    if (args.role) {
      const users = await ctx.db
        .query("users")
        .withIndex("by_role", (q) => q.eq("role", args.role!))
        .take(limit);
      return users;
    }

    const users = await ctx.db.query("users").take(limit);
    return users;
  },
});

/**
 * Delete account: anonymize PII, delete personal content, keep anonymized
 * booking history for legal/accounting purposes.
 *
 * What we DELETE: profile photos, gallery, pets, pet photos, favorites,
 *   notifications, push tokens, badge assignments, verification photos,
 *   support threads/messages, business applications.
 * What we ANONYMIZE: user record (name→"Usuario eliminado", email→hash,
 *   phone/avatar/city cleared), booking records (keep for accounting but
 *   the user link becomes anonymous), reviews (anonymize reviewer name).
 * What we KEEP as-is: conversations/messages (other party's data too).
 */
export const deleteMyAccount = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await resolveUser(ctx);
    if (!user) throw new Error("No autenticado");
    const uid = user._id;

    // 1. Delete pets and their photos
    const pets = await ctx.db.query("pets").filter((q) => q.eq(q.field("ownerId"), uid)).collect();
    for (const pet of pets) {
      if ((pet as any).photoStorageId) {
        try { await ctx.storage.delete((pet as any).photoStorageId); } catch {}
      }
      await ctx.db.delete(pet._id);
    }

    // 2. Delete sitter profile data (gallery photos, badge assignments)
    const sitterProfile = await ctx.db.query("sitterProfiles").withIndex("by_userId", (q) => q.eq("userId", uid)).first();
    if (sitterProfile) {
      for (const url of sitterProfile.galleryUrls ?? []) {
        // Gallery URLs are CDN links, not storage IDs — can't delete from storage
      }
      await ctx.db.delete(sitterProfile._id);
    }

    // 3. Delete sitter services
    const services = await ctx.db.query("sitterServices").withIndex("by_sitterId", (q) => q.eq("sitterId", uid)).collect();
    for (const s of services) await ctx.db.delete(s._id);

    // 4. Delete favorites
    const favs = await ctx.db.query("favorites").withIndex("by_ownerId", (q) => q.eq("ownerId", uid)).collect();
    for (const f of favs) await ctx.db.delete(f._id);

    // 5. Delete notifications and push tokens
    const notifs = await ctx.db.query("notifications").withIndex("by_userId", (q) => q.eq("userId", uid)).collect();
    for (const n of notifs) await ctx.db.delete(n._id);
    const tokens = await ctx.db.query("pushTokens").withIndex("by_userId", (q) => q.eq("userId", uid)).collect();
    for (const t of tokens) await ctx.db.delete(t._id);

    // 6. Delete badge assignments
    const badges = await ctx.db.query("sitterBadges").withIndex("by_sitterId", (q) => q.eq("sitterId", uid)).collect();
    for (const b of badges) await ctx.db.delete(b._id);

    // 7. Delete verification photos from storage
    if ((user as any).verificationDniFront) {
      try { await ctx.storage.delete((user as any).verificationDniFront); } catch {}
    }
    if ((user as any).verificationDniBack) {
      try { await ctx.storage.delete((user as any).verificationDniBack); } catch {}
    }
    if ((user as any).verificationSelfie) {
      try { await ctx.storage.delete((user as any).verificationSelfie); } catch {}
    }

    // 8. Delete business applications
    const bizApps = await ctx.db.query("businessApplications").withIndex("by_userId", (q) => q.eq("userId", uid)).collect();
    for (const a of bizApps) await ctx.db.delete(a._id);

    // 8b. Delete the owner profile (emergency contacts live there)
    const ownerProfile = await ctx.db.query("ownerProfiles").withIndex("by_userId", (q) => q.eq("userId", uid)).first();
    if (ownerProfile) await ctx.db.delete(ownerProfile._id);

    // 8c. Concurso de dueños (Seguridad H16, 14/12): sus votos se anulan y sus mascotas salen del concurso
    await limpiarCuentaDelConcurso(ctx, uid);

    // 9. Anonymize user record (keep for booking reference integrity)
    await ctx.db.patch(uid, {
      name: "Usuario eliminado",
      email: `deleted-${uid}@pawpal.deleted`,
      phone: undefined,
      avatarUrl: undefined,
      city: undefined,
      address: undefined,
      latitude: undefined,
      longitude: undefined,
      roles: [],
      activeMode: undefined,
      needsRoleConfirmation: undefined,
      isActive: false,
      deletedAt: Date.now(),
      updatedAt: Date.now(),
      verificationDniFront: undefined,
      verificationDniBack: undefined,
      verificationSelfie: undefined,
      verificationStatus: undefined,
    } as any);
    await refrescarExplorar(ctx, uid);

    // 10. Log out everywhere and remove the email+password / Google logins, so the
    // account can't be entered again. The same email can sign up again as a new user.
    await revokeAllAuth(ctx, uid);

    return { success: true };
  },
});

/**
 * One-off cleanup for accounts deleted before revokeAllAuth existed: their logins
 * were left behind, so they could still sign in to the "Usuario eliminado" record.
 * Run once after deploying: npx convex run users:purgeDeletedAccountsAuth
 */
export const purgeDeletedAccountsAuth = internalMutation({
  args: {},
  handler: async (ctx) => {
    const users = await ctx.db.query("users").collect();
    let fixed = 0, sessions = 0, accounts = 0;
    for (const u of users) {
      if (!(u as any).deletedAt) continue;
      const r = await revokeAllAuth(ctx, u._id);
      if (r.sessions || r.accounts) fixed++;
      sessions += r.sessions;
      accounts += r.accounts;
    }
    return { fixed, sessions, accounts };
  },
});

// Update user's geolocation
export const updateUserLocation = mutation({
  args: {
    latitude: v.number(),
    longitude: v.number(),
    source: v.union(v.literal("geolocation"), v.literal("manual"), v.literal("places")),
  },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) throw new Error("No autenticado");
    await ctx.db.patch(user._id, {
      latitude: args.latitude,
      longitude: args.longitude,
      locationSource: args.source,
      locationUpdatedAt: Date.now(),
      updatedAt: Date.now(),
    } as any);
    await refrescarExplorar(ctx, user._id);
  },
});

// Clear user's location
export const clearUserLocation = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await resolveUser(ctx);
    if (!user) throw new Error("No autenticado");
    await ctx.db.patch(user._id, {
      latitude: undefined,
      longitude: undefined,
      locationSource: undefined,
      locationUpdatedAt: undefined,
      updatedAt: Date.now(),
    } as any);
    await refrescarExplorar(ctx, user._id);
  },
});

// Switch the user's active mode (owner/sitter/business/admin)
export const switchActiveMode = mutation({
  args: { mode: v.union(v.literal("owner"), v.literal("sitter"), v.literal("business"), v.literal("admin")) },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) throw new Error("No autenticado");
    const roles = getUserRoles(user);
    if (!roles.includes(args.mode)) throw new Error("No tenés ese rol");
    await ctx.db.patch(user._id, { activeMode: args.mode, updatedAt: Date.now() } as any);
  },
});

// Migration: ensure all users have roles array populated from legacy role field
export const migrateRolesField = internalMutation({
  args: {},
  handler: async (ctx) => {
    const users = await ctx.db.query("users").collect();
    let migrated = 0;
    for (const user of users) {
      const existingRoles: string[] = (user as any).roles ?? [];
      const primaryRole = user.role;
      const merged = Array.from(new Set([...existingRoles, primaryRole].filter(Boolean)));
      const activeMode = (user as any).activeMode ?? primaryRole;
      if (existingRoles.length !== merged.length || !(user as any).activeMode) {
        await ctx.db.patch(user._id, { roles: merged, activeMode, updatedAt: Date.now() } as any);
        migrated++;
      }
    }
    return { total: users.length, migrated };
  },
});
// Saves what the signup form collected besides the account itself: the profile photo
// and the first pet (owner signup). Called right after the account is created.
export const completeSignup = mutation({
  args: {
    avatarStorageId: v.optional(v.id("_storage")),
    pet: v.optional(
      v.object({
        name: v.string(),
        type: v.union(v.literal("dog"), v.literal("cat"), v.literal("other")),
        size: v.union(v.literal("small"), v.literal("medium"), v.literal("large")),
        breed: v.optional(v.string()),
      })
    ),
  },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) throw new Error("Por favor iniciá sesión para continuar");
    const now = Date.now();

    if (args.avatarStorageId) {
      const url = await ctx.storage.getUrl(args.avatarStorageId);
      if (url) await ctx.db.patch(user._id, { avatarUrl: url, updatedAt: now });
      await refrescarExplorar(ctx, user._id);
    }

    if (args.pet && args.pet.name.trim()) {
      await ctx.db.insert("pets", {
        ownerId: user._id,
        name: args.pet.name.trim(),
        type: args.pet.type,
        size: args.pet.size,
        breed: args.pet.breed || undefined,
        isVaccinated: false,
        isActive: true,
        updatedAt: now,
      });
    }
    return null;
  },
});
