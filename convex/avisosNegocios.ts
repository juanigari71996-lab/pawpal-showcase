import { internalAction, internalMutation, internalQuery, type MutationCtx } from "./_generated/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { programarPush } from "./_helpers/push";
import { callResendConCupo } from "./_helpers/email";
import { template } from "./emails";
import { PIE_BAJA, SOPORTE, deBaja } from "./primeraReserva";

// Negocios en Explorar (PM 18/11): "pedir a los negocios que suban fotos también, porque son horribles, no tienen
// fotos ahora". From 23/11 the approved businesses show up in Explorar mixed with the sitters, and the ones with photos
// go first (businesses.negociosParaExplorar). Two ways to ask:
//  - every business approved from now on gets this bell + push when it is approved (businesses.approveBusinessApplication);
//  - the ones already approved without photos get it once, after the 23/11 deploy: bell + push + one mail inside the
//    "otros" daily cap (few businesses). Marker = the bell type, so running it twice sends nothing new.
// Run after the deploy (the 23/11 script does it):
//   avisosNegocios:contar     -> counts only, sends nothing
//   avisosNegocios:programar  -> schedules mandar for 12:00 Buenos Aires (15:00 UTC) of the day it runs, or the next day
//   avisosNegocios:estado     -> what is scheduled and, after it ran, the counts

export const TIPO = "negocio_subir_fotos";
export const TITULO = "Subí fotos de tu negocio";
export const LINK = "/business/profile#fotos";
export const BODY =
  "Tu negocio sale en Explorar junto a los cuidadores, y los que tienen fotos van primero. Subí 3 fotos de tu lugar desde el celu: es un minuto. Equipo PawPal";
export const CLAVE_PROGRAMA = "avisos_negocios_fotos";
const HORA_UTC = 15; // 12:00 en Buenos Aires

/** Who gets the photo notice (pure; for tests). */
export function avisoFotos(
  b: { isVerified: boolean; galleryUrls?: string[] },
  previas: { type: string }[]
): "avisar" | "no_aprobado" | "tiene_fotos" | "ya_avisado" {
  if (!b.isVerified) return "no_aprobado";
  if ((b.galleryUrls?.length ?? 0) > 0) return "tiene_fotos";
  if (previas.some((n) => n.type === TIPO)) return "ya_avisado";
  return "avisar";
}

/** Next 12:00 Buenos Aires (15:00 UTC) from `ahora`, today if it hasn't passed (pure). */
export function proximoMediodia(ahora: number): number {
  const d = new Date(ahora);
  const hoy = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), HORA_UTC, 0, 0);
  return hoy > ahora ? hoy : hoy + 24 * 60 * 60 * 1000;
}

/** Bell + push for one business owner (also used when a business is approved). */
export async function avisarFotos(ctx: MutationCtx, userId: Id<"users">) {
  await ctx.db.insert("notifications", {
    userId, title: TITULO, body: BODY, type: TIPO, link: LINK, isRead: false, updatedAt: Date.now(),
  } as any);
  await programarPush(ctx, { userId, title: TITULO, body: BODY, link: LINK, grupo: TIPO });
}

async function correr(ctx: MutationCtx, dryRun: boolean) {
  const ahora = Date.now();
  const r = { dryRun, avisados: 0, conMail: 0, conPush: 0, yaAvisados: 0, conFotos: 0, deBaja: 0 };
  const negocios = await ctx.db.query("businesses").withIndex("by_isVerified", (q) => q.eq("isVerified", true)).collect();
  for (const b of negocios) {
    const previas = await ctx.db.query("notifications").withIndex("by_userId", (q) => q.eq("userId", b.userId)).collect();
    const que = avisoFotos(b, previas);
    if (que === "tiene_fotos") { r.conFotos++; continue; }
    if (que === "ya_avisado") { r.yaAvisados++; continue; }
    if (que !== "avisar") continue;
    r.avisados++;
    const token = await ctx.db.query("pushTokens").withIndex("by_userId", (q) => q.eq("userId", b.userId)).first();
    if (token) r.conPush++;
    const user: any = await ctx.db.get(b.userId);
    const baja = deBaja(previas);
    if (baja) r.deBaja++;
    const mail = !baja && typeof user?.email === "string" && user.email.includes("@");
    if (mail) r.conMail++;
    if (dryRun) continue;
    await avisarFotos(ctx, b.userId);
    if (mail) {
      await ctx.scheduler.runAfter(0, internal.avisosNegocios.mandarMail, {
        to: user.email, negocio: b.businessName,
      });
    }
  }
  if (!dryRun) {
    console.log(`[avisosNegocios] ${JSON.stringify(r)}`);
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

export const contar = internalMutation({
  args: {},
  handler: (ctx) => correr(ctx, true),
});

/** The mail (pure, for tests): the business name is typed by people, so it is escaped. */
export function armarMail(negocio: string) {
  const appUrl = process.env.APP_URL ?? "https://pawpal.lat";
  const nombre = String(negocio ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  return {
    subject: "Subí fotos de tu negocio a PawPal",
    html: template({
      preheader: "Los negocios con fotos salen primero en Explorar.",
      title: "Tu negocio ya sale en Explorar",
      greeting: "Hola 👋",
      lines: [
        `<strong>${nombre}</strong> ahora aparece en Explorar junto a los cuidadores, con la marca de negocio oficial.`,
        "Los negocios con fotos salen primero. Subí 3 fotos de tu lugar desde el celu: la primera es la portada.",
        "Fijate también que cada servicio tenga su tipo (paseo, guardería, pensionado…): así aparecés cuando alguien busca eso.",
      ],
      ctaLabel: "Subir fotos",
      ctaUrl: `${appUrl}${LINK}`,
      footerNote: `¿Dudas? Respondé este mail o escribinos a ${SOPORTE}. ${PIE_BAJA}`,
    }),
  };
}

export const mandarMail = internalAction({
  args: { to: v.string(), negocio: v.string() },
  handler: async (ctx, args) => {
    const { subject, html } = armarMail(args.negocio);
    await callResendConCupo(ctx, "negocio_fotos", args.to, subject, html, SOPORTE);
  },
});

async function filaPrograma(ctx: any) {
  return (await ctx.db.query("settings").collect()).find((s: any) => s.key === CLAVE_PROGRAMA) ?? null;
}

/** Schedules mandar for the next 12:00 Buenos Aires (or `cuando`). Running it again doesn't schedule a second send. */
export const programar = internalMutation({
  args: { cuando: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const ahora = Date.now();
    const cuando = Math.max(args.cuando ?? proximoMediodia(ahora), ahora);
    const fila = await filaPrograma(ctx);
    if (fila?.value?.jobId) {
      const job: any = await ctx.db.system.get(fila.value.jobId);
      if (job && (job.state?.kind === "pending" || job.state?.kind === "inProgress" || job.state?.kind === "success")) {
        return { yaEstaba: true, cuando: new Date(fila.value.cuando).toISOString(), estado: job.state.kind };
      }
    }
    const jobId = await ctx.scheduler.runAt(cuando, internal.avisosNegocios.mandar, {});
    const value = { ...(fila?.value ?? {}), jobId, cuando };
    if (fila) await ctx.db.patch(fila._id, { value, updatedAt: ahora } as any);
    else await ctx.db.insert("settings", { key: CLAVE_PROGRAMA, value, updatedAt: ahora } as any);
    return { programado: true, cuando: new Date(cuando).toISOString() };
  },
});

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
