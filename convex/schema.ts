import { defineSchema, defineTable } from "convex/server";
import { authTables } from "@convex-dev/auth/server";
import { v } from "convex/values";

// Booking status enum values
const bookingStatusValidator = v.union(
  v.literal("pending"),
  v.literal("accepted"),
  v.literal("declined"),
  v.literal("cancelled"),
  v.literal("in_progress"),
  v.literal("completed"),   // sitter marked done, owner confirmation window open
  v.literal("needs_confirmation"), // past end date, waiting owner to confirm service happened
  v.literal("disputed"),    // owner reported a problem
  v.literal("payout_pending"), // owner confirmed (or auto-confirmed), payout queued
  v.literal("paid_out")    // payout released to sitter
);

// Payment status enum values
const paymentStatusValidator = v.union(
  v.literal("pending"),
  v.literal("processing"),
  v.literal("completed"),
  v.literal("failed"),
  v.literal("refunded")
);

// Service type enum values (canonical taxonomy)
// New canonical: guarderia (with subcategory), paseo, visita, entrenamiento
// Old codes kept for backwards compat during migration: walking, visit, home_visit, home_care, daycare, overnight, boarding, training
export const serviceTypeValidator = v.union(
  // New canonical
  v.literal("guarderia"),
  v.literal("paseo"),
  v.literal("visita"),
  v.literal("entrenamiento"),
  // Old (kept for migration, will be cleaned up)
  v.literal("walking"),
  v.literal("visit"),
  v.literal("home_visit"),
  v.literal("home_care"),
  v.literal("daycare"),
  v.literal("overnight"),
  v.literal("boarding"),
  v.literal("training")
);

// Pet type enum values
const petTypeValidator = v.union(
  v.literal("dog"),
  v.literal("cat"),
  v.literal("other")
);

// Pet size enum values
const petSizeValidator = v.union(
  v.literal("small"),
  v.literal("medium"),
  v.literal("large")
);

// User role enum values
const userRoleValidator = v.union(
  v.literal("owner"),
  v.literal("sitter"),
  v.literal("admin")
);

// Verification type enum values
const verificationTypeValidator = v.union(
  v.literal("identity"),
  v.literal("phone"),
  v.literal("email"),
  v.literal("background_check")
);

// Verification status enum values
const verificationStatusValidator = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("rejected")
);

export default defineSchema({
  // Auth tables from Convex Auth
  ...authTables,

  // ============================================
  // USERS TABLE
  // Base user information for all user types
  // ============================================
  users: defineTable({
    // Link to Convex Auth
    authId: v.optional(v.string()),
    
    // Basic info
    email: v.string(),
    name: v.string(),
    phone: v.optional(v.string()),
    avatarUrl: v.optional(v.string()),
    
    // DEPRECATED: use roles array instead. Kept for Convex schema compat.
    role: userRoleValidator,

    // Source of truth for all roles this user has
    roles: v.optional(v.array(userRoleValidator)),

    // Which dashboard/mode the user is currently viewing
    activeMode: v.optional(v.union(
      v.literal("owner"), v.literal("sitter"), v.literal("business"), v.literal("admin")
    )),

    // Location
    city: v.optional(v.string()),
    address: v.optional(v.string()),
    latitude: v.optional(v.number()),
    longitude: v.optional(v.number()),
    locationSource: v.optional(v.union(v.literal("geolocation"), v.literal("manual"), v.literal("places"))),
    locationUpdatedAt: v.optional(v.number()),

    // Auth provider tracking
    authProvider: v.optional(v.string()),           // "password" | "google" | "both"
    needsRoleConfirmation: v.optional(v.boolean()), // true if Google signup from login page (no role specified)

    // Status
    isActive: v.boolean(),
    deletedAt: v.optional(v.number()),
    welcomeEmailSentAt: v.optional(v.number()), // convex/bienvenida.ts: welcome email sent once
    isEmailVerified: v.optional(v.boolean()),
    isPhoneVerified: v.optional(v.boolean()),

    // Identity verification (manual via admin)
    verificationStatus: v.optional(v.union(
      v.literal("none"), v.literal("pending"), v.literal("approved"), v.literal("rejected")
    )),
    verificationDniFront: v.optional(v.id("_storage")),
    verificationDniBack: v.optional(v.id("_storage")),
    verificationSelfie: v.optional(v.id("_storage")),
    verificationSubmittedAt: v.optional(v.number()),
    verificationReviewedAt: v.optional(v.number()),
    verificationReviewedBy: v.optional(v.id("users")),
    verificationRejectionReason: v.optional(v.string()),

    // Timestamps
    lastLoginAt: v.optional(v.number()),
    updatedAt: v.optional(v.number()),
    createdAt: v.optional(v.number()), // old field

    // De qué campaña llegó (convex/origen.ts): la primera visita a /bienvenido en el navegador donde creó la cuenta
    origen: v.optional(v.object({
      source: v.string(),
      medium: v.string(),
      campaign: v.string(),
      landing: v.optional(v.string()),
      visitaEn: v.number(),
      guardadoEn: v.number(),
    })),

    // Insignias (convex/insignias.ts): ganadas con su fecha, las ya avisadas en la campanita y las que eligió mostrar (hasta 3; sin dato = las primeras 3)
    insigniasGanadas: v.optional(v.array(v.object({ id: v.string(), en: v.number() }))),
    insigniasAvisadas: v.optional(v.array(v.string())),
    insigniasElegidas: v.optional(v.array(v.string())),

    // Competencia "Premium gratis" (convex/competencia.ts): perfil de cuidador o de negocio con el que llegó por primera
    // vez a la web (link compartido) antes de crear la cuenta. Suma puntos a ese perfil si el dueño carga una mascota.
    traidoPor: v.optional(v.object({
      tipo: v.union(v.literal("cuidador"), v.literal("negocio")),
      id: v.string(),
      visitaEn: v.number(),
      guardadoEn: v.number(),
      // "link": abrió la web en ese perfil; "contacto": se registró (en la app) y le escribió o le reservó primero
      via: v.optional(v.union(v.literal("link"), v.literal("contacto"))),
    })),
  })
    .index("by_traidoPor", ["traidoPor.id"])
    .index("by_authId", ["authId"])
    .index("email", ["email"])
    .index("phone", ["phone"])
    .index("by_role", ["role"])
    .index("by_city", ["city"]),

  // ============================================
  // OWNER PROFILES TABLE
  // Extended information for pet owners (1:1 with users)
  // ============================================
  ownerProfiles: defineTable({
    // Foreign key to users table
    userId: v.id("users"),
    
    // Emergency contact
    emergencyContactName: v.optional(v.string()),
    emergencyContactPhone: v.optional(v.string()),
    emergencyContactRelation: v.optional(v.string()),
    
    // Preferences
    preferredPaymentMethod: v.optional(v.string()),
    notificationPreferences: v.optional(v.object({
      email: v.boolean(),
      push: v.boolean(),
      sms: v.boolean(),
    })),
    
    // Stats (denormalized for performance)
    totalBookings: v.optional(v.number()),
    totalSpent: v.optional(v.number()),
    
    // Timestamps
    updatedAt: v.optional(v.number()),
  })
    .index("by_userId", ["userId"]),

  // ============================================
  // SITTER PROFILES TABLE
  // Extended information for pet sitters (1:1 with users)
  // ============================================
  sitterProfiles: defineTable({
    // Foreign key to users table
    userId: v.id("users"),
    
    // Profile info
    bio: v.optional(v.string()),
    headline: v.optional(v.string()),
    experienceYears: v.number(),
    
    // Service area
    serviceRadius: v.number(), // in kilometers
    
    // Availability status
    isAvailable: v.boolean(),
    instantBooking: v.optional(v.boolean()), // Can accept bookings without approval
    
    // Pet preferences
    acceptsDogs: v.boolean(),
    acceptsCats: v.boolean(),
    acceptsOtherPets: v.optional(v.boolean()),
    acceptsOther: v.optional(v.boolean()), // old field
    acceptsSmallDogs: v.boolean(),
    acceptsMediumDogs: v.boolean(),
    acceptsLargeDogs: v.boolean(),
    maxPetsPerBooking: v.optional(v.number()),
    
    // Home info (for boarding/daycare)
    hasYard: v.optional(v.boolean()),
    homeType: v.optional(v.string()), // apartment, house, farm
    hasOtherPets: v.optional(v.boolean()),
    otherPetsDescription: v.optional(v.string()),
    
    // Ratings (denormalized for performance)
    rating: v.number(),
    reviewCount: v.number(),
    responseRate: v.optional(v.number()), // percentage
    responseTime: v.optional(v.string()), // e.g., "< 1 hora"
    
    // Stats (denormalized for performance)
    completedBookings: v.number(),
    repeatClientRate: v.number(), // percentage
    totalEarnings: v.optional(v.number()),
    
    // Gallery
    galleryUrls: v.array(v.string()),

    // Payment split: % paid upfront at booking (rest paid on completion). Default 50.
    paymentSplitUpfront: v.optional(v.number()),

    // Set at sitter signup (authFunctions.addRoleToUser)
    basePrice: v.optional(v.number()),
    availability: v.optional(v.array(v.string())), // weekdays chosen at signup

    // Vacation mode
    isOnVacation: v.optional(v.boolean()),
    vacationStart: v.optional(v.string()),   // "YYYY-MM-DD"
    vacationEnd: v.optional(v.string()),     // "YYYY-MM-DD"

    // Promoted (admin-controlled)
    isPromoted: v.optional(v.boolean()),
    promotedUntil: v.optional(v.number()),  // timestamp

    // Achievement badge (computed from stats)
    badge: v.optional(v.string()), // "nuevo" | "bronce" | "plata" | "oro" | "elite"

    // MercadoPago Marketplace integration
    mpConnected: v.optional(v.boolean()),
    mpAccessToken: v.optional(v.string()),
    mpRefreshToken: v.optional(v.string()),
    mpUserId: v.optional(v.string()),
    mpConnectedAt: v.optional(v.number()),
    mpTokenExpiresAt: v.optional(v.number()),

    // Pago directo (sin Mercado Pago conectado): el dueño le paga al cuidador por transferencia o con su link de MP.
    // Solo lo ve el dueño de una reserva aceptada (pagoDirecto.datosParaPagar). PawPal no toca la plata.
    cobroAlias: v.optional(v.string()),   // alias, CBU o CVU
    cobroLink: v.optional(v.string()),    // link de pago de Mercado Pago (https)
    cobroTitular: v.optional(v.string()), // nombre que figura en la cuenta, para que el dueño lo reconozca
    cobroUsdt: v.optional(v.string()),    // dirección USDT
    cobroUsdtRed: v.optional(v.string()), // "TRC20" | "BEP20" | "ERC20" | "POLYGON" | "SOLANA"
    cobroEfectivo: v.optional(v.boolean()), // acepta efectivo (sin dato = sí)

    // Timestamps
    updatedAt: v.number(),
  })
    .index("by_userId", ["userId"])
    .index("by_rating", ["rating"])
    .index("by_isAvailable", ["isAvailable"])
    .index("by_isPromoted", ["isPromoted"])
    // Vacaciones con fechas (convex/vacaciones.ts): el cron diario lee solo los que tienen fecha de vuelta
    .index("by_vacationEnd", ["vacationEnd"]),

  // ============================================
  // PETS TABLE
  // Pet information (many:1 with owner users)
  // ============================================
  pets: defineTable({
    // Foreign key to users table (owner)
    ownerId: v.id("users"),
    
    // Basic info
    name: v.string(),
    type: petTypeValidator,
    breed: v.optional(v.string()),
    age: v.optional(v.number()), // in years
    size: petSizeValidator,
    weight: v.optional(v.number()), // in kg
    gender: v.optional(v.union(v.literal("male"), v.literal("female"), v.literal("unknown"))),
    
    // Health & care
    isNeutered: v.optional(v.boolean()),
    temperament: v.optional(v.string()),
    medicalNotes: v.optional(v.string()),
    allergies: v.optional(v.string()),
    medications: v.optional(v.string()),
    feedingInstructions: v.optional(v.string()),
    walkingNeeds: v.optional(v.string()),
    specialNeeds: v.optional(v.string()),
    
    // Vaccination status
    isVaccinated: v.optional(v.boolean()),
    vaccinationNotes: v.optional(v.string()),
    
    // Photo — store the Convex storageId as the source of truth;
    // photoUrl is a legacy fallback for records created before storageId support.
    photoStorageId: v.optional(v.string()),
    photoUrl: v.optional(v.string()),
    
    // Status
    isActive: v.optional(v.boolean()), // soft delete
    
    // Timestamps
    updatedAt: v.optional(v.number()),
  })
    .index("by_ownerId", ["ownerId"])
    .index("by_type", ["type"]),

  // ============================================
  // SITTER SERVICES TABLE
  // Services offered by sitters (many:1 with sitter users)
  // ============================================
  sitterServices: defineTable({
    // Foreign key to users table (sitter)
    sitterId: v.id("users"),
    
    // Service info
    type: serviceTypeValidator,
    subcategory: v.optional(v.union(
      v.literal("noche"),     // Guardería por noche
      v.literal("diurna"),    // Guardería diurna
      v.literal("domicilio"), // Guardería a domicilio
    )),
    name: v.string(),
    description: v.optional(v.string()),
    
    // Pricing
    basePrice: v.optional(v.number()), // in full currency units (e.g. ARS pesos, not cents)
    price: v.optional(v.number()), // old field name
    additionalPetPrice: v.optional(v.number()), // extra per additional pet
    holidayPrice: v.optional(v.number()), // price for holidays
    
    // Duration
    duration: v.string(), // e.g., "30 min", "1 hora", "día"
    minDuration: v.optional(v.number()), // in minutes
    maxDuration: v.optional(v.number()), // in minutes
    
    // Constraints
    maxPets: v.optional(v.number()),
    petTypesAccepted: v.optional(v.array(petTypeValidator)),
    petSizesAccepted: v.optional(v.array(petSizeValidator)),
    
    // Status
    isEnabled: v.boolean(),
    
    // Timestamps
    updatedAt: v.number(),
  })
    .index("by_sitterId", ["sitterId"])
    .index("by_type", ["type"])
    .index("by_sitterId_and_type", ["sitterId", "type"]),

  // ============================================
  // SITTER AVAILABILITY TABLE
  // Weekly availability slots (many:1 with sitter users)
  // ============================================
  sitterAvailability: defineTable({
    // Foreign key to users table (sitter)
    sitterId: v.id("users"),
    
    // Day of week (0 = Sunday, 6 = Saturday)
    dayOfWeek: v.number(),
    
    // Time slot
    startTime: v.string(), // "09:00"
    endTime: v.string(), // "18:00"
    
    // Recurring or specific date
    isRecurring: v.boolean(),
    specificDate: v.optional(v.string()), // "2024-01-15" for non-recurring
    
    // Status
    isAvailable: v.boolean(), // false = blocked
    
    // Timestamps
    updatedAt: v.number(),
  })
    .index("by_sitterId", ["sitterId"])
    .index("by_sitterId_and_day", ["sitterId", "dayOfWeek"])
    .index("by_specificDate", ["specificDate"]),

  // ============================================
  // BOOKINGS TABLE
  // Booking records (many:1 with owner and sitter)
  // ============================================
  bookings: defineTable({
    // Foreign keys
    ownerId: v.id("users"),
    sitterId: v.id("users"),
    serviceId: v.union(v.id("sitterServices"), v.id("services")), // accepts both old and new table IDs
    
    // Status with enum constraint
    status: bookingStatusValidator,
    
    // Scheduling
    startDate: v.optional(v.string()), // "2024-01-15"
    endDate: v.optional(v.string()), // "2024-01-15" (same for single day)
    startTime: v.optional(v.string()), // "10:00"
    endTime: v.optional(v.string()), // "12:00"
    date: v.optional(v.string()), // old field
    duration: v.optional(v.string()), // old field
    
    // Recurring booking
    isRecurring: v.boolean(),
    recurringPattern: v.optional(v.string()), // "weekly", "biweekly"
    recurringFrequency: v.optional(v.string()), // old field name for recurringPattern
    recurringEndDate: v.optional(v.string()),
    parentBookingId: v.optional(v.id("bookings")), // for recurring instances
    
    // Location
    serviceLocation: v.optional(v.union(v.literal("owner_home"), v.literal("sitter_home"))),
    address: v.optional(v.string()),
    
    // Instructions
    specialInstructions: v.optional(v.string()),
    
    // Pricing (stored at booking time)
    basePrice: v.number(),
    additionalPetsFee: v.optional(v.number()),
    additionalPetFee: v.optional(v.number()), // old field name
    holidayFee: v.optional(v.number()),
    platformFee: v.number(),
    discount: v.optional(v.number()),
    totalPrice: v.number(),
    currency: v.optional(v.string()), // "ARS", "CLP", "PEN", etc.
    
    // Old fields for migration
    petIds: v.optional(v.array(v.id("pets"))), // old field
    paymentMethod: v.optional(v.string()), // old field
    paymentStatus: v.optional(v.string()), // old field
    createdAt: v.optional(v.number()), // old field
    
    // Cancellation
    cancelledAt: v.optional(v.number()),
    cancelledBy: v.optional(v.id("users")),
    cancellationReason: v.optional(v.string()),
    
    // Cash payment tracking
    cashConfirmed: v.optional(v.boolean()),
    cashConfirmedAt: v.optional(v.number()),

    // Completion
    completedAt: v.optional(v.number()),
    autoConfirmed: v.optional(v.boolean()), // completed by processExpiredBookings, not by the owner

    // Payout confirmation window (24-hour owner review)
    ownerConfirmedAt: v.optional(v.number()),
    disputedAt: v.optional(v.number()),
    payoutReleasedAt: v.optional(v.number()),
    payoutStatus: v.optional(v.string()), // "pending" | "released" | "disputed"

    // MercadoPago Marketplace
    usedMarketplaceSplit: v.optional(v.boolean()),
    marketplaceFeePercent: v.optional(v.number()), // 0–100, the fee % applied at booking time

    // Pago directo con comprobante (pagoDirecto.ts)
    pagoEstado: v.optional(v.union(v.literal("enviado"), v.literal("recibido"), v.literal("no_llego"))),
    comprobanteId: v.optional(v.id("_storage")),
    comprobanteSubidoAt: v.optional(v.number()),
    pagoRecibidoAt: v.optional(v.number()),
    pagoNoLlegoAt: v.optional(v.number()),

    // Timestamps
    updatedAt: v.optional(v.number()),
  })
    .index("by_ownerId", ["ownerId"])
    .index("by_sitterId", ["sitterId"])
    .index("by_status", ["status"])
    .index("by_startDate", ["startDate"])
    .index("by_ownerId_and_status", ["ownerId", "status"])
    .index("by_sitterId_and_status", ["sitterId", "status"])
    .index("by_comprobanteId", ["comprobanteId"]), // pago directo: un comprobante, una reserva (revisión 10/11, M1)

  // ============================================
  // BOOKING PETS TABLE
  // Junction table for booking-pet relationship (many:many)
  // ============================================
  bookingPets: defineTable({
    // Foreign keys
    bookingId: v.id("bookings"),
    petId: v.id("pets"),
    
    // Pet-specific instructions for this booking
    specialInstructions: v.optional(v.string()),
    
    // Timestamps
    createdAt: v.number(),
  })
    .index("by_bookingId", ["bookingId"])
    .index("by_petId", ["petId"])
    .index("by_bookingId_and_petId", ["bookingId", "petId"]),

  // ============================================
  // PET RATINGS TABLE
  // Private ratings of pets by sitters (only visible to sitters with active bookings)
  // ============================================
  petRatings: defineTable({
    petId: v.id("pets"),
    raterId: v.id("users"),
    bookingId: v.id("bookings"),
    rating: v.number(),
    tags: v.optional(v.array(v.string())),
    comment: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.optional(v.number()),
  })
    .index("by_petId", ["petId"])
    .index("by_raterId", ["raterId"])
    .index("by_bookingId_and_petId", ["bookingId", "petId"]),

  // ============================================
  // CONVERSATIONS TABLE
  // Chat threads between users
  // ============================================
  conversations: defineTable({
    // Participants (always 2 for now)
    participant1Id: v.id("users"),
    participant2Id: v.id("users"),
    
    // Optional booking context
    bookingId: v.optional(v.id("bookings")),
    
    // Last message info (denormalized for list performance)
    lastMessageId: v.optional(v.id("messages")),
    lastMessageText: v.optional(v.string()),
    lastMessageAt: v.optional(v.number()),
    lastMessageSenderId: v.optional(v.id("users")),
    
    // Unread counts (denormalized)
    unreadCount1: v.number(), // unread for participant1
    unreadCount2: v.number(), // unread for participant2
    
    // Status
    isArchived1: v.boolean(), // archived for participant1
    isArchived2: v.boolean(), // archived for participant2
    
    // Who initiated the conversation (for rate limiting)
    initiatedBy: v.optional(v.id("users")),

    // Charla que empezó con "Lo quiero" en la tienda de un negocio (convex/tienda.ts): el chat muestra el nombre
    // y el logo del negocio a quien compra, en vez del nombre de la persona dueña de la cuenta.
    tiendaId: v.optional(v.id("businesses")),

    // Timestamps
    updatedAt: v.number(),
  })
    .index("by_participant1", ["participant1Id"])
    .index("by_participant2", ["participant2Id"])
    .index("by_participants", ["participant1Id", "participant2Id"])
    .index("by_bookingId", ["bookingId"])
    .index("by_lastMessageAt", ["lastMessageAt"])
    .index("by_initiatedBy", ["initiatedBy"]),

  // ============================================
  // MESSAGES TABLE
  // Individual messages in conversations
  // ============================================
  messages: defineTable({
    // Foreign keys
    conversationId: v.optional(v.id("conversations")),
    threadId: v.optional(v.string()), // old field - was composite string format
    senderId: v.id("users"),
    receiverId: v.optional(v.id("users")), // old field
    
    // Content
    content: v.string(),
    messageType: v.union(
      v.literal("text"),
      v.literal("image"),
      v.literal("system"),
      v.literal("booking_request"),
      v.literal("booking_update")
    ),
    
    // Media
    imageUrl: v.optional(v.string()),
    
    // Booking reference (for booking-related messages)
    bookingId: v.optional(v.id("bookings")),
    
    // Read status
    isRead: v.boolean(),
    readAt: v.optional(v.number()),
    
    // Status
    isDeleted: v.optional(v.boolean()),
    deletedAt: v.optional(v.number()),
    
    // Timestamps
    updatedAt: v.optional(v.number()),
    createdAt: v.optional(v.number()), // old field
  })
    .index("by_conversationId", ["conversationId"])
    .index("by_senderId", ["senderId"]),

  // ============================================
  // REVIEWS TABLE
  // Reviews for completed bookings (1:1 with bookings)
  // Constraint: Only completed bookings can have reviews
  // ============================================
  reviews: defineTable({
    // Foreign keys
    bookingId: v.id("bookings"),
    reviewerId: v.id("users"), // who wrote the review
    revieweeId: v.optional(v.id("users")), // who is being reviewed
    reviewedId: v.optional(v.id("users")), // old field name
    
    // Rating (1-5)
    rating: v.number(),
    
    // Review content
    title: v.optional(v.string()),
    text: v.string(),
    
    // Specific ratings (optional)
    communicationRating: v.optional(v.number()),
    reliabilityRating: v.optional(v.number()),
    careQualityRating: v.optional(v.number()),
    
    // Photos
    photoUrls: v.array(v.string()),
    
    // Response from reviewee
    response: v.optional(v.string()),
    respondedAt: v.optional(v.number()),
    
    // Bidirectional review fields
    reviewerRole: v.optional(v.union(v.literal("owner"), v.literal("sitter"))),
    publishedAt: v.optional(v.number()), // null = hidden until both review or 14 days pass

    // Moderation
    isPublished: v.boolean(),
    isReported: v.optional(v.boolean()),
    reportReason: v.optional(v.string()),
    moderatedAt: v.optional(v.number()),
    moderatedBy: v.optional(v.id("users")),
    
    // Engagement
    helpfulCount: v.number(),
    
    // Timestamps
    updatedAt: v.optional(v.number()),
    createdAt: v.optional(v.number()), // old field
  })
    .index("by_bookingId", ["bookingId"])
    .index("by_reviewerId", ["reviewerId"])
    .index("by_revieweeId", ["revieweeId"])
    .index("by_revieweeId_and_rating", ["revieweeId", "rating"])
    .index("by_isPublished", ["isPublished"]),

  // ============================================
  // REVIEW HELPFUL VOTES (deduplication)
  // ============================================
  // BLOCKED USERS
  // ============================================
  blockedUsers: defineTable({
    blockerId: v.id("users"),
    blockedId: v.id("users"),
    createdAt: v.number(),
  })
    .index("by_blockerId", ["blockerId"])
    .index("by_pair", ["blockerId", "blockedId"]),

  // ============================================
  // USER REPORTS
  // ============================================
  userReports: defineTable({
    reporterId: v.id("users"),
    reportedId: v.id("users"),
    reason: v.string(),
    comment: v.optional(v.string()),
    resolved: v.optional(v.boolean()),
    resolvedAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_reporterId", ["reporterId"])
    .index("by_reportedId", ["reportedId"])
    .index("by_resolved", ["resolved"]),

  // ============================================
  reviewHelpfulVotes: defineTable({
    reviewId: v.id("reviews"),
    userId: v.id("users"),
    createdAt: v.number(),
  })
    .index("by_reviewId_userId", ["reviewId", "userId"]),

  // ============================================
  // PAYMENTS TABLE
  // Payment records for bookings (1:1 with bookings)
  // ============================================
  payments: defineTable({
    // Foreign keys
    bookingId: v.id("bookings"),
    payerId: v.id("users"), // owner
    payeeId: v.id("users"), // sitter
    
    // Amount
    amount: v.number(), // total charged
    platformFee: v.number(),
    sitterPayout: v.number(),
    currency: v.string(),
    
    // Payment method
    paymentMethod: v.union(
      v.literal("cash"),
      v.literal("card"),
      v.literal("mercadopago"),
      v.literal("bank_transfer")
    ),
    
    // Status
    status: paymentStatusValidator,
    
    // External payment provider info
    externalPaymentId: v.optional(v.string()),
    externalPayoutId: v.optional(v.string()),
    paymentProvider: v.optional(v.string()),

    // MercadoPago-specific
    mpPreferenceId: v.optional(v.string()),
    mpPaymentId: v.optional(v.string()),
    mpStatus: v.optional(v.string()), // "approved" | "pending" | "rejected" | "in_process"
    
    // Timestamps
    paidAt: v.optional(v.number()),
    payoutAt: v.optional(v.number()),
    refundedAt: v.optional(v.number()),
    refundReason: v.optional(v.string()),
    
    // Timestamps
    updatedAt: v.number(),
  })
    .index("by_bookingId", ["bookingId"])
    .index("by_payerId", ["payerId"])
    .index("by_payeeId", ["payeeId"])
    .index("by_status", ["status"]),

  // ============================================
  // FAVORITES TABLE
  // Owner's favorite sitters (many:many)
  // ============================================
  favorites: defineTable({
    // Foreign keys
    ownerId: v.id("users"),
    sitterId: v.id("users"),
    
    // Note
    note: v.optional(v.string()),
    
    // Timestamps (using _creationTime as createdAt)
  })
    .index("by_ownerId", ["ownerId"])
    .index("by_sitterId", ["sitterId"])
    .index("by_ownerId_and_sitterId", ["ownerId", "sitterId"]),

  // ============================================
  // VERIFICATION STATUS TABLE
  // Sitter verification records
  // ============================================
  verificationStatus: defineTable({
    // Foreign key to users table (sitter)
    userId: v.id("users"),
    
    // Verification type
    type: verificationTypeValidator,
    
    // Status
    status: verificationStatusValidator,
    
    // Verification details
    documentUrl: v.optional(v.string()),
    verificationNotes: v.optional(v.string()),
    
    // Verification dates
    submittedAt: v.optional(v.number()),
    verifiedAt: v.optional(v.number()),
    expiresAt: v.optional(v.number()),
    
    // Verifier
    verifiedBy: v.optional(v.id("users")),
    
    // Timestamps
    updatedAt: v.number(),
  })
    .index("by_userId", ["userId"])
    .index("by_userId_and_type", ["userId", "type"])
    .index("by_status", ["status"]),

  // ============================================
  // PLATFORM SETTINGS TABLE
  // Global platform configuration
  // ============================================
  platformSettings: defineTable({
    // Pricing
    platformFeePercent: v.number(),
    additionalPetFeeDefault: v.number(),
    minBookingAmount: v.number(),
    
    // Limits
    maxServiceRadius: v.number(),
    maxPetsPerBooking: v.number(),
    
    // Policies
    cancellationWindowHours: v.number(),
    reviewWindowDays: v.number(),
    
    // Timestamps
    updatedAt: v.number(),
  }),

  // ============================================
  // OLD TABLE ALIASES (for migration compatibility)
  // ============================================
  
  // Old "services" table (now sitterServices)
  services: defineTable({
    sitterId: v.id("users"),
    type: serviceTypeValidator,
    name: v.string(),
    description: v.optional(v.string()),
    price: v.optional(v.number()), // old field
    basePrice: v.optional(v.number()),
    additionalPetPrice: v.optional(v.number()),
    holidayPrice: v.optional(v.number()),
    duration: v.string(),
    minDuration: v.optional(v.number()),
    maxDuration: v.optional(v.number()),
    maxPets: v.optional(v.number()),
    petTypesAccepted: v.optional(v.array(petTypeValidator)),
    petSizesAccepted: v.optional(v.array(petSizeValidator)),
    isEnabled: v.boolean(),
    updatedAt: v.optional(v.number()),
  })
    .index("by_sitterId", ["sitterId"])
    .index("by_type", ["type"]),

  // Old "availability" table (now sitterAvailability)
  availability: defineTable({
    sitterId: v.id("users"),
    dayOfWeek: v.number(),
    startTime: v.string(),
    endTime: v.string(),
    isRecurring: v.optional(v.boolean()),
    specificDate: v.optional(v.string()),
    isAvailable: v.optional(v.boolean()),
    updatedAt: v.optional(v.number()),
  })
    .index("by_sitterId", ["sitterId"])
    .index("by_sitterId_and_day", ["sitterId", "dayOfWeek"]),

  // ============================================
  // NOTIFICATIONS TABLE
  // In-app notifications for users
  // ============================================
  notifications: defineTable({
    userId: v.id("users"),
    title: v.string(),
    body: v.string(),
    type: v.string(), // "booking_request" | "booking_confirmed" | "new_message" | "review" | "system"
    link: v.optional(v.string()),
    isRead: v.boolean(),
    updatedAt: v.number(),
  })
    .index("by_userId", ["userId"])
    .index("by_userId_and_isRead", ["userId", "isRead"]),

  // ============================================
  // PUSH NOTIFICATION TOKENS TABLE
  // Device tokens for FCM push notifications
  // ============================================
  pushTokens: defineTable({
    userId: v.id("users"),
    token: v.string(),
    platform: v.string(), // "android" | "ios"
    updatedAt: v.number(),
  })
    .index("by_userId", ["userId"])
    .index("by_token", ["token"]),

  // ============================================
  // BUSINESS BOOKINGS TABLE
  // Booking records for business services (separate from sitter bookings)
  // ============================================
  businessBookings: defineTable({
    businessId: v.id("businesses"),
    ownerId: v.id("users"),

    serviceName: v.string(),
    servicePrice: v.number(),

    date: v.string(),
    time: v.string(),

    petName: v.optional(v.string()),
    petType: v.optional(v.string()),
    ownerNote: v.optional(v.string()),
    businessNote: v.optional(v.string()),
    rejectionReason: v.optional(v.string()),

    status: v.union(
      v.literal("pending"),
      v.literal("confirmed"),
      v.literal("rejected"),
      v.literal("cancelled_by_owner"),
      v.literal("cancelled_by_business"),
      v.literal("completed"),
    ),

    cancelledAt: v.optional(v.number()),
    cancellationReason: v.optional(v.string()),

    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_businessId", ["businessId"])
    .index("by_ownerId", ["ownerId"])
    .index("by_businessId_date", ["businessId", "date"])
    .index("by_status", ["status"]),

  // ============================================
  // BADGES TABLE
  // Admin-managed badges assignable to sitters
  // ============================================
  badges: defineTable({
    name: v.string(),
    emoji: v.optional(v.string()),
    color: v.string(), // hex color for pill background
    isDefault: v.optional(v.boolean()), // predefined badges
    createdAt: v.number(),
  }),

  // ============================================
  // SITTER BADGES TABLE
  // Junction: which badges are assigned to which sitters
  // ============================================
  sitterBadges: defineTable({
    sitterId: v.id("users"),
    badgeId: v.id("badges"),
    assignedAt: v.number(),
  })
    .index("by_sitterId", ["sitterId"])
    .index("by_badgeId", ["badgeId"])
    .index("by_sitterId_badgeId", ["sitterId", "badgeId"]),

  // ============================================
  // EXPLORAR (índice, 23/11, hallazgos #68 y #74): una fila por cuidador que hoy aparece en Explorar, con lo justo
  // para filtrar y ordenar. La mantiene convex/explorar.ts (refrescarExplorar + reconstrucción diaria).
  // ============================================
  explorar: defineTable({
    userId: v.id("users"),
    city: v.string(),
    grupo: v.number(), // 0 Destacado, 1 DNI aprobado, 2 el resto
    rating: v.number(),
    desempate: v.number(), // cambia cada día: rota a los que empatan (#74)
    fila: v.number(), // latitud pública × 100 (SIN_UBICACION si no tiene)
    col: v.number(), // longitud pública × 100
    lat: v.optional(v.number()),
    lng: v.optional(v.number()),
    perros: v.boolean(),
    gatos: v.boolean(),
    otros: v.boolean(),
    chicos: v.boolean(),
    medianos: v.boolean(),
    grandes: v.boolean(),
    tipos: v.array(v.string()),
    actualizadoEn: v.number(),
  })
    .index("by_userId", ["userId"])
    .index("by_city_grupo_rating", ["city", "grupo", "rating", "desempate"])
    .index("by_grupo_rating", ["grupo", "rating", "desempate"])
    .index("by_city_grupo_celda", ["city", "grupo", "fila", "col"])
    .index("by_grupo_celda", ["grupo", "fila", "col"]),

  explorarEstado: defineTable({
    listo: v.boolean(),
    conteos: v.any(), // [{ city, n: [destacados, verificados, resto] }] de la última reconstrucción (lista: Convex no acepta tildes en nombres de campo)
    reconstruidoEn: v.number(),
    fecha: v.optional(v.string()),
  }),

  // ============================================
  // AD BANNERS TABLE
  // Admin-controlled ad placements
  // ============================================
  adBanners: defineTable({
    imageUrl: v.string(),
    linkUrl: v.string(),
    altText: v.string(),
    placement: v.string(), // "search_between" | "sitter_profile_bottom" | "owner_dashboard"
    isActive: v.boolean(),
    updatedAt: v.number(),
  })
    .index("by_placement", ["placement"])
    .index("by_isActive", ["isActive"]),

  // ============================================
  // ALIADOS PAWPAL (07/11/2026, ampliado por PM el 07/11 22:45 UTC)
  // Veterinarias, pet shops, etc.: rotan por hora en los lugares de AdBanner sin banner pago y salen en /aliados.
  // Los crea solo el bot de IG cuando el aliado confirma (o el admin / la PC). Ver convex/aliados.ts.
  // ============================================
  aliados: defineTable({
    nombre: v.string(),
    slug: v.string(), // para pawpal.lat/aliados#slug
    rubro: v.string(), // "veterinaria" | "pet shop" | "peluquería" | "guardería" | "otro"
    barrio: v.string(),
    direccion: v.string(),
    ciudad: v.optional(v.string()), // por defecto "Buenos Aires"
    link: v.string(), // link principal (https): su Instagram, o WhatsApp / Maps
    instagram: v.optional(v.string()), // usuario de IG, sin @
    whatsapp: v.optional(v.string()), // número con código de país, solo dígitos
    imagenId: v.optional(v.id("_storage")), // banner 1200 × 400 (3:1) o, hasta que llegue, el logo
    imagenUrl: v.optional(v.string()), // alternativa a imagenId: imagen ya publicada (https)
    historiaId: v.optional(v.id("_storage")), // historia para que compartan (va adjunta al aviso)
    activoHasta: v.number(), // por defecto fin del 31/12/2026 (hora de Buenos Aires)
    isActive: v.boolean(),
    // Alta automática desde el bot de IG
    origenAlta: v.optional(v.union(v.literal("bot"), v.literal("admin"), v.literal("pc"))),
    igsid: v.optional(v.string()),
    revisado: v.optional(v.boolean()), // Growth revisó los datos en el admin
    consentimiento: v.optional(v.union(v.literal("pendiente"), v.literal("si"), v.literal("no"))),
    bannerRecibido: v.optional(v.boolean()), // mandaron una imagen después del alta
    avisoEnviadoEn: v.optional(v.number()), // aviso "¡Ya están en PawPal!" con el link
    avisoMailEn: v.optional(v.number()), // se avisó a Growth que el aviso no pudo salir solo
    aviso48En: v.optional(v.number()), // se avisó a Growth que pasaron 48 h sin banner
    graciasBannerEn: v.optional(v.number()), // el bot agradeció el banner antes del "sí" (una sola vez)
    kitEntregado: v.optional(v.boolean()), // afiche + tarjetas entregados
    kitEntregadoEn: v.optional(v.number()),
    // Su tienda en PawPal (negocio con productos): el banner muestra "Ver tienda" (convex/tienda.ts)
    businessId: v.optional(v.id("businesses")),
    creadoEn: v.number(),
    actualizadoEn: v.number(),
  })
    .index("by_isActive", ["isActive"])
    .index("by_igsid", ["igsid"])
    .index("by_slug", ["slug"]),

  // Imágenes que mandan los aliados por IG (logo, banner), bajadas del CDN de Instagram al storage.
  igAdjuntos: defineTable({
    igsid: v.string(),
    tipo: v.string(), // "image"
    storageId: v.id("_storage"),
    recibidoEn: v.number(),
  }).index("by_igsid", ["igsid", "recibidoEn"]),

  // Historias de aliados que nos mencionan: repost automático (convex/aliados.ts).
  historiasAliados: defineTable({
    aliadoId: v.id("aliados"),
    igsid: v.string(),
    urlOriginal: v.string(),
    storageId: v.optional(v.id("_storage")),
    estado: v.union(v.literal("publicada"), v.literal("error")),
    error: v.optional(v.string()),
    mediaId: v.optional(v.string()),
    en: v.number(),
  }).index("by_urlOriginal", ["urlOriginal"]),

  // ============================================
  // USER MODERATION TABLE
  // Block records for users (1:1 with users)
  // ============================================
  userModeration: defineTable({
    userId: v.id("users"),
    isBlocked: v.boolean(),
    blockedReason: v.optional(v.string()),
    blockedAt: v.optional(v.number()),
    blockedBy: v.optional(v.id("users")),
    updatedAt: v.number(),
  })
    .index("by_userId", ["userId"])
    .index("by_isBlocked", ["isBlocked"]),

  // ============================================
  // MODERATION LOG TABLE
  // Audit trail for admin actions
  // ============================================
  moderationLog: defineTable({
    actionType: v.string(), // "block" | "unblock" | "warn" | "note"
    targetUserId: v.id("users"),
    adminUserId: v.id("users"),
    reason: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_targetUserId", ["targetUserId"])
    .index("by_adminUserId", ["adminUserId"]),

  // ============================================
  // SUPPORT THREADS TABLE
  // Support tickets created by users
  // ============================================
  supportThreads: defineTable({
    userId: v.id("users"),
    category: v.string(), // "general" | "billing" | "account" | "technical" | "other"
    subject: v.string(),
    status: v.union(
      v.literal("open"),
      v.literal("in_progress"),
      v.literal("resolved"),
      v.literal("closed")
    ),
    lastMessageAt: v.number(),
    createdAt: v.number(),
  })
    .index("by_userId", ["userId"])
    .index("by_status", ["status"])
    .index("by_lastMessageAt", ["lastMessageAt"]),

  // ============================================
  // SUPPORT MESSAGES TABLE
  // Messages within support threads
  // ============================================
  supportMessages: defineTable({
    threadId: v.id("supportThreads"),
    senderId: v.id("users"),
    senderType: v.union(v.literal("user"), v.literal("admin")),
    body: v.string(),
    // true when the reply was written by the support bot (convex/supportBot.ts)
    autoReplied: v.optional(v.boolean()),
    createdAt: v.number(),
  })
    .index("by_threadId", ["threadId"])
    .index("by_senderId", ["senderId"]),

  // ============================================
  // INSTAGRAM MESSAGES TABLE
  // Incoming and outgoing Instagram DMs (auto-reply + weekly feedback digest)
  // ============================================
  igMessages: defineTable({
    igsid: v.string(), // Instagram-scoped ID of the other person
    username: v.optional(v.string()),
    text: v.string(),
    direction: v.union(v.literal("in"), v.literal("out")),
    autoReplied: v.boolean(),
    receivedAt: v.number(),
  })
    .index("by_receivedAt", ["receivedAt"])
    .index("by_igsid", ["igsid"]),

  // Pixel de Meta y API de conversiones (convex/metaPixel.ts, 10/12/2026). Cookies _fbp/_fbc y user agent de cada cuenta;
  // se borran con la cuenta o a los 90 días sin uso.
  metaNavegador: defineTable({
    userId: v.id("users"),
    fbp: v.optional(v.string()),
    fbc: v.optional(v.string()),
    ua: v.optional(v.string()),
    actualizadoEn: v.number(),
  }).index("by_userId", ["userId"]),

  // Eventos ya mandados a Meta (uno por clave: "registro:<userId>", "mascota:<userId>", "contacto:<userId>").
  metaEventos: defineTable({
    clave: v.string(),
    estado: v.string(),
    enviadoEn: v.number(),
  }).index("by_clave", ["clave"]),

  // Visitas a /bienvenido por día (Buenos Aires) y campaña (convex/origen.ts). Solo contadores, sin datos personales.
  visitasCampana: defineTable({
    dia: v.string(),
    source: v.string(),
    medium: v.string(),
    campaign: v.string(),
    evento: v.string(),
    cantidad: v.number(),
    actualizadoEn: v.number(),
  }).index("by_clave", ["dia", "source", "medium", "campaign", "evento"]),

  // Answers to Growth's outreach DMs handled by igOutreach.ts (what came in, what the bot did).
  outreachLog: defineTable({
    igsid: v.string(),
    username: v.optional(v.string()),
    kind: v.string(), // cuidador | aliado | otro
    intent: v.string(), // si | pasa_mail | auto_respuesta | otro | mail_enviado
    received: v.string(),
    sent: v.optional(v.string()),
    email: v.optional(v.string()),
    at: v.number(),
  })
    .index("by_email", ["email"])
    .index("by_at", ["at"]),

  // ============================================
  // INSTAGRAM AUTH TABLE
  // Current Instagram access token, refreshed weekly by igBot.refreshToken
  // (long-lived tokens expire after 60 days). Falls back to IG_ACCESS_TOKEN.
  // ============================================
  // WhatsApp de PawPal (API oficial de Meta, convex/waBot.ts). Un mensaje por fila, como igMessages.
  waMessages: defineTable({
    waId: v.string(), // número en formato WhatsApp, 549...
    name: v.optional(v.string()),
    text: v.string(),
    direction: v.union(v.literal("in"), v.literal("out")),
    via: v.union(v.literal("usuario"), v.literal("bot"), v.literal("manual"), v.literal("plantilla")),
    autoReplied: v.boolean(),
    template: v.optional(v.string()),
    waMessageId: v.optional(v.string()),
    status: v.optional(v.string()), // sent | delivered | read | failed
    error: v.optional(v.string()),
    receivedAt: v.number(),
  })
    .index("by_waId", ["waId"])
    .index("by_receivedAt", ["receivedAt"])
    .index("by_waMessageId", ["waMessageId"]),

  // Un número de WhatsApp: baja del outreach, última vez que escribió (ventana de 24 h), última plantilla.
  waContacts: defineTable({
    waId: v.string(),
    name: v.optional(v.string()),
    optOut: v.boolean(),
    optOutAt: v.optional(v.number()),
    lastInboundAt: v.optional(v.number()),
    lastTemplateAt: v.optional(v.number()),
  }).index("by_waId", ["waId"]),

  igAuth: defineTable({
    accessToken: v.string(),
    expiresAt: v.number(),
    refreshedAt: v.number(),
  }),

  // ============================================
  // BUSINESSES TABLE
  // Verified business profiles (hotels, kennels, trainers, etc.)
  // ============================================
  businesses: defineTable({
    userId: v.id("users"),
    businessName: v.string(),
    businessType: v.union(
      v.literal("hotel"),
      v.literal("kennel"),
      v.literal("trainer"),
      v.literal("groomer"),
      v.literal("daycare"),
      v.literal("vet"),
      v.literal("petshop"), // tienda fase 1 (23/11): pet shop con productos
      v.literal("other")
    ),
    description: v.string(),
    phone: v.string(),
    city: v.string(),
    address: v.optional(v.string()),
    website: v.optional(v.string()),
    instagram: v.optional(v.string()),
    logoUrl: v.optional(v.string()),
    galleryUrls: v.optional(v.array(v.string())),
    services: v.array(v.object({
      name: v.string(),
      price: v.number(),
      duration: v.optional(v.string()),
      description: v.optional(v.string()),
      // Negocios en Explorar (PM 18/11): el tipo une el servicio con los de los cuidadores. Sin tipo, se deduce del
      // nombre (convex/businesses.ts, tipoDeServicioNegocio).
      tipo: v.optional(v.union(
        v.literal("paseo"), v.literal("guarderia"), v.literal("visita"), v.literal("entrenamiento"),
        v.literal("peluqueria"), v.literal("veterinaria"), v.literal("otro")
      )),
      modalidad: v.optional(v.union(v.literal("diurna"), v.literal("noche"))), // solo guardería
    })),
    capacity: v.optional(v.number()),
    operatingHours: v.optional(v.object({
      monday: v.object({ open: v.string(), close: v.string(), closed: v.boolean() }),
      tuesday: v.object({ open: v.string(), close: v.string(), closed: v.boolean() }),
      wednesday: v.object({ open: v.string(), close: v.string(), closed: v.boolean() }),
      thursday: v.object({ open: v.string(), close: v.string(), closed: v.boolean() }),
      friday: v.object({ open: v.string(), close: v.string(), closed: v.boolean() }),
      saturday: v.object({ open: v.string(), close: v.string(), closed: v.boolean() }),
      sunday: v.object({ open: v.string(), close: v.string(), closed: v.boolean() }),
    })),
    verificationStatus: v.union(
      v.literal("pending"),
      v.literal("approved"),
      v.literal("rejected")
    ),
    verificationNote: v.optional(v.string()),
    isVerified: v.boolean(),
    badge: v.optional(v.literal("official_store")),
    // Cuántos productos muestra su tienda (convex/tienda.ts lo recalcula en cada cambio): Explorar y la lista de negocios
    // lo leen sin abrir la tabla de productos.
    productosVisibles: v.optional(v.number()),
    rating: v.optional(v.number()),
    totalReviews: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_userId", ["userId"])
    .index("by_city", ["city"])
    .index("by_businessType", ["businessType"])
    .index("by_verificationStatus", ["verificationStatus"])
    .index("by_isVerified", ["isVerified"]),

  // ============================================
  // BUSINESS APPLICATIONS TABLE
  // Applications from businesses wanting to be verified
  // ============================================
  businessApplications: defineTable({
    userId: v.id("users"),
    businessName: v.string(),
    businessType: v.string(),
    contactEmail: v.string(),
    contactPhone: v.string(),
    description: v.string(),
    website: v.optional(v.string()),
    city: v.optional(v.string()),
    address: v.optional(v.string()),
    instagram: v.optional(v.string()),
    services: v.optional(v.array(v.object({
      name: v.string(),
      price: v.number(),
      description: v.optional(v.string()),
    }))),
    status: v.union(
      v.literal("pending"),
      v.literal("approved"),
      v.literal("rejected")
    ),
    submittedAt: v.number(),
    reviewedAt: v.optional(v.number()),
    reviewedBy: v.optional(v.string()),
    adminNote: v.optional(v.string()),
  })
    .index("by_userId", ["userId"])
    .index("by_status", ["status"])
    .index("by_submittedAt", ["submittedAt"]),

  // ============================================
  // BUSINESS PRODUCTS TABLE (tienda fase 1, 23/11)
  // Productos que muestra un negocio verificado. PawPal no cobra ni maneja pagos: "Lo quiero" abre el chat
  // con el negocio, y el pago y la entrega se arreglan directo entre las dos partes (convex/tienda.ts).
  // ============================================
  businessProducts: defineTable({
    businessId: v.id("businesses"),
    nombre: v.string(),
    precio: v.number(), // en pesos argentinos
    categoria: v.union(
      v.literal("alimento"),
      v.literal("accesorios"),
      v.literal("higiene"),
      v.literal("juguetes"),
      v.literal("salud"),
      v.literal("otros")
    ),
    descripcion: v.optional(v.string()),
    fotoId: v.optional(v.id("_storage")),
    hayStock: v.boolean(),
    // Lo oculta un admin (por ejemplo, algo que no se puede vender): el negocio lo ve marcado y no se muestra
    ocultoPorAdmin: v.optional(v.boolean()),
    creadoEn: v.number(),
    actualizadoEn: v.number(),
  })
    .index("by_businessId", ["businessId"])
    .index("by_fotoId", ["fotoId"]),

  // ============================================
  // FEEDBACKS TABLE
  // User-submitted feedback from the floating widget
  // ============================================
  feedbacks: defineTable({
    type: v.string(),
    description: v.string(),
    page: v.string(),
    email: v.optional(v.string()),
    userId: v.optional(v.id("users")),
    status: v.union(v.literal("new"), v.literal("reviewed"), v.literal("resolved")),
    createdAt: v.number(),
    // Set by convex/feedbackBot.ts when it handles the feedback on its own
    botReply: v.optional(v.string()),
    botRepliedAt: v.optional(v.number()),
    botEscalated: v.optional(v.boolean()),
    botReason: v.optional(v.string()),
  })
    .index("by_status", ["status"])
    .index("by_createdAt", ["createdAt"]),

  // Old "settings" table (now platformSettings)
  settings: defineTable({
    key: v.optional(v.string()),
    value: v.optional(v.any()),
    platformFeePercent: v.optional(v.number()),
    additionalPetFeeDefault: v.optional(v.number()),
    minBookingAmount: v.optional(v.number()),
    maxServiceRadius: v.optional(v.number()),
    maxPetsPerBooking: v.optional(v.number()),
    cancellationWindowHours: v.optional(v.number()),
    reviewWindowDays: v.optional(v.number()),
    updatedAt: v.optional(v.number()),
  }),

  // ============================================
  // ACUERDOS DE CUIDADO (fila F, versión 23/11; convex/chatHerramientas.ts)
  // Lo que arman dueño y cuidador en el chat de una reserva: horarios, llaves, emergencias y qué pasa si se cancela.
  // Sale como mensaje y el otro lo acepta. PawPal no interviene: queda guardado para los dos.
  // ============================================
  acuerdos: defineTable({
    bookingId: v.id("bookings"),
    conversationId: v.id("conversations"),
    autorId: v.id("users"),
    paraId: v.id("users"),
    messageId: v.optional(v.id("messages")),
    horarios: v.string(),
    llaves: v.string(),
    emergencias: v.string(),
    cancelacion: v.string(),
    estado: v.union(v.literal("propuesto"), v.literal("aceptado"), v.literal("reemplazado")),
    aceptadoAt: v.optional(v.number()),
    creadoAt: v.number(),
  })
    .index("by_bookingId", ["bookingId"])
    .index("by_conversationId", ["conversationId"]),

  // Competencia "Premium gratis" (convex/competencia.ts): puntos que carga Growth a mano (historias de IG, foto del
  // afiche, ajustes con nota) y el ranking que se recalcula cada hora.
  competenciaPuntos: defineTable({
    tipo: v.union(v.literal("cuidador"), v.literal("negocio")),
    participanteId: v.string(), // users._id del cuidador o businesses._id del negocio
    motivo: v.union(v.literal("historia_ig"), v.literal("afiche"), v.literal("ajuste")),
    puntos: v.number(),
    nota: v.optional(v.string()),
    // Historias: el día de la historia (AAAA-MM-DD, Buenos Aires). Suma una por día (PM 24/11)
    dia: v.optional(v.string()),
    cargadoPor: v.id("users"),
    en: v.number(),
  })
    .index("by_participante", ["tipo", "participanteId"]),

  // Concurso navideño (PM 08/12, hilo "Contar reposteos del concurso navideño"): la cuenta de IG de quien nos
  // menciona en una historia, unida a su cuenta de PawPal por el mail que nos pasa por DM (convex/concursoIg.ts).
  igVinculos: defineTable({
    igsid: v.string(),
    username: v.optional(v.string()),
    tipo: v.union(v.literal("cuidador"), v.literal("negocio")),
    participanteId: v.string(), // users._id del cuidador o businesses._id del negocio
    en: v.number(),
  }).index("by_igsid", ["igsid"]),

  // Cada historia que nos menciona durante el concurso (una fila por cuenta de IG y día de Buenos Aires).
  concursoMenciones: defineTable({
    igsid: v.string(),
    username: v.optional(v.string()),
    dia: v.string(), // AAAA-MM-DD, Buenos Aires
    en: v.number(),
    estado: v.union(v.literal("pendiente"), v.literal("sumada"), v.literal("repetida")),
    participanteId: v.optional(v.string()),
  }).index("by_igsid", ["igsid", "dia"]),

  competenciaRanking: defineTable({
    tipo: v.union(v.literal("cuidador"), v.literal("negocio")),
    participanteId: v.string(),
    nombre: v.string(),
    ciudad: v.string(),
    puntos: v.number(),
    llegoEn: v.number(),
    puesto: v.optional(v.number()), // solo los que cumplen los requisitos
    faltan: v.array(v.string()),
    desglose: v.object({
      duenos: v.number(),
      resenas: v.number(),
      historias: v.number(),
      perfilCompleto: v.boolean(),
      dni: v.optional(v.boolean()), // concurso navideño (2/12): DNI aprobado suma 10
      productos: v.number(),
      afiche: v.boolean(),
      ajuste: v.number(),
    }),
    // Desempate (1/12): cuándo completó el perfil (insignia) y alta de la cuenta o del negocio
    desempate: v.optional(v.object({ perfilEn: v.optional(v.number()), altaEn: v.number() })),
    calculadoEn: v.number(),
  })
    .index("by_participante", ["tipo", "participanteId"]),

  // Concurso para dueños "La mascota del verano" (21/12/2026 al 31/1/2027, convex/mascotaVerano.ts).
  // Una fila por mascota anotada; `votos` es el contador (los votos anulados por Admin se descuentan).
  veranoMascotas: defineTable({
    petId: v.id("pets"),
    ownerId: v.id("users"),
    pais: v.union(v.literal("AR"), v.literal("UY")),
    ciudad: v.string(),
    votos: v.number(),
    ultimoVotoEn: v.optional(v.number()),
    estado: v.union(v.literal("activa"), v.literal("retirada"), v.literal("anulada")),
    anotadaEn: v.number(),
    puesto: v.optional(v.number()), // en su país, recalculado cada hora
    nota: v.optional(v.string()), // Admin, si se anula
  })
    .index("by_petId", ["petId"])
    .index("by_ownerId", ["ownerId"])
    .index("by_pais_estado_votos", ["pais", "estado", "votos"]),

  // Un voto por cuenta y por mascota.
  veranoVotos: defineTable({
    mascotaId: v.id("veranoMascotas"),
    votanteId: v.id("users"),
    en: v.number(),
    anulado: v.optional(v.boolean()),
    // Seguridad H11 (14/12): cuenta con contraseña y correo sin comprobar. Esos votos tienen un tope por mascota y por
    // día; los que pasan el tope quedan "en revisión" (no suman hasta que Admin los aprueba).
    sinComprobar: v.optional(v.boolean()),
    revision: v.optional(v.boolean()),
  })
    .index("by_mascota_votante", ["mascotaId", "votanteId"])
    .index("by_mascota_en", ["mascotaId", "en"])
    .index("by_votante", ["votanteId"]),

  // ── Dueños trabados (convex/trabas.ts, 16/12) ──────────────────────────────────────────────────────
  // Una fila por pregunta: a qué dueño, en qué paso estaba trabado, nuestra apuesta y lo que contestó.
  // esPrueba = mail de prueba a founder@ (sin userId).
  trabas: defineTable({
    userId: v.optional(v.id("users")),
    segmento: v.string(),
    apuesta: v.string(),
    mascota: v.optional(v.string()),
    token: v.string(),
    // preguntado | respondido | en_arreglo | por_avisar | avisado | reabierto | destrabado | no_contesto | cerrado
    estado: v.string(),
    preguntadoEn: v.number(),
    respondidoEn: v.optional(v.number()),
    opcion: v.optional(v.string()),
    texto: v.optional(v.string()),
    arregloId: v.optional(v.id("arreglosTraba")),
    avisadoEn: v.optional(v.number()),
    resultadoAviso: v.optional(v.string()),
    cerradoEn: v.optional(v.number()),
    esPrueba: v.boolean(),
  })
    .index("by_token", ["token"])
    .index("by_userId", ["userId"])
    .index("by_estado", ["estado"])
    .index("by_preguntadoEn", ["preguntadoEn"])
    .index("by_avisadoEn", ["avisadoEn"])
    .index("by_arreglo", ["arregloId"]),

  // Respuestas iguales juntas. Con UMBRAL (4) pasa a "propuesto" y llega un mail a founder@.
  arreglosTraba: defineTable({
    causa: v.string(), // "segmento:opcion"
    segmento: v.string(),
    opcion: v.string(),
    // juntando | propuesto | avisado | reabierto | cerrado
    estado: v.string(),
    usuarios: v.number(),
    nota: v.optional(v.string()), // qué cambió, para el mail a los dueños
    creadoEn: v.number(),
    propuestoEn: v.optional(v.number()),
    publicadoEn: v.optional(v.number()),
    avisadoEn: v.optional(v.number()),
    cerradoEn: v.optional(v.number()),
    esPrueba: v.boolean(),
  })
    .index("by_causa", ["causa"])
    .index("by_estado", ["estado"]),
});
