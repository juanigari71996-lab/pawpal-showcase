import { query, mutation, QueryCtx, MutationCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";
import { Id } from "./_generated/dataModel";
import { getUserRoles, hasRole } from "./_helpers/auth";
import { refrescarExplorar } from "./explorar";

// ─── Auth helper ────────────────────────────────────────────────────────────

/**
 * Verifies the caller is an admin. Returns the user document.
 * All admin queries/mutations MUST call this first.
 */
async function verifyAdmin(ctx: QueryCtx | MutationCtx) {
  const authUserId = await getAuthUserId(ctx);
  if (!authUserId) throw new Error("Please sign in to continue");

  // Primary: getAuthUserId returns users._id directly (via createOrUpdateUser callback)
  let user = await ctx.db.get(authUserId as Id<"users">);
  if (!user || !("role" in user)) {
    // Legacy fallback for users created with authId field
    user = await ctx.db
      .query("users")
      .withIndex("by_authId", (q) => q.eq("authId", authUserId))
      .unique();
  }

  if (!user) throw new Error("User not found");

  if (!hasRole(user, "admin")) {
    throw new Error("Not authorized - admin access required");
  }

  return user;
}

// ─── PIN verification ────────────────────────────────────────────────────────

/**
 * Verifies the admin PIN against the ADMIN_PIN environment variable.
 * Caller must be an authenticated admin user.
 * The PIN is never sent to the client — comparison is server-side only.
 */
export const verifyAdminPin = mutation({
  args: { pin: v.string() },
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

    if (!hasRole(user, "admin")) throw new Error("Not authorized");

    const expectedPin = process.env.ADMIN_PIN;
    if (!expectedPin) throw new Error("ADMIN_PIN no está configurado en el servidor.");

    // Rate limiting: track failed PIN attempts (max 5 per 15 minutes)
    const fifteenMinutesAgo = Date.now() - 15 * 60 * 1000;
    const recentAttempts = await ctx.db
      .query("moderationLog")
      .withIndex("by_targetUserId", (q) => q.eq("targetUserId", user._id))
      .collect();
    const failedAttempts = recentAttempts.filter(
      (a) => a.actionType === "pin_failure" && a.createdAt > fifteenMinutesAgo
    );
    if (failedAttempts.length >= 5) {
      throw new Error("Demasiados intentos. Intentá de nuevo en 15 minutos.");
    }

    if (args.pin !== expectedPin) {
      // Log the failed attempt
      await ctx.db.insert("moderationLog", {
        actionType: "pin_failure",
        targetUserId: user._id,
        adminUserId: user._id,
        reason: "Failed PIN attempt",
        createdAt: Date.now(),
      });
      throw new Error("PIN incorrecto. Intentá de nuevo.");
    }

    return true;
  },
});

// ─── Bootstrap ──────────────────────────────────────────────────────────────

/**
 * One-time admin bootstrap. Sets the caller's account as admin.
 * Only works when no admins exist yet (safe first-run operation).
 */
export const bootstrapAdmin = mutation({
  args: {},
  handler: async (ctx) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) throw new Error("Please sign in to continue");

    // Resolve caller's user record
    let user = await ctx.db.get(authUserId as Id<"users">);
    if (!user || !("role" in user)) {
      user = await ctx.db
        .query("users")
        .withIndex("by_authId", (q) => q.eq("authId", authUserId))
        .unique();
    }
    if (!user) throw new Error("User not found");

    // Guard: only works when zero admins exist
    const existingAdmin = await ctx.db
      .query("users")
      .withIndex("by_role", (q) => q.eq("role", "admin"))
      .first();

    if (existingAdmin) {
      throw new Error(
        "An admin account already exists. Contact an existing admin."
      );
    }

    const existingRoles: string[] = getUserRoles(user);
    const newRoles = existingRoles.includes("admin")
      ? existingRoles
      : [...existingRoles, "admin"];

    await ctx.db.patch(user._id, {
      role: "admin",
      roles: newRoles as any,
      updatedAt: Date.now(),
    });

    return user._id;
  },
});

// ─── Users ──────────────────────────────────────────────────────────────────

export const getAllUsers = query({
  args: {
    role: v.optional(
      v.union(v.literal("owner"), v.literal("sitter"), v.literal("admin"))
    ),
    isActive: v.optional(v.boolean()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await verifyAdmin(ctx);

    const limit = args.limit ?? 200;

    let users;
    if (args.role) {
      const allUsers = await ctx.db.query("users").take(limit * 2);
      users = allUsers.filter((u) => getUserRoles(u).includes(args.role!)).slice(0, limit);
    } else {
      users = await ctx.db.query("users").take(limit);
    }

    if (args.isActive !== undefined) {
      users = users.filter((u) => u.isActive === args.isActive);
    }

    const enrichedUsers = await Promise.all(
      users.map(async (user) => {
        const moderation = await ctx.db
          .query("userModeration")
          .withIndex("by_userId", (q) => q.eq("userId", user._id))
          .first();

        let sitterProfile = null;
        if (getUserRoles(user).includes("sitter")) {
          sitterProfile = await ctx.db
            .query("sitterProfiles")
            .withIndex("by_userId", (q) => q.eq("userId", user._id))
            .first();
        }

        return { ...user, moderation: moderation ?? null, sitterProfile };
      })
    );

    return enrichedUsers;
  },
});

export const getUserDetail = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    await verifyAdmin(ctx);

    const user = await ctx.db.get(args.userId);
    if (!user) return null;

    const moderation = await ctx.db
      .query("userModeration")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .first();

    const moderationHistory = await ctx.db
      .query("moderationLog")
      .withIndex("by_targetUserId", (q) => q.eq("targetUserId", args.userId))
      .collect();

    // Enrich log with admin names
    const enrichedLog = await Promise.all(
      moderationHistory.map(async (entry) => {
        const admin = await ctx.db.get(entry.adminUserId);
        return { ...entry, adminName: admin?.name ?? "Admin" };
      })
    );

    const supportThreads = await ctx.db
      .query("supportThreads")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .collect();

    return {
      ...user,
      moderation: moderation ?? null,
      moderationHistory: enrichedLog,
      supportThreadCount: supportThreads.length,
    };
  },
});

// ─── Moderation ─────────────────────────────────────────────────────────────

export const blockUser = mutation({
  args: {
    userId: v.id("users"),
    reason: v.string(),
  },
  handler: async (ctx, args) => {
    const admin = await verifyAdmin(ctx);

    const user = await ctx.db.get(args.userId);
    if (!user) throw new Error("User not found");
    if (hasRole(user, "admin")) throw new Error("Cannot block admin users");

    const now = Date.now();

    // Set user inactive
    await ctx.db.patch(args.userId, { isActive: false, updatedAt: now });
    await refrescarExplorar(ctx, args.userId);

    // Upsert moderation record
    const existing = await ctx.db
      .query("userModeration")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, {
        isBlocked: true,
        blockedReason: args.reason,
        blockedAt: now,
        blockedBy: admin._id,
        updatedAt: now,
      });
    } else {
      await ctx.db.insert("userModeration", {
        userId: args.userId,
        isBlocked: true,
        blockedReason: args.reason,
        blockedAt: now,
        blockedBy: admin._id,
        updatedAt: now,
      });
    }

    // Audit log
    await ctx.db.insert("moderationLog", {
      actionType: "block",
      targetUserId: args.userId,
      adminUserId: admin._id,
      reason: args.reason,
      createdAt: now,
    });

    return null;
  },
});

export const unblockUser = mutation({
  args: {
    userId: v.id("users"),
    reason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const admin = await verifyAdmin(ctx);

    const user = await ctx.db.get(args.userId);
    if (!user) throw new Error("User not found");

    const now = Date.now();

    await ctx.db.patch(args.userId, { isActive: true, updatedAt: now });
    await refrescarExplorar(ctx, args.userId);

    const existing = await ctx.db
      .query("userModeration")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, {
        isBlocked: false,
        updatedAt: now,
      });
    }

    await ctx.db.insert("moderationLog", {
      actionType: "unblock",
      targetUserId: args.userId,
      adminUserId: admin._id,
      reason: args.reason,
      createdAt: now,
    });

    return null;
  },
});

export const getUserModerationStatus = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    await verifyAdmin(ctx);
    const record = await ctx.db
      .query("userModeration")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .first();
    return record ?? null;
  },
});

// Kept for backward compat (old UI) — now delegates to blockUser/unblockUser
export const suspendUser = mutation({
  args: { userId: v.id("users"), suspend: v.boolean() },
  handler: async (ctx, args) => {
    const admin = await verifyAdmin(ctx);

    const user = await ctx.db.get(args.userId);
    if (!user) throw new Error("User not found");
    if (hasRole(user, "admin")) throw new Error("Cannot suspend admin users");

    const now = Date.now();
    await ctx.db.patch(args.userId, { isActive: !args.suspend, updatedAt: now });
    await refrescarExplorar(ctx, args.userId);

    await ctx.db.insert("moderationLog", {
      actionType: args.suspend ? "block" : "unblock",
      targetUserId: args.userId,
      adminUserId: admin._id,
      reason: args.suspend ? "Suspended by admin" : "Reactivated by admin",
      createdAt: now,
    });

    return args.userId;
  },
});

// ─── Support ─────────────────────────────────────────────────────────────────

export const getAllSupportThreads = query({
  args: {
    status: v.optional(
      v.union(
        v.literal("open"),
        v.literal("in_progress"),
        v.literal("resolved"),
        v.literal("closed")
      )
    ),
  },
  handler: async (ctx, args) => {
    await verifyAdmin(ctx);

    let threads;
    if (args.status) {
      threads = await ctx.db
        .query("supportThreads")
        .withIndex("by_status", (q) => q.eq("status", args.status!))
        .order("desc")
        .collect();
    } else {
      threads = await ctx.db
        .query("supportThreads")
        .withIndex("by_lastMessageAt")
        .order("desc")
        .collect();
    }

    return await Promise.all(
      threads.map(async (thread) => {
        const user = await ctx.db.get(thread.userId);
        const lastMsg = await ctx.db
          .query("supportMessages")
          .withIndex("by_threadId", (q) => q.eq("threadId", thread._id))
          .order("desc")
          .first();
        return { ...thread, user, lastMessage: lastMsg ?? null };
      })
    );
  },
});

export const getSupportThreadMessages = query({
  args: { threadId: v.id("supportThreads") },
  handler: async (ctx, args) => {
    await verifyAdmin(ctx);

    const thread = await ctx.db.get(args.threadId);
    if (!thread) throw new Error("Thread not found");

    const messages = await ctx.db
      .query("supportMessages")
      .withIndex("by_threadId", (q) => q.eq("threadId", args.threadId))
      .order("asc")
      .collect();

    const enriched = await Promise.all(
      messages.map(async (msg) => {
        const sender = await ctx.db.get(msg.senderId);
        return { ...msg, senderName: sender?.name ?? "Unknown" };
      })
    );

    const user = await ctx.db.get(thread.userId);
    return { thread: { ...thread, user }, messages: enriched };
  },
});

export const replySupportThread = mutation({
  args: {
    threadId: v.id("supportThreads"),
    body: v.string(),
  },
  handler: async (ctx, args) => {
    const admin = await verifyAdmin(ctx);

    const thread = await ctx.db.get(args.threadId);
    if (!thread) throw new Error("Thread not found");

    const now = Date.now();

    await ctx.db.insert("supportMessages", {
      threadId: args.threadId,
      senderId: admin._id,
      senderType: "admin",
      body: args.body.trim(),
      createdAt: now,
    });

    await ctx.db.patch(args.threadId, {
      lastMessageAt: now,
      status: thread.status === "open" ? "in_progress" : thread.status,
    });

    return null;
  },
});

export const updateSupportThreadStatus = mutation({
  args: {
    threadId: v.id("supportThreads"),
    status: v.union(
      v.literal("open"),
      v.literal("in_progress"),
      v.literal("resolved"),
      v.literal("closed")
    ),
  },
  handler: async (ctx, args) => {
    await verifyAdmin(ctx);

    const thread = await ctx.db.get(args.threadId);
    if (!thread) throw new Error("Thread not found");

    await ctx.db.patch(args.threadId, { status: args.status });
    return null;
  },
});

export const adminCreateSupportThread = mutation({
  args: {
    userId: v.id("users"),
    subject: v.string(),
    body: v.string(),
  },
  handler: async (ctx, args) => {
    const admin = await verifyAdmin(ctx);

    const user = await ctx.db.get(args.userId);
    if (!user) throw new Error("User not found");

    const now = Date.now();

    const threadId = await ctx.db.insert("supportThreads", {
      userId: args.userId,
      category: "general",
      subject: args.subject.trim(),
      status: "open",
      lastMessageAt: now,
      createdAt: now,
    });

    await ctx.db.insert("supportMessages", {
      threadId,
      senderId: admin._id,
      senderType: "admin",
      body: args.body.trim(),
      createdAt: now,
    });

    return threadId;
  },
});

// ─── Existing admin queries (unchanged, just fixed verifyAdmin) ────────────

export const getStats = query({
  args: {},
  handler: async (ctx) => {
    await verifyAdmin(ctx);

    // Use indexes and .take() to avoid full table scans and the .collect() 4096-doc limit.
    const LIMIT = 8000;
    const [
      ownerUsers, sitterUsers, sitterProfiles,
      pendingBookings, acceptedBookings, inProgressBookings,
      completedBookings, payoutPendingBookings, paidOutBookings,
      pendingVerifications, openSupportThreads,
    ] = await Promise.all([
      ctx.db.query("users").withIndex("by_role", (q) => q.eq("role", "owner")).take(LIMIT),
      ctx.db.query("users").withIndex("by_role", (q) => q.eq("role", "sitter")).take(LIMIT),
      ctx.db.query("sitterProfiles").take(LIMIT),
      ctx.db.query("bookings").withIndex("by_status", (q) => q.eq("status", "pending")).take(LIMIT),
      ctx.db.query("bookings").withIndex("by_status", (q) => q.eq("status", "accepted")).take(LIMIT),
      ctx.db.query("bookings").withIndex("by_status", (q) => q.eq("status", "in_progress")).take(LIMIT),
      ctx.db.query("bookings").withIndex("by_status", (q) => q.eq("status", "completed")).take(LIMIT),
      ctx.db.query("bookings").withIndex("by_status", (q) => q.eq("status", "payout_pending")).take(LIMIT),
      ctx.db.query("bookings").withIndex("by_status", (q) => q.eq("status", "paid_out")).take(LIMIT),
      ctx.db.query("verificationStatus").withIndex("by_status", (q) => q.eq("status", "pending")).take(LIMIT),
      ctx.db.query("supportThreads").withIndex("by_status", (q) => q.eq("status", "open")).take(LIMIT),
    ]);

    const totalUsers = ownerUsers.length + sitterUsers.length;
    const activeBookings = pendingBookings.length + acceptedBookings.length + inProgressBookings.length;

    // payout_pending and paid_out are also "done" bookings — include them in revenue
    const doneBookings = [...completedBookings, ...payoutPendingBookings, ...paidOutBookings];
    const totalBookingValue = doneBookings.reduce((sum, b) => sum + (b.totalPrice ?? 0), 0);
    const totalRevenue = doneBookings.reduce((sum, b) => sum + (b.platformFee ?? 0), 0);

    const ratingsSum = sitterProfiles.reduce((sum, p) => sum + (p.rating ?? 0), 0);
    const averageRating = sitterProfiles.length > 0 ? ratingsSum / sitterProfiles.length : 0;

    return {
      totalUsers,
      totalOwners: ownerUsers.length,
      totalSitters: sitterUsers.length,
      pendingBookings: pendingBookings.length,
      activeBookings,
      completedBookings: doneBookings.length,
      totalBookingValue,
      totalRevenue,
      platformFees: totalRevenue,
      averageRating: Math.round(averageRating * 10) / 10,
      pendingVerifications: pendingVerifications.length,
      openSupportThreads: openSupportThreads.length,
    };
  },
});

export const getAllBookings = query({
  args: {
    status: v.optional(
      v.union(
        v.literal("pending"),
        v.literal("accepted"),
        v.literal("declined"),
        v.literal("in_progress"),
        v.literal("completed"),
        v.literal("cancelled"),
        v.literal("payout_pending"),
        v.literal("paid_out")
      )
    ),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await verifyAdmin(ctx);

    const limit = args.limit ?? 100;
    let bookings;
    if (args.status) {
      bookings = await ctx.db
        .query("bookings")
        .withIndex("by_status", (q) => q.eq("status", args.status!))
        .take(limit);
    } else {
      bookings = await ctx.db.query("bookings").take(limit);
    }

    return await Promise.all(
      bookings.map(async (booking) => {
        const owner = await ctx.db.get(booking.ownerId);
        const sitter = await ctx.db.get(booking.sitterId);
        const service = await ctx.db.get(booking.serviceId);
        return { ...booking, owner, sitter, service };
      })
    );
  },
});

export const getSettings = query({
  args: {},
  handler: async (ctx) => {
    await verifyAdmin(ctx);
    const settings = await ctx.db.query("platformSettings").first();
    return (
      settings ?? {
        platformFeePercent: 10,
        additionalPetFeeDefault: 500,
        minBookingAmount: 1000,
        maxServiceRadius: 50,
        maxPetsPerBooking: 5,
        cancellationWindowHours: 24,
        reviewWindowDays: 14,
      }
    );
  },
});

export const updateSettings = mutation({
  args: {
    platformFeePercent: v.optional(v.number()),
    additionalPetFeeDefault: v.optional(v.number()),
    minBookingAmount: v.optional(v.number()),
    maxServiceRadius: v.optional(v.number()),
    maxPetsPerBooking: v.optional(v.number()),
    cancellationWindowHours: v.optional(v.number()),
    reviewWindowDays: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await verifyAdmin(ctx);

    // Validate bounds
    if (args.platformFeePercent !== undefined && (args.platformFeePercent < 0 || args.platformFeePercent > 50)) {
      throw new Error("La comisión debe estar entre 0% y 50%");
    }
    if (args.additionalPetFeeDefault !== undefined && args.additionalPetFeeDefault < 0) {
      throw new Error("El cargo por mascota adicional debe ser un número positivo");
    }
    if (args.minBookingAmount !== undefined && args.minBookingAmount < 0) {
      throw new Error("El monto mínimo de reserva debe ser positivo");
    }
    if (args.maxServiceRadius !== undefined && (args.maxServiceRadius < 1 || args.maxServiceRadius > 500)) {
      throw new Error("El radio de servicio debe estar entre 1 y 500 km");
    }
    if (args.maxPetsPerBooking !== undefined && (args.maxPetsPerBooking < 1 || args.maxPetsPerBooking > 20)) {
      throw new Error("El máximo de mascotas debe estar entre 1 y 20");
    }
    if (args.cancellationWindowHours !== undefined && (args.cancellationWindowHours < 1 || args.cancellationWindowHours > 168)) {
      throw new Error("La ventana de cancelación debe estar entre 1 y 168 horas");
    }
    if (args.reviewWindowDays !== undefined && (args.reviewWindowDays < 1 || args.reviewWindowDays > 90)) {
      throw new Error("La ventana de reseñas debe estar entre 1 y 90 días");
    }

    const existingSettings = await ctx.db.query("platformSettings").first();
    const updates = Object.fromEntries(
      Object.entries(args).filter(([, v]) => v !== undefined)
    );
    const now = Date.now();

    if (existingSettings) {
      await ctx.db.patch(existingSettings._id, { ...updates, updatedAt: now });
      return existingSettings._id;
    } else {
      return await ctx.db.insert("platformSettings", {
        platformFeePercent: args.platformFeePercent ?? 10,
        additionalPetFeeDefault: args.additionalPetFeeDefault ?? 500,
        minBookingAmount: args.minBookingAmount ?? 1000,
        maxServiceRadius: args.maxServiceRadius ?? 50,
        maxPetsPerBooking: args.maxPetsPerBooking ?? 5,
        cancellationWindowHours: args.cancellationWindowHours ?? 24,
        reviewWindowDays: args.reviewWindowDays ?? 14,
        updatedAt: now,
      });
    }
  },
});

export const getAllReviews = query({
  args: {},
  handler: async (ctx) => {
    await verifyAdmin(ctx);
    const reviews = await ctx.db.query("reviews").collect();
    return await Promise.all(
      reviews.map(async (review) => {
        const reviewer = await ctx.db.get(review.reviewerId);
        const revieweeId = review.revieweeId ?? review.reviewedId;
        const reviewee = revieweeId ? await ctx.db.get(revieweeId) : null;
        return { ...review, reviewer, reviewee };
      })
    );
  },
});

export const moderateReview = mutation({
  args: {
    reviewId: v.id("reviews"),
    action: v.union(v.literal("approve"), v.literal("remove")),
  },
  handler: async (ctx, args) => {
    const admin = await verifyAdmin(ctx);
    const review = await ctx.db.get(args.reviewId);
    if (!review) throw new Error("Review not found");
    const now = Date.now();
    await ctx.db.patch(args.reviewId, {
      isPublished: args.action !== "remove",
      isReported: args.action === "approve" ? false : review.isReported,
      reportReason: args.action === "approve" ? undefined : review.reportReason,
      moderatedAt: now,
      moderatedBy: admin._id,
      updatedAt: now,
    });
    return null;
  },
});

export const getReportedReviews = query({
  args: {},
  handler: async (ctx) => {
    await verifyAdmin(ctx);
    const reviews = await ctx.db.query("reviews").collect();
    const reported = reviews.filter((r) => r.isReported);
    return await Promise.all(
      reported.map(async (review) => {
        const reviewer = await ctx.db.get(review.reviewerId);
        const revieweeId = review.revieweeId ?? review.reviewedId;
        const reviewee = revieweeId ? await ctx.db.get(revieweeId) : null;
        return { ...review, reviewer, reviewee };
      })
    );
  },
});

export const verifySitter = mutation({
  args: {
    userId: v.id("users"),
    verificationType: v.union(
      v.literal("identity"),
      v.literal("phone"),
      v.literal("email"),
      v.literal("background_check")
    ),
    approve: v.boolean(),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const admin = await verifyAdmin(ctx);
    const user = await ctx.db.get(args.userId);
    if (!user) throw new Error("User not found");
    const now = Date.now();

    const verification = await ctx.db
      .query("verificationStatus")
      .withIndex("by_userId_and_type", (q) =>
        q.eq("userId", args.userId).eq("type", args.verificationType)
      )
      .unique();

    if (verification) {
      await ctx.db.patch(verification._id, {
        status: args.approve ? "approved" : "rejected",
        verificationNotes: args.notes,
        verifiedAt: now,
        verifiedBy: admin._id,
        updatedAt: now,
      });
    } else {
      await ctx.db.insert("verificationStatus", {
        userId: args.userId,
        type: args.verificationType,
        status: args.approve ? "approved" : "rejected",
        verificationNotes: args.notes,
        verifiedAt: now,
        verifiedBy: admin._id,
        updatedAt: now,
      });
    }

    if (args.approve) {
      if (args.verificationType === "email") {
        await ctx.db.patch(args.userId, { isEmailVerified: true, updatedAt: now });
      } else if (args.verificationType === "phone") {
        await ctx.db.patch(args.userId, { isPhoneVerified: true, updatedAt: now });
      }
    }

    return null;
  },
});

export const getVerificationStatus = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    await verifyAdmin(ctx);
    return await ctx.db
      .query("verificationStatus")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .collect();
  },
});

// setDestacado removed — badges system replaces it

// ── Public settings (no auth required) ───────────────────────────────────────

export const getPublicSettings = query({
  args: {},
  handler: async (ctx) => {
    const settings = await ctx.db.query("platformSettings").first();
    // Primary source: MP_MARKETPLACE_FEE_PERCENT env var (single source of truth)
    const envFeeRaw = process.env.MP_MARKETPLACE_FEE_PERCENT;
    const envFee = (envFeeRaw && !isNaN(Number(envFeeRaw)))
      ? Math.max(0, Math.min(100, Number(envFeeRaw)))
      : null;
    return {
      platformFeePercent: envFee ?? settings?.platformFeePercent ?? 0,
      additionalPetFeeDefault: settings?.additionalPetFeeDefault ?? 500,
    };
  },
});

// ── Top cities by booking volume (admin) ──────────────────────────────────────

export const getTopCities = query({
  args: {},
  handler: async (ctx) => {
    await verifyAdmin(ctx);

    // Use the by_status index for each status to avoid a full table scan.
    // Use .take() instead of .collect() to avoid the 4096-doc limit.
    const LIMIT = 8000;
    const [inProgress, completed, payoutPending, paidOut] = await Promise.all([
      ctx.db.query("bookings").withIndex("by_status", (q) => q.eq("status", "in_progress")).take(LIMIT),
      ctx.db.query("bookings").withIndex("by_status", (q) => q.eq("status", "completed")).take(LIMIT),
      ctx.db.query("bookings").withIndex("by_status", (q) => q.eq("status", "payout_pending")).take(LIMIT),
      ctx.db.query("bookings").withIndex("by_status", (q) => q.eq("status", "paid_out")).take(LIMIT),
    ]);
    const relevantBookings = [...inProgress, ...completed, ...payoutPending, ...paidOut];

    // Deduplicate sitter IDs before fetching to avoid N+1 reads.
    const uniqueSitterIds = [...new Set(relevantBookings.map((b) => b.sitterId))];
    const cityBySitterId = new Map<string, string>();
    for (const sitterId of uniqueSitterIds) {
      const sitter = await ctx.db.get(sitterId);
      cityBySitterId.set(sitterId, sitter?.city ?? "Sin ciudad");
    }

    // Aggregate by city
    const cityMap = new Map<string, { bookings: number; revenue: number }>();
    for (const booking of relevantBookings) {
      const city = cityBySitterId.get(booking.sitterId) ?? "Sin ciudad";
      const existing = cityMap.get(city) ?? { bookings: 0, revenue: 0 };
      cityMap.set(city, {
        bookings: existing.bookings + 1,
        revenue: existing.revenue + (booking.platformFee ?? 0),
      });
    }

    return Array.from(cityMap.entries())
      .map(([city, data]) => ({ city, ...data }))
      .sort((a, b) => b.bookings - a.bookings)
      .slice(0, 10);
  },
});

// ─── User Reports ───────────────────────────────────────────────────────────

export const getUserReports = query({
  args: {},
  handler: async (ctx) => {
    await verifyAdmin(ctx);
    const reports = await ctx.db.query("userReports").collect();
    return await Promise.all(
      reports.map(async (report) => {
        const reporter = await ctx.db.get(report.reporterId);
        const reported = await ctx.db.get(report.reportedId);
        return {
          ...report,
          reporterName: reporter?.name ?? "Desconocido",
          reportedName: reported?.name ?? "Desconocido",
          reporterEmail: reporter?.email,
          reportedEmail: reported?.email,
        };
      })
    );
  },
});

export const resolveReport = mutation({
  args: { reportId: v.id("userReports") },
  handler: async (ctx, args) => {
    await verifyAdmin(ctx);
    const report = await ctx.db.get(args.reportId);
    if (!report) throw new Error("Reporte no encontrado");
    await ctx.db.patch(args.reportId, { resolved: true, resolvedAt: Date.now() });
  },
});

export const getPendingReportsCount = query({
  args: {},
  handler: async (ctx) => {
    await verifyAdmin(ctx);
    const reports = await ctx.db.query("userReports").collect();
    return reports.filter((r) => !r.resolved).length;
  },
});

// Admin: manually trigger payout for a completed booking
export const adminReleasePayout = mutation({
  args: { bookingId: v.id("bookings") },
  handler: async (ctx, args) => {
    await verifyAdmin(ctx);
    const booking = await ctx.db.get(args.bookingId);
    if (!booking) throw new Error("Reserva no encontrada");
    if (booking.status !== "completed" && booking.status !== "payout_pending" as any) {
      throw new Error("Solo se puede procesar payout de reservas completadas");
    }
    await ctx.scheduler.runAfter(0, internal.payments.releasePayout, {
      bookingId: args.bookingId,
      autoConfirmed: false,
    });
  },
});
