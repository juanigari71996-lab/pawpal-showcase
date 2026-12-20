import { query, mutation, internalMutation } from "./_generated/server";
import { getAuthUserId } from "@convex-dev/auth/server";
import { v, ConvexError } from "convex/values";
import { Id } from "./_generated/dataModel";
import { resolveUser } from "./_helpers/auth";
import { refrescarExplorar } from "./explorar";
import { faltaPagoParaResena, AVISO_RESENA_SIN_PAGO } from "./_helpers/pagoReglas";

// Get reviews for a sitter with reviewer info
export const getReviewsForSitter = query({
  args: {
    sitterId: v.id("users"),
    limit: v.optional(v.number()),
    skip: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const reviews = await ctx.db
      .query("reviews")
      .withIndex("by_revieweeId", (q) => q.eq("revieweeId", args.sitterId))
      .collect();

    // Filter published reviews
    const publishedReviews = reviews.filter((r) => r.isPublished);

    // Get reviewer info and booking details for each review
    const enrichedReviews = await Promise.all(
      publishedReviews.map(async (review) => {
        const reviewer = await ctx.db.get(review.reviewerId);
        const booking = await ctx.db.get(review.bookingId);

        // Get pets via junction table
        let pets: Array<{ name: string }> = [];
        if (booking) {
          const bookingPets = await ctx.db
            .query("bookingPets")
            .withIndex("by_bookingId", (q) => q.eq("bookingId", booking._id))
            .collect();
          const petDocs = await Promise.all(
            bookingPets.map((bp) => ctx.db.get(bp.petId))
          );
          pets = petDocs
            .filter(Boolean)
            .map((p) => ({ name: p!.name }));
        }

        const service = booking ? await ctx.db.get(booking.serviceId) : null;

        return {
          _id: review._id,
          rating: review.rating,
          text: review.text,
          photoUrls: review.photoUrls,
          helpfulCount: review.helpfulCount,
          createdAt: review._creationTime,
          reviewer: {
            _id: reviewer!._id,
            name: reviewer?.name || "Usuario",
            avatarUrl: reviewer?.avatarUrl,
          },
          booking: {
            serviceName: service?.name || "Servicio",
            petName: pets[0]?.name || "Mascota",
          },
        };
      })
    );

    // Calculate breakdown
    const breakdown: Record<1 | 2 | 3 | 4 | 5, number> = {
      5: 0,
      4: 0,
      3: 0,
      2: 0,
      1: 0,
    };
    for (const review of publishedReviews) {
      const rating = Math.round(review.rating) as 1 | 2 | 3 | 4 | 5;
      if (rating >= 1 && rating <= 5) {
        breakdown[rating]++;
      }
    }

    // Calculate average
    const totalRating = publishedReviews.reduce((sum, r) => sum + r.rating, 0);
    const averageRating = publishedReviews.length > 0 ? totalRating / publishedReviews.length : 0;

    // Sort by most recent
    enrichedReviews.sort((a, b) => b.createdAt - a.createdAt);

    // Apply pagination
    const skip = args.skip ?? 0;
    const limit = args.limit ?? 20;
    const paginatedReviews = enrichedReviews.slice(skip, skip + limit);
    const hasMore = enrichedReviews.length > skip + limit;

    return {
      reviews: paginatedReviews,
      hasMore,
      breakdown,
      averageRating: Math.round(averageRating * 10) / 10,
      totalCount: publishedReviews.length,
    };
  },
});

// Get booking details for writing a review
export const getBookingForReview = query({
  args: {
    bookingId: v.id("bookings"),
  },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) return null;

    const booking = await ctx.db.get(args.bookingId);
    if (!booking) return null;

    // Verify user is a participant (owner or sitter)
    const isOwner = booking.ownerId === user._id;
    const isSitter = booking.sitterId === user._id;
    if (!isOwner && !isSitter) return null;

    // Allow reviews for completed, payout_pending, paid_out, needs_confirmation
    const reviewableStatuses = ["completed", "payout_pending", "paid_out", "needs_confirmation"];
    if (!reviewableStatuses.includes(booking.status)) return null;

    const owner = await ctx.db.get(booking.ownerId);
    const sitter = await ctx.db.get(booking.sitterId);
    const service = await ctx.db.get(booking.serviceId);

    // Get pets via junction table
    const bookingPets = await ctx.db
      .query("bookingPets")
      .withIndex("by_bookingId", (q) => q.eq("bookingId", args.bookingId))
      .collect();
    const pets = await Promise.all(
      bookingPets.map((bp) => ctx.db.get(bp.petId))
    );

    // Check if THIS user already reviewed
    const allReviews = await ctx.db
      .query("reviews")
      .withIndex("by_bookingId", (q) => q.eq("bookingId", args.bookingId))
      .collect();
    const existingReview = allReviews.find((r) => r.reviewerId === user._id);
    const counterpartyReview = allReviews.find((r) => r.reviewerId !== user._id);

    // The person being reviewed
    const reviewee = isOwner ? sitter : owner;

    return {
      booking: {
        _id: booking._id,
        startDate: booking.startDate,
        status: booking.status,
      },
      reviewee: {
        _id: reviewee!._id,
        name: reviewee?.name || (isOwner ? "Cuidador" : "Cliente"),
        avatarUrl: reviewee?.avatarUrl,
      },
      // Keep sitter for backwards compat
      sitter: {
        _id: sitter!._id,
        name: sitter?.name || "Cuidador",
        avatarUrl: sitter?.avatarUrl,
      },
      service: {
        name: service?.name || "Servicio",
      },
      reviewerRole: isOwner ? "owner" : "sitter",
      pets: pets.filter(Boolean).map((p) => ({ name: p!.name })),
      existingReview: existingReview?._id || null,
      counterpartyReviewed: !!counterpartyReview,
      // Fila D (23/11): el dueño califica cuando hay comprobante o el cuidador marcó "Recibido"
      faltaPago: isOwner && faltaPagoParaResena(booking),
    };
  },
});

// Create a review (bidirectional: both owner and sitter can review each other)
export const createReview = mutation({
  args: {
    bookingId: v.id("bookings"),
    rating: v.number(),
    text: v.string(),
    title: v.optional(v.string()),
    communicationRating: v.optional(v.number()),
    reliabilityRating: v.optional(v.number()),
    careQualityRating: v.optional(v.number()),
    photoUrls: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) throw new Error("Iniciá sesión para continuar");

    const booking = await ctx.db.get(args.bookingId);
    if (!booking) throw new Error("Reserva no encontrada");

    // Determine reviewer role and reviewee
    const isOwner = booking.ownerId === user._id;
    const isSitter = booking.sitterId === user._id;
    if (!isOwner && !isSitter) throw new Error("Solo los participantes pueden dejar reseñas");

    const reviewerRole = isOwner ? "owner" : "sitter";
    const revieweeId = isOwner ? booking.sitterId : booking.ownerId;

    // Verify booking is in a reviewable state: the service happened. "needs_confirmation" only
    // counts once the owner confirmed it took place.
    const reviewableStatuses = ["completed", "payout_pending", "paid_out"];
    const confirmedPastDate = booking.status === "needs_confirmation" && !!(booking as any).ownerConfirmedAt;
    if (!reviewableStatuses.includes(booking.status) && !confirmedPastDate) {
      throw new Error("Solo podés reseñar reservas completadas");
    }
    // Fila D (23/11): la reseña del dueño, solo de un servicio pagado (comprobante o "Recibido")
    if (isOwner && faltaPagoParaResena(booking)) {
      throw new ConvexError(AVISO_RESENA_SIN_PAGO);
    }

    // Check if this user already reviewed this booking
    const allBookingReviews = await ctx.db
      .query("reviews")
      .withIndex("by_bookingId", (q) => q.eq("bookingId", args.bookingId))
      .collect();
    const existingReview = allBookingReviews.find((r) => r.reviewerId === user._id);
    if (existingReview) throw new Error("Ya dejaste una reseña para esta reserva");

    if (args.rating < 1 || args.rating > 5) throw new Error("La calificación debe ser entre 1 y 5");
    if (args.text.length < 20) throw new Error("La reseña debe tener al menos 20 caracteres");

    const now = Date.now();

    // Check if the counterparty already reviewed
    const counterpartyReview = allBookingReviews.find((r) => r.reviewerId !== user._id);
    const bothReviewed = !!counterpartyReview;
    // Decisión de PM (03/11/2026, hallazgo #39): la reseña del dueño se ve apenas la publica.
    // La del cuidador sobre el dueño sigue esperando a las dos partes o 14 días.
    const publishNow = reviewerRole === "owner" || bothReviewed;

    const reviewId = await ctx.db.insert("reviews", {
      bookingId: args.bookingId,
      reviewerId: user._id,
      revieweeId,
      reviewerRole,
      rating: args.rating,
      title: args.title,
      text: args.text,
      communicationRating: args.communicationRating,
      reliabilityRating: args.reliabilityRating,
      careQualityRating: args.careQualityRating,
      photoUrls: args.photoUrls || [],
      isPublished: publishNow,
      publishedAt: publishNow ? now : undefined,
      isReported: false,
      helpfulCount: 0,
      createdAt: now,
      updatedAt: now,
    });

    // If both have now reviewed, publish both
    if (bothReviewed && counterpartyReview) {
      await ctx.db.patch(counterpartyReview._id, {
        isPublished: true,
        publishedAt: now,
        updatedAt: now,
      });
    }

    // Update sitter's rating (only count published reviews)
    const sitterUserId = booking.sitterId;
    const sitterProfile = await ctx.db
      .query("sitterProfiles")
      .withIndex("by_userId", (q) => q.eq("userId", sitterUserId))
      .first();

    if (sitterProfile) {
      const allSitterReviews = await ctx.db
        .query("reviews")
        .withIndex("by_revieweeId", (q) => q.eq("revieweeId", sitterUserId))
        .collect();
      const publishedReviews = allSitterReviews.filter((r) => r.isPublished);
      if (publishedReviews.length > 0) {
        const totalRating = publishedReviews.reduce((sum, r) => sum + r.rating, 0);
        await ctx.db.patch(sitterProfile._id, {
          rating: Math.round((totalRating / publishedReviews.length) * 10) / 10,
          reviewCount: publishedReviews.length,
          updatedAt: now,
        });
        await refrescarExplorar(ctx, sitterUserId);
      }
    }

    return reviewId;
  },
});

// Mark review as helpful
export const markHelpful = mutation({
  args: {
    reviewId: v.id("reviews"),
  },
  handler: async (ctx, args) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) throw new Error("Inicia sesión para continuar");

    const review = await ctx.db.get(args.reviewId);
    if (!review) throw new Error("Reseña no encontrada");

    // Dedup: check if user already voted
    const existingVote = await ctx.db
      .query("reviewHelpfulVotes")
      .withIndex("by_reviewId_userId", (q) =>
        q.eq("reviewId", args.reviewId).eq("userId", authUserId as Id<"users">)
      )
      .first();
    if (existingVote) return null; // silently ignore duplicate votes

    await ctx.db.insert("reviewHelpfulVotes", {
      reviewId: args.reviewId,
      userId: authUserId as Id<"users">,
      createdAt: Date.now(),
    });

    await ctx.db.patch(args.reviewId, {
      helpfulCount: review.helpfulCount + 1,
      updatedAt: Date.now(),
    });

    return null;
  },
});

// Sitter responds to a review
export const respondToReview = mutation({
  args: {
    reviewId: v.id("reviews"),
    response: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) throw new Error("No autenticado");
    const review = await ctx.db.get(args.reviewId);
    if (!review) throw new Error("Reseña no encontrada");
    if (review.revieweeId !== user._id) throw new Error("Solo podés responder reseñas dirigidas a vos");
    if ((review as any).response) throw new Error("Ya respondiste a esta reseña");
    if (args.response.length < 10) throw new Error("La respuesta debe tener al menos 10 caracteres");
    await ctx.db.patch(args.reviewId, {
      response: args.response,
      respondedAt: Date.now(),
      updatedAt: Date.now(),
    });
  },
});

// Report a review
export const reportReview = mutation({
  args: {
    reviewId: v.id("reviews"),
    reason: v.string(),
  },
  handler: async (ctx, args) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) throw new Error("Inicia sesión para continuar");

    const review = await ctx.db.get(args.reviewId);
    if (!review) throw new Error("Reseña no encontrada");

    await ctx.db.patch(args.reviewId, {
      isReported: true,
      reportReason: args.reason,
      updatedAt: Date.now(),
    });

    return null;
  },
});

// Auto-publish reviews after 14 days without counterparty response
export const autoPublishStaleReviews = internalMutation({
  args: {},
  handler: async (ctx) => {
    const cutoff = Date.now() - 14 * 24 * 60 * 60 * 1000;
    const unpublished = await ctx.db
      .query("reviews")
      .withIndex("by_isPublished", (q) => q.eq("isPublished", false))
      .collect();

    const now = Date.now();
    for (const review of unpublished) {
      const createdAt = review.createdAt ?? review._creationTime;
      // Las del dueño ya no esperan (#39): las que quedaron ocultas de antes se publican en la próxima pasada
      if (review.reviewerRole !== "owner" && createdAt > cutoff) continue;

      await ctx.db.patch(review._id, {
        isPublished: true,
        publishedAt: now,
        updatedAt: now,
      });

      // Update sitter rating if this is a review OF a sitter
      if (review.revieweeId) {
        const sitterProfile = await ctx.db
          .query("sitterProfiles")
          .withIndex("by_userId", (q) => q.eq("userId", review.revieweeId!))
          .first();
        if (sitterProfile) {
          const allReviews = await ctx.db
            .query("reviews")
            .withIndex("by_revieweeId", (q) => q.eq("revieweeId", review.revieweeId!))
            .collect();
          const published = allReviews.filter((r) => r.isPublished);
          if (published.length > 0) {
            const avg = published.reduce((s, r) => s + r.rating, 0) / published.length;
            await ctx.db.patch(sitterProfile._id, {
              rating: Math.round(avg * 10) / 10,
              reviewCount: published.length,
              updatedAt: now,
            });
            await refrescarExplorar(ctx, review.revieweeId!);
          }
        }
      }
    }
  },
});
