import { internalMutation } from "./_generated/server";

/** Remove badges from all seed sitters. Run: npx convex run --prod fixSeedBadges:run */
export const run = internalMutation({
  args: {},
  handler: async (ctx) => {
    const SEED_DOMAIN = "@seed.pawpal.com";
    const allUsers = await ctx.db.query("users").collect();
    const seedUsers = allUsers.filter((u) => u.email?.endsWith(SEED_DOMAIN));
    let fixed = 0;

    for (const user of seedUsers) {
      const profile = await ctx.db
        .query("sitterProfiles")
        .withIndex("by_userId", (q) => q.eq("userId", user._id))
        .first();
      if (profile && profile.badge) {
        await ctx.db.patch(profile._id, { badge: undefined } as any);
        fixed++;
      }
    }

    return { fixed, total: seedUsers.length };
  },
});
