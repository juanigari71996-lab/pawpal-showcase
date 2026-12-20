import { query, mutation, internalMutation } from "./_generated/server";
import { bookingModeForService, nightsToCharge, currencyForCity, serviceLocationForService, toMinutes, fromMinutes, minutesOf, todayLocal, nextDay, acceptsDogSize, startDayOf, completeDayOf, canStartNow, canCompleteNow, dayLabel } from "./_helpers/bookingRules";
import { v, ConvexError } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { resolveUser, publicUser, stripSitterSecrets } from "./_helpers/auth";
import { noticeCancellation, ensureBookingConversation, countCompletedBooking, noticeNeedsConfirmation, noticeDispute } from "./_helpers/bookingNotices";
import { programarPush } from "./_helpers/push";
import { usaPagoDirecto, AVISO_DEVOLUCION } from "./_helpers/pagoReglas";
import { avisarRespuestaAlDueno } from "./_helpers/avisosDueno";
import { chocaConVacaciones } from "./vacaciones";

// Get owner's bookings — requires auth, must be the owner
export const getBookingsByOwner = query({
  args: {
    ownerId: v.id("users"),
    status: v.optional(
      v.union(
        v.literal("pending"),
        v.literal("accepted"),
        v.literal("declined"),
        v.literal("in_progress"),
        v.literal("completed"),
        v.literal("cancelled"),
        v.literal("payout_pending"),
        v.literal("paid_out")
      )
    ),
  },
  handler: async (ctx, args) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) return [];
    if ((authUserId as Id<"users">) !== args.ownerId) return [];

    let bookings;

    if (args.status) {
      bookings = await ctx.db
        .query("bookings")
        .withIndex("by_ownerId_and_status", (q) =>
          q.eq("ownerId", args.ownerId).eq("status", args.status!)
        )
        .collect();
    } else {
      bookings = await ctx.db
        .query("bookings")
        .withIndex("by_ownerId", (q) => q.eq("ownerId", args.ownerId))
        .collect();
    }

    // Enrich with sitter and service info
    const enrichedBookings = await Promise.all(
      bookings.map(async (booking) => {
        // Sin mail, teléfono, dirección ni documentos del otro lado (hallazgo #53)
        const sitter = publicUser(await ctx.db.get(booking.sitterId));
        const service = await ctx.db.get(booking.serviceId);

        // Get pets via junction table
        const bookingPets = await ctx.db
          .query("bookingPets")
          .withIndex("by_bookingId", (q) => q.eq("bookingId", booking._id))
          .collect();
        const pets = await Promise.all(
          bookingPets.map((bp) => ctx.db.get(bp.petId))
        );

        // Check if review exists for completed/paid bookings
        let hasReview = false;
        if (booking.status === "completed" || booking.status === "paid_out" || booking.status === "payout_pending") {
          // Ítem 9 (23/11): la reseña del dueño. Con .unique(), una reserva con las dos reseñas (dueño y cuidador)
          // tiraba error y Mis reservas no cargaba; y la del cuidador marcaba "Ya calificado" al dueño.
          const reviews = await ctx.db
            .query("reviews")
            .withIndex("by_bookingId", (q) => q.eq("bookingId", booking._id))
            .collect();
          hasReview = reviews.some((r) => r.reviewerId === booking.ownerId);
        }

        return {
          ...booking,
          sitter,
          service,
          pets: pets.filter(Boolean),
          hasReview,
        };
      })
    );

    return enrichedBookings;
  },
});

// Get sitter's bookings — requires auth, must be the sitter
export const getBookingsBySitter = query({
  args: {
    sitterId: v.id("users"),
    status: v.optional(
      v.union(
        v.literal("pending"),
        v.literal("accepted"),
        v.literal("declined"),
        v.literal("in_progress"),
        v.literal("completed"),
        v.literal("cancelled"),
        v.literal("payout_pending"),
        v.literal("paid_out")
      )
    ),
  },
  handler: async (ctx, args) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) return [];
    if ((authUserId as Id<"users">) !== args.sitterId) return [];

    let bookings;

    if (args.status) {
      bookings = await ctx.db
        .query("bookings")
        .withIndex("by_sitterId_and_status", (q) =>
          q.eq("sitterId", args.sitterId).eq("status", args.status!)
        )
        .collect();
    } else {
      bookings = await ctx.db
        .query("bookings")
        .withIndex("by_sitterId", (q) => q.eq("sitterId", args.sitterId))
        .collect();
    }

    // Enrich with owner and service info
    const enrichedBookings = await Promise.all(
      bookings.map(async (booking) => {
        // Sin mail, teléfono, dirección ni documentos del otro lado (hallazgo #53)
        const owner = publicUser(await ctx.db.get(booking.ownerId));
        const service = await ctx.db.get(booking.serviceId);

        // Get pets via junction table
        const bookingPets = await ctx.db
          .query("bookingPets")
          .withIndex("by_bookingId", (q) => q.eq("bookingId", booking._id))
          .collect();
        const pets = await Promise.all(
          bookingPets.map((bp) => ctx.db.get(bp.petId))
        );

        return {
          ...booking,
          owner,
          service,
          pets: pets.filter(Boolean),
          // Pago directo: solo reservas desde que salió (o con un pago ya informado), sin Mercado Pago integrado
          pagoDirecto: usaPagoDirecto(booking as any),
        };
      })
    );

    return enrichedBookings;
  },
});

// Get single booking with details — requires auth, caller must be owner or sitter
export const getBooking = query({
  args: { bookingId: v.id("bookings") },
  handler: async (ctx, args) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) return null;

    const booking = await ctx.db.get(args.bookingId);
    if (!booking) {
      return null;
    }

    // Verify caller is owner or sitter of this booking
    const userId = authUserId as Id<"users">;
    if (booking.ownerId !== userId && booking.sitterId !== userId) {
      return null;
    }

    // Cada uno ve sus propios datos completos; del otro, solo lo público (hallazgo #53)
    const ownerDoc = await ctx.db.get(booking.ownerId);
    const sitterDoc = await ctx.db.get(booking.sitterId);
    const owner = booking.ownerId === userId ? ownerDoc : publicUser(ownerDoc);
    const sitter = booking.sitterId === userId ? sitterDoc : publicUser(sitterDoc);
    const service = await ctx.db.get(booking.serviceId);

    // Get pets via junction table
    const bookingPets = await ctx.db
      .query("bookingPets")
      .withIndex("by_bookingId", (q) => q.eq("bookingId", args.bookingId))
      .collect();
    const pets = await Promise.all(
      bookingPets.map((bp) => ctx.db.get(bp.petId))
    );

    // Get sitter profile
    // Los tokens de Mercado Pago nunca van al navegador, ni siquiera al propio cuidador
    const sitterProfile = sitter
      ? stripSitterSecrets(await ctx.db
          .query("sitterProfiles")
          .withIndex("by_userId", (q) => q.eq("userId", sitter._id))
          .first())
      : null;

    return {
      booking,
      owner,
      sitter,
      sitterProfile,
      service,
      pets: pets.filter(Boolean),
    };
  },
});

// Create a new booking (authenticated - uses current user as owner)
/** Why the sitter can't take this pet (null if they can). Only an explicit "no" in the profile blocks. */
function petNotAccepted(
  profile: { acceptsDogs?: boolean; acceptsCats?: boolean; acceptsOtherPets?: boolean; acceptsOther?: boolean;
    acceptsSmallDogs?: boolean; acceptsMediumDogs?: boolean; acceptsLargeDogs?: boolean } | null,
  pet: { type?: string; size?: string }
): string | null {
  if (!profile) return null;
  if (pet.type === "cat") return profile.acceptsCats === false ? "este cuidador no acepta gatos" : null;
  if (pet.type === "other") {
    return (profile.acceptsOtherPets ?? profile.acceptsOther) === false ? "este cuidador no acepta este tipo de mascota" : null;
  }
  if (profile.acceptsDogs === false) return "este cuidador no acepta perros";
  // Sin ningún tamaño marcado cuenta como todos (ver acceptsDogSize)
  if (pet.size === "small" && !acceptsDogSize(profile, "small")) return "este cuidador no acepta perros pequeños";
  if (pet.size === "medium" && !acceptsDogSize(profile, "medium")) return "este cuidador no acepta perros medianos";
  if (pet.size === "large" && !acceptsDogSize(profile, "large")) return "este cuidador no acepta perros grandes";
  return null;
}

export const createBooking = mutation({
  args: {
    sitterId: v.id("users"),
    serviceId: v.id("sitterServices"),
    petIds: v.array(v.id("pets")),
    startDate: v.string(),
    endDate: v.optional(v.string()),
    startTime: v.optional(v.string()),
    endTime: v.optional(v.string()),
    serviceLocation: v.union(v.literal("owner_home"), v.literal("sitter_home")),
    address: v.optional(v.string()),
    specialInstructions: v.optional(v.string()),
    isRecurring: v.boolean(),
    recurringPattern: v.optional(v.string()),
    recurringEndDate: v.optional(v.string()),
    paymentMethod: v.optional(v.union(v.literal("mercadopago"), v.literal("cash"), v.literal("transfer"))),
  },
  handler: async (ctx, args) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) {
      throw new Error("Debes iniciar sesión para reservar");
    }

    // Rate limit: max 5 bookings per user per hour
    const oneHourAgo = Date.now() - 60 * 60 * 1000;
    const recentBookings = await ctx.db
      .query("bookings")
      .withIndex("by_ownerId", (q) => q.eq("ownerId", authUserId as Id<"users">))
      .filter((q) => q.gt(q.field("_creationTime"), oneHourAgo))
      .collect();
    if (recentBookings.length >= 5) {
      throw new Error("Alcanzaste el máximo de 5 reservas por hora. Intentá de nuevo en unos minutos.");
    }

    // Get the owner (current user) — getAuthUserId returns users._id directly
    let owner = await ctx.db.get(authUserId as Id<"users">);
    if (!owner) {
      // Legacy fallback: some accounts use authId string index
      owner = await ctx.db
        .query("users")
        .withIndex("by_authId", (q) => q.eq("authId", authUserId as string))
        .first();
    }

    if (!owner) {
      throw new Error("Usuario no encontrado");
    }

    const allRoles = Array.from(
      new Set([owner.role, ...((owner as any).roles ?? [])].filter(Boolean))
    );
    if (!allRoles.includes("owner")) {
      throw new Error("Solo los dueños de mascotas pueden crear reservas");
    }

    // Validate sitter
    const sitter = await ctx.db.get(args.sitterId);
    const sitterRoles = Array.from(
      new Set([(sitter as any)?.role, ...((sitter as any)?.roles ?? [])].filter(Boolean))
    );
    if (!sitter || !sitterRoles.includes("sitter")) {
      throw new Error("Cuidador no encontrado");
    }

    // Validate service
    const service = await ctx.db.get(args.serviceId);
    if (!service) {
      throw new Error("Servicio no encontrado");
    }

    if (service.sitterId !== args.sitterId) {
      throw new Error("Este servicio no pertenece al cuidador seleccionado");
    }

    // Validate pets belong to owner, and that the sitter takes them
    const sitterProfile = await ctx.db
      .query("sitterProfiles")
      .withIndex("by_userId", (q) => q.eq("userId", args.sitterId))
      .first();
    for (const petId of args.petIds) {
      const pet = await ctx.db.get(petId);
      if (!pet) {
        throw new Error("Una o más mascotas no fueron encontradas");
      }
      if (pet.ownerId !== owner._id) {
        throw new Error("Una o más mascotas no te pertenecen");
      }
      const reason = petNotAccepted(sitterProfile, pet);
      if (reason) {
        throw new Error(`${pet.name}: ${reason}`);
      }
    }

    if (args.petIds.length === 0) {
      throw new Error("Debes seleccionar al menos una mascota");
    }

    const maxPets = (service as any).maxPets ?? sitterProfile?.maxPetsPerBooking;
    if (maxPets && args.petIds.length > maxPets) {
      throw new Error(`Este servicio acepta hasta ${maxPets} ${maxPets === 1 ? "mascota" : "mascotas"} por reserva`);
    }

    // Prevent self-booking
    if (owner._id === args.sitterId) {
      throw new Error("No puedes reservar tu propio servicio");
    }

    // Reject past dates ("today" is the day in Buenos Aires / Montevideo, not in UTC)
    if (args.startDate < todayLocal()) {
      throw new Error("No se pueden crear reservas con fecha pasada");
    }

    // 23/11 (CUIDADOR-17): no se puede pedir para días en que el cuidador está (o va a estar) de vacaciones.
    // ConvexError para que el dueño lea el motivo: producción cambia un Error común por "Server Error" (#61).
    const deVacaciones = chocaConVacaciones(sitterProfile, args.startDate, args.endDate);
    if (deVacaciones) {
      throw new ConvexError(deVacaciones);
    }

    // Prevent double-booking: check for date/time overlap with active bookings.
    // Times are compared in minutes, and a booking without end time lasts what its service says.
    // Overnight services (guardería por noche, cuidado en casa del dueño) only clash with other
    // overnight services on the same nights: a sitter with a dog staying over can still walk
    // or visit other pets during the day (PM, 2026-11-02).
    const existingBookings = await ctx.db
      .query("bookings")
      .withIndex("by_sitterId", (q) => q.eq("sitterId", args.sitterId))
      .collect();
    const newOvernight = bookingModeForService(service as any) === "date_range";
    const newStart = args.startDate;
    const newEnd = args.endDate ?? args.startDate;
    const newStartMin = toMinutes(args.startTime);
    const newEndMin = newStartMin === null
      ? null
      : toMinutes(args.endTime) ?? newStartMin + minutesOf(service as any);
    const activeStatuses = ["pending", "accepted", "in_progress"];
    let conflicting = false;
    for (const b of existingBookings) {
      if (!activeStatuses.includes(b.status)) continue;
      const bStart = b.startDate ?? (b as any).date;
      const bEnd = b.endDate ?? bStart;
      if (!bStart) continue;
      const bService = b.serviceId ? await ctx.db.get(b.serviceId as any) : null;
      const bOvernight = bookingModeForService(bService as any) === "date_range";
      if (newOvernight !== bOvernight) continue;
      if (newOvernight) {
        // Nights in common: the check-out day of one can be the check-in day of the other
        const newLast = newEnd > newStart ? newEnd : nextDay(newStart);
        const bLast = bEnd > bStart ? bEnd : nextDay(bStart);
        if (newStart >= bLast || bStart >= newLast) continue;
        conflicting = true;
        break;
      }
      // Date ranges must overlap: newStart <= bEnd AND newEnd >= bStart
      if (newStart > bEnd || newEnd < bStart) continue;
      // Same single day and both with a time: they clash only if the hours overlap
      if (newStart === newEnd && bStart === bEnd && newStart === bStart && newStartMin !== null && b.startTime) {
        const bStartMin = toMinutes(b.startTime);
        if (bStartMin !== null) {
          let bEndMin = toMinutes(b.endTime);
          if (bEndMin === null) {
            bEndMin = bStartMin + minutesOf(bService as any);
          }
          if (newStartMin >= bEndMin || (newEndMin as number) <= bStartMin) continue;
        }
      }
      conflicting = true;
      break;
    }
    if (conflicting) {
      throw new Error("El cuidador ya tiene una reserva que se superpone con esas fechas y horarios");
    }

    // Get platform settings for fees
    // Primary source: MP_MARKETPLACE_FEE_PERCENT env var (single source of truth for commission)
    // Fallback: platformSettings table (admin-configurable)
    const settings = await ctx.db.query("platformSettings").first();
    const envFeeRaw = process.env.MP_MARKETPLACE_FEE_PERCENT;
    const envFee = (envFeeRaw && !isNaN(Number(envFeeRaw)))
      ? Math.max(0, Math.min(100, Number(envFeeRaw)))
      : null;
    const platformFeePercent = envFee ?? settings?.platformFeePercent ?? 0;
    const additionalPetFeeAmount = settings?.additionalPetFeeDefault ?? 500;

    // Calculate pricing: services booked by night charge every night; the rest, one service
    const pricePerUnit = service.basePrice ?? service.price ?? 0;
    const mode = bookingModeForService(service as any);
    const nights = nightsToCharge(mode, args.startDate, args.endDate);
    const basePrice = pricePerUnit * nights;
    const additionalPetsFee =
      args.petIds.length > 1
        ? (args.petIds.length - 1) * (service.additionalPetPrice ?? additionalPetFeeAmount)
        : 0;
    const holidayFee = 0;
    const subtotal = basePrice + additionalPetsFee + holidayFee;
    // PawPal no cobra comisión en efectivo ni en el pago directo: solo una reserva con Mercado Pago integrado podría
    // llevarla (revisión 10/11, H3: con 10% en la config el dueño veía "Pagale $8.800" por un servicio de $8.000)
    const platformFee = args.paymentMethod === "mercadopago" ? Math.round(subtotal * (platformFeePercent / 100)) : 0;
    const discount = 0;
    const totalPrice = subtotal + platformFee - discount;

    const now = Date.now();

    // Create the booking
    const bookingId = await ctx.db.insert("bookings", {
      ownerId: owner._id,
      sitterId: args.sitterId,
      serviceId: args.serviceId,
      status: "pending",
      startDate: args.startDate,
      endDate: args.endDate ?? args.startDate,
      startTime: args.startTime,
      endTime: args.endTime ?? (newEndMin !== null ? fromMinutes(newEndMin) : undefined),
      // Where it happens follows the modality (old app versions always sent "owner_home")
      serviceLocation: serviceLocationForService(service as any),
      address: args.address,
      specialInstructions: args.specialInstructions,
      isRecurring: args.isRecurring,
      recurringPattern: args.recurringPattern,
      recurringEndDate: args.recurringEndDate,
      basePrice: basePrice,
      additionalPetsFee: additionalPetsFee,
      holidayFee: holidayFee,
      platformFee,
      discount: discount,
      totalPrice,
      paymentMethod: args.paymentMethod,
      // Prices are in the sitter's local currency (UYU in Uruguay, ARS elsewhere)
      currency: currencyForCity((sitter as any).city),
      updatedAt: now,
    });

    // Create booking-pet relationships via junction table
    for (const petId of args.petIds) {
      await ctx.db.insert("bookingPets", {
        bookingId,
        petId,
        createdAt: now,
      });
    }

    // Chat entre los dos desde la solicitud, para que el cuidador también pueda escribir
    const created = await ctx.db.get(bookingId);
    if (created) {
      const [, m, d] = args.startDate.split("-");
      await ensureBookingConversation(ctx, created, `Nueva solicitud de reserva para el ${d}/${m}. Pueden escribirse por acá.`);
    }

    // Send email notifications (fire-and-forget via scheduler)
    await ctx.scheduler.runAfter(0, internal.emails.sendBookingConfirmationToOwner, { bookingId });
    await ctx.scheduler.runAfter(0, internal.emails.sendBookingRequestToSitter, { bookingId });

    // Push to the sitter's phone
    {
      const [, m, d] = args.startDate.split("-");
      await programarPush(ctx, {
        userId: args.sitterId,
        title: "Nueva solicitud de reserva",
        body: `${(owner as any).name?.split(" ")[0] ?? "Un dueño"} quiere reservarte para el ${d}/${m}. Entrá para aceptarla.`,
        link: "/sitter/bookings",
        grupo: `reserva-${bookingId}`,
      });
      // 23/11 (CUIDADOR-16): también a la campanita. Sin push aceptado, la solicitud no aparecía en ningún lado de la app
      await ctx.db.insert("notifications", {
        userId: args.sitterId,
        title: "Nueva solicitud de reserva",
        body: `${(owner as any).name?.split(" ")[0] ?? "Un dueño"} quiere reservarte para el ${d}/${m}. Entrá para aceptarla o rechazarla.`,
        type: "booking_request",
        link: "/sitter/bookings",
        isRead: false,
        updatedAt: now,
      });
    }

    return bookingId;
  },
});

// Update booking status (accept/decline/complete)
export const updateBookingStatus = mutation({
  args: {
    bookingId: v.id("bookings"),
    status: v.union(
      v.literal("accepted"),
      v.literal("declined"),
      v.literal("in_progress"),
      v.literal("completed"),
      v.literal("cancelled")
    ),
  },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) throw new Error("Debes iniciar sesion para continuar");

    const booking = await ctx.db.get(args.bookingId);
    if (!booking) throw new Error("Reserva no encontrada");

    // Authorization: owner or sitter can cancel; only the sitter can accept/decline/start/complete
    if (args.status === "cancelled") {
      if (booking.ownerId !== user._id && booking.sitterId !== user._id) {
        throw new Error("Solo el dueño o el cuidador pueden cancelar esta reserva");
      }
    } else {
      if (booking.sitterId !== user._id) {
        throw new Error(
          "Solo el cuidador asignado puede actualizar esta reserva"
        );
      }
    }

    // Validate status transitions
    const validTransitions: Record<string, string[]> = {
      pending: ["accepted", "declined", "cancelled"],
      accepted: ["in_progress", "cancelled"],
      in_progress: ["completed", "cancelled"],
      completed: ["payout_pending"],
      payout_pending: ["paid_out"],
      paid_out: [],
      cancelled: [],
      declined: [],
    };

    if (!validTransitions[booking.status]?.includes(args.status)) {
      throw new Error(
        `No se puede cambiar el estado de ${booking.status} a ${args.status}`
      );
    }

    // #37: the sitter can start from the service day and complete from the last day (checkout for stays)
    if (args.status === "in_progress" && !canStartNow(booking as any)) {
      throw new Error(`Podés iniciar este servicio desde el ${dayLabel(startDayOf(booking as any)!)}`);
    }
    if (args.status === "completed" && !canCompleteNow(booking as any)) {
      throw new Error(`Podés completar este servicio desde el ${dayLabel(completeDayOf(booking as any)!)}`);
    }

    // Verify MP payment is completed before advancing to in_progress or completed
    if ((args.status === "in_progress" || args.status === "completed") && booking.paymentMethod === "mercadopago") {
      const payment = await ctx.db
        .query("payments")
        .withIndex("by_bookingId", (q) => q.eq("bookingId", args.bookingId))
        .first();
      if (!payment || payment.status !== "completed") {
        throw new Error("El pago de MercadoPago debe completarse antes de avanzar con el servicio");
      }
    }

    const now = Date.now();
    const updates: Record<string, unknown> = {
      status: args.status,
      updatedAt: now,
    };

    if (args.status === "completed") {
      updates.completedAt = now;
    }

    if (args.status === "cancelled") {
      updates.cancelledAt = now;
      updates.cancelledBy = user._id;
    }

    await ctx.db.patch(args.bookingId, updates);

    // Create system message in conversation for booking events
    const systemMessages: Record<string, string> = {
      accepted: "Reserva aceptada. ¡Coordinen los detalles!",
      declined: "Reserva rechazada por el cuidador.",
      in_progress: "El servicio comenzó.",
      completed: "El servicio fue marcado como completado.",
      cancelled: (booking.sitterId === user._id
        ? "El cuidador canceló la reserva."
        : "El dueño canceló la reserva.") + (booking.pagoEstado ? ` ${AVISO_DEVOLUCION}` : ""),
    };
    if (systemMessages[args.status]) {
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
          senderId: user._id,
          content: systemMessages[args.status],
          messageType: "system",
          isRead: false,
          isDeleted: false,
          updatedAt: now,
        } as any);
        await ctx.db.patch(conv._id, { lastMessageText: systemMessages[args.status], lastMessageAt: now, updatedAt: now });
      } else if (args.status === "accepted") {
        // Reservas de antes de que el chat se abriera solo: se abre al aceptar
        await ensureBookingConversation(ctx, booking, systemMessages.accepted, user._id);
      }
    }

    // Cancelled by one side → tell the other side
    if (args.status === "cancelled") {
      const sitterCancelled = booking.sitterId === user._id;
      // H2: si ya había un pago informado, los dos tienen que coordinar la devolución
      const devolucion = booking.pagoEstado ? ` ${AVISO_DEVOLUCION}` : "";
      await ctx.db.insert("notifications", {
        userId: sitterCancelled ? booking.ownerId : booking.sitterId,
        title: "Reserva cancelada",
        body: (sitterCancelled
          ? "El cuidador canceló tu reserva. Podés buscar otro cuidador para esas fechas."
          : "El dueño canceló la reserva.") + devolucion,
        type: "booking_cancelled",
        link: sitterCancelled ? "/owner/bookings" : "/sitter/bookings",
        isRead: false,
        updatedAt: now,
      });
      await programarPush(ctx, {
        userId: sitterCancelled ? booking.ownerId : booking.sitterId,
        title: "Reserva cancelada",
        body: (sitterCancelled ? "El cuidador canceló tu reserva." : "El dueño canceló la reserva.") + devolucion,
        link: sitterCancelled ? "/owner/bookings" : "/sitter/bookings",
        grupo: `reserva-${booking._id}`,
      });
    }

    // Accepted / declined → push to the owner
    if (args.status === "accepted" || args.status === "declined") {
      const sitterName = ((user as any).name ?? "El cuidador").split(" ")[0];
      await programarPush(ctx, {
        userId: booking.ownerId,
        title: args.status === "accepted" ? "¡Reserva aceptada!" : "Reserva rechazada",
        body:
          args.status === "accepted"
            ? `${sitterName} aceptó tu reserva. Escribile por el chat para coordinar.`
            : `${sitterName} no puede en esa fecha. Podés buscar otro cuidador.`,
        link: "/owner/bookings",
        grupo: `reserva-${booking._id}`,
      });
      // Y en la campanita del dueño (DUENO-4: en la web no hay push y el rechazo no se veía en ningún lado)
      await avisarRespuestaAlDueno(ctx, booking, user as any, args.status);
    }

    // Sitter accepted booking → notify owner by email
    if (args.status === "accepted") {
      await ctx.scheduler.runAfter(0, internal.emails.sendBookingAcceptedToOwner, {
        bookingId: args.bookingId,
      });
    }

    // Sitter marked service as completed → open 24-hour owner confirmation window
    if (args.status === "completed") {
      // Increment sitter's completedBookings counter
      await countCompletedBooking(ctx, booking.sitterId);

      // Initialise payout tracking on the booking
      await ctx.db.patch(args.bookingId, { payoutStatus: "pending" });

      // Notify owner: service complete, action required
      await ctx.db.insert("notifications", {
        userId: booking.ownerId,
        title: "Tu servicio fue completado",
        body: "El cuidador marcó el servicio como completado. Confirmá o disputá en las próximas 24 horas.",
        type: "service_completed",
        link: "/owner/bookings",
        isRead: false,
        updatedAt: now,
      });

      // Schedule auto-confirm in 24 hours if owner takes no action
      await ctx.scheduler.runAfter(
        24 * 60 * 60 * 1000,
        internal.bookings.autoConfirmCompletion,
        { bookingId: args.bookingId }
      );
    }

    return null;
  },
});

// Cancel a booking
export const cancelBooking = mutation({
  args: {
    bookingId: v.id("bookings"),
    reason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) throw new Error("Debes iniciar sesion para continuar");

    const booking = await ctx.db.get(args.bookingId);
    if (!booking) throw new Error("Reserva no encontrada");

    // Only owner or sitter can cancel
    if (booking.ownerId !== user._id && booking.sitterId !== user._id) {
      throw new Error("No tienes permiso para cancelar esta reserva");
    }

    // Only allow cancellation from pending or accepted states
    const cancellableStatuses = ["pending", "accepted"];
    if (!cancellableStatuses.includes(booking.status)) {
      throw new Error(
        "Esta reserva no puede cancelarse en su estado actual"
      );
    }

    const now = Date.now();
    await ctx.db.patch(args.bookingId, {
      status: "cancelled",
      cancelledAt: now,
      cancelledBy: user._id,
      cancellationReason: args.reason,
      updatedAt: now,
    });

    // Tell the other side (the "Cancelar" button in Mis reservas uses this mutation)
    await noticeCancellation(ctx, booking, user._id);

    return null;
  },
});

// ── Owner confirms service completion → release payout immediately ────────────

export const ownerConfirmCompletion = mutation({
  args: { bookingId: v.id("bookings") },
  handler: async (ctx, args) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) throw new Error("Debes iniciar sesión para continuar");

    let user = await ctx.db.get(authUserId as Id<"users">);
    if (!user) {
      user = await ctx.db
        .query("users")
        .withIndex("by_authId", (q) => q.eq("authId", authUserId as string))
        .first();
    }
    if (!user) throw new Error("Usuario no encontrado");

    const booking = await ctx.db.get(args.bookingId);
    if (!booking) throw new Error("Reserva no encontrada");
    if (booking.ownerId !== user._id) throw new Error("No autorizado");
    if (booking.status !== "completed" && booking.status !== "needs_confirmation") {
      throw new Error("La reserva no está pendiente de confirmación");
    }
    if ((booking as any).ownerConfirmedAt) throw new Error("Ya confirmaste este servicio");
    if ((booking as any).disputedAt) throw new Error("Esta reserva ya fue disputada");

    const now = Date.now();
    await ctx.db.patch(args.bookingId, { ownerConfirmedAt: now, updatedAt: now } as any);
    // El cuidador nunca la marcó como hecha: cuenta ahora que el dueño confirma (#45)
    if (booking.status === "needs_confirmation") await countCompletedBooking(ctx, booking.sitterId);

    await ctx.scheduler.runAfter(0, internal.payments.releasePayout, {
      bookingId: args.bookingId,
      autoConfirmed: false,
    });
  },
});

// ── Owner disputes completion → flag for admin review ────────────────────────

export const ownerDisputeCompletion = mutation({
  args: {
    bookingId: v.id("bookings"),
    reason: v.string(),
  },
  handler: async (ctx, args) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) throw new Error("Debes iniciar sesión para continuar");

    let user = await ctx.db.get(authUserId as Id<"users">);
    if (!user) {
      user = await ctx.db
        .query("users")
        .withIndex("by_authId", (q) => q.eq("authId", authUserId as string))
        .first();
    }
    if (!user) throw new Error("Usuario no encontrado");

    const booking = await ctx.db.get(args.bookingId);
    if (!booking) throw new Error("Reserva no encontrada");
    if (booking.ownerId !== user._id) throw new Error("No autorizado");
    if (booking.status !== "completed" && booking.status !== "needs_confirmation") {
      throw new Error("La reserva no está pendiente de confirmación");
    }
    if ((booking as any).ownerConfirmedAt) throw new Error("Ya confirmaste este servicio");
    if ((booking as any).disputedAt) throw new Error("Ya disputaste este servicio");

    const now = Date.now();
    await ctx.db.patch(args.bookingId, {
      disputedAt: now,
      payoutStatus: "disputed",
      updatedAt: now,
    } as any);

    await ctx.db.insert("notifications", {
      userId: booking.sitterId,
      title: "Disputa abierta",
      body: "El dueño abrió una disputa sobre este servicio. Un administrador revisará el caso.",
      type: "dispute_opened",
      link: "/sitter/bookings",
      isRead: false,
      updatedAt: now,
    });
    await noticeDispute(ctx, booking);

    await ctx.db.insert("moderationLog", {
      actionType: "dispute",
      targetUserId: booking.sitterId,
      adminUserId: user._id,
      reason: args.reason,
      createdAt: now,
    });
  },
});

// ── Internal: called by scheduler 24h after sitter marks complete ─────────────

export const autoConfirmCompletion = internalMutation({
  args: { bookingId: v.id("bookings") },
  handler: async (ctx, args) => {
    const booking = await ctx.db.get(args.bookingId);
    if (!booking) return;
    if (booking.status !== "completed") return;
    if ((booking as any).ownerConfirmedAt || (booking as any).disputedAt) return;

    await ctx.scheduler.runAfter(0, internal.payments.releasePayout, {
      bookingId: args.bookingId,
      autoConfirmed: true,
    });
  },
});

// Sitter confirms cash payment received
export const confirmCashPayment = mutation({
  args: { bookingId: v.id("bookings") },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) throw new Error("No autenticado");
    const booking = await ctx.db.get(args.bookingId);
    if (!booking) throw new Error("Reserva no encontrada");
    if (booking.sitterId !== user._id) throw new Error("Solo el cuidador puede confirmar el pago en efectivo");
    if ((booking as any).paymentMethod !== "cash") throw new Error("Esta reserva no es de pago en efectivo");
    await ctx.db.patch(args.bookingId, {
      cashConfirmed: true,
      cashConfirmedAt: Date.now(),
      updatedAt: Date.now(),
    } as any);
  },
});

// ── Internal: cron-driven backup scan for stale completions ────��─────────────

export const processAutoConfirmations = internalMutation({
  args: {},
  handler: async (ctx) => {
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    const completed = await ctx.db
      .query("bookings")
      .withIndex("by_status", (q) => q.eq("status", "completed"))
      .collect();

    for (const booking of completed) {
      const b = booking as any;
      if (!b.completedAt || b.completedAt > cutoff) continue;
      if (b.ownerConfirmedAt || b.disputedAt) continue;

      await ctx.scheduler.runAfter(0, internal.payments.releasePayout, {
        bookingId: booking._id,
        autoConfirmed: true,
      });
    }
  },
});

// Mark bookings with past end dates as needing confirmation
export const processExpiredBookings = internalMutation({
  args: {},
  handler: async (ctx) => {
    // "Today" in Buenos Aires / Montevideo, not in the server's UTC
    const todayStr = todayLocal();

    // Requests the sitter never answered expire once their start date passes:
    // they are cancelled, never "completed", so nobody is charged or reviewed for them.
    const unanswered = await ctx.db
      .query("bookings")
      .withIndex("by_status", (q) => q.eq("status", "pending"))
      .take(8000);
    for (const booking of unanswered) {
      const startDate = booking.startDate ?? (booking as any).date;
      if (!startDate || startDate >= todayStr) continue;
      await ctx.db.patch(booking._id, {
        status: "cancelled",
        cancelledAt: Date.now(),
        cancellationReason: "Vencida: el cuidador no respondió antes de la fecha",
        updatedAt: Date.now(),
      } as any);
      await ctx.db.insert("notifications", {
        userId: booking.ownerId,
        title: "Tu solicitud venció",
        body: "El cuidador no respondió antes de la fecha. Podés buscar otro cuidador.",
        type: "booking_expired",
        link: "/owner/bookings",
        isRead: false,
        updatedAt: Date.now(),
      });
    }

    const statuses = ["accepted", "in_progress"] as const;
    for (const status of statuses) {
      const bookings = await ctx.db
        .query("bookings")
        .withIndex("by_status", (q) => q.eq("status", status as any))
        .collect();

      for (const booking of bookings) {
        const endDate = booking.endDate ?? booking.startDate ?? (booking as any).date;
        if (!endDate || endDate >= todayStr) continue;

        await ctx.db.patch(booking._id, {
          status: "needs_confirmation",
          updatedAt: Date.now(),
        } as any);
        await noticeNeedsConfirmation(ctx, booking);
      }
    }

    // Auto-confirm bookings in needs_confirmation for 7+ days
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const needsConfirm = await ctx.db
      .query("bookings")
      .withIndex("by_status", (q) => q.eq("status", "needs_confirmation" as any))
      .collect();
    for (const booking of needsConfirm) {
      if (booking.updatedAt && booking.updatedAt > sevenDaysAgo) continue;
      await ctx.db.patch(booking._id, {
        status: "completed",
        completedAt: Date.now(),
        autoConfirmed: true,
        updatedAt: Date.now(),
      } as any);
      // Se cerró sola: cuenta como servicio hecho (#45)
      await countCompletedBooking(ctx, booking.sitterId);
    }
  },
});
