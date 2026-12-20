import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { resolveUser, isAdmin } from "./_helpers/auth";
import { internal } from "./_generated/api";

export const submitFeedback = mutation({
  args: {
    type: v.string(),
    description: v.string(),
    page: v.string(),
    email: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    // Anti-spam: anonymous endpoint, cap global volume
    const recent = await ctx.db
      .query("feedbacks")
      .withIndex("by_createdAt", (q) => q.gt("createdAt", Date.now() - 10 * 60 * 1000))
      .take(21);
    if (recent.length > 20) throw new Error("Demasiados envíos, probá en unos minutos");
    const feedbackId = await ctx.db.insert("feedbacks", {
      type: args.type,
      description: args.description.slice(0, 500),
      page: args.page.slice(0, 200),
      email: args.email?.slice(0, 200),
      userId: user?._id,
      status: "new",
      createdAt: Date.now(),
    });
    // The feedback bot answers the user by email right away and escalates bugs (convex/feedbackBot.ts)
    await ctx.scheduler.runAfter(0, internal.feedbackBot.autoHandle, { feedbackId });
    return feedbackId;
  },
});

export const getAllFeedback = query({
  args: {},
  handler: async (ctx) => {
    if (!isAdmin(await resolveUser(ctx))) return [];
    const feedbacks = await ctx.db
      .query("feedbacks")
      .order("desc")
      .collect();
    return feedbacks;
  },
});

export const getNewFeedbackCount = query({
  args: {},
  handler: async (ctx) => {
    if (!isAdmin(await resolveUser(ctx))) return 0;
    try {
      const results = await ctx.db.query("feedbacks").collect();
      return results.filter((f) => f.status === "new").length;
    } catch {
      return 0;
    }
  },
});

export const updateFeedbackStatus = mutation({
  args: {
    feedbackId: v.id("feedbacks"),
    status: v.union(v.literal("new"), v.literal("reviewed"), v.literal("resolved")),
  },
  handler: async (ctx, args) => {
    if (!isAdmin(await resolveUser(ctx))) throw new Error("Acceso denegado");
    await ctx.db.patch(args.feedbackId, { status: args.status });
  },
});
