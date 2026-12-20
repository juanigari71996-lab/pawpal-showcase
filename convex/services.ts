import { query, mutation, internalMutation } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { Id } from "./_generated/dataModel";
import { serviceTypeValidator } from "./schema";
import { getUserRoles } from "./_helpers/auth";
import { refrescarExplorar } from "./explorar";

// Get all services for a sitter
export const getServicesBySitter = query({
  args: { sitterId: v.id("users") },
  handler: async (ctx, args) => {
    const services = await ctx.db
      .query("sitterServices")
      .withIndex("by_sitterId", (q) => q.eq("sitterId", args.sitterId))
      .collect();
    return services;
  },
});

// Get a single service
export const getService = query({
  args: { serviceId: v.id("sitterServices") },
  handler: async (ctx, args) => {
    const service = await ctx.db.get(args.serviceId);
    return service;
  },
});

// Create a service
export const createService = mutation({
  args: {
    sitterId: v.id("users"),
    type: serviceTypeValidator,
    subcategory: v.optional(v.union(v.literal("noche"), v.literal("diurna"), v.literal("domicilio"))),
    name: v.string(),
    description: v.optional(v.string()),
    basePrice: v.number(),
    additionalPetPrice: v.optional(v.number()),
    holidayPrice: v.optional(v.number()),
    duration: v.string(),
    minDuration: v.optional(v.number()),
    maxDuration: v.optional(v.number()),
    maxPets: v.optional(v.number()),
    petTypesAccepted: v.optional(
      v.array(v.union(v.literal("dog"), v.literal("cat"), v.literal("other")))
    ),
    petSizesAccepted: v.optional(
      v.array(
        v.union(v.literal("small"), v.literal("medium"), v.literal("large"))
      )
    ),
  },
  handler: async (ctx, args) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) throw new Error("Please sign in to continue");

    const user = await ctx.db.get(args.sitterId);
    if (!user) {
      throw new Error("Usuario no encontrado");
    }

    // Verify the caller is the sitter
    if ((authUserId as Id<"users">) !== args.sitterId) {
      throw new Error("Solo podés crear servicios en tu propio perfil");
    }

    if (!getUserRoles(user).includes("sitter")) {
      throw new Error("El usuario no es un cuidador");
    }

    const now = Date.now();
    const serviceId = await ctx.db.insert("sitterServices", {
      sitterId: args.sitterId,
      type: args.type,
      ...(args.subcategory ? { subcategory: args.subcategory } : {}),
      name: args.name,
      description: args.description,
      basePrice: args.basePrice,
      additionalPetPrice: args.additionalPetPrice,
      holidayPrice: args.holidayPrice,
      duration: args.duration,
      minDuration: args.minDuration,
      maxDuration: args.maxDuration,
      maxPets: args.maxPets,
      petTypesAccepted: args.petTypesAccepted ?? ["dog", "cat"],
      petSizesAccepted: args.petSizesAccepted ?? ["small", "medium", "large"],
      isEnabled: true,
      updatedAt: now,
    });
    await refrescarExplorar(ctx, args.sitterId);

    return serviceId;
  },
});

// Update a service
export const updateService = mutation({
  args: {
    serviceId: v.id("sitterServices"),
    name: v.optional(v.string()),
    description: v.optional(v.string()),
    basePrice: v.optional(v.number()),
    additionalPetPrice: v.optional(v.number()),
    holidayPrice: v.optional(v.number()),
    duration: v.optional(v.string()),
    minDuration: v.optional(v.number()),
    maxDuration: v.optional(v.number()),
    maxPets: v.optional(v.number()),
    petTypesAccepted: v.optional(
      v.array(v.union(v.literal("dog"), v.literal("cat"), v.literal("other")))
    ),
    petSizesAccepted: v.optional(
      v.array(
        v.union(v.literal("small"), v.literal("medium"), v.literal("large"))
      )
    ),
    isEnabled: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) throw new Error("Please sign in to continue");

    const user = await ctx.db.get(authUserId as Id<"users">);

    if (!user) throw new Error("Usuario no encontrado");

    const service = await ctx.db.get(args.serviceId);
    if (!service) throw new Error("Servicio no encontrado");

    // Verify the user owns this service
    if (service.sitterId !== user._id) {
      throw new Error("Solo podés editar tus propios servicios");
    }

    if (args.basePrice !== undefined && args.basePrice <= 0) {
      throw new Error("El precio debe ser mayor a 0");
    }

    const { serviceId, ...updates } = args;
    const filteredUpdates = Object.fromEntries(
      Object.entries(updates).filter(([, value]) => value !== undefined)
    );

    await ctx.db.patch(serviceId, {
      ...filteredUpdates,
      updatedAt: Date.now(),
    });
    await refrescarExplorar(ctx, service.sitterId);
    return null;
  },
});

// Toggle service enabled/disabled
export const toggleService = mutation({
  args: { serviceId: v.id("sitterServices") },
  handler: async (ctx, args) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) throw new Error("Please sign in to continue");

    const user = await ctx.db.get(authUserId as Id<"users">);

    if (!user) throw new Error("Usuario no encontrado");

    const service = await ctx.db.get(args.serviceId);
    if (!service) throw new Error("Servicio no encontrado");

    // Verify the user owns this service
    if (service.sitterId !== user._id) {
      throw new Error("Solo podés activar/desactivar tus propios servicios");
    }

    await ctx.db.patch(args.serviceId, {
      isEnabled: !service.isEnabled,
      updatedAt: Date.now(),
    });
    await refrescarExplorar(ctx, service.sitterId);

    return null;
  },
});

// Delete a service
export const deleteService = mutation({
  args: { serviceId: v.id("sitterServices") },
  handler: async (ctx, args) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) throw new Error("Please sign in to continue");

    const user = await ctx.db.get(authUserId as Id<"users">);

    if (!user) throw new Error("Usuario no encontrado");

    const service = await ctx.db.get(args.serviceId);
    if (!service) throw new Error("Servicio no encontrado");

    // Verify the user owns this service
    if (service.sitterId !== user._id) {
      throw new Error("Solo podés eliminar tus propios servicios");
    }

    await ctx.db.delete(args.serviceId);
    await refrescarExplorar(ctx, service.sitterId);
    return null;
  },
});

// Migration: rename old service names/types to new canonical ones
const NAME_MIGRATION_MAP: Record<string, { name: string; type: string }> = {
  "hospedaje familiar": { name: "Hospedaje", type: "boarding" },
  "hospedaje en casa": { name: "Hospedaje", type: "boarding" },
  "noche en familia": { name: "Hospedaje", type: "boarding" },
  "guardería hogareña": { name: "Guardería de día", type: "daycare" },
  "guarderia hogareña": { name: "Guardería de día", type: "daycare" },
  "guardería diurna": { name: "Guardería de día", type: "daycare" },
  "guarderia diurna": { name: "Guardería de día", type: "daycare" },
  "guardería integral": { name: "Cuidado todo el día", type: "overnight" },
  "guarderia integral": { name: "Cuidado todo el día", type: "overnight" },
  "visita de alimentación": { name: "Alimentación", type: "visit" },
  "visita de alimentacion": { name: "Alimentación", type: "visit" },
  "paseo diario": { name: "Paseo", type: "walking" },
  "paseo terapéutico": { name: "Paseo", type: "walking" },
  "paseo terapeutico": { name: "Paseo", type: "walking" },
  "visita a domicilio": { name: "Visita a domicilio", type: "home_visit" },
  "cuidado a domicilio": { name: "Cuidado a domicilio", type: "home_care" },
  "alimentación": { name: "Alimentación", type: "visit" },
  "alimentacion": { name: "Alimentación", type: "visit" },
  "paseo": { name: "Paseo", type: "walking" },
  "hospedaje": { name: "Hospedaje", type: "boarding" },
  "entrenamiento": { name: "Entrenamiento", type: "training" },
  "adiestramiento": { name: "Entrenamiento", type: "training" },
};

export const migrateOldServiceTypes = internalMutation({
  args: {},
  handler: async (ctx) => {
    const allServices = await ctx.db.query("sitterServices").collect();
    let migrated = 0;
    const changes: string[] = [];

    for (const service of allServices) {
      const nameLower = (service.name ?? "").toLowerCase().trim();
      const match = NAME_MIGRATION_MAP[nameLower];

      if (match) {
        await ctx.db.patch(service._id, {
          name: match.name,
          type: match.type as any,
          updatedAt: Date.now(),
        });
        changes.push(`${service.name} → ${match.name} (${match.type})`);
        migrated++;
        continue;
      }

      // Fuzzy matching for names not in the exact map
      if (nameLower.includes("hospedaje") || nameLower.includes("noche")) {
        await ctx.db.patch(service._id, { name: "Hospedaje", type: "boarding" as any, updatedAt: Date.now() });
        changes.push(`${service.name} → Hospedaje (fuzzy)`);
        migrated++;
      } else if (nameLower.includes("guardería") || nameLower.includes("guarderia")) {
        if (nameLower.includes("integral") || nameLower.includes("todo el día")) {
          await ctx.db.patch(service._id, { name: "Cuidado todo el día", type: "overnight" as any, updatedAt: Date.now() });
          changes.push(`${service.name} → Cuidado todo el día (fuzzy)`);
        } else {
          await ctx.db.patch(service._id, { name: "Guardería de día", type: "daycare" as any, updatedAt: Date.now() });
          changes.push(`${service.name} → Guardería de día (fuzzy)`);
        }
        migrated++;
      } else if (nameLower.includes("visita a domicilio") || nameLower === "visita a domicilio") {
        await ctx.db.patch(service._id, { name: "Visita a domicilio", type: "home_visit" as any, updatedAt: Date.now() });
        changes.push(`${service.name} → Visita a domicilio (fuzzy)`);
        migrated++;
      } else if (nameLower.includes("alimentación") || nameLower.includes("alimentacion") || nameLower.includes("comida")) {
        await ctx.db.patch(service._id, { name: "Alimentación", type: "visit" as any, updatedAt: Date.now() });
        changes.push(`${service.name} → Alimentación (fuzzy)`);
        migrated++;
      } else if (nameLower.includes("paseo")) {
        await ctx.db.patch(service._id, { name: "Paseo", type: "walking" as any, updatedAt: Date.now() });
        changes.push(`${service.name} → Paseo (fuzzy)`);
        migrated++;
      }
    }

    return { total: allServices.length, migrated, changes };
  },
});
