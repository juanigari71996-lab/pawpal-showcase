/**
 * Avisos para el dueño (versión del 23/11, área Dueño: ítems 3 y 4; DUENO-3, DUENO-4 y DUENO-15).
 *
 * - Cuando el cuidador acepta o rechaza, el dueño ve el aviso en la campanita (antes solo salía push, que en la web no
 *   hay, y mail). El push lo sigue programando bookings.ts como hasta ahora.
 * - Los avisos de reservas del dueño se dan por vistos al abrir Mis reservas (así el punto de la pestaña se apaga).
 * - Si el dueño escribió antes de reservar, la charla no quedaba ligada a la reserva y el chat no la mostraba.
 */
import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { Doc } from "../_generated/dataModel";

type Ctx = QueryCtx | MutationCtx;

/** Tipos de aviso de la campanita que hablan de una reserva del dueño. */
export const TIPOS_AVISO_RESERVA_DUENO = [
  "booking_accepted",
  "booking_declined",
  "booking_cancelled",
  "booking_expired",
  "service_completed",
  "needs_confirmation",
];

/** Un aviso de reserva dirigido al dueño (no los del lado cuidador de una cuenta con los dos modos). */
export function esAvisoDeReservaDueno(n: { type: string; link?: string }) {
  if (!TIPOS_AVISO_RESERVA_DUENO.includes(n.type)) return false;
  return n.type === "booking_declined" || (n.link ?? "").startsWith("/owner/bookings");
}

const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

/** "2026-11-19" → "jue 19/11" */
export function fechaCorta(dia?: string) {
  if (!dia || !/^\d{4}-\d{2}-\d{2}$/.test(dia)) return "";
  const [y, m, d] = dia.split("-").map(Number);
  return `${DIAS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
}

const CHIPS_EXPLORAR = ["paseo", "guarderia", "visita", "entrenamiento"];
const VIEJOS: Record<string, string> = {
  walking: "paseo", visit: "visita", home_visit: "visita", home_care: "guarderia", daycare: "guarderia",
  overnight: "guarderia", boarding: "guarderia", training: "entrenamiento",
};

/** El cuidador aceptó o rechazó la solicitud: aviso en la campanita del dueño. */
export async function avisarRespuestaAlDueno(
  ctx: MutationCtx,
  booking: Doc<"bookings">,
  sitter: { name?: string } | null,
  status: "accepted" | "declined"
) {
  const nombre = (sitter?.name ?? "").trim().split(/\s+/)[0] || "El cuidador";
  const service: any = booking.serviceId ? await ctx.db.get(booking.serviceId as any) : null;
  const servicio = service?.name ? String(service.name).toLowerCase() : "reserva";
  const cuando = fechaCorta(booking.startDate ?? (booking as any).date);
  const de = cuando ? ` del ${cuando}` : "";
  const now = Date.now();
  if (status === "accepted") {
    await ctx.db.insert("notifications", {
      userId: booking.ownerId,
      title: `¡${nombre} aceptó tu reserva!`,
      body: `Confirmó tu ${servicio}${de}. Mirá los detalles en Mis reservas y coordinen por el chat.`,
      type: "booking_accepted",
      link: "/owner/bookings",
      isRead: false,
      updatedAt: now,
    });
    return;
  }
  const code = service?.type ? VIEJOS[String(service.type)] ?? String(service.type) : "";
  await ctx.db.insert("notifications", {
    userId: booking.ownerId,
    title: `${nombre} no puede esa fecha`,
    body: `Tu solicitud de ${servicio}${de} no fue aceptada. Mirá otros cuidadores cerca tuyo.`,
    type: "booking_declined",
    link: CHIPS_EXPLORAR.includes(code) ? `/explorar?servicio=${code}` : "/explorar",
    isRead: false,
    updatedAt: now,
  });
}

/**
 * La reserva que muestra el chat. Si la charla no la tiene ligada (el dueño escribió antes de reservar, en charlas de
 * antes de este arreglo), la última reserva entre los dos.
 */
export async function reservaDeLaCharla(ctx: Ctx, conv: Doc<"conversations">): Promise<Doc<"bookings"> | null> {
  if (conv.bookingId) return await ctx.db.get(conv.bookingId);
  // Charla de una tienda ("Lo quiero" en convex/tienda.ts): no es con un cuidador
  if (conv.tiendaId) return null;
  const entre = async (ownerId: any, sitterId: any) =>
    await ctx.db
      .query("bookings")
      .withIndex("by_ownerId", (q) => q.eq("ownerId", ownerId))
      .order("desc")
      .filter((q) => q.eq(q.field("sitterId"), sitterId))
      .first();
  const a = await entre(conv.participant1Id, conv.participant2Id);
  const b = await entre(conv.participant2Id, conv.participant1Id);
  if (!a) return b;
  if (!b) return a;
  return a._creationTime >= b._creationTime ? a : b;
}
