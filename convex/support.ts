import { query, mutation } from "./_generated/server";
import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";
import { Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { getUserRoles } from "./_helpers/auth";

// ─── Auth helper ─────────────────────────────────────────────────────────────

async function resolveUser(ctx: any) {
  const authUserId = await getAuthUserId(ctx);
  if (!authUserId) throw new Error("Please sign in to continue");

  let user = await ctx.db.get(authUserId as Id<"users">);
  if (!user || !("role" in user)) {
    user = await ctx.db
      .query("users")
      .withIndex("by_authId", (q: any) => q.eq("authId", authUserId))
      .unique();
  }
  if (!user) throw new Error("User not found");
  if (!user.isActive) throw new Error("Your account has been suspended");
  return user;
}

// ─── User-facing support queries ────────────────────────────────────────────

/** Returns all support threads belonging to the current user. */
export const getMyThreads = query({
  args: {},
  handler: async (ctx) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) return null;

    let user = await ctx.db.get(authUserId as Id<"users">);
    if (!user || !("role" in user)) {
      user = await ctx.db
        .query("users")
        .withIndex("by_authId", (q) => q.eq("authId", authUserId))
        .unique();
    }
    if (!user) return null;

    const threads = await ctx.db
      .query("supportThreads")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .order("desc")
      .collect();

    return await Promise.all(
      threads.map(async (thread) => {
        const lastMsg = await ctx.db
          .query("supportMessages")
          .withIndex("by_threadId", (q) => q.eq("threadId", thread._id))
          .order("desc")
          .first();
        return { ...thread, lastMessage: lastMsg ?? null };
      })
    );
  },
});

/** Returns messages for a thread. User can only access their own threads. */
export const getThreadMessages = query({
  args: { threadId: v.id("supportThreads") },
  handler: async (ctx, args) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) return null;

    let user = await ctx.db.get(authUserId as Id<"users">);
    if (!user || !("role" in user)) {
      user = await ctx.db
        .query("users")
        .withIndex("by_authId", (q) => q.eq("authId", authUserId))
        .unique();
    }
    if (!user) return null;

    const thread = await ctx.db.get(args.threadId);
    if (!thread) return null;

    // Users can only see their own threads; admins can see all
    const isAdmin = getUserRoles(user).includes("admin");
    if (!isAdmin && thread.userId !== user._id) return null;

    const messages = await ctx.db
      .query("supportMessages")
      .withIndex("by_threadId", (q) => q.eq("threadId", args.threadId))
      .order("asc")
      .collect();

    const enriched = await Promise.all(
      messages.map(async (msg) => {
        const sender = await ctx.db.get(msg.senderId);
        if (msg.autoReplied) return { ...msg, senderName: "Asistente PawPal" };
        return { ...msg, senderName: sender?.name ?? "Soporte PawPal" };
      })
    );

    return { thread, messages: enriched };
  },
});

// ─── User-facing mutations ────────────────────────────────────────────────────

/** Creates a new support thread and an initial message. */
export const createThread = mutation({
  args: {
    category: v.string(),
    subject: v.string(),
    body: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!args.subject.trim()) throw new Error("Subject is required");
    if (!args.body.trim()) throw new Error("Message body is required");
    if (!user) throw new Error("Por favor iniciá sesión para continuar");

    const now = Date.now();
    const mine = await ctx.db
      .query("supportThreads")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .collect();
    if (mine.filter((t) => t.createdAt > now - 24 * 60 * 60 * 1000).length >= 5) {
      throw new Error("Abriste muchas consultas hoy. Escribinos en una de las que ya tenés abiertas.");
    }

    const threadId = await ctx.db.insert("supportThreads", {
      userId: user._id,
      category: args.category || "general",
      subject: args.subject.trim(),
      status: "open",
      lastMessageAt: now,
      createdAt: now,
    });

    await ctx.db.insert("supportMessages", {
      threadId,
      senderId: user._id,
      senderType: "user",
      body: args.body.trim(),
      createdAt: now,
    });

    await ctx.scheduler.runAfter(0, internal.supportBot.autoReply, { threadId });

    return threadId;
  },
});

/** Sends a message in an existing thread. Users can only message their own threads. */
export const sendMessage = mutation({
  args: {
    threadId: v.id("supportThreads"),
    body: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!args.body.trim()) throw new Error("Message cannot be empty");

    const thread = await ctx.db.get(args.threadId);
    if (!thread) throw new Error("Thread not found");

    // Users can only message their own threads
    const isAdmin = getUserRoles(user).includes("admin");
    if (!isAdmin && thread.userId !== user._id) {
      throw new Error("Not authorized to message this thread");
    }

    if (thread.status === "closed") {
      throw new Error("This thread is closed. Please open a new ticket.");
    }

    const now = Date.now();
    const senderType = isAdmin ? "admin" : "user";

    await ctx.db.insert("supportMessages", {
      threadId: args.threadId,
      senderId: user._id,
      senderType,
      body: args.body.trim(),
      createdAt: now,
    });

    await ctx.db.patch(args.threadId, {
      lastMessageAt: now,
      // If user replies on resolved thread, reopen it
      ...(senderType === "user" && thread.status === "resolved"
        ? { status: "open" as const }
        : {}),
    });

    if (senderType === "user") {
      await ctx.scheduler.runAfter(0, internal.supportBot.autoReply, { threadId: args.threadId });
    }

    return null;
  },
});
