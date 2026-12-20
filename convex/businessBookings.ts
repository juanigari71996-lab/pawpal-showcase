import { query, mutation, internalAction } from "./_generated/server";
import { v, ConvexError } from "convex/values";
import { resolveUser } from "./_helpers/auth";
import { internal } from "./_generated/api";
import { callResendCritico, EMAIL_FROM } from "./_helpers/email";

// ── Queries ────────────────────────────────────────────────────

/** Get bookings for a business (business owner view) */
export const getByBusinessId = query({
  args: { businessId: v.id("businesses") },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) return [];

    const business = await ctx.db.get(args.businessId);
    if (!business || business.userId !== user._id) return [];

    const bookings = await ctx.db
      .query("businessBookings")
      .withIndex("by_businessId", (q) => q.eq("businessId", args.businessId))
      .order("desc")
      .collect();

    // Enrich with owner info
    const enriched = await Promise.all(
      bookings.map(async (b) => {
        const owner = await ctx.db.get(b.ownerId);
        return {
          ...b,
          ownerName: owner?.name ?? "Usuario",
          ownerEmail: owner?.email,
          ownerAvatar: owner?.avatarUrl,
        };
      })
    );

    return enriched;
  },
});

/** Get business bookings for an owner (owner's unified bookings view) */
export const getByOwnerId = query({
  args: {},
  handler: async (ctx) => {
    const user = await resolveUser(ctx);
    if (!user) return [];

    const bookings = await ctx.db
      .query("businessBookings")
      .withIndex("by_ownerId", (q) => q.eq("ownerId", user._id))
      .order("desc")
      .collect();

    // Enrich with business info
    const enriched = await Promise.all(
      bookings.map(async (b) => {
        const business = await ctx.db.get(b.businessId);
        return {
          ...b,
          businessName: business?.businessName ?? "Negocio",
          businessType: business?.businessType,
          businessPhone: business?.phone,
        };
      })
    );

    return enriched;
  },
});

// ── Mutations ──────────────────────────────────────────────────

// Negocios en Explorar (18/11): los negocios ahora salen junto a los cuidadores, así que la reserva se cuida del lado del
// servidor. Antes el nombre y el precio del servicio venían del celu tal cual, y la nota, la mascota y los nombres iban
// sin escapar a un mail "crítico" (sin cupo): cualquiera con cuenta podía meter HTML en un mail de PawPal o gastar los 100
// mails del día con solicitudes. Ahora: el servicio tiene que existir en el negocio (precio del servidor), topes por día
// y por negocio, largos máximos y todo escapado.
export const TOPE_SOLICITUDES_DIA = 8;
export const TOPE_PENDIENTES_POR_NEGOCIO = 3;
export const MAX_NOTA = 500;
export const MAX_MASCOTA = 60;
const DIA_MS = 24 * 60 * 60 * 1000;

/** Text typed by people, before it goes into a mail's HTML. */
export function esc(s: unknown): string {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const DIAS_ES: Record<string, string> = {
  monday: "lunes", tuesday: "martes", wednesday: "miércoles", thursday: "jueves", friday: "viernes", saturday: "sábados", sunday: "domingos",
};

/** Create a new business booking (owner action) */
export const create = mutation({
  args: {
    businessId: v.id("businesses"),
    serviceName: v.string(),
    servicePrice: v.number(),
    date: v.string(),
    time: v.string(),
    petName: v.optional(v.string()),
    petType: v.optional(v.string()),
    ownerNote: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) throw new ConvexError("Entrá a tu cuenta para reservar");

    const business = await ctx.db.get(args.businessId);
    if (!business) throw new ConvexError("Negocio no encontrado");
    if (!business.isVerified) throw new ConvexError("Este negocio todavía no toma reservas");
    if (business.userId === user._id) throw new ConvexError("No podés reservar en tu propio negocio");
    // El servicio y su precio salen del negocio, no de lo que manda el celu
    const servicio = business.services.find((s) => s.name === args.serviceName);
    if (!servicio) throw new ConvexError("Ese servicio ya no está. Recargá la página y elegilo de nuevo.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(args.date) || !/^\d{2}:\d{2}$/.test(args.time)) {
      throw new ConvexError("Elegí la fecha y la hora");
    }
    const petName = args.petName?.trim().slice(0, MAX_MASCOTA) || undefined;
    const petType = args.petType?.trim().slice(0, 40) || undefined;
    const ownerNote = args.ownerNote?.trim() || undefined;
    if (ownerNote && ownerNote.length > MAX_NOTA) throw new ConvexError(`La nota puede tener hasta ${MAX_NOTA} letras`);

    // Validate against operating hours
    const dayOfWeek = new Date(args.date + "T12:00:00").toLocaleDateString("en-US", { weekday: "long" }).toLowerCase();
    if (business.operatingHours) {
      const daySchedule = (business.operatingHours as any)[dayOfWeek];
      if (!daySchedule || daySchedule.closed) {
        throw new ConvexError(`El negocio no atiende los ${DIAS_ES[dayOfWeek] ?? dayOfWeek}`);
      }
      if (args.time < daySchedule.open || args.time >= daySchedule.close) {
        throw new ConvexError(`Horario fuera del rango de atención (${daySchedule.open} - ${daySchedule.close})`);
      }
    }

    const now = Date.now();
    // Topes: por persona y por día, y pendientes con el mismo negocio
    const recientes = await ctx.db
      .query("businessBookings")
      .withIndex("by_ownerId", (q) => q.eq("ownerId", user._id))
      .order("desc")
      .take(50);
    const hoy = recientes.filter((b) => b.createdAt > now - DIA_MS);
    if (hoy.length >= TOPE_SOLICITUDES_DIA) {
      throw new ConvexError("Mandaste muchas solicitudes hoy. Probá mañana o escribile al negocio por el chat.");
    }
    if (recientes.filter((b) => b.businessId === args.businessId && b.status === "pending").length >= TOPE_PENDIENTES_POR_NEGOCIO) {
      throw new ConvexError(`Ya tenés ${TOPE_PENDIENTES_POR_NEGOCIO} solicitudes esperando respuesta de este negocio.`);
    }

    const bookingId = await ctx.db.insert("businessBookings", {
      businessId: args.businessId,
      ownerId: user._id,
      serviceName: servicio.name,
      servicePrice: servicio.price,
      date: args.date,
      time: args.time,
      petName,
      petType,
      ownerNote,
      status: "pending",
      createdAt: now,
      updatedAt: now,
    });

    // Notify business owner (in-app)
    await ctx.scheduler.runAfter(0, internal.notifications.createNotification, {
      userId: business.userId,
      title: "Nueva solicitud de reserva",
      body: `${user.name} solicitó ${servicio.name} para el ${args.date} a las ${args.time}`,
      type: "booking_request",
      link: "/business/bookings",
    });

    // Email to business owner
    const bizOwner = await ctx.db.get(business.userId);
    if (bizOwner?.email) {
      await ctx.scheduler.runAfter(0, internal.businessBookings.sendBookingEmail, {
        to: bizOwner.email,
        subject: `Nueva solicitud de reserva — ${servicio.name}`,
        heading: "Nueva solicitud de reserva",
        lines: [
          `${esc(user.name)} quiere reservar <b>${esc(servicio.name)}</b>.`,
          `Fecha: <b>${esc(args.date)}</b> a las <b>${esc(args.time)}</b>.`,
          petName ? `Mascota: ${esc(petName)}${petType ? ` (${esc(petType)})` : ""}` : "",
          ownerNote ? `Nota: "${esc(ownerNote)}"` : "",
        ].filter(Boolean),
        ctaLabel: "Ver solicitud",
        ctaUrl: `${process.env.APP_URL ?? "https://pawpal.lat"}/business/bookings`,
      });
    }

    return bookingId;
  },
});

/** Confirm a booking (business action) */
export const confirm = mutation({
  args: { bookingId: v.id("businessBookings"), businessNote: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) throw new Error("No autenticado");

    const booking = await ctx.db.get(args.bookingId);
    if (!booking) throw new Error("Reserva no encontrada");

    const business = await ctx.db.get(booking.businessId);
    if (!business || business.userId !== user._id) throw new Error("Sin permisos");
    if (booking.status !== "pending") throw new Error("Esta reserva ya fue procesada");

    await ctx.db.patch(args.bookingId, {
      status: "confirmed",
      businessNote: args.businessNote,
      updatedAt: Date.now(),
    });

    // Notify owner (in-app)
    await ctx.scheduler.runAfter(0, internal.notifications.createNotification, {
      userId: booking.ownerId,
      title: "Reserva confirmada",
      body: `${business.businessName} confirmó tu reserva de ${booking.serviceName} para el ${booking.date}`,
      type: "booking_confirmed",
      link: "/owner/bookings",
    });

    // Email to owner
    const owner = await ctx.db.get(booking.ownerId);
    if (owner?.email) {
      const whatsappUrl = business.phone
        ? `https://wa.me/${business.phone.replace(/\D/g, "")}?text=${encodeURIComponent(`Hola! Soy ${owner.name}, tengo una reserva confirmada de ${booking.serviceName}.`)}`
        : null;
      await ctx.scheduler.runAfter(0, internal.businessBookings.sendBookingEmail, {
        to: owner.email,
        subject: `Reserva confirmada — ${business.businessName}`,
        heading: "Tu reserva fue confirmada",
        lines: [
          `<b>${esc(business.businessName)}</b> confirmó tu reserva de <b>${esc(booking.serviceName)}</b>.`,
          `Fecha: <b>${esc(booking.date)}</b> a las <b>${esc(booking.time)}</b>.`,
          args.businessNote ? `Nota del negocio: "${esc(args.businessNote)}"` : "",
          whatsappUrl ? `<a href="${esc(whatsappUrl)}">Contactar por WhatsApp</a>` : "",
        ].filter(Boolean),
        ctaLabel: "Ver mis reservas",
        ctaUrl: `${process.env.APP_URL ?? "https://pawpal.lat"}/owner/bookings`,
      });
    }

    // Create chat thread between owner and business owner (if not exists)
    const existing1 = await ctx.db
      .query("conversations")
      .withIndex("by_participants", (q) =>
        q.eq("participant1Id", booking.ownerId).eq("participant2Id", business.userId)
      )
      .first();
    const existing2 = await ctx.db
      .query("conversations")
      .withIndex("by_participants", (q) =>
        q.eq("participant1Id", business.userId).eq("participant2Id", booking.ownerId)
      )
      .first();

    if (!existing1 && !existing2) {
      await ctx.db.insert("conversations", {
        participant1Id: booking.ownerId,
        participant2Id: business.userId,
        lastMessageText: `Reserva confirmada: ${booking.serviceName} - ${booking.date}`,
        lastMessageAt: Date.now(),
        unreadCount1: 0,
        unreadCount2: 0,
        isArchived1: false,
        isArchived2: false,
        updatedAt: Date.now(),
      });
    }
  },
});

/** Reject a booking (business action) */
export const reject = mutation({
  args: {
    bookingId: v.id("businessBookings"),
    rejectionReason: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) throw new Error("No autenticado");
    if (!args.rejectionReason.trim()) throw new Error("El motivo de rechazo es obligatorio");

    const booking = await ctx.db.get(args.bookingId);
    if (!booking) throw new Error("Reserva no encontrada");

    const business = await ctx.db.get(booking.businessId);
    if (!business || business.userId !== user._id) throw new Error("Sin permisos");
    if (booking.status !== "pending") throw new Error("Esta reserva ya fue procesada");

    await ctx.db.patch(args.bookingId, {
      status: "rejected",
      rejectionReason: args.rejectionReason.trim(),
      updatedAt: Date.now(),
    });

    await ctx.scheduler.runAfter(0, internal.notifications.createNotification, {
      userId: booking.ownerId,
      title: "Reserva rechazada",
      body: `${business.businessName} no pudo confirmar tu reserva: ${args.rejectionReason}`,
      type: "system",
      link: "/owner/bookings",
    });

    // Email to owner
    const owner = await ctx.db.get(booking.ownerId);
    if (owner?.email) {
      await ctx.scheduler.runAfter(0, internal.businessBookings.sendBookingEmail, {
        to: owner.email,
        subject: `Reserva rechazada — ${business.businessName}`,
        heading: "Tu reserva no pudo ser confirmada",
        lines: [
          `<b>${esc(business.businessName)}</b> no pudo confirmar tu reserva de <b>${esc(booking.serviceName)}</b> para el ${esc(booking.date)}.`,
          `Motivo: "${esc(args.rejectionReason)}"`,
          "Podés buscar otro negocio o intentar una fecha diferente.",
        ],
        ctaLabel: "Buscar negocios",
        ctaUrl: `${process.env.APP_URL ?? "https://pawpal.lat"}/search`,
      });
    }
  },
});

/** Cancel a booking (either side) */
export const cancel = mutation({
  args: {
    bookingId: v.id("businessBookings"),
    cancellationReason: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) throw new Error("No autenticado");
    if (!args.cancellationReason.trim()) throw new Error("El motivo de cancelación es obligatorio");

    const booking = await ctx.db.get(args.bookingId);
    if (!booking) throw new Error("Reserva no encontrada");

    const business = await ctx.db.get(booking.businessId);
    if (!business) throw new Error("Negocio no encontrado");

    const isOwner = booking.ownerId === user._id;
    const isBusiness = business.userId === user._id;
    if (!isOwner && !isBusiness) throw new Error("Sin permisos");

    if (!["pending", "confirmed"].includes(booking.status)) {
      throw new Error("Esta reserva no se puede cancelar");
    }

    const newStatus = isOwner ? "cancelled_by_owner" : "cancelled_by_business";
    const notifyUserId = isOwner ? business.userId : booking.ownerId;
    const cancellerName = isOwner ? (user.name ?? "El dueño") : business.businessName;

    await ctx.db.patch(args.bookingId, {
      status: newStatus as any,
      cancellationReason: args.cancellationReason.trim(),
      cancelledAt: Date.now(),
      updatedAt: Date.now(),
    });

    await ctx.scheduler.runAfter(0, internal.notifications.createNotification, {
      userId: notifyUserId,
      title: "Reserva cancelada",
      body: `${cancellerName} canceló la reserva de ${booking.serviceName}: ${args.cancellationReason}`,
      type: "system",
      link: isOwner ? "/business/bookings" : "/owner/bookings",
    });
  },
});

/** Mark a booking as completed (business action) */
export const complete = mutation({
  args: { bookingId: v.id("businessBookings") },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) throw new Error("No autenticado");

    const booking = await ctx.db.get(args.bookingId);
    if (!booking) throw new Error("Reserva no encontrada");

    const business = await ctx.db.get(booking.businessId);
    if (!business || business.userId !== user._id) throw new Error("Sin permisos");
    if (booking.status !== "confirmed") throw new Error("Solo se pueden completar reservas confirmadas");

    await ctx.db.patch(args.bookingId, {
      status: "completed",
      updatedAt: Date.now(),
    });
  },
});

// ── Internal: email sender ─────────────────────────────────────────────────────

// #77 (17/11): era internalMutation y una mutación no puede usar fetch: ningún mail de reservas de negocios salía.
export const sendBookingEmail = internalAction({
  args: {
    to: v.string(),
    subject: v.string(),
    heading: v.string(),
    lines: v.array(v.string()),
    ctaLabel: v.string(),
    ctaUrl: v.string(),
  },
  handler: async (ctx, args) => {
    const bodyLines = args.lines
      .map((l) => `<p style="margin:0 0 12px;color:#374151;font-size:15px;line-height:1.6">${l}</p>`)
      .join("");

    const html = `<!DOCTYPE html>
<html lang="es"><head><meta charset="UTF-8"><title>${esc(args.subject)}</title></head>
<body style="margin:0;padding:0;background:#f9fafb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f9fafb;padding:40px 20px"><tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="background:#04241C;padding:28px 32px">
  <h1 style="margin:0;color:#F5EFE0;font-size:22px;font-weight:500;letter-spacing:-0.02em">${args.heading}</h1>
</td></tr>
<tr><td style="padding:28px 32px">${bodyLines}
  <a href="${args.ctaUrl}" style="display:inline-block;background:#006B54;color:#F5EFE0;padding:12px 28px;border-radius:9999px;font-size:15px;font-weight:500;text-decoration:none;margin-top:8px">${args.ctaLabel}</a>
</td></tr>
<tr><td style="padding:16px 32px;border-top:1px solid #e5e7eb">
  <p style="margin:0;color:#9ca3af;font-size:12px">PawPal — Cuidado de mascotas</p>
</td></tr>
</table>
</td></tr></table>
</body></html>`;

    await callResendCritico(ctx, "reserva_negocio", args.to, args.subject, html);
  },
});
