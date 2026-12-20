import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { Id } from "./_generated/dataModel";

const ALL_DOG_TAG_IDS = [
  "tranquilo", "energetico", "ansioso", "agresivo", "sociable", "timido",
  "necesidades_afuera", "necesidades_adentro", "avisa_para_salir",
  "facil_de_manejar", "tira_de_la_correa", "se_escapa", "no_le_gustan_otros_perros",
  "muerde", "ladra_mucho", "destructivo", "necesita_medicacion",
];

const COMPLETED_STATUSES = ["completed", "payout_pending", "paid_out"];

// Rate a pet after completing a booking. One rating per pet per booking (upsert).
export const ratePet = mutation({
  args: {
    petId: v.id("pets"),
    bookingId: v.id("bookings"),
    rating: v.number(),
    tags: v.optional(v.array(v.string())),
    comment: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) throw new Error("Debes iniciar sesión");

    // Validate rating range
    if (args.rating < 1 || args.rating > 5 || !Number.isInteger(args.rating)) {
      throw new Error("La calificación debe ser un número entero entre 1 y 5");
    }

    // Validate tags against allowed set
    if (args.tags) {
      for (const tag of args.tags) {
        if (!ALL_DOG_TAG_IDS.includes(tag)) {
          throw new Error(`Etiqueta no válida: ${tag}`);
        }
      }
    }

    // Verify booking exists and caller is the sitter
    const booking = await ctx.db.get(args.bookingId);
    if (!booking) throw new Error("Reserva no encontrada");
    if (booking.sitterId !== (authUserId as Id<"users">)) {
      throw new Error("Solo el cuidador de esta reserva puede calificar");
    }

    // Verify booking is completed
    if (!COMPLETED_STATUSES.includes(booking.status)) {
      throw new Error("Solo podés calificar mascotas de reservas completadas");
    }

    // Verify pet was part of this booking
    const bookingPet = await ctx.db
      .query("bookingPets")
      .withIndex("by_bookingId_and_petId", (q) =>
        q.eq("bookingId", args.bookingId).eq("petId", args.petId)
      )
      .first();
    if (!bookingPet) {
      throw new Error("Esta mascota no fue parte de la reserva");
    }

    const now = Date.now();

    // Upsert: check if rating already exists for this booking+pet
    const existing = await ctx.db
      .query("petRatings")
      .withIndex("by_bookingId_and_petId", (q) =>
        q.eq("bookingId", args.bookingId).eq("petId", args.petId)
      )
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, {
        rating: args.rating,
        tags: args.tags,
        comment: args.comment,
        updatedAt: now,
      });
      return existing._id;
    }

    return await ctx.db.insert("petRatings", {
      petId: args.petId,
      raterId: authUserId as Id<"users">,
      bookingId: args.bookingId,
      rating: args.rating,
      tags: args.tags,
      comment: args.comment,
      createdAt: now,
    });
  },
});

// Get ratings for a pet. Only accessible to sitters with a booking involving this pet.
// Intentional: sitters who already completed a booking can still see ratings (recurring clients).
export const getPetRatings = query({
  args: { petId: v.id("pets") },
  handler: async (ctx, args) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) return null;

    const callerId = authUserId as Id<"users">;

    // Verify caller is a sitter
    const user = await ctx.db.get(callerId);
    if (!user) return null;
    const roles: string[] = (user as any).roles ?? [user.role];
    if (!roles.includes("sitter")) return null;

    // Verify caller has at least one booking with this pet (any non-cancelled/declined status)
    const petBookings = await ctx.db
      .query("bookingPets")
      .withIndex("by_petId", (q) => q.eq("petId", args.petId))
      .collect();

    let hasRelation = false;
    for (const pb of petBookings) {
      const booking = await ctx.db.get(pb.bookingId);
      if (
        booking &&
        booking.sitterId === callerId &&
        booking.status !== "cancelled" &&
        booking.status !== "declined"
      ) {
        hasRelation = true;
        break;
      }
    }

    if (!hasRelation) return null;

    // Fetch all ratings for this pet (anonymous — no raterId exposed)
    const ratings = await ctx.db
      .query("petRatings")
      .withIndex("by_petId", (q) => q.eq("petId", args.petId))
      .collect();

    if (ratings.length === 0) {
      return { averageRating: 0, totalRatings: 0, tagCounts: {}, ratings: [] };
    }

    const totalRatings = ratings.length;
    const averageRating =
      Math.round((ratings.reduce((sum, r) => sum + r.rating, 0) / totalRatings) * 10) / 10;

    const tagCounts: Record<string, number> = {};
    for (const r of ratings) {
      if (r.tags) {
        for (const tag of r.tags) {
          tagCounts[tag] = (tagCounts[tag] || 0) + 1;
        }
      }
    }

    return {
      averageRating,
      totalRatings,
      tagCounts,
      ratings: ratings.map((r) => ({
        rating: r.rating,
        tags: r.tags,
        comment: r.comment,
        createdAt: r.createdAt,
      })),
    };
  },
});
