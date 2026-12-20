// Vacaciones del cuidador con fechas (versión 23/11, ítem 15: CUIDADOR-17 y PANTALLAS-13).
//
// Antes: un toque en el interruptor "Vacaciones" del panel cancelaba en el acto TODAS las solicitudes y reservas de hoy
// en adelante (también las ya pagadas), lo ocultaba de Explorar y no se apagaba nunca (las fechas se guardaban y nadie
// las leía). Ahora:
// - Primero se eligen las fechas y se ve qué pasa con las reservas de esas fechas (previa); recién después se confirma.
// - Las vacaciones nunca cancelan una reserva confirmada (y menos una pagada): quedan en pie y la pantalla avisa que,
//   si no puede, la cancele desde Reservas y le avise al dueño por el chat.
// - Las solicitudes sin responder de esas fechas se cancelan (con aviso al dueño), y mientras haya vacaciones
//   programadas nadie puede pedir una reserva para esos días (bookings.createBooking usa chocaConVacaciones).
// - Un cron diario las prende el día que empiezan y las apaga el día después de la última fecha.

import { internalMutation, mutation, query } from "./_generated/server";
import { v, ConvexError } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { getUserRoles, resolveUser } from "./_helpers/auth";
import { noticeCancellation } from "./_helpers/bookingNotices";
import { todayLocal } from "./_helpers/bookingRules";
import { programarPush } from "./_helpers/push";
import { refrescarExplorar } from "./explorar";

/** Tope de largo de unas vacaciones (para que un error de tipeo no oculte a nadie por años). */
export const MAX_DIAS_VACACIONES = 120;
const SOLICITUD = ["pending"];
const CONFIRMADA = ["accepted", "in_progress"];
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** "2026-12-20" → "20/12" */
export const ddmm = (f: string) => `${f.slice(8, 10)}/${f.slice(5, 7)}`;

function diaSiguiente(f: string) {
  const d = new Date(f + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
function diasEntre(a: string, b: string) {
  return Math.round((new Date(b + "T12:00:00Z").getTime() - new Date(a + "T12:00:00Z").getTime()) / 86400000);
}

/** Días que ocupa una reserva: [inicio, fin] (las de un día: inicio = fin). */
function diasDe(b: any): [string, string] | null {
  const ini = b.startDate ?? b.date;
  if (!ini) return null;
  return [ini, b.endDate ?? ini];
}

/** ¿La reserva cae (aunque sea un día) dentro de [desde, hasta]? hasta = null: sin fecha de vuelta. */
export function seSuperpone(b: any, desde: string, hasta: string | null) {
  const d = diasDe(b);
  if (!d) return false;
  return d[1] >= desde && (hasta === null || d[0] <= hasta);
}

/**
 * Si el cuidador tiene vacaciones (prendidas o programadas) que tocan esos días, el texto para el dueño; si no, null.
 * Prendidas sin fechas (apps viejas): todo pedido choca.
 */
export function chocaConVacaciones(perfil: any, inicio: string, fin?: string | null): string | null {
  if (!perfil) return null;
  const desde: string | undefined = perfil.vacationStart;
  const hasta: string | undefined = perfil.vacationEnd;
  const finReserva = fin ?? inicio;
  if (desde && hasta && FECHA.test(desde) && FECHA.test(hasta)) {
    if (finReserva >= desde && inicio <= hasta) {
      return `El cuidador está de vacaciones del ${ddmm(desde)} al ${ddmm(hasta)}. Elegí otra fecha u otro cuidador.`;
    }
    return null;
  }
  if (perfil.isOnVacation) return "El cuidador está de vacaciones y por ahora no toma reservas. Elegí otro cuidador.";
  return null;
}

async function perfilDe(ctx: any, userId: Id<"users">) {
  return (await ctx.db
    .query("sitterProfiles")
    .withIndex("by_userId", (q: any) => q.eq("userId", userId))
    .first()) as Doc<"sitterProfiles"> | null;
}

async function cuidadorConSesion(ctx: any) {
  const user = await resolveUser(ctx);
  if (!user) throw new ConvexError("Iniciá sesión para continuar");
  if (!getUserRoles(user).includes("sitter")) throw new ConvexError("Solo los cuidadores tienen modo vacaciones");
  const perfil = await perfilDe(ctx, user._id);
  if (!perfil) throw new ConvexError("Completá tu perfil de cuidador primero");
  return { user, perfil };
}

/** Reservas activas del cuidador que caen en esas fechas, separadas en solicitudes y confirmadas. */
async function reservasEnRango(ctx: any, sitterId: Id<"users">, desde: string, hasta: string | null) {
  const hoy = todayLocal();
  const todas = await ctx.db
    .query("bookings")
    .withIndex("by_sitterId", (q: any) => q.eq("sitterId", sitterId))
    .collect();
  const enRango = todas.filter((b: any) => {
    const d = diasDe(b);
    return d && d[1] >= hoy && seSuperpone(b, desde, hasta);
  });
  return {
    solicitudes: enRango.filter((b: any) => SOLICITUD.includes(b.status)),
    confirmadas: enRango.filter((b: any) => CONFIRMADA.includes(b.status)),
  };
}

/** Lo que la pantalla muestra de cada reserva (sin datos de contacto del dueño). */
async function resumen(ctx: any, b: any) {
  const dueno = await ctx.db.get(b.ownerId);
  const servicio = b.serviceId ? await ctx.db.get(b.serviceId) : null;
  const d = diasDe(b)!;
  return {
    _id: b._id as Id<"bookings">,
    dueno: String(dueno?.name ?? "Un dueño").split(" ")[0],
    servicio: servicio?.name ?? "Servicio",
    desde: d[0],
    hasta: d[1],
    // Pago directo informado ("enviado") o confirmado ("recibido"), o efectivo/pago marcado como hecho
    pagada: b.pagoEstado === "enviado" || b.pagoEstado === "recibido" || b.paymentStatus === "completed" || !!b.cashConfirmedAt,
  };
}

function validarFechas(desde: string, hasta: string) {
  if (!FECHA.test(desde) || !FECHA.test(hasta)) throw new ConvexError("Elegí las dos fechas");
  if (hasta < desde) throw new ConvexError("La fecha de vuelta tiene que ser después de la de salida");
  const hoy = todayLocal();
  if (hasta < hoy) throw new ConvexError("Esas fechas ya pasaron");
  const inicio = desde < hoy ? hoy : desde;
  if (diasEntre(inicio, hasta) + 1 > MAX_DIAS_VACACIONES) {
    throw new ConvexError(`Las vacaciones pueden durar hasta ${MAX_DIAS_VACACIONES} días. Si vas a estar más tiempo, apagá tu disponibilidad.`);
  }
  return { desde: inicio, hasta, hoy };
}

/** Antes de confirmar: qué reservas caen en esas fechas (para avisar). Solo lee. */
export const previa = query({
  args: { desde: v.string(), hasta: v.string() },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user || !getUserRoles(user).includes("sitter")) return null;
    if (!FECHA.test(args.desde) || !FECHA.test(args.hasta) || args.hasta < args.desde) return null;
    const hoy = todayLocal();
    const desde = args.desde < hoy ? hoy : args.desde;
    const { solicitudes, confirmadas } = await reservasEnRango(ctx, user._id, desde, args.hasta);
    return {
      desde,
      hasta: args.hasta,
      empiezaHoy: desde <= hoy,
      vuelve: diaSiguiente(args.hasta),
      solicitudes: await Promise.all(solicitudes.map((b: any) => resumen(ctx, b))),
      confirmadas: await Promise.all(confirmadas.map((b: any) => resumen(ctx, b))),
    };
  },
});

/**
 * Confirma las vacaciones. Si empiezan hoy, deja de aparecer en Explorar ya; si no, el cron las prende ese día.
 * Cancela solo las solicitudes sin responder de esas fechas. Las confirmadas (pagadas o no) quedan como están.
 */
export const programar = mutation({
  args: { desde: v.string(), hasta: v.string() },
  handler: async (ctx, args) => {
    const { user, perfil } = await cuidadorConSesion(ctx);
    const { desde, hasta, hoy } = validarFechas(args.desde, args.hasta);
    const empiezaHoy = desde <= hoy;
    await ctx.db.patch(perfil._id, {
      vacationStart: desde,
      vacationEnd: hasta,
      isOnVacation: empiezaHoy,
      updatedAt: Date.now(),
    });
    await refrescarExplorar(ctx, user._id);
    const canceladas = await cancelarSolicitudes(ctx, user, desde, hasta);
    const { confirmadas } = await reservasEnRango(ctx, user._id, desde, hasta);
    return {
      empiezaHoy,
      solicitudesCanceladas: canceladas,
      confirmadas: await Promise.all(confirmadas.map((b: any) => resumen(ctx, b))),
    };
  },
});

/** Vuelve antes, o cancela unas vacaciones programadas: aparece de nuevo en Explorar. */
export const terminar = mutation({
  args: {},
  handler: async (ctx) => {
    const { user, perfil } = await cuidadorConSesion(ctx);
    await ctx.db.patch(perfil._id, {
      isOnVacation: false,
      isAvailable: true,
      vacationStart: undefined,
      vacationEnd: undefined,
      updatedAt: Date.now(),
    });
    await refrescarExplorar(ctx, user._id);
    return null;
  },
});

/** Cancela las solicitudes sin responder que caen en las vacaciones, con aviso al dueño. Devuelve cuántas. */
export async function cancelarSolicitudes(ctx: any, user: any, desde: string, hasta: string | null) {
  const { solicitudes } = await reservasEnRango(ctx, user._id, desde, hasta);
  const ahora = Date.now();
  const nombre = String(user.name ?? "El cuidador").split(" ")[0];
  const texto = hasta
    ? `${nombre} se toma vacaciones del ${ddmm(desde)} al ${ddmm(hasta)} y no va a poder tomar tu solicitud. Podés buscar otro cuidador para esas fechas.`
    : `${nombre} activó el modo vacaciones y no va a poder tomar tu solicitud. Podés buscar otro cuidador para esas fechas.`;
  for (const b of solicitudes) {
    await ctx.db.patch(b._id, {
      status: "cancelled",
      cancelledAt: ahora,
      cancelledBy: user._id,
      cancellationReason: "El cuidador está de vacaciones",
      updatedAt: ahora,
    } as any);
    await noticeCancellation(ctx, b, user._id, texto);
  }
  return solicitudes.length;
}

/** Aviso en la campanita del cuidador (y push). */
async function avisarCuidador(ctx: any, userId: Id<"users">, title: string, body: string, link = "/sitter/dashboard") {
  await ctx.db.insert("notifications", { userId, title, body, type: "vacaciones", link, isRead: false, updatedAt: Date.now() } as any);
  await programarPush(ctx, { userId, title, body, link, grupo: `vacaciones-${userId}` });
}

/**
 * Cron diario (00:20 de Buenos Aires): prende las vacaciones que empiezan hoy y apaga las que terminaron ayer.
 * Lee solo los perfiles con fecha de vuelta (índice by_vacationEnd), no todos los cuidadores.
 */
export const aplicarFechas = internalMutation({
  args: {},
  handler: async (ctx) => {
    const hoy = todayLocal();
    const conFechas = await ctx.db
      .query("sitterProfiles")
      .withIndex("by_vacationEnd", (q: any) => q.gte("vacationEnd", "0000-00-00"))
      .take(2000);
    let prendidas = 0;
    let apagadas = 0;
    for (const p of conFechas) {
      const desde = p.vacationStart;
      const hasta = p.vacationEnd;
      if (!hasta || !FECHA.test(hasta)) continue;
      if (hasta < hoy) {
        // Terminaron: vuelve a aparecer (como el #58: disponible otra vez) y se borran las fechas
        await ctx.db.patch(p._id, { isOnVacation: false, isAvailable: true, vacationStart: undefined, vacationEnd: undefined, updatedAt: Date.now() });
        await refrescarExplorar(ctx, p.userId);
        if (p.isOnVacation) {
          await avisarCuidador(ctx, p.userId, "Terminaron tus vacaciones", "Ya aparecés de nuevo en Explorar y te pueden volver a reservar.");
        }
        apagadas++;
      } else if (desde && FECHA.test(desde) && desde <= hoy && !p.isOnVacation) {
        await ctx.db.patch(p._id, { isOnVacation: true, updatedAt: Date.now() });
        await refrescarExplorar(ctx, p.userId);
        const user = await ctx.db.get(p.userId);
        if (user) await cancelarSolicitudes(ctx, user, hoy, hasta);
        await avisarCuidador(ctx, p.userId, "Empezaron tus vacaciones", `Hasta el ${ddmm(hasta)} no aparecés en Explorar. El ${ddmm(diaSiguiente(hasta))} volvés a aparecer sin hacer nada.`);
        prendidas++;
      }
    }
    return { revisados: conFechas.length, prendidas, apagadas };
  },
});
