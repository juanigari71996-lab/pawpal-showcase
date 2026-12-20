import { query, mutation, internalMutation } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { Id } from "./_generated/dataModel";
import { resolveUser, getUserRoles, publicUser, stripSitterSecrets } from "./_helpers/auth";
import { todayLocal, acceptsDogSize } from "./_helpers/bookingRules";
import { cancelarSolicitudes } from "./vacaciones";
import { visibles, insigniaExplorar } from "./insignias";
import { buscarConIndice, refrescarExplorar } from "./explorar";

/** Minimum bio length to show up in Explorar. The signup form asks for the same. */
export const SITTER_BIO_MIN = 20;

/** Demo accounts created by convex/seed.ts (all use the @seed.pawpal.com domain). */
export function isSeedUser(user: any): boolean {
  return String(user?.email ?? "").toLowerCase().endsWith("@seed.pawpal.com");
}

/**
 * Why a sitter does not show up in Explorar, in words the sitter can act on.
 * Empty list = visible. Explorar and the sitter dashboard both use this, so they never disagree.
 */
/** PM 2026-11-09: DNI-verified sitters rank right after "Destacado" in Explorar (dniCampana.ts promises it). */
export const RANKING_VERIFICADOS = true;

export function visibilityGaps(
  user: any,
  profile: any,
  services: { isEnabled: boolean }[]
): { key: string; label: string; link: string }[] {
  const gaps: { key: string; label: string; link: string }[] = [];
  if (!user?.isActive) gaps.push({ key: "inactive", label: "Tu cuenta está desactivada. Escribinos a soporte.", link: "/help" });
  if (!profile) {
    gaps.push({ key: "profile", label: "Completá tu perfil de cuidador", link: "/sitter/profile" });
    return gaps;
  }
  if (!profile.isAvailable) gaps.push({ key: "available", label: "Activá tu disponibilidad", link: "/sitter/availability" });
  if (profile.isOnVacation) gaps.push({ key: "vacation", label: "Estás en modo vacaciones", link: "/sitter/availability" });
  if (!user.city) gaps.push({ key: "city", label: "Elegí tu ciudad para que los dueños de tu zona te encuentren", link: "/sitter/profile" });
  if (!user.avatarUrl) gaps.push({ key: "photo", label: "Subí una foto de perfil", link: "/sitter/profile" });
  const bioLength = (profile.bio ?? "").trim().length;
  if (bioLength < SITTER_BIO_MIN) {
    gaps.push({
      key: "bio",
      label: `Escribí una descripción de al menos ${SITTER_BIO_MIN} caracteres (hoy tiene ${bioLength})`,
      link: "/sitter/profile",
    });
  }
  if (!services.some((sv) => sv.isEnabled)) {
    gaps.push({ key: "service", label: "Activá al menos un servicio con su precio", link: "/sitter/services" });
  }
  return gaps;
}

/** For the sitter dashboard: am I visible in Explorar, and if not, what is missing. */
export const getMyVisibility = query({
  args: {},
  handler: async (ctx) => {
    const user = await resolveUser(ctx);
    if (!user || !getUserRoles(user).includes("sitter")) return null;
    const profile = await ctx.db
      .query("sitterProfiles")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .first();
    const services = await ctx.db
      .query("sitterServices")
      .withIndex("by_sitterId", (q) => q.eq("sitterId", user._id))
      .collect();
    const missing = visibilityGaps(user, profile, services);
    return { visible: missing.length === 0, missing };
  },
});

// Get sitter profile with user info
export const getSitterProfile = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    const user = await ctx.db.get(args.userId);
    if (!user) {
      return null;
    }

    const profile = await ctx.db
      .query("sitterProfiles")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .first();

    if (!profile) {
      return null;
    }

    // Get services
    const services = await ctx.db
      .query("sitterServices")
      .withIndex("by_sitterId", (q) => q.eq("sitterId", args.userId))
      .collect();

    // Get availability
    const availability = await ctx.db
      .query("sitterAvailability")
      .withIndex("by_sitterId", (q) => q.eq("sitterId", args.userId))
      .collect();

    // Get recent reviews
    const reviews = await ctx.db
      .query("reviews")
      .withIndex("by_revieweeId", (q) => q.eq("revieweeId", args.userId))
      .take(5);

    // Strip PII from user data for non-owners viewing the profile
    const authUserId = await getAuthUserId(ctx);
    const isOwnProfile = authUserId && (authUserId as Id<"users">) === args.userId;

    const safeUser = isOwnProfile ? user : publicUser(user);

    return {
      user: safeUser,
      // MercadoPago tokens never go to the client, not even to the sitter
      profile: stripSitterSecrets(profile),
      services,
      availability,
      reviews,
      // Insignias que eligió mostrar (o las primeras 3), de lo guardado en users (convex/insignias.ts)
      insignias: visibles(user, "cuidador"),
    };
  },
});

// Search sitters with filters
export const getSittersByLocation = query({
  args: {
    city: v.optional(v.string()),
    userLat: v.optional(v.number()),
    userLng: v.optional(v.number()),
    maxDistanceKm: v.optional(v.number()),
    // Búsqueda por radio sin ciudad (10/12, toda Argentina y Uruguay): los cuidadores sin punto en el mapa entran si su
    // ciudad está en esta lista (las ciudades dentro del radio, src/lib/busqueda-radio.ts). Hasta 40.
    ciudadesSinUbicacion: v.optional(v.array(v.string())),
    petType: v.optional(
      v.union(v.literal("dog"), v.literal("cat"), v.literal("other"))
    ),
    petSize: v.optional(
      v.union(v.literal("small"), v.literal("medium"), v.literal("large"))
    ),
    serviceType: v.optional(v.string()),
    minRating: v.optional(v.number()),
    limit: v.optional(v.number()),
    skip: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    // 23/11 (#68): con el índice de Explorar armado, lee solo lo que muestra (convex/explorar.ts).
    // Hasta que la primera reconstrucción termina, sigue la lectura completa de abajo.
    const rapido = await buscarConIndice(ctx, args);
    // Misma forma que la lectura completa (la tarjeta trae los mismos campos)
    if (rapido) return rapido as unknown as Awaited<ReturnType<typeof viejo>>;
    return await viejo();

    async function viejo() {
    const limit = args.limit ?? 20;
    const skip = args.skip ?? 0;

    // Solo se leen los usuarios que tienen perfil de cuidador (antes se leía la tabla users entera).
    // Así la consulta lee menos y los cambios de los dueños (ubicación, origen, etc.) no la vuelven a correr
    // para todos los que tienen Explorar abierto (medido 10/11: era lo que más gastaba de prod en el plan gratis).
    const allProfiles = await ctx.db.query("sitterProfiles").collect();
    const profileMap = new Map(allProfiles.map((p) => [p.userId as string, p]));
    const profileUsers = await Promise.all(allProfiles.map((p) => ctx.db.get(p.userId)));
    const vistos = new Set<string>();
    const sitterUsers = profileUsers
      .filter((u): u is NonNullable<typeof u> => u !== null)
      .filter((u) => !vistos.has(u._id as string) && (vistos.add(u._id as string), true))
      .filter((u) => getUserRoles(u).includes("sitter"))
      .sort((a, b) => a._creationTime - b._creationTime); // mismo orden que antes (por alta del usuario)

    // Prefetch services and badges to avoid N+1 queries
    const allServices = await ctx.db.query("sitterServices").collect();

    // Prefetch badge assignments + badge definitions
    const allBadgeAssignments = await ctx.db.query("sitterBadges").collect();
    const badgesBySitter = new Map<string, string[]>();
    const allBadges = await ctx.db.query("badges").collect();
    const badgeMap = new Map(allBadges.map((b) => [b._id as string, b]));
    for (const a of allBadgeAssignments) {
      const key = a.sitterId as string;
      if (!badgesBySitter.has(key)) badgesBySitter.set(key, []);
      badgesBySitter.get(key)!.push(a.badgeId as string);
    }
    const servicesBySitter = new Map<string, typeof allServices>();
    for (const s of allServices) {
      const key = s.sitterId as string;
      if (!servicesBySitter.has(key)) servicesBySitter.set(key, []);
      servicesBySitter.get(key)!.push(s);
    }

    const results = [];

    for (const user of sitterUsers) {
      if (args.city && user.city !== args.city) continue;
      if (!user.isActive) continue;
      // Demo profiles from convex/seed.ts never show to the public (PM 2026-11-07: only real sitters)
      if (isSeedUser(user)) continue;

      const profile = profileMap.get(user._id as string);
      if (!profile) continue;

      // Same rule the sitter sees in their dashboard ("qué te falta para aparecer")
      if (visibilityGaps(user, profile, servicesBySitter.get(user._id as string) ?? []).length > 0) {
        continue;
      }

      // Filter by pet type
      if (args.petType === "dog" && !profile.acceptsDogs) continue;
      if (args.petType === "cat" && !profile.acceptsCats) continue;
      // Perfiles viejos guardaron "otras mascotas" en acceptsOther (hallazgo #47)
      if (args.petType === "other" && ((profile as any).acceptsOtherPets ?? (profile as any).acceptsOther) !== true) continue;

      // Filter by pet size (for dogs)
      if (args.petType === "dog" && args.petSize && !acceptsDogSize(profile, args.petSize)) continue;

      // Filter by minimum rating
      if (args.minRating && profile.rating < args.minRating) {
        continue;
      }

      // Get services from prefetched map
      const services = servicesBySitter.get(user._id as string) ?? [];
      const enabledServices = services.filter((s) => s.isEnabled);
      if (enabledServices.length === 0) continue;

      // Filter by service type if provided (supports both old and new canonical codes)
      if (args.serviceType) {
        // Map old codes to new canonical for matching
        const OLD_TO_NEW: Record<string, string> = {
          walking: "paseo", visit: "visita", home_visit: "visita",
          home_care: "guarderia", daycare: "guarderia", overnight: "guarderia",
          boarding: "guarderia", training: "entrenamiento",
        };
        const canonicalFilter = OLD_TO_NEW[args.serviceType] ?? args.serviceType;
        const hasService = services.some(
          (s) => {
            const svcCanonical = OLD_TO_NEW[s.type] ?? s.type;
            return svcCanonical === canonicalFilter && s.isEnabled;
          }
        );
        if (!hasService) continue;
      }

      // Resolve badges for this sitter
      const badgeIds = badgesBySitter.get(user._id as string) ?? [];
      const sitterBadges = badgeIds
        .map((id) => badgeMap.get(id))
        .filter(Boolean)
        .map((b: any) => ({ name: b.name, emoji: b.emoji, color: b.color }));

      // Public search: no contact data, no ID documents, approximate location, no MP tokens
      results.push({
        user: publicUser(user),
        // Badge "Verificado" en la tarjeta de Explorar: sale del DNI aprobado (users.verificationStatus)
        profile: { ...stripSitterSecrets(profile), isVerified: (user as any).verificationStatus === "approved" },
        services: enabledServices,
        badges: sitterBadges,
        // Una insignia para la tarjeta (convex/insignias.ts), de lo ya guardado: no lee nada más
        insignia: insigniaExplorar(user),
      });
    }

    // Haversine distance helper (inline to avoid import issues in Convex)
    const haversineKm = (lat1: number, lng1: number, lat2: number, lng2: number) => {
      const R = 6371;
      const dLat = ((lat2 - lat1) * Math.PI) / 180;
      const dLng = ((lng2 - lng1) * Math.PI) / 180;
      const a = Math.sin(dLat / 2) ** 2 +
        Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
      return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
    };

    // Calculate distance from user if coords provided
    const hasUserCoords = args.userLat != null && args.userLng != null;
    const maxDist = args.maxDistanceKm ?? 50;
    let enriched = results.map((r) => {
      let distance: number | null = null;
      if (hasUserCoords && r.user.latitude != null && r.user.longitude != null) {
        distance = haversineKm(args.userLat!, args.userLng!, r.user.latitude, r.user.longitude);
      }
      return { ...r, distance };
    });

    // Filter by max distance if user coords are present
    if (hasUserCoords) {
      enriched = enriched.filter((r) => r.distance === null || r.distance <= maxDist);
    }

    // Sort: "Destacado" badge first, then DNI-verified (RANKING_VERIFICADOS), then by distance or rating
    const sortKey = (item: typeof enriched[0]) => {
      const dest = (item as any).badges?.some((b: any) => b.name === "Destacado");
      if (dest) return 0;
      return RANKING_VERIFICADOS && (item as any).profile?.isVerified ? 1 : 2;
    };

    if (hasUserCoords) {
      enriched.sort((a, b) => {
        const ka = sortKey(a), kb = sortKey(b);
        if (ka !== kb) return ka - kb;
        return (a.distance ?? 999) - (b.distance ?? 999);
      });
    } else {
      enriched.sort((a, b) => {
        const ka = sortKey(a), kb = sortKey(b);
        if (ka !== kb) return ka - kb;
        return b.profile.rating - a.profile.rating;
      });
    }

    // Apply pagination
    const page = enriched.slice(skip, skip + limit);
    const hasMore = enriched.length > skip + limit;

    return { sitters: page, hasMore, total: enriched.length };
    }
  },
});

// Create sitter profile
export const createSitterProfile = mutation({
  args: {
    userId: v.id("users"),
    bio: v.optional(v.string()),
    headline: v.optional(v.string()),
    experienceYears: v.number(),
    serviceRadius: v.number(),
    acceptsDogs: v.boolean(),
    acceptsCats: v.boolean(),
    acceptsOtherPets: v.boolean(),
    acceptsSmallDogs: v.boolean(),
    acceptsMediumDogs: v.boolean(),
    acceptsLargeDogs: v.boolean(),
    maxPetsPerBooking: v.optional(v.number()),
    hasYard: v.optional(v.boolean()),
    homeType: v.optional(v.string()),
    hasOtherPets: v.optional(v.boolean()),
    otherPetsDescription: v.optional(v.string()),
    instantBooking: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) throw new Error("Please sign in to continue");
    if ((authUserId as Id<"users">) !== args.userId) {
      throw new Error("Solo podés crear un perfil para tu propia cuenta");
    }

    const user = await ctx.db.get(args.userId);
    if (!user) {
      throw new Error("User not found");
    }

    const userRoles: string[] = getUserRoles(user);
    if (!userRoles.includes("sitter")) {
      throw new Error("User is not a sitter");
    }

    // Check if profile already exists
    const existingProfile = await ctx.db
      .query("sitterProfiles")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .first();

    if (existingProfile) {
      throw new Error("Sitter profile already exists");
    }

    const now = Date.now();
    const profileId = await ctx.db.insert("sitterProfiles", {
      userId: args.userId,
      bio: args.bio,
      headline: args.headline,
      experienceYears: args.experienceYears,
      serviceRadius: args.serviceRadius,
      isAvailable: true,
      instantBooking: args.instantBooking ?? false,
      acceptsDogs: args.acceptsDogs,
      acceptsCats: args.acceptsCats,
      acceptsOtherPets: args.acceptsOtherPets,
      acceptsSmallDogs: args.acceptsSmallDogs,
      acceptsMediumDogs: args.acceptsMediumDogs,
      acceptsLargeDogs: args.acceptsLargeDogs,
      maxPetsPerBooking: args.maxPetsPerBooking ?? 3,
      hasYard: args.hasYard ?? false,
      homeType: args.homeType,
      hasOtherPets: args.hasOtherPets ?? false,
      otherPetsDescription: args.otherPetsDescription,
      rating: 0,
      reviewCount: 0,
      responseRate: 100,
      completedBookings: 0,
      repeatClientRate: 0,
      totalEarnings: 0,
      galleryUrls: [],
      badge: "nuevo",
      updatedAt: now,
    });
    await refrescarExplorar(ctx, args.userId);

    return profileId;
  },
});

// Update sitter profile
export const updateSitterProfile = mutation({
  args: {
    userId: v.id("users"),
    bio: v.optional(v.string()),
    headline: v.optional(v.string()),
    experienceYears: v.optional(v.number()),
    serviceRadius: v.optional(v.number()),
    isAvailable: v.optional(v.boolean()),
    instantBooking: v.optional(v.boolean()),
    acceptsDogs: v.optional(v.boolean()),
    acceptsCats: v.optional(v.boolean()),
    acceptsOtherPets: v.optional(v.boolean()),
    acceptsSmallDogs: v.optional(v.boolean()),
    acceptsMediumDogs: v.optional(v.boolean()),
    acceptsLargeDogs: v.optional(v.boolean()),
    maxPetsPerBooking: v.optional(v.number()),
    hasYard: v.optional(v.boolean()),
    homeType: v.optional(v.string()),
    hasOtherPets: v.optional(v.boolean()),
    otherPetsDescription: v.optional(v.string()),
    responseTime: v.optional(v.string()),
    galleryUrls: v.optional(v.array(v.string())),
    paymentSplitUpfront: v.optional(v.number()),
    isOnVacation: v.optional(v.boolean()),
    vacationStart: v.optional(v.string()),
    vacationEnd: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) throw new Error("Debes iniciar sesion para continuar");

    // Verify the user is updating their own profile
    if (user._id !== args.userId) {
      throw new Error("Solo podes editar tu propio perfil");
    }

    const userRoles: string[] = getUserRoles(user);
    if (!userRoles.includes("sitter")) {
      throw new Error("Only sitters can update sitter profiles");
    }

    const profile = await ctx.db
      .query("sitterProfiles")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .first();

    if (!profile) {
      throw new Error("Sitter profile not found");
    }

    const { userId, ...updates } = args;
    const filteredUpdates = Object.fromEntries(
      Object.entries(updates).filter(([, value]) => value !== undefined)
    );
    // #58: ending vacation makes the sitter available again. The dashboard used to send the
    // availability it had before (already false, because turning vacation on switches it off),
    // so sitters stayed hidden from Explorar after a vacation. Older app builds still send that.
    if (args.isOnVacation === false) (filteredUpdates as any).isAvailable = true;
    // 23/11 (CUIDADOR-17): apagar las vacaciones (volvió antes) borra las fechas que quedaban, así el cron no las prende de nuevo
    if (args.isOnVacation === false && profile.isOnVacation && args.vacationStart === undefined && args.vacationEnd === undefined) {
      (filteredUpdates as any).vacationStart = undefined;
      (filteredUpdates as any).vacationEnd = undefined;
    }

    await ctx.db.patch(profile._id, {
      ...filteredUpdates,
      updatedAt: Date.now(),
    });
    await refrescarExplorar(ctx, args.userId);

    // Vacaciones prendidas con el interruptor (apps de antes del 23/11, sin fechas). Antes cancelaba TODO de hoy en
    // adelante, también reservas confirmadas y pagadas, con un solo toque (CUIDADOR-17). Ahora, solo cuando pasa de
    // apagado a prendido: cancela las solicitudes sin responder y deja las confirmadas, avisándole al cuidador.
    // El camino nuevo, con fechas y confirmación, es convex/vacaciones.ts.
    if (args.isOnVacation === true && !profile.isOnVacation) {
      const todayStr = todayLocal();
      await cancelarSolicitudes(ctx, user, args.vacationStart && args.vacationStart > todayStr ? args.vacationStart : todayStr, args.vacationEnd ?? null);
      const bookings = await ctx.db
        .query("bookings")
        .withIndex("by_sitterId", (q) => q.eq("sitterId", args.userId))
        .collect();
      const siguen = bookings.filter((b) => {
        if (!["accepted", "in_progress"].includes(b.status)) return false;
        const bDate = b.endDate ?? b.startDate ?? (b as any).date;
        return !!bDate && bDate >= todayStr;
      });
      if (siguen.length > 0) {
        const body =
          siguen.length === 1
            ? "Tu reserva confirmada sigue en pie: no la cancelamos. Si no vas a poder, cancelala desde Reservas y avisale al dueño por el chat."
            : `Tus ${siguen.length} reservas confirmadas siguen en pie: no las cancelamos. Si no vas a poder, cancelalas desde Reservas y avisale a cada dueño por el chat.`;
        await ctx.db.insert("notifications", {
          userId: args.userId,
          title: "Activaste el modo vacaciones",
          body,
          type: "vacaciones",
          link: "/sitter/bookings",
          isRead: false,
          updatedAt: Date.now(),
        } as any);
      }
    }

    return null;
  },
});

// Update sitter availability
export const updateAvailability = mutation({
  args: {
    sitterId: v.id("users"),
    availability: v.array(
      v.object({
        dayOfWeek: v.number(),
        startTime: v.string(),
        endTime: v.string(),
        isRecurring: v.optional(v.boolean()),
        specificDate: v.optional(v.string()),
        isAvailable: v.optional(v.boolean()),
      })
    ),
  },
  handler: async (ctx, args) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) throw new Error("Please sign in to continue");

    const user = await ctx.db.get(authUserId as Id<"users">);

    if (!user) throw new Error("User not found");

    // Verify the user is updating their own availability
    if (user._id !== args.sitterId) {
      throw new Error("You can only update your own availability");
    }

    const userRoles: string[] = getUserRoles(user);
    if (!userRoles.includes("sitter")) {
      throw new Error("Only sitters can update availability");
    }

    // Delete only recurring weekly slots — preserve non-recurring blocked dates
    const existingSlots = await ctx.db
      .query("sitterAvailability")
      .withIndex("by_sitterId", (q) => q.eq("sitterId", args.sitterId))
      .collect();

    for (const slot of existingSlots) {
      // Keep non-recurring blocked dates (isRecurring === false && isAvailable === false)
      if (slot.isRecurring !== false || slot.isAvailable !== false) {
        await ctx.db.delete(slot._id);
      }
    }

    const now = Date.now();

    // Insert new availability
    for (const slot of args.availability) {
      await ctx.db.insert("sitterAvailability", {
        sitterId: args.sitterId,
        dayOfWeek: slot.dayOfWeek,
        startTime: slot.startTime,
        endTime: slot.endTime,
        isRecurring: slot.isRecurring ?? true,
        specificDate: slot.specificDate,
        isAvailable: slot.isAvailable ?? true,
        updatedAt: now,
      });
    }

    // Check for accepted bookings that may conflict with new availability
    const newDays = new Set(args.availability.map((s) => s.dayOfWeek));
    const bookings = await ctx.db
      .query("bookings")
      .withIndex("by_sitterId", (q) => q.eq("sitterId", args.sitterId))
      .collect();
    const todayStr = new Date().toISOString().split("T")[0];
    let conflictCount = 0;
    for (const b of bookings) {
      if (!["accepted", "pending"].includes(b.status)) continue;
      const bDate = b.startDate ?? (b as any).date;
      if (!bDate || bDate < todayStr) continue;
      const bDay = new Date(bDate + "T12:00:00").getDay();
      if (!newDays.has(bDay)) conflictCount++;
    }

    return { conflictCount };
  },
});

// Get blocked dates for a sitter
export const getBlockedDates = query({
  args: { sitterId: v.id("users") },
  handler: async (ctx, args) => {
    const slots = await ctx.db
      .query("sitterAvailability")
      .withIndex("by_sitterId", (q) => q.eq("sitterId", args.sitterId))
      .collect();

    return slots
      .filter((s) => !s.isRecurring && s.isAvailable === false && s.specificDate)
      .map((s) => ({ _id: s._id, date: s.specificDate! }));
  },
});

// Add a blocked date
export const addBlockedDate = mutation({
  args: {
    sitterId: v.id("users"),
    date: v.string(), // "YYYY-MM-DD"
  },
  handler: async (ctx, args) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) throw new Error("Please sign in to continue");

    const user = await ctx.db.get(authUserId as Id<"users">);
    if (!user) throw new Error("User not found");

    if (user._id !== args.sitterId) throw new Error("You can only block your own dates");

    // Avoid duplicates — use sitter-scoped index instead of global date scan
    const existing = await ctx.db
      .query("sitterAvailability")
      .withIndex("by_sitterId", (q) => q.eq("sitterId", args.sitterId))
      .collect();

    const alreadyBlocked = existing.find(
      (s) => s.specificDate === args.date && s.isAvailable === false
    );
    if (alreadyBlocked) return alreadyBlocked._id;

    return await ctx.db.insert("sitterAvailability", {
      sitterId: args.sitterId,
      dayOfWeek: new Date(args.date).getDay(),
      startTime: "00:00",
      endTime: "23:59",
      isRecurring: false,
      specificDate: args.date,
      isAvailable: false,
      updatedAt: Date.now(),
    });
  },
});

// Remove a blocked date
export const removeBlockedDate = mutation({
  args: { slotId: v.id("sitterAvailability") },
  handler: async (ctx, args) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) throw new Error("Please sign in to continue");

    const user = await ctx.db.get(authUserId as Id<"users">);
    if (!user) throw new Error("User not found");

    const slot = await ctx.db.get(args.slotId);
    if (!slot) throw new Error("Date not found");
    if (slot.sitterId !== user._id) throw new Error("Not authorized");

    await ctx.db.delete(args.slotId);
    return null;
  },
});

// Helper: compute badge based on bookings and rating
function computeBadge(completedBookings: number, rating: number): string {
  if (completedBookings >= 50 && rating >= 4.9) return "elite";
  if (completedBookings >= 25 && rating >= 4.8) return "oro";
  if (completedBookings >= 10 && rating >= 4.5) return "plata";
  if (completedBookings >= 3 && rating >= 4.0) return "bronce";
  return "nuevo";
}

// Recalculate and store badge after a review or booking change
export const recalculateBadge = internalMutation({
  args: { sitterId: v.id("users") },
  handler: async (ctx, args) => {
    const profile = await ctx.db
      .query("sitterProfiles")
      .withIndex("by_userId", (q) => q.eq("userId", args.sitterId))
      .first();
    if (!profile) return;
    const badge = computeBadge(profile.completedBookings ?? 0, profile.rating ?? 0);
    if (badge !== profile.badge) {
      await ctx.db.patch(profile._id, { badge, updatedAt: Date.now() });
    }
    // Corre después de cada reseña o reserva: el puntaje de Explorar queda al día
    await refrescarExplorar(ctx, args.sitterId);
  },
});


/**
 * One-off for #58 (2026-11-07): sitters left hidden by the vacation bug get their "Disponible" back.
 * Only profiles with isAvailable === false and vacation off. dryRun lists them without changing anything.
 */
export const restoreAvailabilityBug58 = internalMutation({
  args: { dryRun: v.boolean() },
  handler: async (ctx, args) => {
    const profiles = await ctx.db.query("sitterProfiles").collect();
    const hit = profiles.filter((p: any) => p.isAvailable === false && !p.isOnVacation);
    if (!args.dryRun) {
      for (const p of hit) await ctx.db.patch(p._id, { isAvailable: true, updatedAt: Date.now() });
    }
    return hit.map((p: any) => String(p.userId));
  },
});
