import { getAuthUserId } from "@convex-dev/auth/server";
import { Id } from "../_generated/dataModel";

/**
 * Resolves the current authenticated user from the users table.
 *
 * getAuthUserId() may return an ID from Convex Auth's internal tables
 * (authAccounts), NOT a users table ID.  Calling ctx.db.get() with that
 * ID causes an uncatchable Convex system error.
 *
 * This helper first tries ctx.db.get (works when createOrUpdateUser
 * returns users._id directly), then falls back to the by_authId index.
 */
export async function resolveUser(ctx: any) {
  const authUserId = await getAuthUserId(ctx);
  if (!authUserId) return null;

  // Attempt 1: direct get (works when authUserId IS a users._id)
  try {
    const user = await ctx.db.get(authUserId as Id<"users">);
    if (user && "role" in user) return (user as any).deletedAt ? null : user;
  } catch {
    // ID type mismatch — fall through to index lookup
  }

  // Attempt 2: lookup via by_authId index
  const user = await ctx.db
    .query("users")
    .withIndex("by_authId", (q: any) => q.eq("authId", authUserId))
    .first();

  // A deleted account is not a user anymore, even if an old login token still points to it
  if (user && (user as any).deletedAt) return null;
  return user ?? null;
}

/**
 * Removes every way to sign in as this user: sessions, refresh tokens, linked
 * login accounts (email+password and Google) and their pending codes.
 * Used when an account is deleted, so the email can't log back into it.
 */
export async function revokeAllAuth(ctx: any, userId: Id<"users">) {
  const sessions = await ctx.db
    .query("authSessions")
    .withIndex("userId", (q: any) => q.eq("userId", userId))
    .collect();
  for (const session of sessions) {
    const tokens = await ctx.db
      .query("authRefreshTokens")
      .withIndex("sessionId", (q: any) => q.eq("sessionId", session._id))
      .collect();
    for (const tk of tokens) await ctx.db.delete(tk._id);
    await ctx.db.delete(session._id);
  }
  const accounts = await ctx.db
    .query("authAccounts")
    .withIndex("userIdAndProvider", (q: any) => q.eq("userId", userId))
    .collect();
  for (const account of accounts) {
    const codes = await ctx.db
      .query("authVerificationCodes")
      .withIndex("accountId", (q: any) => q.eq("accountId", account._id))
      .collect();
    for (const c of codes) await ctx.db.delete(c._id);
    await ctx.db.delete(account._id);
  }
  return { sessions: sessions.length, accounts: accounts.length };
}

/** Get all roles for a user. Source of truth: roles array (with legacy role fallback). */
export function getUserRoles(user: any): string[] {
  return Array.from(
    new Set([...((user as any).roles ?? []), user.role].filter(Boolean))
  );
}

/** Check if a user has a specific role. */
export function hasRole(user: any, role: string): boolean {
  return getUserRoles(user).includes(role);
}

/** Get the user's active mode, falling back to first role. */
export function getActiveMode(user: any): string {
  return (user as any).activeMode ?? user.role ?? "owner";
}

/** True when the user has the admin role. */
export function isAdmin(user: any): boolean {
  return !!user && hasRole(user, "admin");
}

// ── Data minimization helpers (security hardening 2026-11) ──────────────────

/** Fields of sitterProfiles that must never leave the server (MercadoPago OAuth secrets). */
export function stripSitterSecrets<T extends Record<string, any> | null>(profile: T): T {
  if (!profile) return profile;
  const { mpAccessToken, mpRefreshToken, mpTokenExpiresAt, mpUserId, totalEarnings, cobroAlias, cobroLink, cobroTitular, cobroUsdt, cobroUsdtRed, cobroEfectivo, ...safe } = profile as any;
  // Los datos de cobro solo los ve el dueño de una reserva aceptada (pagoDirecto.datosParaPagar); acá solo si existen.
  // Medios de pago que muestra el perfil público (sin los datos): orden fijo
  const metodosDePago: string[] = [];
  if (cobroEfectivo !== false) metodosDePago.push("efectivo");
  if (cobroAlias) metodosDePago.push("transferencia");
  if (cobroLink) metodosDePago.push("mercadopago");
  if (cobroUsdt) metodosDePago.push("usdt");
  return {
    ...safe,
    aceptaTransferencia: !!(cobroAlias || cobroLink || cobroUsdt),
    aceptaTarjeta: !!cobroLink,
    aceptaEfectivo: cobroEfectivo !== false,
    metodosDePago,
  } as T;
}

/** Rounds a coordinate to ~1 km so a sitter's home is not pinpointed on the public map. */
function approx(n: number | undefined | null) {
  return typeof n === "number" ? Math.round(n * 100) / 100 : n;
}

/**
 * Public view of another user: no contact data, no ID documents, no exact location.
 * Use for anything a non-owner (or anonymous visitor) can see.
 */
export function publicUser<T extends Record<string, any> | null>(user: T): T {
  if (!user) return user;
  const {
    verificationDniFront, verificationDniBack, verificationSelfie,
    verificationReviewedBy, verificationRejectionReason,
    email, phone, address, authId, locationSource, locationUpdatedAt, lastLoginAt, origen,
    ...safe
  } = user as any;
  return {
    ...safe,
    email: "",
    phone: undefined,
    address: undefined,
    latitude: approx((user as any).latitude),
    longitude: approx((user as any).longitude),
  } as T;
}
