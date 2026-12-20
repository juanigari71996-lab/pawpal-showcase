import { internalMutation } from "./_generated/server";
import { Id } from "./_generated/dataModel";

/** Remove duplicate sitterServices (same sitterId + type + name) */
export const removeDuplicateServices = internalMutation({
  args: {},
  handler: async (ctx) => {
    const all = await ctx.db.query("sitterServices").collect();
    const seen = new Map<string, string>(); // composite key → first ID
    let removed = 0;

    for (const svc of all) {
      const key = `${svc.sitterId}:${svc.type}:${svc.name}`;
      if (seen.has(key)) {
        await ctx.db.delete(svc._id);
        removed++;
      } else {
        seen.set(key, svc._id);
      }
    }

    return { total: all.length, removed, remaining: all.length - removed };
  },
});

/** Reset seed sitter ratings to 0 (no fake reviews) */
export const resetSeedRatings = internalMutation({
  args: {},
  handler: async (ctx) => {
    const SEED = "@seed.pawpal.com";
    const allUsers = await ctx.db.query("users").collect();
    const seeds = allUsers.filter((u) => u.email?.endsWith(SEED));
    let fixed = 0;
    for (const user of seeds) {
      const profile = await ctx.db.query("sitterProfiles")
        .withIndex("by_userId", (q) => q.eq("userId", user._id))
        .first();
      if (profile && (profile.rating > 0 || profile.reviewCount > 0)) {
        await ctx.db.patch(profile._id, {
          rating: 0,
          reviewCount: 0,
          completedBookings: 0,
          updatedAt: Date.now(),
        });
        fixed++;
      }
    }
    return { fixed, total: seeds.length };
  },
});

/** Clear old destacado boolean from all sitter profiles */
export const clearDestacadoBoolean = internalMutation({
  args: {},
  handler: async (ctx) => {
    const profiles = await ctx.db.query("sitterProfiles").collect();
    let cleared = 0;
    for (const p of profiles) {
      if ((p as any).destacado !== undefined) {
        await ctx.db.patch(p._id, { destacado: undefined } as any);
        cleared++;
      }
    }
    return { cleared };
  },
});
