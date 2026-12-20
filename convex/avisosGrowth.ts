import { internalMutation, internalQuery, type MutationCtx } from "./_generated/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { getUserRoles } from "./_helpers/auth";
import { programarPush } from "./_helpers/push";
import { esDestinatario } from "./primeraReserva";

// Growth plan approved by PM 2026-11-12: two one-off notices on Tuesday 17/11, after the 16/11 release
// (direct payment with receipt). Bell + push only, no mail (Resend cap).
//  - clientes: sitters with at least 1 enabled service -> "Traé a tus clientes", link to Ganancias, where
//    the sitter sets up Medios de pago.
//  - mascota: owners with no active pet -> "Cargá a tu mascota", link /owner/pets. Skips anyone who got the
//    onboarding pet reminder (campana_cargar_mascota / _2) in the last 3 days.
// One notice per person: a working sitter who also has the owner role gets only the sitter one (same rule as
// sugerirCuidadores, which doesn't send owner mails to working sitters).
// Marker = bell notification type, so running it twice sends nothing new.
// Run by hand after the deploy (copy text approved by PM via Growth, do not edit). No JSON args needed:
//   avisosGrowth:contar      -> counts only, sends nothing
//   avisosGrowth:programar   -> schedules mandar for CUANDO (17/11 12:00 Buenos Aires)
//   avisosGrowth:anular      -> cancels what programar scheduled, if it hasn't run yet
//   avisosGrowth:estado      -> what is scheduled and, after it ran, how many got each notice

const DIA = 24 * 60 * 60 * 1000;
/** Tuesday 17/11/2026 12:00 in Buenos Aires (15:00 UTC). */
export const CUANDO = Date.UTC(2026, 10, 17, 15, 0, 0);
/** The bell and the push need a title; the approved text is the body. */
export const TITULO = "PawPal";

export const AVISOS = {
  clientes: {
    tipo: "growth_traer_clientes",
    link: "/sitter/earnings",
    body: "¿Ya cuidás perros de clientes tuyos? Pediles que te reserven por PawPal. Te pagan directo como siempre (link, alias o USDT) y tenés todo en un lugar: la reserva, el chat y el comprobante. Equipo PawPal",
  },
  mascota: {
    tipo: "growth_cargar_mascota",
    link: "/owner/pets",
    body: "Cargá a tu mascota en un minuto: así el cuidador sabe a quién va a cuidar antes de aceptar. Equipo PawPal",
  },
} as const;
export type Cual = keyof typeof AVISOS;

/** Onboarding pet reminder (campanas.ts): whoever got it in the last RECIENTE doesn't get this one. */
export const TIPOS_MASCOTA_RECIENTE = ["campana_cargar_mascota", "campana_cargar_mascota_2"];
export const RECIENTE = 3 * DIA;
export const CLAVE_PROGRAMA = "avisos_growth_17_11";

/** Which notice this user gets (pure; for tests). */
export function avisoPara(a: {
  esCuidadorConServicio: boolean;
  esDueno: boolean;
  mascotasActivas: number;
  previas: { type: string; _creationTime: number }[];
  ahora: number;
}): { cual: Cual } | { salta: "ya_avisado" | "mascota_reciente" } | null {
  let cual: Cual | null = null;
  if (a.esCuidadorConServicio) cual = "clientes";
  else if (a.esDueno && a.mascotasActivas === 0) {
    if (a.previas.some((n) => TIPOS_MASCOTA_RECIENTE.includes(n.type) && a.ahora - n._creationTime < RECIENTE)) {
      return { salta: "mascota_reciente" };
    }
    cual = "mascota";
  }
  if (!cual) return null;
  if (a.previas.some((n) => n.type === AVISOS[cual!].tipo)) return { salta: "ya_avisado" };
  return { cual };
}

async function correr(ctx: MutationCtx, dryRun: boolean) {
  const ahora = Date.now();
  const r = {
    dryRun, cuidadores: 0, duenos: 0, conPush: 0,
    yaAvisados: 0, mascotaReciente: 0, cuidadorYDuenoSinMascota: 0,
  };
  const users = (await ctx.db.query("users").collect()) as any[];
  for (const user of users) {
    if (!esDestinatario(user)) continue;
    const roles = getUserRoles(user);
    let esCuidadorConServicio = false;
    if (roles.includes("sitter")) {
      const profile = await ctx.db.query("sitterProfiles").withIndex("by_userId", (q) => q.eq("userId", user._id)).first();
      if (profile) {
        const services = await ctx.db.query("sitterServices").withIndex("by_sitterId", (q) => q.eq("sitterId", user._id)).collect();
        esCuidadorConServicio = services.some((s) => s.isEnabled);
      }
    }
    const esDueno = roles.includes("owner");
    if (!esCuidadorConServicio && !esDueno) continue;
    let mascotasActivas = 0;
    if (esDueno) {
      const pets = await ctx.db.query("pets").withIndex("by_ownerId", (q) => q.eq("ownerId", user._id)).collect();
      mascotasActivas = pets.filter((p: any) => p.isActive !== false).length;
    }
    if (!esCuidadorConServicio && mascotasActivas > 0) continue;
    const previas = await ctx.db.query("notifications").withIndex("by_userId", (q) => q.eq("userId", user._id)).collect();
    const a = avisoPara({ esCuidadorConServicio, esDueno, mascotasActivas, previas, ahora });
    if (!a) continue;
    if ("salta" in a) {
      if (a.salta === "ya_avisado") r.yaAvisados++;
      else r.mascotaReciente++;
      continue;
    }
    if (a.cual === "clientes") {
      r.cuidadores++;
      if (esDueno && mascotasActivas === 0) r.cuidadorYDuenoSinMascota++;
    } else r.duenos++;
    const token = await ctx.db.query("pushTokens").withIndex("by_userId", (q) => q.eq("userId", user._id)).first();
    if (token) r.conPush++;
    if (dryRun) continue;
    const aviso = AVISOS[a.cual];
    await ctx.db.insert("notifications", {
      userId: user._id, title: TITULO, body: aviso.body, type: aviso.tipo, link: aviso.link, isRead: false, updatedAt: ahora,
    });
    if (token) await programarPush(ctx, { userId: user._id, title: TITULO, body: aviso.body, link: aviso.link, grupo: aviso.tipo });
  }
  if (!dryRun) {
    console.log(`[avisosGrowth] ${JSON.stringify(r)}`);
    // Kept so it can be read later (prod logs only last ~10 h): avisosGrowth:estado
    const fila = await filaPrograma(ctx);
    const corridas = [...(fila?.value?.corridas ?? []), { ...r, at: new Date(ahora).toISOString() }];
    const value = { ...(fila?.value ?? {}), corridas };
    if (fila) await ctx.db.patch(fila._id, { value, updatedAt: ahora } as any);
    else await ctx.db.insert("settings", { key: CLAVE_PROGRAMA, value, updatedAt: ahora } as any);
  }
  return r;
}

export const mandar = internalMutation({
  args: { dryRun: v.optional(v.boolean()) },
  handler: (ctx, args) => correr(ctx, !!args.dryRun),
});

/** Same as mandar with dryRun, without arguments (easier from the PC script). */
export const contar = internalMutation({
  args: {},
  handler: (ctx) => correr(ctx, true),
});

async function filaPrograma(ctx: any) {
  return (await ctx.db.query("settings").collect()).find((s: any) => s.key === CLAVE_PROGRAMA) ?? null;
}

/** Schedules mandar for CUANDO (or `cuando`). Running it again doesn't schedule a second send. */
export const programar = internalMutation({
  args: { cuando: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const ahora = Date.now();
    const cuando = args.cuando ?? CUANDO;
    if (cuando < ahora - 60 * 60 * 1000) {
      throw new Error(`La fecha ya pasó (${new Date(cuando).toISOString()}): pasá {"cuando": <ms>} con una fecha nueva.`);
    }
    const fila = await filaPrograma(ctx);
    if (fila?.value?.jobId) {
      const job: any = await ctx.db.system.get(fila.value.jobId);
      if (job && (job.state?.kind === "pending" || job.state?.kind === "inProgress" || job.state?.kind === "success")) {
        return { yaEstaba: true, cuando: new Date(fila.value.cuando).toISOString(), estado: job.state.kind };
      }
    }
    const jobId = await ctx.scheduler.runAt(Math.max(cuando, ahora), internal.avisosGrowth.mandar, {});
    const value = { jobId, cuando };
    if (fila) await ctx.db.patch(fila._id, { value, updatedAt: ahora } as any);
    else await ctx.db.insert("settings", { key: CLAVE_PROGRAMA, value, updatedAt: ahora } as any);
    return { programado: true, cuando: new Date(cuando).toISOString() };
  },
});

/** Cancels the scheduled send if it hasn't run yet. */
export const anular = internalMutation({
  args: {},
  handler: async (ctx) => {
    const fila = await filaPrograma(ctx);
    if (!fila?.value?.jobId) return { anulado: false, motivo: "no había nada programado" };
    const job: any = await ctx.db.system.get(fila.value.jobId);
    if (!job || job.state?.kind !== "pending") return { anulado: false, motivo: `ya no está pendiente (${job?.state?.kind ?? "no existe"})` };
    await ctx.scheduler.cancel(fila.value.jobId);
    return { anulado: true };
  },
});

/** What is scheduled and, after it ran, the counts. */
export const estado = internalQuery({
  args: {},
  handler: async (ctx) => {
    const fila = await filaPrograma(ctx);
    if (!fila) return { programado: false };
    const job: any = fila.value?.jobId ? await ctx.db.system.get(fila.value.jobId) : null;
    return {
      programado: !!fila.value?.jobId,
      cuando: fila.value?.cuando ? new Date(fila.value.cuando).toISOString() : null,
      estado: job?.state?.kind ?? null,
      corridas: fila.value?.corridas ?? [],
    };
  },
});
