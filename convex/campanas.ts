import { internalMutation } from "./_generated/server";
import { v } from "convex/values";
import { getUserRoles } from "./_helpers/auth";

// In-app notices (the bell of the sitter / owner panel) that nudge people to finish their setup.
// PM 2026-11-07: automatic, for sitters without a service and owners without a pet.
// PM 2026-11-07 22:48 UTC: also sitters that never sent their DNI (optional, "Verificado" badge).

const HORA = 60 * 60 * 1000;
const DIA = 24 * HORA;
/** First notice this long after signup (gives time to finish on their own). */
export const PRIMER_AVISO = 2 * HORA;
/** Reminder this long after the first notice, if still missing. Never more than these two. */
export const RECORDATORIO = 3 * DIA;
/** DNI notice only to sitters who signed up from this moment (0 = also the ones already registered). */
export const VERIFICACION_DESDE = 0;
/** Only users created within this window are checked (first notice + reminder + margin). */
export const VENTANA = 7 * DIA;

export const AVISOS = {
  servicio: {
    tipos: ["campana_cargar_servicio", "campana_cargar_servicio_2"],
    link: "/sitter/services",
    title: "Te falta un paso para aparecer en PawPal",
    body: "Todavía no tenés ningún servicio cargado. Tocá Servicios y después Agregar servicio para que los dueños te encuentren.",
  },
  verificacion: {
    tipos: ["campana_verificar_identidad", "campana_verificar_identidad_2"],
    link: "/sitter/profile",
    title: "Sumá el badge Verificado a tu perfil",
    body: "Es opcional y les da más confianza a los dueños. En Mi perfil tocá Verificarme y subí las fotos de tu DNI. Lo revisamos y te avisamos.",
  },
  mascota: {
    tipos: ["campana_cargar_mascota", "campana_cargar_mascota_2"],
    link: "/owner/pets",
    title: "Sumá a tu mascota en PawPal",
    body: "Todavía no cargaste ninguna mascota. Agregala en Mascotas y vas a poder reservar un paseo o un cuidado en un par de toques.",
  },
} as const;

type Clave = keyof typeof AVISOS;

/** Which notice (0 = first, 1 = reminder) is due for this user now, or null. */
function avisoQueToca(clave: Clave, alta: number, previas: { type: string; _creationTime: number }[], ahora: number) {
  const [t1, t2] = AVISOS[clave].tipos;
  const primero = previas.find((n) => n.type === t1);
  if (previas.some((n) => n.type === t2)) return null;
  if (!primero) return ahora - alta >= PRIMER_AVISO ? 0 : null;
  return ahora - primero._creationTime >= RECORDATORIO ? 1 : null;
}

/**
 * Hourly (crons.ts). Sitters with no enabled service and owners with no active pet get the notice
 * 2 hours after signup, and one reminder 3 days later if still missing. Never more than two each.
 */
export const recordatoriosOnboarding = internalMutation({
  args: { dryRun: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const ahora = Date.now();
    const enviados: { userId: string; clave: Clave; numero: number }[] = [];
    // Solo altas recientes: el primer aviso sale a las 2 h y el recordatorio 3 días después, así que
    // nadie con más de VENTANA de antigüedad tiene un aviso pendiente (medido 10/11: leer todos los usuarios
    // y sus avisos cada hora era de lo que más gastaba del plan gratis de Convex).
    const users = await ctx.db
      .query("users")
      .withIndex("by_creation_time", (q) => q.gt("_creationTime", ahora - VENTANA))
      .collect();
    for (const user of users as any[]) {
      if (user.isActive === false || user.isDeleted) continue;
      const email = String(user.email ?? "").toLowerCase();
      if (!email || email.endsWith("@seed.pawpal.com")) continue;
      const roles = getUserRoles(user);
      const alta = user._creationTime;
      let previas: any[] | null = null;
      const cargarPrevias = async () =>
        (previas ??= await ctx.db
          .query("notifications")
          .withIndex("by_userId", (q) => q.eq("userId", user._id))
          .collect());

      const pendientes: Clave[] = [];
      if (roles.includes("sitter")) {
        const profile = await ctx.db
          .query("sitterProfiles")
          .withIndex("by_userId", (q) => q.eq("userId", user._id))
          .first();
        if (profile) {
          const services = await ctx.db
            .query("sitterServices")
            .withIndex("by_sitterId", (q) => q.eq("sitterId", user._id))
            .collect();
          if (!services.some((s) => s.isEnabled)) pendientes.push("servicio");
          // DNI: solo a quien nunca lo mandó (pendiente, aprobado o rechazado ya tienen su propio aviso)
          if ((!user.verificationStatus || user.verificationStatus === "none") && alta >= VERIFICACION_DESDE) pendientes.push("verificacion");
        }
      }
      if (roles.includes("owner")) {
        const pets = await ctx.db
          .query("pets")
          .withIndex("by_ownerId", (q) => q.eq("ownerId", user._id))
          .collect();
        if (!pets.some((p: any) => p.isActive !== false)) pendientes.push("mascota");
      }

      for (const clave of pendientes) {
        const numero = avisoQueToca(clave, alta, await cargarPrevias(), ahora);
        if (numero === null) continue;
        const aviso = AVISOS[clave];
        enviados.push({ userId: String(user._id), clave, numero });
        if (args.dryRun) continue;
        await ctx.db.insert("notifications", {
          userId: user._id,
          title: aviso.title,
          body: aviso.body,
          type: aviso.tipos[numero],
          link: aviso.link,
          isRead: false,
          updatedAt: ahora,
        });
      }
    }
    return { cantidad: enviados.length, enviados };
  },
});

/** The one-off campaign of 2026-11-07 (kept for history; the hourly job above replaces it). */
export const avisoCargarServicio = internalMutation({
  args: {
    dryRun: v.boolean(),
    title: v.optional(v.string()),
    body: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const profiles = await ctx.db.query("sitterProfiles").collect();
    const destinatarios: string[] = [];
    for (const p of profiles) {
      const user: any = await ctx.db.get(p.userId);
      if (!user || user.isActive === false || user.isDeleted) continue;
      if (!getUserRoles(user).includes("sitter")) continue;
      const email = String(user.email ?? "").toLowerCase();
      if (email.endsWith("@seed.pawpal.com")) continue;
      const services = await ctx.db
        .query("sitterServices")
        .withIndex("by_sitterId", (q) => q.eq("sitterId", user._id))
        .collect();
      if (services.some((s) => s.isEnabled)) continue;
      const previas = await ctx.db
        .query("notifications")
        .withIndex("by_userId", (q) => q.eq("userId", user._id))
        .collect();
      if (previas.some((n) => n.type === "campana_cargar_servicio")) continue;
      destinatarios.push(String(user._id));
      if (!args.dryRun) {
        await ctx.db.insert("notifications", {
          userId: user._id,
          title: args.title ?? AVISOS.servicio.title,
          body: args.body ?? AVISOS.servicio.body,
          type: "campana_cargar_servicio",
          link: AVISOS.servicio.link,
          isRead: false,
          updatedAt: Date.now(),
        });
      }
    }
    return { cantidad: destinatarios.length, destinatarios };
  },
});
