/**
 * Lo que necesita la app del dueño (versión del 23/11, área Dueño).
 *
 * - avisos: número de mensajes sin leer (pestaña Mensajes) y si hay algo para hacer o ver en Mis reservas (punto en la
 *   pestaña Reservas). DUENO-3.
 * - avisosReservasVistos: al abrir Mis reservas, los avisos de reservas de la campanita quedan leídos. DUENO-4.
 * - otrosCuidadores: 3 cuidadores más al final del perfil de un cuidador (misma ciudad, misma mascota, cerca). WOOF-11.
 *   Lee del índice de Explorar (tabla `explorar`), no de todos los perfiles.
 */
import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { publicUser, resolveUser } from "./_helpers/auth";
import { usaPagoDirecto } from "./_helpers/pagoReglas";
import { esAvisoDeReservaDueno } from "./_helpers/avisosDueno";
import { buscarConIndice } from "./explorar";
import { currencyForCity } from "./_helpers/bookingRules";

const DIA = 24 * 60 * 60 * 1000;
/** Una reserva hecha pide la reseña (con el punto) durante estos días. */
const DIAS_PARA_RESENAR = 14;
const HECHAS = ["completed", "payout_pending", "paid_out"];

/** Algo que el dueño tiene que hacer con esta reserva: pagar, confirmar el servicio o dejar la reseña. */
async function pendienteDeAccion(ctx: any, b: Doc<"bookings">): Promise<boolean> {
  const x = b as any;
  // Aceptada y con pago directo por transferencia o link, sin pago informado todavía (el efectivo se paga el día)
  if (b.status === "accepted" && usaPagoDirecto(x) && !x.pagoEstado && x.paymentMethod !== "cash") return true;
  // Pasó el servicio y espera la confirmación del dueño
  if ((b.status === "completed" || (b.status as string) === "needs_confirmation") && !x.ownerConfirmedAt && !x.disputedAt) return true;
  // Hecha hace poco y sin reseña
  const hecha = HECHAS.includes(b.status) && (b.status !== "completed" || !!x.ownerConfirmedAt);
  const cuando = x.completedAt ?? x.ownerConfirmedAt ?? b.updatedAt ?? b._creationTime;
  if (hecha && Date.now() - cuando < DIAS_PARA_RESENAR * DIA) {
    const review = await ctx.db.query("reviews").withIndex("by_bookingId", (q: any) => q.eq("bookingId", b._id)).first();
    if (!review) return true;
  }
  return false;
}

export const avisos = query({
  args: {},
  handler: async (ctx) => {
    const user = await resolveUser(ctx);
    if (!user) return null;
    const c1 = await ctx.db.query("conversations").withIndex("by_participant1", (q) => q.eq("participant1Id", user._id)).collect();
    const c2 = await ctx.db.query("conversations").withIndex("by_participant2", (q) => q.eq("participant2Id", user._id)).collect();
    const mensajes = c1.reduce((n, c) => n + (c.unreadCount1 ?? 0), 0) + c2.reduce((n, c) => n + (c.unreadCount2 ?? 0), 0);

    const sinLeer = await ctx.db
      .query("notifications")
      .withIndex("by_userId_and_isRead", (q) => q.eq("userId", user._id).eq("isRead", false))
      .take(100);
    let reservas = sinLeer.some(esAvisoDeReservaDueno);
    if (!reservas) {
      const mias = await ctx.db.query("bookings").withIndex("by_ownerId", (q) => q.eq("ownerId", user._id)).order("desc").take(30);
      for (const b of mias) {
        if (await pendienteDeAccion(ctx, b)) { reservas = true; break; }
      }
    }
    return { mensajes, reservas };
  },
});

export const avisosReservasVistos = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await resolveUser(ctx);
    if (!user) return 0;
    const sinLeer = await ctx.db
      .query("notifications")
      .withIndex("by_userId_and_isRead", (q) => q.eq("userId", user._id).eq("isRead", false))
      .take(100);
    const now = Date.now();
    let n = 0;
    for (const aviso of sinLeer) {
      if (!esAvisoDeReservaDueno(aviso)) continue;
      await ctx.db.patch(aviso._id, { isRead: true, updatedAt: now });
      n++;
    }
    return n;
  },
});

const precio = (s: any) => Number(s?.basePrice ?? s?.price ?? 0);

export const otrosCuidadores = query({
  args: { sitterId: v.id("users") },
  handler: async (ctx, { sitterId }) => {
    const sitter = await ctx.db.get(sitterId);
    if (!sitter?.city) return [];
    const profile = await ctx.db.query("sitterProfiles").withIndex("by_userId", (q) => q.eq("userId", sitterId)).first();
    if (!profile) return [];
    // La misma mascota que acepta este cuidador (perros primero: son la mayoría)
    const petType = profile?.acceptsDogs ? "dog" : profile?.acceptsCats ? "cat" : undefined;
    const pub = publicUser(sitter) as any;
    const cerca = typeof pub.latitude === "number" && typeof pub.longitude === "number";
    const r = await buscarConIndice(ctx, {
      city: sitter.city,
      ...(petType ? { petType } : {}),
      ...(cerca ? { userLat: pub.latitude, userLng: pub.longitude, maxDistanceKm: 50 } : {}),
      limit: 4,
    });
    if (!r) return [];
    return r.sitters
      .filter((s: any) => s.user?._id !== sitterId)
      .slice(0, 3)
      .map((s: any) => {
        const servicios = (s.services ?? []).filter((x: any) => precio(x) > 0);
        const desde = servicios.reduce((best: any, x: any) => (!best || precio(x) < precio(best) ? x : best), null);
        return {
          _id: s.user._id,
          name: s.user.name as string,
          avatarUrl: s.user.avatarUrl as string | undefined,
          rating: Number(s.profile?.rating ?? 0),
          reviewCount: Number(s.profile?.reviewCount ?? 0),
          verificado: !!s.profile?.isVerified,
          desde: desde ? { precio: precio(desde), servicio: String(desde.name ?? ""), moneda: currencyForCity(s.user.city) } : null,
        };
      });
  },
});
