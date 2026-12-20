import { internalMutation } from "./_generated/server";

/**
 * Seed 2 test businesses for QA testing.
 * Run: npx convex run seedBusinesses:seed
 * Remove: npx convex run seedBusinesses:remove
 */

const SEED_BUSINESSES = [
  {
    name: "Patitas Felices Veterinaria",
    type: "Veterinaria",
    description:
      "Clínica veterinaria integral en Palermo con atención 24hs para emergencias. Vacunación, desparasitación, cirugía, y control general para perros y gatos.",
    city: "Buenos Aires",
    address: "Av. Santa Fe 3200, Palermo",
    phone: "+5491155551234",
    website: "https://patitasfelices.com.ar",
    instagram: "patitasfelicesvet",
    email: "info@patitasfelices.com.ar",
    isVerified: true,
    rating: 4.8,
    reviewCount: 42,
    services: [
      { name: "Consulta general", price: 8500, duration: 30, description: "Control de salud, vacunas y diagnóstico" },
      { name: "Peluquería canina", price: 6000, duration: 60, description: "Baño, corte y cepillado" },
      { name: "Guardería diurna", price: 5500, duration: 480, description: "Cuidado durante el día con patio y juegos" },
    ],
    operatingHours: {
      monday: { open: "09:00", close: "20:00" },
      tuesday: { open: "09:00", close: "20:00" },
      wednesday: { open: "09:00", close: "20:00" },
      thursday: { open: "09:00", close: "20:00" },
      friday: { open: "09:00", close: "20:00" },
      saturday: { open: "10:00", close: "14:00" },
      sunday: null,
    },
    _seedTag: "pawpal_seed_business",
  },
  {
    name: "Glamour Pet Spa",
    type: "Peluquero",
    description:
      "Peluquería canina premium en Palermo Soho. Especialistas en razas de pelo largo, stripping, y spa con aromaterapia para mascotas ansiosas.",
    city: "Buenos Aires",
    address: "Honduras 4800, Palermo Soho",
    phone: "+5491155559876",
    website: "",
    instagram: "glamourpetspa",
    email: "turnos@glamourpetspa.com.ar",
    isVerified: true,
    rating: 4.9,
    reviewCount: 67,
    services: [
      { name: "Baño completo", price: 7000, duration: 60, description: "Baño, secado y perfume" },
      { name: "Corte de raza", price: 9500, duration: 90, description: "Corte según estándar de raza" },
      { name: "Spa relax", price: 12000, duration: 120, description: "Baño con aromaterapia, masajes y limpieza dental" },
    ],
    operatingHours: {
      monday: { open: "10:00", close: "19:00" },
      tuesday: { open: "10:00", close: "19:00" },
      wednesday: { open: "10:00", close: "19:00" },
      thursday: { open: "10:00", close: "19:00" },
      friday: { open: "10:00", close: "19:00" },
      saturday: { open: "10:00", close: "15:00" },
      sunday: null,
    },
    _seedTag: "pawpal_seed_business",
  },
];

export const seed = internalMutation({
  args: {},
  handler: async (ctx) => {
    const ids = [];
    for (const biz of SEED_BUSINESSES) {
      const { services, _seedTag, ...businessData } = biz;

      const businessId = await ctx.db.insert("businesses", {
        ...businessData,
        website: businessData.website || undefined,
        status: "approved",
        services: services.map((s) => ({
          ...s,
          price: String(s.price),
          duration: String(s.duration),
        })),
        operatingHours: businessData.operatingHours as any,
        updatedAt: Date.now(),
        _seedTag,
      } as any);

      ids.push(businessId);
    }
    return { inserted: ids.length, ids };
  },
});

export const remove = internalMutation({
  args: {},
  handler: async (ctx) => {
    const all = await ctx.db.query("businesses").collect();
    const seeded = all.filter((b) => (b as any)._seedTag === "pawpal_seed_business");
    for (const b of seeded) {
      await ctx.db.delete(b._id);
    }
    return { removed: seeded.length };
  },
});
