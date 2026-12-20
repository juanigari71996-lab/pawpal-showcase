import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { Id } from "./_generated/dataModel";
import { hasRole, publicUser, stripSitterSecrets } from "./_helpers/auth";

// Get owner's favorite sitters — requires auth
export const getFavorites = query({
  args: { ownerId: v.id("users") },
  handler: async (ctx, args) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) return [];
    if ((authUserId as Id<"users">) !== args.ownerId) return [];

    const favorites = await ctx.db
      .query("favorites")
      .withIndex("by_ownerId", (q) => q.eq("ownerId", args.ownerId))
      .collect();

    // Enrich with sitter info
    const enrichedFavorites = await Promise.all(
      favorites.map(async (favorite) => {
        const sitter = await ctx.db.get(favorite.sitterId);
        if (!sitter) return null;

        const profile = await ctx.db
          .query("sitterProfiles")
          .withIndex("by_userId", (q) => q.eq("userId", favorite.sitterId))
          .first();

        const services = await ctx.db
          .query("sitterServices")
          .withIndex("by_sitterId", (q) => q.eq("sitterId", favorite.sitterId))
          .collect();

        // Del cuidador, solo lo público; nunca sus tokens de Mercado Pago (hallazgo #53)
        return {
          ...favorite,
          sitter: publicUser(sitter),
          // Badge "Verificado" en la tarjeta: sale del DNI aprobado (users.verificationStatus)
          profile: profile ? { ...stripSitterSecrets(profile), isVerified: (sitter as any).verificationStatus === "approved" } : profile,
          services: services.filter((s) => s.isEnabled),
        };
      })
    );

    return enrichedFavorites.filter(Boolean);
  },
});

// Add to favorites
export const addFavorite = mutation({
  args: {
    ownerId: v.id("users"),
    sitterId: v.id("users"),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) throw new Error("Please sign in to continue");
    if ((authUserId as Id<"users">) !== args.ownerId) {
      throw new Error("Solo podés gestionar tus propios favoritos");
    }

    // Validate owner
    const owner = await ctx.db.get(args.ownerId);
    if (!owner) {
      throw new Error("Dueño no encontrado");
    }

    // Validate sitter
    const sitter = await ctx.db.get(args.sitterId);
    if (!sitter || !hasRole(sitter, "sitter")) {
      throw new Error("Cuidador no encontrado");
    }

    // Check if already favorited
    const existing = await ctx.db
      .query("favorites")
      .withIndex("by_ownerId_and_sitterId", (q) =>
        q.eq("ownerId", args.ownerId).eq("sitterId", args.sitterId)
      )
      .first();

    if (existing) {
      throw new Error("Este cuidador ya está en tus favoritos");
    }

    const favoriteId = await ctx.db.insert("favorites", {
      ownerId: args.ownerId,
      sitterId: args.sitterId,
      note: args.note,
    });

    return favoriteId;
  },
});

// Remove from favorites
export const removeFavorite = mutation({
  args: {
    ownerId: v.id("users"),
    sitterId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) throw new Error("Please sign in to continue");
    if ((authUserId as Id<"users">) !== args.ownerId) {
      throw new Error("Solo podés gestionar tus propios favoritos");
    }

    const favorite = await ctx.db
      .query("favorites")
      .withIndex("by_ownerId_and_sitterId", (q) =>
        q.eq("ownerId", args.ownerId).eq("sitterId", args.sitterId)
      )
      .first();

    if (!favorite) {
      throw new Error("Favorito no encontrado");
    }

    await ctx.db.delete(favorite._id);
    return favorite._id;
  },
});

// Check if sitter is favorited
export const isFavorite = query({
  args: {
    ownerId: v.id("users"),
    sitterId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const favorite = await ctx.db
      .query("favorites")
      .withIndex("by_ownerId_and_sitterId", (q) =>
        q.eq("ownerId", args.ownerId).eq("sitterId", args.sitterId)
      )
      .first();

    return !!favorite;
  },
});

// Toggle favorite (add if not exists, remove if exists)
export const toggleFavorite = mutation({
  args: {
    sitterId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) throw new Error("Please sign in to continue");

    const ownerId = authUserId as Id<"users">;
    const user = await ctx.db.get(ownerId);

    if (!user) throw new Error("User not found");

    // Validate sitter
    const sitter = await ctx.db.get(args.sitterId);
    if (!sitter || !hasRole(sitter, "sitter")) {
      throw new Error("Cuidador no encontrado");
    }

    // Check if already favorited
    const existing = await ctx.db
      .query("favorites")
      .withIndex("by_ownerId_and_sitterId", (q) =>
        q.eq("ownerId", ownerId).eq("sitterId", args.sitterId)
      )
      .first();

    if (existing) {
      await ctx.db.delete(existing._id);
      return { action: "removed", favoriteId: existing._id };
    } else {
      const favoriteId = await ctx.db.insert("favorites", {
        ownerId,
        sitterId: args.sitterId,
      });
      return { action: "added", favoriteId };
    }
  },
});
