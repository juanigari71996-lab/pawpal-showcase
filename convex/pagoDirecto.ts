/**
 * Pago directo con comprobante (pedido de PM, 09/11/2026).
 *
 * El cuidador carga su alias/CBU/CVU y/o su link de pago de Mercado Pago. Cuando acepta una reserva,
 * el dueño ve "Pagar" en Mis reservas: abre el link (o copia el alias), paga y adjunta el comprobante.
 * El cuidador lo ve y marca "Recibido" o "No me llegó". PawPal no cobra comisión y no toca la plata:
 * solo muestra los datos y guarda el comprobante para los dos.
 */
import { query, mutation, internalQuery } from "./_generated/server";
import { v, ConvexError } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { resolveUser, isAdmin } from "./_helpers/auth";
import { usaPagoDirecto, TIPOS_COMPROBANTE } from "./_helpers/pagoReglas";
import { ensureBookingConversation } from "./_helpers/bookingNotices";
import { programarPush } from "./_helpers/push";

/** Reservas en las que ya se puede pagar: el cuidador aceptó y no se canceló. */
const SE_PUEDE_PAGAR = new Set([
  "accepted",
  "in_progress",
  "completed",
  "needs_confirmation",
  "disputed",
  "payout_pending",
  "paid_out",
]);

const MAX_COMPROBANTE = 10 * 1024 * 1024; // 10 MB
const VENTANA_SUBIDA = 30 * 60 * 1000; // el archivo se tiene que haber subido hace menos de 30 min

const MAX_LINK = 300;

/**
 * Hosts de Mercado Pago aceptados para el link: mercadopago.com, .com.ar y .com.uy (y sus subdominios, como
 * link.mercadopago.com.ar) y los cortos mpago.la / mpago.li. Sin usuario, clave ni puerto, y hasta 300 caracteres
 * (revisión 10/11, H1: antes pasaba cualquier mercadopago.com.<dos letras> y links de 900 KB).
 */
export function linkDeMpValido(raw: string): string | null {
  const s = raw.trim();
  if (!s || s.length > MAX_LINK) return null;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password || url.port) return null;
  const host = url.hostname.toLowerCase();
  const ok = /(^|\.)mercadopago\.com(\.ar|\.uy)?$/.test(host) || /^mpago\.(la|li)$/.test(host);
  if (!ok) return null;
  url.protocol = "https:";
  const out = url.toString();
  return out.length <= MAX_LINK ? out : null;
}

/** Alias (6 a 20 letras, números, puntos o guiones), CBU/CVU (22 números) o, en Uruguay, la cuenta en texto. */
export function aliasValido(raw: string): string | null {
  const s = raw.trim().replace(/\s+/g, " ");
  if (s.length < 4 || s.length > 80) return null;
  if (/https?:\/\//i.test(s)) return null; // un link va en el otro campo
  const soloNumeros = s.replace(/[\s-]/g, "");
  if (/^\d+$/.test(soloNumeros) && soloNumeros.length === 22) return soloNumeros;
  return s;
}

export const REDES_USDT = ["TRC20", "BEP20", "ERC20", "POLYGON", "SOLANA"] as const;

/** Dirección USDT según la red: TRON (T + 33 base58), EVM (0x + 40 hex) o Solana (32 a 44 base58). */
export function usdtValido(raw: string, red: string): string | null {
  const s = raw.trim();
  const b58 = /^[1-9A-HJ-NP-Za-km-z]+$/;
  if (red === "TRC20") return /^T/.test(s) && s.length === 34 && b58.test(s) ? s : null;
  if (red === "BEP20" || red === "ERC20" || red === "POLYGON") return /^0x[0-9a-fA-F]{40}$/.test(s) ? s : null;
  if (red === "SOLANA") return s.length >= 32 && s.length <= 44 && b58.test(s) ? s : null;
  return null;
}

async function perfilDe(ctx: any, userId: Id<"users">) {
  return (await ctx.db
    .query("sitterProfiles")
    .withIndex("by_userId", (q: any) => q.eq("userId", userId))
    .first()) as Doc<"sitterProfiles"> | null;
}

async function avisar(
  ctx: any,
  booking: Doc<"bookings">,
  para: "owner" | "sitter",
  title: string,
  body: string,
  chat: string,
  senderId: Id<"users">
) {
  const userId = para === "owner" ? booking.ownerId : booking.sitterId;
  const link = para === "owner" ? "/owner/bookings" : "/sitter/bookings";
  await ctx.db.insert("notifications", {
    userId,
    title,
    body,
    type: "pago_directo",
    link,
    isRead: false,
    updatedAt: Date.now(),
  });
  await programarPush(ctx, { userId, title, body, link, grupo: `pago-${booking._id}` });
  await ensureBookingConversation(ctx, booking, chat, senderId);
}

const primerNombre = (u: any, def: string) => String(u?.name ?? def).trim().split(/\s+/)[0] || def;

// ── Cuidador: sus datos de cobro ────────────────────────────────────────────

export const misDatosCobro = query({
  args: {},
  handler: async (ctx) => {
    const user = await resolveUser(ctx);
    if (!user) return null;
    const p = await perfilDe(ctx, user._id);
    if (!p) return null;
    return {
      alias: p.cobroAlias ?? "",
      link: p.cobroLink ?? "",
      titular: p.cobroTitular ?? "",
      usdt: p.cobroUsdt ?? "",
      usdtRed: p.cobroUsdtRed ?? "TRC20",
      efectivo: p.cobroEfectivo !== false,
    };
  },
});

export const guardarDatosCobro = mutation({
  args: {
    alias: v.string(),
    link: v.string(),
    titular: v.string(),
    // Opcionales para que una app vieja que no los manda no borre nada
    usdt: v.optional(v.string()),
    usdtRed: v.optional(v.string()),
    efectivo: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) throw new ConvexError("Iniciá sesión para continuar");
    const p = await perfilDe(ctx, user._id);
    if (!p) throw new ConvexError("Primero completá tu perfil de cuidador");

    let alias: string | undefined;
    if (args.alias.trim()) {
      const a = aliasValido(args.alias);
      if (!a) throw new ConvexError("Revisá el alias, CBU o CVU (entre 4 y 80 caracteres, sin links).");
      alias = a;
    }
    let link: string | undefined;
    if (args.link.trim()) {
      const l = linkDeMpValido(args.link);
      if (!l) throw new ConvexError("El link tiene que ser de Mercado Pago (por ejemplo, link.mercadopago.com.ar/tunombre o mpago.la/...).");
      link = l;
    }
    const titular = args.titular.trim().replace(/\s+/g, " ").slice(0, 80) || undefined;
    let usdt = p.cobroUsdt;
    let usdtRed = p.cobroUsdtRed;
    if (args.usdt !== undefined) {
      if (!args.usdt.trim()) {
        usdt = undefined;
        usdtRed = undefined;
      } else {
        const red = (args.usdtRed ?? "TRC20").toUpperCase();
        if (!(REDES_USDT as readonly string[]).includes(red)) throw new ConvexError("Elegí la red de tu dirección USDT");
        const u = usdtValido(args.usdt, red);
        if (!u) throw new ConvexError("Revisá la dirección USDT: no coincide con la red elegida.");
        usdt = u;
        usdtRed = red;
      }
    }
    const efectivo = args.efectivo === undefined ? p.cobroEfectivo : args.efectivo;
    if (efectivo === false && !alias && !link && !usdt) {
      throw new ConvexError("Si no aceptás efectivo, cargá al menos un medio para que te paguen.");
    }

    await ctx.db.patch(p._id, {
      cobroAlias: alias,
      cobroLink: link,
      cobroTitular: titular,
      cobroUsdt: usdt,
      cobroUsdtRed: usdtRed,
      cobroEfectivo: efectivo === false ? false : undefined,
      updatedAt: Date.now(),
    });
    return {
      alias: alias ?? "",
      link: link ?? "",
      titular: titular ?? "",
      usdt: usdt ?? "",
      usdtRed: usdtRed ?? "TRC20",
      efectivo: efectivo !== false,
    };
  },
});

// ── Dueño: qué ve para pagar ────────────────────────────────────────────────

/**
 * Lo que el dueño necesita para pagar una reserva. Solo el dueño de esa reserva y solo cuando
 * el cuidador ya aceptó: antes de eso el alias del cuidador no sale del servidor.
 * - Reservas de antes del pago directo o con Mercado Pago integrado: nada (M2).
 * - Cancelada con un pago informado: el estado y el comprobante, sin datos de cobro, para coordinar la devolución (H2).
 * - Después de "Recibido": el estado, sin datos de cobro (L6).
 */
export const datosParaPagar = query({
  args: { bookingId: v.id("bookings") },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) return null;
    const b = await ctx.db.get(args.bookingId);
    if (!b || b.ownerId !== user._id) return null;
    const cancelada = b.status === "cancelled";
    if (cancelada ? !b.pagoEstado : !SE_PUEDE_PAGAR.has(b.status)) return null;
    if (!usaPagoDirecto(b)) return null;
    const sitter = await ctx.db.get(b.sitterId);
    const sinDatos = cancelada || b.pagoEstado === "recibido";
    const p = sinDatos ? null : await perfilDe(ctx, b.sitterId);
    return {
      alias: p?.cobroAlias ?? null,
      link: p?.cobroLink ?? null,
      titular: p?.cobroTitular ?? null,
      usdt: p?.cobroUsdt ?? null,
      usdtRed: p?.cobroUsdtRed ?? null,
      cuidador: primerNombre(sitter, "El cuidador"),
      monto: b.totalPrice,
      moneda: b.currency ?? "ARS",
      pagoEstado: b.pagoEstado ?? null,
      tieneComprobante: !!b.comprobanteId,
      cancelada,
      // Ítem 8 (23/11): eligió efectivo al reservar. La pantalla dice "se lo das el día del servicio" y deja transferir como opción
      efectivo: b.paymentMethod === "cash",
    };
  },
});

/** Para el admin (H2): reservas canceladas que tenían un pago informado, para seguir la devolución. */
export const canceladasConPago = internalQuery({
  args: {},
  handler: async (ctx) => {
    const canceladas = await ctx.db
      .query("bookings")
      .withIndex("by_status", (q) => q.eq("status", "cancelled"))
      .collect();
    return canceladas
      .filter((b) => !!b.pagoEstado)
      .map((b) => ({
        bookingId: b._id,
        ownerId: b.ownerId,
        sitterId: b.sitterId,
        pagoEstado: b.pagoEstado,
        monto: b.totalPrice,
        moneda: b.currency ?? "ARS",
        canceladaEn: b.cancelledAt ? new Date(b.cancelledAt).toISOString() : null,
        canceloElCuidador: b.cancelledBy === b.sitterId,
      }));
  },
});

/** Link para ver el comprobante: el dueño, el cuidador de esa reserva o un admin. */
export const verComprobante = query({
  args: { bookingId: v.id("bookings") },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) return null;
    const b = await ctx.db.get(args.bookingId);
    if (!b || !b.comprobanteId) return null;
    if (b.ownerId !== user._id && b.sitterId !== user._id && !isAdmin(user)) return null;
    const meta = await ctx.db.system.get(b.comprobanteId);
    const url = await ctx.storage.getUrl(b.comprobanteId);
    if (!url) return null;
    return { url, esPdf: meta?.contentType === "application/pdf", subidoAt: b.comprobanteSubidoAt ?? null };
  },
});

/** Lo usa otra reserva? (M1: un id de comprobante no se puede pegar en otra reserva). */
async function reservaConComprobante(ctx: any, storageId: Id<"_storage">) {
  return (await ctx.db
    .query("bookings")
    .withIndex("by_comprobanteId", (q: any) => q.eq("comprobanteId", storageId))
    .first()) as Doc<"bookings"> | null;
}

/**
 * Adjunta el comprobante. Un archivo de tipo o tamaño inválido se borra y vuelve { ok: false, error } en lugar de
 * tirar un error, porque un error deshace también el borrado (L3).
 */
export const subirComprobante = mutation({
  args: { bookingId: v.id("bookings"), storageId: v.id("_storage") },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) throw new ConvexError("Iniciá sesión para continuar");
    const b = await ctx.db.get(args.bookingId);
    if (!b) throw new ConvexError("Reserva no encontrada");
    if (b.ownerId !== user._id) throw new ConvexError("Solo quien hizo la reserva puede adjuntar el comprobante");
    if (!SE_PUEDE_PAGAR.has(b.status)) throw new ConvexError("Podés pagar cuando el cuidador acepte la reserva");
    if (b.pagoEstado === "recibido") throw new ConvexError("El cuidador ya confirmó que recibió el pago");
    if (!usaPagoDirecto(b)) throw new ConvexError("Esta reserva se arregló por fuera de la app");

    // El mismo comprobante otra vez (doble toque): nada cambia y no se avisa de nuevo (L1)
    if (b.comprobanteId === args.storageId) return { ok: true as const };

    const meta = await ctx.db.system.get(args.storageId);
    if (!meta) throw new ConvexError("No encontramos el archivo. Probá subirlo de nuevo.");
    // Antes de borrar nada: tiene que ser un archivo recién subido y que no use otra reserva (L3, M1)
    if (Date.now() - meta._creationTime > VENTANA_SUBIDA) throw new ConvexError("Subí el comprobante de nuevo");
    if (await reservaConComprobante(ctx, args.storageId)) {
      throw new ConvexError("Ese archivo ya está en otra reserva. Subí el comprobante de nuevo.");
    }
    const tipo = (meta.contentType ?? "").toLowerCase();
    if (!TIPOS_COMPROBANTE.includes(tipo)) {
      await ctx.storage.delete(args.storageId);
      return { ok: false as const, error: "El comprobante tiene que ser una foto (JPG, PNG, WEBP o HEIC), una captura o un PDF" };
    }
    if (meta.size > MAX_COMPROBANTE) {
      await ctx.storage.delete(args.storageId);
      return { ok: false as const, error: "El archivo es muy pesado (máximo 10 MB)" };
    }

    const anterior = b.comprobanteId;
    const now = Date.now();
    // Sin updatedAt: el cierre automático de 7 días lo mira y un comprobante no lo tiene que reiniciar (L5)
    await ctx.db.patch(b._id, {
      comprobanteId: args.storageId,
      comprobanteSubidoAt: now,
      pagoEstado: "enviado",
      pagoNoLlegoAt: undefined,
    });
    // El anterior se borra solo si ninguna otra reserva lo usa (M1)
    if (anterior && !(await reservaConComprobante(ctx, anterior))) {
      try { await ctx.storage.delete(anterior); } catch { /* ya no estaba */ }
    }

    const dueno = primerNombre(user, "El dueño");
    await avisar(
      ctx,
      b,
      "sitter",
      "Te mandaron un comprobante de pago",
      `${dueno} adjuntó el comprobante. Fijate si te llegó y confirmalo en Reservas.`,
      `${dueno} adjuntó el comprobante de pago. Podés verlo en Reservas.`,
      user._id
    );
    return { ok: true as const };
  },
});

// ── Cuidador: confirma si le llegó ──────────────────────────────────────────

export const confirmarPago = mutation({
  args: { bookingId: v.id("bookings"), recibido: v.boolean() },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) throw new ConvexError("Iniciá sesión para continuar");
    const b = await ctx.db.get(args.bookingId);
    if (!b) throw new ConvexError("Reserva no encontrada");
    if (b.sitterId !== user._id) throw new ConvexError("Solo el cuidador de la reserva puede confirmar el pago");
    if (!SE_PUEDE_PAGAR.has(b.status)) throw new ConvexError("Esta reserva todavía no está aceptada");
    if (!usaPagoDirecto(b)) throw new ConvexError("Esta reserva se arregló por fuera de la app");
    const now = Date.now();
    const cuidador = primerNombre(user, "El cuidador");

    if (args.recibido) {
      if (b.pagoEstado === "recibido") return { ok: true };
      await ctx.db.patch(b._id, { pagoEstado: "recibido", pagoRecibidoAt: now }); // sin updatedAt (L5)
      await avisar(
        ctx,
        b,
        "owner",
        "Pago confirmado",
        `${cuidador} confirmó que recibió tu pago.`,
        `${cuidador} confirmó que recibió el pago ✓`,
        user._id
      );
      return { ok: true };
    }

    if (b.pagoEstado !== "enviado") throw new ConvexError("Todavía no hay un comprobante para revisar");
    await ctx.db.patch(b._id, { pagoEstado: "no_llego", pagoNoLlegoAt: now }); // sin updatedAt (L5)
    await avisar(
      ctx,
      b,
      "owner",
      "El pago todavía no le llegó",
      `${cuidador} dice que el pago no le llegó. Revisá el comprobante o escribile por el chat.`,
      `${cuidador} dice que el pago todavía no le llegó. Pueden revisarlo por acá.`,
      user._id
    );
    return { ok: true };
  },
});
