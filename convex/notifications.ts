import { query, mutation, internalMutation } from "./_generated/server";
import { v } from "convex/values";
import { resolveUser } from "./_helpers/auth";

export const getNotifications = query({
  args: {},
  handler: async (ctx) => {
    const user = await resolveUser(ctx);
    if (!user) return [];
    return await ctx.db
      .query("notifications")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .order("desc")
      .take(20);
  },
});

export const markAsRead = mutation({
  args: { notificationId: v.id("notifications") },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) throw new Error("No autenticado");
    const notif = await ctx.db.get(args.notificationId);
    if (!notif) return;
    if (notif.userId !== user._id) throw new Error("No autorizado");
    await ctx.db.patch(args.notificationId, { isRead: true, updatedAt: Date.now() });
  },
});

export const markAllAsRead = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await resolveUser(ctx);
    if (!user) return;
    const unread = await ctx.db
      .query("notifications")
      .withIndex("by_userId_and_isRead", (q) =>
        q.eq("userId", user._id).eq("isRead", false)
      )
      .collect();
    const now = Date.now();
    for (const n of unread) {
      await ctx.db.patch(n._id, { isRead: true, updatedAt: now });
    }
  },
});

// Internal helper — called from other mutations to create a notification
export const createNotification = internalMutation({
  args: {
    userId: v.id("users"),
    title: v.string(),
    body: v.string(),
    type: v.string(),
    link: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("notifications", {
      userId: args.userId,
      title: args.title,
      body: args.body,
      type: args.type,
      link: args.link,
      isRead: false,
      updatedAt: Date.now(),
    });
  },
});
