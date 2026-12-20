import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { Id } from "./_generated/dataModel";
import { refrescarExplorar } from "./explorar";

// Helper: verify admin
async function requireAdmin(ctx: any) {
  const authUserId = await getAuthUserId(ctx);
  if (!authUserId) throw new Error("No autenticado");
  const user = await ctx.db.get(authUserId as Id<"users">);
  if (!user) throw new Error("Usuario no encontrado");
  const roles: string[] = (user as any).roles ?? [user.role];
  if (!roles.includes("admin")) throw new Error("Acceso denegado");
  return user;
}

// ── Queries ────────────────────────────────────────────────────

/** Get all badges with assignment counts */
export const getAll = query({
  args: {},
  handler: async (ctx) => {
    const badges = await ctx.db.query("badges").collect();
    const allAssignments = await ctx.db.query("sitterBadges").collect();
    return badges.map((b) => ({
      ...b,
      assignedCount: allAssignments.filter((a) => a.badgeId === b._id).length,
    }));
  },
});

/** Get all sitters with their badge assignments */
export const getAllSittersWithBadges = query({
  args: {},
  handler: async (ctx) => {
    const allUsers = await ctx.db.query("users").collect();
    const sitters = allUsers.filter((u) => {
      const roles: string[] = (u as any).roles ?? [u.role];
      return roles.includes("sitter");
    });

    const allAssignments = await ctx.db.query("sitterBadges").collect();
    const allBadges = await ctx.db.query("badges").collect();
    const badgeMap = new Map(allBadges.map((b) => [b._id as string, b]));

    return sitters.map((u) => {
      const userAssignments = allAssignments.filter((a) => a.sitterId === u._id);
      const badges = userAssignments
        .map((a) => {
          const b = badgeMap.get(a.badgeId as string);
          return b ? { _id: b._id, name: b.name, emoji: b.emoji, color: b.color } : null;
        })
        .filter(Boolean);

      return {
        _id: u._id,
        name: u.name,
        email: u.email,
        avatarUrl: u.avatarUrl,
        city: (u as any).city,
        badges,
      };
    });
  },
});

/** Get badges assigned to a specific sitter */
export const getBySitter = query({
  args: { sitterId: v.id("users") },
  handler: async (ctx, args) => {
    const assignments = await ctx.db
      .query("sitterBadges")
      .withIndex("by_sitterId", (q) => q.eq("sitterId", args.sitterId))
      .collect();

    const badges = await Promise.all(
      assignments.map(async (a) => {
        const badge = await ctx.db.get(a.badgeId);
        return badge ? { ...badge, assignmentId: a._id } : null;
      })
    );

    return badges.filter(Boolean);
  },
});

// ── Admin mutations ────────────────────────────────────────────

/** Create a new badge (admin only) */
export const create = mutation({
  args: {
    name: v.string(),
    emoji: v.optional(v.string()),
    color: v.string(),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    return await ctx.db.insert("badges", {
      name: args.name,
      emoji: args.emoji,
      color: args.color,
      createdAt: Date.now(),
    });
  },
});

/** Delete a badge and all its assignments (admin only) */
export const remove = mutation({
  args: { badgeId: v.id("badges") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    // Remove all assignments
    const assignments = await ctx.db
      .query("sitterBadges")
      .withIndex("by_badgeId", (q) => q.eq("badgeId", args.badgeId))
      .collect();
    for (const a of assignments) {
      await ctx.db.delete(a._id);
    }
    await ctx.db.delete(args.badgeId);
    // Si era "Destacado", esos cuidadores cambian de lugar en Explorar
    for (const a of assignments) await refrescarExplorar(ctx, a.sitterId);
  },
});

/** Assign a badge to a sitter (admin only) */
export const assign = mutation({
  args: {
    sitterId: v.id("users"),
    badgeId: v.id("badges"),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    // Check not already assigned
    const existing = await ctx.db
      .query("sitterBadges")
      .withIndex("by_sitterId_badgeId", (q) =>
        q.eq("sitterId", args.sitterId).eq("badgeId", args.badgeId)
      )
      .first();
    if (existing) throw new Error("Esta badge ya está asignada");

    const id = await ctx.db.insert("sitterBadges", {
      sitterId: args.sitterId,
      badgeId: args.badgeId,
      assignedAt: Date.now(),
    });
    await refrescarExplorar(ctx, args.sitterId);
    return id;
  },
});

/** Remove a badge from a sitter (admin only) */
export const unassign = mutation({
  args: {
    sitterId: v.id("users"),
    badgeId: v.id("badges"),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const assignment = await ctx.db
      .query("sitterBadges")
      .withIndex("by_sitterId_badgeId", (q) =>
        q.eq("sitterId", args.sitterId).eq("badgeId", args.badgeId)
      )
      .first();
    if (assignment) {
      await ctx.db.delete(assignment._id);
      await refrescarExplorar(ctx, args.sitterId);
    }
  },
});

/** Seed default badges (run once) */
export const seedDefaults = mutation({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const existing = await ctx.db.query("badges").collect();
    if (existing.length > 0) return { seeded: 0, message: "Ya existen badges" };

    const defaults = [
      { name: "Destacado", emoji: "⭐", color: "#006B54" },
      { name: "Top Rated", emoji: "🏆", color: "#B45309" },
      { name: "Súper Cuidador", emoji: "💚", color: "#059669" },
      { name: "Respuesta Rápida", emoji: "⚡", color: "#7C3AED" },
      { name: "Verificado Plus", emoji: "✅", color: "#0369A1" },
    ];

    for (const d of defaults) {
      await ctx.db.insert("badges", {
        ...d,
        isDefault: true,
        createdAt: Date.now(),
      });
    }

    return { seeded: defaults.length };
  },
});
