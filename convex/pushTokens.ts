import { mutation, internalQuery, internalMutation } from "./_generated/server";
import { v } from "convex/values";
import { resolveUser } from "./_helpers/auth";

/** Save or update a push notification device token for the current user */
export const saveToken = mutation({
  args: {
    token: v.string(),
    platform: v.string(), // "android" | "ios"
  },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) throw new Error("No autenticado");
    if (args.platform !== "android" && args.platform !== "ios") throw new Error("Plataforma inválida");
    if (args.token.length < 20 || args.token.length > 4096) throw new Error("Token inválido");

    // Same phone, another account logged in before: the device now belongs to this user only
    const sameToken = await ctx.db
      .query("pushTokens")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .collect();
    for (const t of sameToken) {
      if (t.userId !== user._id) await ctx.db.delete(t._id);
    }

    // Check if this token already exists for this user
    const existing = await ctx.db
      .query("pushTokens")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .collect();

    const existingToken = existing.find((t) => t.token === args.token);
    if (existingToken) {
      // Update the timestamp
      await ctx.db.patch(existingToken._id, { updatedAt: Date.now() });
      return existingToken._id;
    }

    // Insert new token
    return await ctx.db.insert("pushTokens", {
      userId: user._id,
      token: args.token,
      platform: args.platform,
      updatedAt: Date.now(),
    });
  },
});

/** Remove a push token (e.g., on logout) */
export const removeToken = mutation({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) return;

    const tokens = await ctx.db
      .query("pushTokens")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .collect();

    const match = tokens.find((t) => t.token === args.token);
    if (match) {
      await ctx.db.delete(match._id);
    }
  },
});

/** Internal: get all push tokens for a user (used by server-side notification sender) */
export const getTokensForUser = internalQuery({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("pushTokens")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .collect();
  },
});

/** Internal: the push service said this token is dead (app uninstalled / permission off). */
export const borrarTokenInvalido = internalMutation({
  args: { tokenId: v.id("pushTokens") },
  handler: async (ctx, args) => {
    const t = await ctx.db.get(args.tokenId);
    if (t) await ctx.db.delete(t._id);
  },
});

/** Internal: how many phones can get push (for the deploy log / admin). */
export const contarTokens = internalQuery({
  args: {},
  handler: async (ctx) => {
    const all = await ctx.db.query("pushTokens").take(5000);
    return {
      android: all.filter((t) => t.platform === "android").length,
      ios: all.filter((t) => t.platform === "ios").length,
      usuarios: new Set(all.map((t) => String(t.userId))).size,
    };
  },
});
