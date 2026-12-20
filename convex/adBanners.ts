import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { resolveUser, hasRole, getUserRoles } from "./_helpers/auth";

export const getAdBannerByPlacement = query({
  args: { placement: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("adBanners")
      .withIndex("by_placement", (q) => q.eq("placement", args.placement))
      .filter((q) => q.eq(q.field("isActive"), true))
      .first();
  },
});

export const getAllAdBanners = query({
  args: {},
  handler: async (ctx) => {
    // Only return active banners to non-admin callers
    let isAdmin = false;
    const user = await resolveUser(ctx);
    if (user) {
      isAdmin = getUserRoles(user).includes("admin");
    }

    if (isAdmin) {
      return await ctx.db.query("adBanners").collect();
    }
    return await ctx.db
      .query("adBanners")
      .withIndex("by_isActive", (q) => q.eq("isActive", true))
      .collect();
  },
});

export const upsertAdBanner = mutation({
  args: {
    placement: v.string(),
    imageUrl: v.string(),
    linkUrl: v.string(),
    altText: v.string(),
    isActive: v.boolean(),
  },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user || !hasRole(user, "admin")) throw new Error("Solo administradores");

    const existing = await ctx.db
      .query("adBanners")
      .withIndex("by_placement", (q) => q.eq("placement", args.placement))
      .first();

    const now = Date.now();
    if (existing) {
      await ctx.db.patch(existing._id, { ...args, updatedAt: now });
      return existing._id;
    }
    return await ctx.db.insert("adBanners", { ...args, updatedAt: now });
  },
});

export const deleteAdBanner = mutation({
  args: { bannerId: v.id("adBanners") },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user || !hasRole(user, "admin")) throw new Error("Solo administradores");
    await ctx.db.delete(args.bannerId);
  },
});
