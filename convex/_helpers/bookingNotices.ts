import { MutationCtx } from "../_generated/server";
import { Doc, Id } from "../_generated/dataModel";
import { programarPush } from "./push";
import { AVISO_DEVOLUCION } from "./pagoReglas";

/**
 * Deja abierto el chat entre el dueño y el cuidador de una reserva, con un mensaje del sistema.
 * Antes el chat solo existía si el dueño tocaba "Mensaje" en el perfil, y el cuidador no tenía
 * cómo escribirle al dueño que le reservó (los botones de Mensajes llevaban a una bandeja vacía).
 */
export async function ensureBookingConversation(
  ctx: MutationCtx,
  booking: Doc<"bookings">,
  text: string,
  senderId: Id<"users"> = booking.ownerId
) {
  const now = Date.now();
  const [p1, p2] = booking.ownerId < booking.sitterId
    ? [booking.ownerId, booking.sitterId]
    : [booking.sitterId, booking.ownerId];
  let conv = await ctx.db
    .query("conversations")
    .withIndex("by_participants", (q) => q.eq("participant1Id", p1).eq("participant2Id", p2))
    .first();
  if (!conv) {
    const id = await ctx.db.insert("conversations", {
      participant1Id: p1,
      participant2Id: p2,
      bookingId: booking._id,
      initiatedBy: booking.ownerId,
      unreadCount1: 0,
      unreadCount2: 0,
      isArchived1: false,
      isArchived2: false,
      updatedAt: now,
    });
    conv = await ctx.db.get(id);
  }
  if (!conv) return;
  // DUENO-15: si la charla ya existía (el dueño escribió antes de reservar), queda ligada a la reserva más nueva,
  // así el chat muestra la franja de la reserva
  let reserva = {};
  if (conv.bookingId !== booking._id) {
    const actual = conv.bookingId ? await ctx.db.get(conv.bookingId) : null;
    if (!actual || actual._creationTime <= booking._creationTime) reserva = { bookingId: booking._id };
  }
  const messageId = await ctx.db.insert("messages", {
    conversationId: conv._id,
    senderId,
    content: text,
    messageType: "system",
    isRead: false,
    isDeleted: false,
    updatedAt: now,
  } as any);
  await ctx.db.patch(conv._id, {
    lastMessageId: messageId,
    lastMessageText: text,
    lastMessageAt: now,
    // Si alguno lo había archivado, vuelve a aparecer: hay una reserva nueva
    isArchived1: false,
    isArchived2: false,
    ...reserva,
    updatedAt: now,
  } as any);
}

/**
 * Suma un servicio hecho al perfil del cuidador. Se llama una sola vez por reserva: cuando el
 * cuidador la marca como completada, o (si nunca la marcó) cuando el dueño confirma o se cierra
 * sola después de la fecha (hallazgo #45: esas reservas no contaban).
 */
export async function countCompletedBooking(ctx: MutationCtx, sitterId: Id<"users">) {
  const profile = await ctx.db
    .query("sitterProfiles")
    .withIndex("by_userId", (q) => q.eq("userId", sitterId))
    .first();
  if (profile) {
    await ctx.db.patch(profile._id, {
      completedBookings: (profile.completedBookings ?? 0) + 1,
      updatedAt: Date.now(),
    });
  }
}

/**
 * Pasó la fecha y el cuidador nunca marcó el servicio como hecho: se le pregunta al dueño
 * (hallazgo #46: la reserva quedaba "por confirmar" sin que nadie se enterara).
 */
export async function noticeNeedsConfirmation(ctx: MutationCtx, booking: Doc<"bookings">) {
  const now = Date.now();
  await ctx.db.insert("notifications", {
    userId: booking.ownerId,
    title: "¿Se hizo el servicio?",
    body: "Ya pasó la fecha de tu reserva. Entrá a Mis reservas para confirmar que se hizo o avisar si hubo un problema. Si no respondés en 7 días, se da por hecho.",
    type: "needs_confirmation",
    link: "/owner/bookings",
    isRead: false,
    updatedAt: now,
  } as any);
  await programarPush(ctx, {
    userId: booking.ownerId,
    title: "¿Se hizo el servicio?",
    body: "Ya pasó la fecha de tu reserva. Confirmá que se hizo o avisá si hubo un problema.",
    link: "/owner/bookings",
    grupo: `reserva-${booking._id}`,
  });
  await ensureBookingConversation(
    ctx,
    booking,
    "Ya pasó la fecha de la reserva. El dueño tiene que confirmar que se hizo el servicio.",
    booking.sitterId
  );
}

/** El dueño disputó el servicio: el cuidador lo lee también en el chat (hallazgo #51). */
export async function noticeDispute(ctx: MutationCtx, booking: Doc<"bookings">) {
  await ensureBookingConversation(
    ctx,
    booking,
    "El dueño abrió una disputa sobre este servicio. El equipo de PawPal va a revisar el caso.",
    booking.ownerId
  );
}

/**
 * Le avisa al otro lado que una reserva se canceló: aviso en la app y mensaje en el chat.
 * La usan el botón Cancelar de Mis reservas (cancelBooking) y el modo vacaciones.
 */
export async function noticeCancellation(
  ctx: MutationCtx,
  booking: Doc<"bookings">,
  cancelledBy: Id<"users">,
  body?: string
) {
  const now = Date.now();
  const sitterCancelled = booking.sitterId === cancelledBy;
  // Pago directo (revisión 10/11, H2): si ya había un pago informado, que coordinen la devolución
  const devolucion = booking.pagoEstado ? ` ${AVISO_DEVOLUCION}` : "";
  await ctx.db.insert("notifications", {
    userId: sitterCancelled ? booking.ownerId : booking.sitterId,
    title: "Reserva cancelada",
    body:
      (body ??
        (sitterCancelled
          ? "El cuidador canceló tu reserva. Podés buscar otro cuidador para esas fechas."
          : "El dueño canceló la reserva.")) + devolucion,
    type: "booking_cancelled",
    link: sitterCancelled ? "/owner/bookings" : "/sitter/bookings",
    isRead: false,
    updatedAt: now,
  } as any);
  await programarPush(ctx, {
    userId: sitterCancelled ? booking.ownerId : booking.sitterId,
    title: "Reserva cancelada",
    body: (sitterCancelled ? "El cuidador canceló tu reserva." : "El dueño canceló la reserva.") + devolucion,
    link: sitterCancelled ? "/owner/bookings" : "/sitter/bookings",
    grupo: `reserva-${booking._id}`,
  });

  const text = (sitterCancelled ? "El cuidador canceló la reserva." : "El dueño canceló la reserva.") + devolucion;
  const [p1, p2] = booking.ownerId < booking.sitterId
    ? [booking.ownerId, booking.sitterId]
    : [booking.sitterId, booking.ownerId];
  const conv = await ctx.db
    .query("conversations")
    .withIndex("by_participants", (q) => q.eq("participant1Id", p1).eq("participant2Id", p2))
    .first();
  if (conv) {
    await ctx.db.insert("messages", {
      conversationId: conv._id,
      senderId: cancelledBy,
      content: text,
      messageType: "system",
      isRead: false,
      isDeleted: false,
      updatedAt: now,
    } as any);
    await ctx.db.patch(conv._id, { lastMessageText: text, lastMessageAt: now, updatedAt: now } as any);
  }
}
