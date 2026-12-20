import { query, mutation, internalAction, internalQuery } from "./_generated/server";
import { v, ConvexError } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { internal } from "./_generated/api";
import { Id } from "./_generated/dataModel";
import { avisarFotos } from "./avisosNegocios";

// ── Tipo de servicio de un negocio (PM 18/11: negocios en Explorar junto a los cuidadores) ─────────────────
// Los cuatro primeros son los mismos de los cuidadores (chips de Explorar); los otros tres son solo de negocios.
// La misma lista y la misma deducción están en src/lib/servicios-negocio.ts (el panel la usa para proponer el tipo).

export const TIPOS_SERVICIO_NEGOCIO = ["paseo", "guarderia", "visita", "entrenamiento", "peluqueria", "veterinaria", "otro"] as const;
export type TipoServicioNegocio = (typeof TIPOS_SERVICIO_NEGOCIO)[number];

const tipoServicioValidator = v.optional(v.union(
  v.literal("paseo"), v.literal("guarderia"), v.literal("visita"), v.literal("entrenamiento"),
  v.literal("peluqueria"), v.literal("veterinaria"), v.literal("otro")
));
const modalidadValidator = v.optional(v.union(v.literal("diurna"), v.literal("noche")));

const sinTildes = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/**
 * El tipo de un servicio: el que eligió el negocio o, si no eligió, el que se deduce del nombre y la descripción
 * ("Paseo" → paseo, "Pensionado" → guardería por noche, "Pasar el día" → guardería por día). Si el nombre no dice nada,
 * sale del tipo de negocio (hotel → guardería por noche, peluquería → peluquería...), y si tampoco, "otro".
 */
export function tipoDeServicioNegocio(
  s: { name: string; description?: string; tipo?: TipoServicioNegocio; modalidad?: "diurna" | "noche" },
  businessType: string
): { tipo: TipoServicioNegocio; modalidad?: "diurna" | "noche" } {
  if (s.tipo) return s.tipo === "guarderia" ? { tipo: "guarderia", modalidad: s.modalidad ?? "diurna" } : { tipo: s.tipo };
  const t = sinTildes(`${s.name} ${s.description ?? ""}`);
  if (/\bpase|caminata/.test(t)) return { tipo: "paseo" };
  if (/pension|noche|noctur|alojam|hosped|estadia|hotel/.test(t)) return { tipo: "guarderia", modalidad: "noche" };
  if (/guarder|pasar el dia|por dia|daycare|jornada|medio dia/.test(t)) return { tipo: "guarderia", modalidad: "diurna" };
  if (/adiestr|entren|educacion|obediencia/.test(t)) return { tipo: "entrenamiento" };
  if (/veterin|consulta|vacun|clinica|castrac|desparasit/.test(t)) return { tipo: "veterinaria" };
  if (/pelu|bano|corte|grooming|estetica|deslanad/.test(t)) return { tipo: "peluqueria" };
  if (/visita/.test(t)) return { tipo: "visita" };
  switch (businessType) {
    case "hotel": return { tipo: "guarderia", modalidad: "noche" };
    case "kennel":
    case "daycare": return { tipo: "guarderia", modalidad: "diurna" };
    case "trainer": return { tipo: "entrenamiento" };
    case "groomer": return { tipo: "peluqueria" };
    case "vet": return { tipo: "veterinaria" };
    default: return { tipo: "otro" };
  }
}

// ── Publicar servicio (PM 18/11, parte 3: "Publicar" producto o servicio desde una sola pantalla) ──────────────
export const MAX_SERVICIOS = 12;
export const MAX_NOMBRE_SERVICIO = 60;
export const MAX_DESCRIPCION_SERVICIO = 300;
export const MAX_PRECIO_SERVICIO = 10_000_000;

type ServicioNegocio = {
  name: string; price: number; duration?: string; description?: string;
  tipo?: TipoServicioNegocio; modalidad?: "diurna" | "noche";
};

/** Cleans and checks one service (pure; for tests). Throws ConvexError with the reason. */
export function limpiarServicio(s: ServicioNegocio): ServicioNegocio {
  const name = (s.name ?? "").trim().replace(/\s+/g, " ");
  if (name.length < 2) throw new ConvexError("Poné el nombre del servicio");
  if (name.length > MAX_NOMBRE_SERVICIO) throw new ConvexError(`El nombre puede tener hasta ${MAX_NOMBRE_SERVICIO} letras`);
  if (!Number.isFinite(s.price) || s.price <= 0) throw new ConvexError("Poné un precio mayor a cero");
  if (s.price > MAX_PRECIO_SERVICIO) throw new ConvexError("Revisá el precio: es demasiado alto");
  const description = s.description?.trim() || undefined;
  if (description && description.length > MAX_DESCRIPCION_SERVICIO) {
    throw new ConvexError(`La descripción puede tener hasta ${MAX_DESCRIPCION_SERVICIO} letras`);
  }
  const duration = s.duration?.trim().slice(0, 40) || undefined;
  const limpio: ServicioNegocio = { name, price: Math.round(s.price), ...(duration && { duration }), ...(description && { description }) };
  if (s.tipo) {
    limpio.tipo = s.tipo;
    if (s.tipo === "guarderia") limpio.modalidad = s.modalidad ?? "diurna";
  }
  return limpio;
}

const servicioArgs = {
  name: v.string(),
  price: v.number(),
  duration: v.optional(v.string()),
  description: v.optional(v.string()),
  tipo: tipoServicioValidator,
  modalidad: modalidadValidator,
};

async function miNegocioAprobado(ctx: any) {
  const user = await requireUser(ctx);
  const business = await ctx.db.query("businesses").withIndex("by_userId", (q: any) => q.eq("userId", user._id)).first();
  if (!business) throw new ConvexError("Primero registrá tu negocio");
  if (!business.isVerified) throw new ConvexError("Tu negocio está en revisión: cuando lo aprobemos vas a poder publicar");
  return business;
}

export const agregarServicio = mutation({
  args: servicioArgs,
  handler: async (ctx, args) => {
    const business = await miNegocioAprobado(ctx);
    if (business.services.length >= MAX_SERVICIOS) {
      throw new ConvexError(`Llegaste a ${MAX_SERVICIOS} servicios. Borrá uno para sumar otro.`);
    }
    await ctx.db.patch(business._id, { services: [...business.services, limpiarServicio(args)], updatedAt: Date.now() });
    return business.services.length;
  },
});

export const editarServicio = mutation({
  args: { indice: v.number(), ...servicioArgs },
  handler: async (ctx, { indice, ...args }) => {
    const business = await miNegocioAprobado(ctx);
    if (!Number.isInteger(indice) || !business.services[indice]) throw new ConvexError("Ese servicio ya no está");
    const services = business.services.map((s: ServicioNegocio, i: number) => (i === indice ? limpiarServicio(args) : s));
    await ctx.db.patch(business._id, { services, updatedAt: Date.now() });
  },
});

export const borrarServicio = mutation({
  args: { indice: v.number() },
  handler: async (ctx, { indice }) => {
    const business = await miNegocioAprobado(ctx);
    if (!Number.isInteger(indice) || !business.services[indice]) throw new ConvexError("Ese servicio ya no está");
    await ctx.db.patch(business._id, {
      services: business.services.filter((_: ServicioNegocio, i: number) => i !== indice),
      updatedAt: Date.now(),
    });
  },
});

// ── Auth helpers ───────────────────────────────────────────────────────────────

async function requireUser(ctx: any) {
  const authUserId = await getAuthUserId(ctx);
  if (!authUserId) throw new Error("No autenticado");

  // Primary: getAuthUserId returns users._id directly
  let user: any = null;
  try {
    user = await ctx.db.get(authUserId as Id<"users">);
  } catch {
    // authUserId may not be a valid users table ID — fall through to legacy lookup
  }

  if (!user || !("role" in user)) {
    // Legacy fallback: look up by authId field (use .first() to avoid .unique() throwing on duplicates)
    user = await ctx.db
      .query("users")
      .withIndex("by_authId", (q: any) => q.eq("authId", authUserId))
      .first();
  }

  if (!user) throw new Error("Usuario no encontrado");
  return user;
}

async function requireAdmin(ctx: any) {
  const user = await requireUser(ctx);
  const allRoles: string[] = Array.from(
    new Set([user.role, ...((user as any).roles ?? [])].filter(Boolean))
  );
  if (!allRoles.includes("admin")) throw new Error("Acceso denegado");
  return user;
}

// ── Queries ────────────────────────────────────────────────────────────────────

export const getBusinessById = query({
  args: { businessId: v.id("businesses") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.businessId);
  },
});

export const getBusinessByUserId = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("businesses")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .first();
  },
});

export const getVerifiedBusinesses = query({
  args: {
    city: v.optional(v.string()),
    businessType: v.optional(v.string()),
    search: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    let businesses = await ctx.db
      .query("businesses")
      .withIndex("by_isVerified", (q) => q.eq("isVerified", true))
      .collect();

    if (args.city) {
      businesses = businesses.filter((b) => b.city === args.city);
    }
    if (args.businessType) {
      businesses = businesses.filter((b) => b.businessType === args.businessType);
    }
    if (args.search) {
      const s = args.search.toLowerCase();
      businesses = businesses.filter(
        (b) =>
          b.businessName.toLowerCase().includes(s) ||
          b.description.toLowerCase().includes(s)
      );
    }

    return businesses;
  },
});

export const getAllBusinessApplications = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const apps = await ctx.db
      .query("businessApplications")
      .order("desc")
      .collect();

    // Attach user info to each application
    const withUsers = await Promise.all(
      apps.map(async (app) => {
        const user = await ctx.db.get(app.userId);
        return { ...app, user };
      })
    );

    // Pending first
    return withUsers.sort((a, b) => {
      if (a.status === "pending" && b.status !== "pending") return -1;
      if (a.status !== "pending" && b.status === "pending") return 1;
      return b.submittedAt - a.submittedAt;
    });
  },
});

export const getPendingApplications = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return await ctx.db
      .query("businessApplications")
      .withIndex("by_status", (q) => q.eq("status", "pending"))
      .collect();
  },
});

export const getPendingApplicationsCount = query({
  args: {},
  handler: async (ctx) => {
    try {
      await requireAdmin(ctx);
      const results = await ctx.db.query("businessApplications").collect();
      return results.filter((r) => r.status === "pending").length;
    } catch {
      return 0;
    }
  },
});

// ── Mutations ─────────────────────────────────────────────────────────────────

export const submitBusinessApplication = mutation({
  args: {
    businessName: v.string(),
    businessType: v.string(),
    description: v.string(),
    city: v.string(),
    address: v.optional(v.string()),
    contactPhone: v.string(),
    website: v.optional(v.string()),
    instagram: v.optional(v.string()),
    services: v.array(v.object({
      name: v.string(),
      price: v.number(),
      description: v.optional(v.string()),
    })),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);

    // Only block if there's a genuinely pending application
    const allApps = await ctx.db
      .query("businessApplications")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .collect();
    const pending = allApps.find((a) => a.status === "pending");
    if (pending) {
      throw new Error(
        `Ya tenés una solicitud pendiente para "${pending.businessName}". ` +
        `Podés retirarla desde /become-business y volver a aplicar.`
      );
    }
    // Approved or rejected applications do NOT block new submissions.
    // A user can register multiple businesses.

    const appId = await ctx.db.insert("businessApplications", {
      userId: user._id,
      businessName: args.businessName,
      businessType: args.businessType,
      contactEmail: user.email,
      contactPhone: args.contactPhone,
      description: args.description,
      website: args.website,
      city: args.city,
      address: args.address,
      instagram: args.instagram,
      services: args.services,
      status: "pending",
      submittedAt: Date.now(),
    });

    // Schedule confirmation email
    await ctx.scheduler.runAfter(0, internal.businesses.sendApplicationSubmittedEmail, {
      applicationId: appId,
    });

    return appId;
  },
});

export const approveBusinessApplication = mutation({
  args: {
    applicationId: v.id("businessApplications"),
    adminNote: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const app = await ctx.db.get(args.applicationId);
    if (!app) throw new Error("Solicitud no encontrada");

    // Update application status
    await ctx.db.patch(args.applicationId, {
      status: "approved",
      reviewedAt: Date.now(),
      reviewedBy: admin.name,
      adminNote: args.adminNote,
    });

    // Get user info
    const user = await ctx.db.get(app.userId);
    if (!user) throw new Error("Usuario no encontrado");

    // Create business profile — copy services from application
    const appServices = (app as any).services ?? [];
    const businessId = await ctx.db.insert("businesses", {
      userId: app.userId,
      businessName: app.businessName,
      businessType: app.businessType as any,
      description: app.description,
      phone: app.contactPhone,
      city: (app as any).city ?? user.city ?? "",
      address: (app as any).address,
      website: app.website,
      instagram: (app as any).instagram,
      services: appServices,
      verificationStatus: "approved",
      isVerified: true,
      badge: "official_store",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    // Business is tracked via the businesses table — no role change needed

    // Negocios en Explorar (PM 18/11): campanita + push para que suba fotos (los que tienen fotos salen primero)
    await avisarFotos(ctx, app.userId);

    // Schedule approval email
    await ctx.scheduler.runAfter(0, internal.businesses.sendApplicationApprovedEmail, {
      applicationId: args.applicationId,
      businessId,
    });

    return businessId;
  },
});

export const rejectBusinessApplication = mutation({
  args: {
    applicationId: v.id("businessApplications"),
    adminNote: v.string(),
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const app = await ctx.db.get(args.applicationId);
    if (!app) throw new Error("Solicitud no encontrada");

    await ctx.db.patch(args.applicationId, {
      status: "rejected",
      reviewedAt: Date.now(),
      reviewedBy: admin.name,
      adminNote: args.adminNote,
    });

    // Schedule rejection email
    await ctx.scheduler.runAfter(0, internal.businesses.sendApplicationRejectedEmail, {
      applicationId: args.applicationId,
    });
  },
});

/** Withdraw a pending business application */
export const withdrawApplication = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const pending = await ctx.db
      .query("businessApplications")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .collect()
      .then((apps) => apps.find((a) => a.status === "pending"));
    if (!pending) throw new Error("No tenés una solicitud pendiente");
    await ctx.db.patch(pending._id, { status: "rejected" as any, adminNote: "Retirada por el usuario" });
  },
});

/** Get current user's pending application (if any) */
export const getMyPendingApplication = query({
  args: {},
  handler: async (ctx) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) return null;
    const user = await ctx.db.get(authUserId as Id<"users">);
    if (!user) return null;
    const apps = await ctx.db
      .query("businessApplications")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .collect();
    return apps.find((a) => a.status === "pending") ?? null;
  },
});

export const updateBusinessProfile = mutation({
  args: {
    businessId: v.id("businesses"),
    businessName: v.optional(v.string()),
    description: v.optional(v.string()),
    phone: v.optional(v.string()),
    city: v.optional(v.string()),
    address: v.optional(v.string()),
    website: v.optional(v.string()),
    instagram: v.optional(v.string()),
    services: v.optional(v.array(v.object({
      name: v.string(),
      price: v.number(),
      duration: v.optional(v.string()),
      description: v.optional(v.string()),
      tipo: tipoServicioValidator,
      modalidad: modalidadValidator,
    }))),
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
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const business = await ctx.db.get(args.businessId);
    if (!business) throw new Error("Negocio no encontrado");
    if (business.userId !== user._id) throw new Error("Sin permisos");

    // Validate URL fields to prevent XSS (javascript: URIs)
    if (args.website !== undefined && args.website !== null) {
      const url = args.website.trim().toLowerCase();
      if (url && !url.startsWith("https://") && !url.startsWith("http://")) {
        throw new Error("El sitio web debe comenzar con https:// o http://");
      }
    }
    if (args.instagram !== undefined && args.instagram !== null) {
      // Instagram handles: only alphanumeric, underscores, dots
      const handle = args.instagram.trim();
      if (handle && !/^[a-zA-Z0-9_.]+$/.test(handle)) {
        throw new Error("El usuario de Instagram solo puede contener letras, números, puntos y guiones bajos");
      }
    }

    // Los servicios pasan por las mismas reglas que "Publicar" (versiones viejas de la app todavía los mandan desde acá)
    if (args.services && args.services.length > MAX_SERVICIOS) {
      throw new ConvexError(`Hasta ${MAX_SERVICIOS} servicios por negocio`);
    }
    const { businessId, ...updates } = args;
    if (updates.services) updates.services = updates.services.map(limpiarServicio);
    const filtered = Object.fromEntries(
      Object.entries(updates).filter(([, v]) => v !== undefined)
    );

    await ctx.db.patch(args.businessId, { ...filtered, updatedAt: Date.now() });
  },
});

/**
 * Negocios aprobados para Explorar, mezclados con los cuidadores (PM 18/11). Cada servicio sale con su tipo (el
 * elegido o el deducido del nombre), así los chips Paseo, Guardería, Visita y Entrenamiento también los muestran.
 * Primero los que tienen fotos. Lee solo los negocios verificados (hoy unos pocos).
 */
export const negociosParaExplorar = query({
  args: { city: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const verificados = await ctx.db
      .query("businesses")
      .withIndex("by_isVerified", (q) => q.eq("isVerified", true))
      .collect();
    const enCiudad = args.city ? verificados.filter((b) => b.city === args.city) : verificados;
    return enCiudad
      .map((b) => {
        const fotos = (b.galleryUrls ?? []).filter(Boolean);
        return {
          _id: b._id,
          businessName: b.businessName,
          businessType: b.businessType,
          city: b.city,
          address: b.address ?? null,
          logoUrl: b.logoUrl ?? null,
          portada: fotos[0] ?? null,
          fotos: fotos.length,
          rating: b.rating ?? 0,
          totalReviews: b.totalReviews ?? 0,
          productos: b.productosVisibles ?? 0,
          createdAt: b.createdAt,
          servicios: b.services.map((s, i) => ({
            indice: i,
            name: s.name,
            price: s.price,
            duration: s.duration ?? null,
            ...tipoDeServicioNegocio(s, b.businessType),
          })),
        };
      })
      .sort((a, b) => Number(b.fotos > 0) - Number(a.fotos > 0) || Number(!!b.logoUrl) - Number(!!a.logoUrl) || a.createdAt - b.createdAt);
  },
});

export const uploadBusinessLogo = mutation({
  args: {
    businessId: v.id("businesses"),
    storageId: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const business = await ctx.db.get(args.businessId);
    if (!business) throw new Error("Negocio no encontrado");
    if (business.userId !== user._id) throw new Error("Sin permisos");

    const url = await ctx.storage.getUrl(args.storageId as Id<"_storage">);
    if (!url) throw new Error("No se pudo resolver la imagen");

    await ctx.db.patch(args.businessId, {
      logoUrl: url,
      updatedAt: Date.now(),
    });
  },
});

export const updateBusinessGallery = mutation({
  args: {
    businessId: v.id("businesses"),
    galleryUrls: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const business = await ctx.db.get(args.businessId);
    if (!business) throw new Error("Negocio no encontrado");
    if (business.userId !== user._id) throw new Error("Sin permisos");
    if (args.galleryUrls.length > 6) throw new Error("Máximo 6 fotos en la galería");

    await ctx.db.patch(args.businessId, {
      galleryUrls: args.galleryUrls,
      updatedAt: Date.now(),
    });
  },
});

// ── Internal email actions ─────────────────────────────────────────────────────

import { callResend } from "./_helpers/email";

/** The business name and the admin note are typed by people: escape them before they go into the HTML (like emails.ts). */
function esc(s: unknown): string {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function businessEmailTemplate({
  title,
  greeting,
  lines,
  ctaLabel,
  ctaUrl,
}: {
  title: string;
  greeting: string;
  lines: string[];
  ctaLabel: string;
  ctaUrl: string;
}): string {
  const appUrl = process.env.APP_URL ?? "https://pawpal.lat";
  const bodyLines = lines
    .map((l) => `<p style="margin:0 0 12px;color:#374151;font-size:15px;line-height:1.6">${l}</p>`)
    .join("");

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>${title}</title>
</head>
<body style="margin:0;padding:0;background:#f9fafb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f9fafb;padding:40px 20px">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:580px">
          <tr>
            <td style="background:#006B54;border-radius:16px 16px 0 0;padding:28px 32px;text-align:center">
              <span style="color:white;font-size:24px;font-weight:900;letter-spacing:-0.5px">🐾 PawPal Negocios</span>
            </td>
          </tr>
          <tr>
            <td style="background:#ffffff;padding:32px;border-left:1px solid #e5e7eb;border-right:1px solid #e5e7eb">
              <h1 style="margin:0 0 8px;font-size:22px;font-weight:800;color:#111827">${title}</h1>
              <p style="margin:0 0 24px;color:#6b7280;font-size:14px">${greeting}</p>
              ${bodyLines}
              <div style="text-align:center;margin:28px 0 8px">
                <a href="${ctaUrl}" style="display:inline-block;background:#006B54;color:#ffffff;font-weight:700;font-size:15px;text-decoration:none;padding:14px 32px;border-radius:100px">${ctaLabel}</a>
              </div>
            </td>
          </tr>
          <tr>
            <td style="background:#f3f4f6;border-radius:0 0 16px 16px;padding:20px 32px;border:1px solid #e5e7eb;border-top:none;text-align:center">
              <p style="margin:0;color:#9ca3af;font-size:12px">
                © 2026 PawPal · Buenos Aires · Montevideo<br/>
                <a href="${appUrl}/terms" style="color:#9ca3af">Términos</a> ·
                <a href="${appUrl}/privacy" style="color:#9ca3af">Privacidad</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export const sendApplicationSubmittedEmail = internalAction({
  args: { applicationId: v.id("businessApplications") },
  handler: async (ctx, args) => {
    const app = await ctx.runQuery(internal.businesses.getApplicationForEmail, {
      applicationId: args.applicationId,
    });
    if (!app || !app.contactEmail) return;

    const appUrl = process.env.APP_URL ?? "https://pawpal.lat";
    const html = businessEmailTemplate({
      title: "Solicitud recibida",
      greeting: `Hola 👋`,
      lines: [
        `Recibimos la solicitud para registrar <strong>${esc(app.businessName)}</strong> como negocio verificado en PawPal.`,
        `Nuestro equipo revisará la información y te notificaremos por email cuando sea aprobada. El proceso puede tomar hasta 48 horas hábiles.`,
      ],
      ctaLabel: "Ir a PawPal",
      ctaUrl: appUrl,
    });

    await callResend(
      app.contactEmail,
      "Recibimos tu solicitud — PawPal Negocios",
      html
    );
  },
});

export const sendApplicationApprovedEmail = internalAction({
  args: {
    applicationId: v.id("businessApplications"),
    businessId: v.id("businesses"),
  },
  handler: async (ctx, args) => {
    const app = await ctx.runQuery(internal.businesses.getApplicationForEmail, {
      applicationId: args.applicationId,
    });
    if (!app || !app.contactEmail) return;

    const appUrl = process.env.APP_URL ?? "https://pawpal.lat";
    const html = businessEmailTemplate({
      title: "¡Tu negocio fue verificado! 🎉",
      greeting: `Hola 👋`,
      lines: [
        `<strong>${esc(app.businessName)}</strong> fue aprobado como negocio oficial en PawPal.`,
        `Ya podés acceder a tu panel de negocio y empezar a gestionar tu perfil público.`,
        // Negocios en Explorar (PM 18/11): el negocio sale junto a los cuidadores y con fotos va primero
        `Subí 3 fotos de tu lugar y cargá tus servicios con precio: así salís en Explorar junto a los cuidadores, y los negocios con fotos van primero.`,
      ],
      ctaLabel: "Ir a mi panel",
      ctaUrl: `${appUrl}/business/dashboard`,
    });

    await callResend(
      app.contactEmail,
      "¡Tu negocio fue verificado! — PawPal Negocios",
      html
    );
  },
});

export const sendApplicationRejectedEmail = internalAction({
  args: { applicationId: v.id("businessApplications") },
  handler: async (ctx, args) => {
    const app = await ctx.runQuery(internal.businesses.getApplicationForEmail, {
      applicationId: args.applicationId,
    });
    if (!app || !app.contactEmail) return;

    const appUrl = process.env.APP_URL ?? "https://pawpal.lat";
    const note = app.adminNote ?? "No se proporcionó un motivo específico.";
    const html = businessEmailTemplate({
      title: "Solicitud no aprobada",
      greeting: `Hola 👋`,
      lines: [
        `Luego de revisar la solicitud para <strong>${esc(app.businessName)}</strong>, no pudimos aprobarla en este momento.`,
        `<strong>Motivo:</strong> ${esc(note)}`,
        `Si creés que hay un error, podés volver a enviar una solicitud o contactarnos por soporte.`,
      ],
      ctaLabel: "Contactar soporte",
      ctaUrl: `${appUrl}/help`,
    });

    await callResend(
      app.contactEmail,
      "Solicitud revisada — PawPal Negocios",
      html
    );
  },
});

export const getApplicationForEmail = internalQuery({
  args: { applicationId: v.id("businessApplications") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.applicationId);
  },
});
