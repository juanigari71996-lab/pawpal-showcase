import { query, mutation, internalMutation, internalQuery } from "./_generated/server";
import { v } from "convex/values";
import { resolveUser } from "./_helpers/auth";

// ── Queries ──────────────────────────────────────────────────────────────────

export const getMpAuthUrl = query({
  args: {},
  handler: async (ctx) => {
    const user = await resolveUser(ctx);
    if (!user) return null;

    const clientId = process.env.MP_MARKETPLACE_CLIENT_ID;
    const siteUrl = process.env.CONVEX_SITE_URL;

    if (!clientId || !siteUrl) {
      return null; // Marketplace not configured yet
    }

    const redirectUri = encodeURIComponent(`${siteUrl}/api/mp-oauth-callback`);
    const state = encodeURIComponent(user._id);

    return `https://auth.mercadopago.com.ar/authorization?client_id=${clientId}&response_type=code&platform_id=mp&redirect_uri=${redirectUri}&state=${state}`;
  },
});

export const getSitterMpStatus = query({
  args: { sitterId: v.id("users") },
  handler: async (ctx, args) => {
    const profile = await ctx.db
      .query("sitterProfiles")
      .withIndex("by_userId", (q) => q.eq("userId", args.sitterId))
      .first();

    if (!profile) return null;

    return {
      mpConnected: !!(profile as any).mpConnected,
      mpConnectedAt: (profile as any).mpConnectedAt ?? null,
      mpUserId: (profile as any).mpUserId ?? null,
    };
  },
});

// ── Mutations ────────────────────────────────────────────────────────────────

export const saveMpTokens = internalMutation({
  args: {
    sitterId: v.string(),
    accessToken: v.string(),
    refreshToken: v.string(),
    mpUserId: v.string(),
    expiresIn: v.number(),
  },
  handler: async (ctx, args) => {
    const profile = await ctx.db
      .query("sitterProfiles")
      .withIndex("by_userId", (q) => q.eq("userId", args.sitterId as any))
      .first();

    if (!profile) {
      console.error("[PawPal] MP OAuth: sitter profile not found for", args.sitterId);
      return;
    }

    const now = Date.now();
    await ctx.db.patch(profile._id, {
      mpConnected: true,
      mpAccessToken: args.accessToken,
      mpRefreshToken: args.refreshToken,
      mpUserId: args.mpUserId,
      mpConnectedAt: now,
      mpTokenExpiresAt: now + args.expiresIn * 1000,
      updatedAt: now,
    } as any);
  },
});

export const disconnectMp = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await resolveUser(ctx);
    if (!user) throw new Error("No autenticado");

    const profile = await ctx.db
      .query("sitterProfiles")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .first();

    if (!profile) throw new Error("Perfil de cuidador no encontrado");

    await ctx.db.patch(profile._id, {
      mpConnected: false,
      mpAccessToken: undefined,
      mpRefreshToken: undefined,
      mpUserId: undefined,
      mpConnectedAt: undefined,
      mpTokenExpiresAt: undefined,
      updatedAt: Date.now(),
    } as any);
  },
});

// Returns the configured marketplace fee percent (0–100). Defaults to 0.
export const getMarketplaceFeePercent = query({
  args: {},
  handler: async () => {
    const raw = process.env.MP_MARKETPLACE_FEE_PERCENT;
    if (!raw || raw.trim() === "") return 0;
    const parsed = Number(raw);
    if (isNaN(parsed) || parsed < 0 || parsed > 100) return 0;
    return parsed;
  },
});

// Internal query for payment flow to get sitter's MP tokens
export const getSitterMpTokens = internalQuery({
  args: { sitterId: v.id("users") },
  handler: async (ctx, args) => {
    const profile = await ctx.db
      .query("sitterProfiles")
      .withIndex("by_userId", (q) => q.eq("userId", args.sitterId))
      .first();

    if (!profile || !(profile as any).mpConnected) return null;

    // Check token expiry — return null if expired (falls back to non-split payment)
    const expiresAt = (profile as any).mpTokenExpiresAt as number | undefined;
    if (expiresAt && expiresAt < Date.now()) {
      return null;
    }

    return {
      accessToken: (profile as any).mpAccessToken as string,
      mpUserId: (profile as any).mpUserId as string,
      expiresAt: expiresAt ?? 0,
    };
  },
});
