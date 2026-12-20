import { query, mutation } from "./_generated/server";
import { v, ConvexError } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { Id } from "./_generated/dataModel";
import { resolveUser, isAdmin } from "./_helpers/auth";

/** Resolve a pet's photo URL from its storageId, falling back to the legacy photoUrl string. */
async function resolvePhotoUrl(
  ctx: any,
  pet: { photoStorageId?: string | null; photoUrl?: string | null }
): Promise<string | null> {
  if (pet.photoStorageId) {
    // Un id roto no tira abajo la lista (Seguridad H12, 14/12)
    try {
      const url = await ctx.storage.getUrl(pet.photoStorageId as Id<"_storage">);
      if (url) return url;
    } catch {}
  }
  return pet.photoUrl ?? null;
}

/** Ventana para guardar una foto recién subida (el formulario puede quedar abierto un rato). */
const FOTO_RECIENTE = 2 * 60 * 60 * 1000;

/**
 * Seguridad H12 (14/12): la foto nueva de una mascota tiene que ser un archivo de PawPal recién subido (no el id de un
 * archivo ajeno ni uno viejo, como un comprobante). La URL la arma el servidor: nunca se guarda una URL de afuera.
 */
async function fotoNueva(ctx: any, storageId: string): Promise<{ photoStorageId: string; photoUrl?: string }> {
  let meta: any = null;
  try {
    const id = ctx.db.system.normalizeId("_storage", storageId);
    meta = id ? await ctx.db.system.get(id) : null;
  } catch {
    meta = null;
  }
  if (!meta || Date.now() - meta._creationTime > FOTO_RECIENTE) {
    throw new ConvexError("No pudimos guardar la foto. Subila de nuevo.");
  }
  const url = await ctx.storage.getUrl(meta._id);
  return { photoStorageId: meta._id as string, ...(url ? { photoUrl: url } : {}) };
}

// Get all pets for an owner
export const getPetsByOwner = query({
  args: { ownerId: v.id("users"), search: v.optional(v.string()) },
  handler: async (ctx, args) => {
    // Pet records include medical notes: only the owner (or an admin) can list them
    const caller = await resolveUser(ctx);
    if (!caller || (caller._id !== args.ownerId && !isAdmin(caller))) return [];

    const pets = await ctx.db
      .query("pets")
      .withIndex("by_ownerId", (q) => q.eq("ownerId", args.ownerId))
      .collect();

    let activePets = pets.filter((pet) => pet.isActive);
    if (args.search) {
      const q = args.search.toLowerCase();
      activePets = activePets.filter((p) => p.name.toLowerCase().includes(q) || (p.breed ?? "").toLowerCase().includes(q));
    }

    return await Promise.all(
      activePets.map(async (pet) => ({
        ...pet,
        photoUrl: await resolvePhotoUrl(ctx, pet),
      }))
    );
  },
});

// Get single pet
export const getPet = query({
  args: { petId: v.id("pets") },
  handler: async (ctx, args) => {
    const pet = await ctx.db.get(args.petId);
    if (!pet) return null;
    const caller = await resolveUser(ctx);
    if (!caller) return null;
    if (pet.ownerId !== caller._id && !isAdmin(caller)) {
      // A sitter may see a pet only if it is part of one of their bookings
      const links = await ctx.db
        .query("bookingPets")
        .withIndex("by_petId", (q) => q.eq("petId", args.petId))
        .collect();
      let allowed = false;
      for (const l of links) {
        const b = await ctx.db.get(l.bookingId);
        if (b && b.sitterId === caller._id) { allowed = true; break; }
      }
      if (!allowed) return null;
    }
    return { ...pet, photoUrl: await resolvePhotoUrl(ctx, pet) };
  },
});

// Create a pet
export const createPet = mutation({
  args: {
    ownerId: v.id("users"),
    name: v.string(),
    type: v.union(v.literal("dog"), v.literal("cat"), v.literal("other")),
    breed: v.optional(v.string()),
    age: v.optional(v.number()),
    size: v.union(v.literal("small"), v.literal("medium"), v.literal("large")),
    weight: v.optional(v.number()),
    gender: v.optional(
      v.union(v.literal("male"), v.literal("female"), v.literal("unknown"))
    ),
    isNeutered: v.optional(v.boolean()),
    temperament: v.optional(v.string()),
    medicalNotes: v.optional(v.string()),
    allergies: v.optional(v.string()),
    medications: v.optional(v.string()),
    feedingInstructions: v.optional(v.string()),
    walkingNeeds: v.optional(v.string()),
    specialNeeds: v.optional(v.string()),
    isVaccinated: v.optional(v.boolean()),
    vaccinationNotes: v.optional(v.string()),
    photoStorageId: v.optional(v.string()),
    photoUrl: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) throw new Error("No autenticado");
    if ((authUserId as Id<"users">) !== args.ownerId) {
      throw new Error("Solo podés crear mascotas en tu propia cuenta");
    }

    // Verify owner exists
    const owner = await ctx.db.get(args.ownerId);
    if (!owner) {
      throw new Error("Dueño no encontrado");
    }

    // Foto: solo un archivo recién subido; una URL suelta (de afuera) no se guarda (H12)
    const foto = args.photoStorageId ? await fotoNueva(ctx, args.photoStorageId) : {};

    const now = Date.now();
    const petId = await ctx.db.insert("pets", {
      ownerId: args.ownerId,
      name: args.name,
      type: args.type,
      breed: args.breed,
      age: args.age,
      size: args.size,
      weight: args.weight,
      gender: args.gender,
      isNeutered: args.isNeutered,
      temperament: args.temperament,
      medicalNotes: args.medicalNotes,
      allergies: args.allergies,
      medications: args.medications,
      feedingInstructions: args.feedingInstructions,
      walkingNeeds: args.walkingNeeds,
      specialNeeds: args.specialNeeds,
      isVaccinated: args.isVaccinated ?? false,
      vaccinationNotes: args.vaccinationNotes,
      ...foto,
      isActive: true,
      updatedAt: now,
    });

    return petId;
  },
});

// Update a pet
export const updatePet = mutation({
  args: {
    petId: v.id("pets"),
    name: v.optional(v.string()),
    type: v.optional(
      v.union(v.literal("dog"), v.literal("cat"), v.literal("other"))
    ),
    breed: v.optional(v.string()),
    age: v.optional(v.number()),
    size: v.optional(
      v.union(v.literal("small"), v.literal("medium"), v.literal("large"))
    ),
    weight: v.optional(v.number()),
    gender: v.optional(
      v.union(v.literal("male"), v.literal("female"), v.literal("unknown"))
    ),
    isNeutered: v.optional(v.boolean()),
    temperament: v.optional(v.string()),
    medicalNotes: v.optional(v.string()),
    allergies: v.optional(v.string()),
    medications: v.optional(v.string()),
    feedingInstructions: v.optional(v.string()),
    walkingNeeds: v.optional(v.string()),
    specialNeeds: v.optional(v.string()),
    isVaccinated: v.optional(v.boolean()),
    vaccinationNotes: v.optional(v.string()),
    photoStorageId: v.optional(v.string()),
    photoUrl: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) throw new Error("No autenticado");

    const pet = await ctx.db.get(args.petId);
    if (!pet) {
      throw new Error("Mascota no encontrada");
    }
    if (pet.ownerId !== (authUserId as Id<"users">)) {
      throw new Error("Solo podés editar tus propias mascotas");
    }

    const { petId, photoStorageId, photoUrl: _photoUrl, ...updates } = args;
    // Only include fields that were explicitly provided (patch semantics — never wipe existing photo).
    const filteredUpdates = Object.fromEntries(
      Object.entries(updates).filter(([, value]) => value !== undefined)
    );
    // Foto (H12): solo cambia con un archivo recién subido. El formulario manda siempre la foto que ya tenía
    // (mismo id y su URL): eso no cambia nada. Una URL suelta que mande la app no se guarda.
    const foto =
      photoStorageId && photoStorageId !== (pet as any).photoStorageId ? await fotoNueva(ctx, photoStorageId) : {};

    await ctx.db.patch(petId, {
      ...filteredUpdates,
      ...foto,
      updatedAt: Date.now(),
    });
    return petId;
  },
});

// Delete a pet (soft delete)
export const deletePet = mutation({
  args: { petId: v.id("pets") },
  handler: async (ctx, args) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) throw new Error("No autenticado");

    const pet = await ctx.db.get(args.petId);
    if (!pet) {
      throw new Error("Mascota no encontrada");
    }
    if (pet.ownerId !== (authUserId as Id<"users">)) {
      throw new Error("Solo podés eliminar tus propias mascotas");
    }

    // Check for active bookings with this pet
    const bookingPets = await ctx.db
      .query("bookingPets")
      .withIndex("by_petId", (q) => q.eq("petId", args.petId))
      .collect();
    for (const bp of bookingPets) {
      const booking = await ctx.db.get(bp.bookingId);
      if (booking && ["pending", "accepted", "in_progress"].includes(booking.status)) {
        throw new Error("Esta mascota tiene reservas activas. Cancelá las reservas antes de eliminarla.");
      }
    }

    // Soft delete by setting isActive to false
    await ctx.db.patch(args.petId, {
      isActive: false,
      updatedAt: Date.now(),
    });
    return args.petId;
  },
});
