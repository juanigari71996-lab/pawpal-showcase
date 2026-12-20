import {
  action,
  internalMutation,
  internalQuery,
  query,
} from "./_generated/server";
import { Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";

// ── Internal helpers ──────────────────────────────────────────────────────────

export const getBookingForPayment = internalQuery({
  args: { bookingId: v.id("bookings") },
  handler: async (ctx, args) => {
    const booking = await ctx.db.get(args.bookingId);
    if (!booking) return null;

    const owner = await ctx.db.get(booking.ownerId);
    const sitter = await ctx.db.get(booking.sitterId);
    const service = await ctx.db.get(booking.serviceId);

    const bookingPets = await ctx.db
      .query("bookingPets")
      .withIndex("by_bookingId", (q) => q.eq("bookingId", args.bookingId))
      .collect();

    // Fetch sitter's MP Marketplace status for payment splitting
    const sitterProfile = await ctx.db
      .query("sitterProfiles")
      .withIndex("by_userId", (q) => q.eq("userId", booking.sitterId))
      .first();

    return {
      ...booking,
      owner: owner!,
      sitter: sitter!,
      service: service!,
      petsCount: bookingPets.length,
      sitterMpConnected: !!(sitterProfile as any)?.mpConnected,
      sitterMpUserId: (sitterProfile as any)?.mpUserId ?? null,
    };
  },
});

export const savePreference = internalMutation({
  args: {
    bookingId: v.id("bookings"),
    payerId: v.id("users"),
    payeeId: v.id("users"),
    amount: v.number(),
    platformFee: v.number(),
    sitterPayout: v.number(),
    mpPreferenceId: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("payments")
      .withIndex("by_bookingId", (q) => q.eq("bookingId", args.bookingId))
      .first();

    const now = Date.now();

    if (existing) {
      await ctx.db.patch(existing._id, {
        mpPreferenceId: args.mpPreferenceId,
        status: "pending",
        updatedAt: now,
      });
      return existing._id;
    }

    return await ctx.db.insert("payments", {
      bookingId: args.bookingId,
      payerId: args.payerId,
      payeeId: args.payeeId,
      amount: args.amount,
      platformFee: args.platformFee,
      sitterPayout: args.sitterPayout,
      currency: "ARS",
      paymentMethod: "mercadopago",
      status: "pending",
      mpPreferenceId: args.mpPreferenceId,
      updatedAt: now,
    });
  },
});

// Called by the MP webhook when a payment status changes.
export const markPaymentCompleted = internalMutation({
  args: {
    bookingId: v.string(),
    mpPaymentId: v.string(),
    mpStatus: v.string(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();

    // Use indexed lookup instead of full table scan
    const bookingId = args.bookingId as Id<"bookings">;
    const payment = await ctx.db
      .query("payments")
      .withIndex("by_bookingId", (q) => q.eq("bookingId", bookingId))
      .first();

    const dbStatus =
      args.mpStatus === "approved"
        ? "completed"
        : args.mpStatus === "in_process" || args.mpStatus === "pending"
          ? "processing"
          : "failed";

    // Idempotency: skip if this exact payment was already processed
    if (payment && payment.mpPaymentId === args.mpPaymentId && payment.status === "completed") {
      return;
    }

    if (payment) {
      await ctx.db.patch(payment._id, {
        mpPaymentId: args.mpPaymentId,
        mpStatus: args.mpStatus,
        status: dbStatus,
        paidAt: args.mpStatus === "approved" ? now : undefined,
        updatedAt: now,
      });
    }

    // On approval: advance booking to in_progress and notify both parties
    if (args.mpStatus === "approved") {
      const booking = await ctx.db.get(bookingId);

      if (booking && (booking.status === "accepted" || booking.status === "pending")) {
        await ctx.db.patch(booking._id, {
          status: "in_progress",
          paymentStatus: "paid",
          updatedAt: now,
        });

        // Notify sitter: payment confirmed, service starts
        await ctx.db.insert("notifications", {
          userId: booking.sitterId,
          title: "¡Pago recibido!",
          body: "El dueño completó el pago. El servicio ha comenzado.",
          type: "payment_confirmed",
          link: "/sitter/bookings",
          isRead: false,
          updatedAt: now,
        });

        // Notify owner: payment confirmed
        await ctx.db.insert("notifications", {
          userId: booking.ownerId,
          title: "Pago confirmado",
          body: "Tu pago fue procesado exitosamente. El servicio está en curso.",
          type: "payment_confirmed",
          link: "/owner/bookings",
          isRead: false,
          updatedAt: now,
        });

        // Send payment confirmation email to owner
        await ctx.scheduler.runAfter(0, internal.emails.sendPaymentConfirmedToOwner, {
          bookingId: booking._id,
        });
      }
    }
  },
});

// Release payout to sitter after owner confirms (or auto-confirm fires).
export const releasePayout = internalMutation({
  args: {
    bookingId: v.id("bookings"),
    autoConfirmed: v.boolean(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();

    const booking = await ctx.db.get(args.bookingId);
    if (!booking) return;
    if (booking.status === "payout_pending" || booking.status === "paid_out") return; // already processed

    // Atomic transition: completed → paid_out (skip intermediate payout_pending)
    await ctx.db.patch(args.bookingId, {
      status: "paid_out",
      ownerConfirmedAt: args.autoConfirmed ? undefined : now,
      payoutStatus: "released",
      payoutReleasedAt: now,
      updatedAt: now,
    });

    // Update payment record
    const payment = await ctx.db
      .query("payments")
      .withIndex("by_bookingId", (q) => q.eq("bookingId", args.bookingId))
      .first();

    if (payment) {
      await ctx.db.patch(payment._id, {
        status: "completed",
        payoutAt: now,
        updatedAt: now,
      });
    } else {
      // Create payment record if it doesn't exist (cash/non-MP bookings)
      await ctx.db.insert("payments", {
        bookingId: args.bookingId,
        payerId: booking.ownerId,
        payeeId: booking.sitterId,
        amount: booking.totalPrice,
        platformFee: booking.platformFee,
        sitterPayout: booking.totalPrice - booking.platformFee,
        currency: booking.currency ?? "ARS",
        // Cash bookings stay "cash" so admin numbers don't count them as Mercado Pago (#44)
        paymentMethod: (booking as any).paymentMethod === "mercadopago" ? "mercadopago" : "cash",
        status: "completed",
        payoutAt: now,
        updatedAt: now,
      });
    }

    // Update sitter profile stats
    const sitterProfile = await ctx.db
      .query("sitterProfiles")
      .withIndex("by_userId", (q) => q.eq("userId", booking.sitterId))
      .first();

    if (sitterProfile) {
      await ctx.db.patch(sitterProfile._id, {
        totalEarnings:
          (sitterProfile.totalEarnings ?? 0) +
          (booking.totalPrice - booking.platformFee),
        updatedAt: now,
      });
    }

    // Notify sitter: payout released (cash: nothing to release, the owner paid in hand — #42)
    const confirmedBy = args.autoConfirmed
      ? "confirmación automática"
      : "el dueño";
    const isCash = (booking as any).paymentMethod !== "mercadopago";
    await ctx.db.insert("notifications", {
      userId: booking.sitterId,
      title: isCash ? "Servicio confirmado" : "¡Cobro liberado!",
      body: isCash
        ? `El servicio quedó confirmado (${confirmedBy}). Ya figura en tus ganancias.`
        : `Tu pago fue liberado por ${confirmedBy}. Podés ver el monto en tus ganancias.`,
      type: "payout_released",
      link: "/sitter/earnings",
      isRead: false,
      updatedAt: now,
    });

    // Send payout email to sitter
    await ctx.scheduler.runAfter(0, internal.emails.sendPayoutReleasedToSitter, {
      bookingId: args.bookingId,
    });
  },
});

// ── Public action: create MP Checkout Pro preference ─────────────────────────

export const createPreference = action({
  args: { bookingId: v.id("bookings") },
  handler: async (
    ctx,
    args
  ): Promise<{ preferenceId: string; initPoint: string }> => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) throw new Error("Debes iniciar sesión para continuar");

    const booking = await ctx.runQuery(
      internal.payments.getBookingForPayment,
      { bookingId: args.bookingId }
    );

    if (!booking) throw new Error("Reserva no encontrada");
    if (booking.owner._id.toString() !== authUserId.toString())
      throw new Error("No autorizado");

    const accessToken = process.env.MP_ACCESS_TOKEN;
    if (!accessToken) throw new Error("MercadoPago no configurado");

    const appUrl = process.env.APP_URL;
    if (!appUrl) throw new Error("APP_URL no configurado");
    const convexSiteUrl = process.env.CONVEX_SITE_URL;
    if (!convexSiteUrl) throw new Error("CONVEX_SITE_URL no configurado");

    const serviceName =
      (booking.service as { name?: string })?.name ?? "Servicio";
    const sitterName = booking.sitter.name;
    const petsLabel = `${booking.petsCount} mascota${booking.petsCount !== 1 ? "s" : ""}`;

    // Prices in DB are stored in full ARS units (not cents) — send directly to MP
    const unitPrice = booking.totalPrice;

    // Check if sitter has MP Marketplace connected for automatic split
    const mpMarketplaceToken = process.env.MP_MARKETPLACE_ACCESS_TOKEN;
    const sitterMpUserId = (booking as any)?.sitterMpUserId;
    const sitterMpConnected = (booking as any)?.sitterMpConnected;
    const useMarketplaceSplit = !!(mpMarketplaceToken && sitterMpConnected && sitterMpUserId);

    // Configurable fee: MP_MARKETPLACE_FEE_PERCENT (0–100, default 0 = sitter keeps 100%)
    const feePercentRaw = process.env.MP_MARKETPLACE_FEE_PERCENT;
    const feePercent = (feePercentRaw && !isNaN(Number(feePercentRaw)))
      ? Math.max(0, Math.min(100, Number(feePercentRaw)))
      : 0;

    const preference: Record<string, unknown> = {
      items: [
        {
          id: args.bookingId as string,
          title: `PawPal – ${serviceName} con ${sitterName}`,
          description: `Servicio para ${petsLabel}`,
          quantity: 1,
          currency_id: "ARS",
          unit_price: unitPrice,
        },
      ],
      payer: {
        name: booking.owner.name,
        email: booking.owner.email,
      },
      back_urls: {
        success: `${appUrl}/booking/success?id=${args.bookingId}`,
        failure: `${appUrl}/booking/payment-failed?id=${args.bookingId}`,
        pending: `${appUrl}/booking/success?id=${args.bookingId}`,
      },
      notification_url: `${convexSiteUrl}/mercadopago/webhook`,
      external_reference: args.bookingId as string,
      statement_descriptor: "PAWPAL",
    };

    // Apply Marketplace split: sitter receives (100-fee)%, PawPal keeps fee%
    if (useMarketplaceSplit) {
      preference.collector_id = Number(sitterMpUserId);
      const marketplaceFee = feePercent > 0 ? Math.round(unitPrice * feePercent / 100) : 0;
      if (marketplaceFee > 0) {
        preference.marketplace_fee = marketplaceFee;
      }
      // Payment split details available in Convex dashboard logs if needed
    }

    // Use marketplace token if split is active, otherwise normal access token
    const authToken = useMarketplaceSplit ? mpMarketplaceToken : accessToken;

    const response = await fetch(
      "https://api.mercadopago.com/checkout/preferences",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(preference),
      }
    );

    if (!response.ok) {
      const err = (await response.json().catch(() => ({}))) as {
        message?: string;
      };
      throw new Error(
        `Error MercadoPago: ${err.message ?? response.statusText}`
      );
    }

    const data = (await response.json()) as {
      id: string;
      init_point: string;
      sandbox_init_point: string;
    };

    await ctx.runMutation(internal.payments.savePreference, {
      bookingId: args.bookingId,
      payerId: booking.ownerId,
      payeeId: booking.sitterId,
      amount: booking.totalPrice,
      platformFee: booking.platformFee,
      sitterPayout: booking.totalPrice - booking.platformFee,
      mpPreferenceId: data.id,
    });

    return {
      preferenceId: data.id,
      initPoint: data.init_point ?? data.sandbox_init_point,
    };
  },
});

// ── Public query: get payment record for a booking ───────────────────────────

export const getPaymentByBooking = query({
  args: { bookingId: v.id("bookings") },
  handler: async (ctx, args) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) return null;

    let user = await ctx.db.get(authUserId as Id<"users">);
    if (!user) {
      user = await ctx.db
        .query("users")
        .withIndex("by_authId", (q) => q.eq("authId", authUserId as string))
        .first();
    }
    if (!user) return null;

    const booking = await ctx.db.get(args.bookingId);
    if (!booking) return null;

    if (booking.ownerId !== user._id && booking.sitterId !== user._id)
      return null;

    return ctx.db
      .query("payments")
      .withIndex("by_bookingId", (q) => q.eq("bookingId", args.bookingId))
      .first();
  },
});
