import { internalAction, internalMutation } from "./_generated/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { callResend } from "./_helpers/email";
import { programarPush } from "./_helpers/push";
import { template } from "./emails";
import { esDestinatario, deBaja, PIE_BAJA, SOPORTE, mailsHoy, cupoLibre, inicioDiaUTC, filaCupoActualizar, CLAVE_CUPO_ACTUALIZAR } from "./primeraReserva";

// PM 2026-11-10: tell every user to update the app. The app bundles the web code, so people on
// an old store version don't see what we ship. One-off broadcast, run by hand (no cron):
//   avisoActualizar:avisarActualizar {"dryRun":true}   -> counts only
//   avisoActualizar:avisarActualizar {}                -> sends
// Each real user gets, once: a bell notice + a push (only phones with notifications on) + a mail
// (skipped for BAJA). Mails go out at most TOPE_MAILS_DIA per day (Resend daily limit, other routines
// also send), people with no push token first because the mail is the only way to reach them.
// Marker = bell notification type "actualizar_app", so running it twice sends nothing new.

const DIA = 24 * 60 * 60 * 1000;
export const TIPO = "actualizar_app";
export const TOPE_MAILS_DIA = 40;
/** Gap between two mails of the same day (Resend allows a few per second). */
const ESPACIO_MS = 3000;

export const LINKS = {
  android: "https://play.google.com/store/apps/details?id=lat.pawpal.app",
  ios: "https://apps.apple.com/ar/app/id6830176491",
  /** Detects the phone and opens the right store; on a computer it shows the web. */
  generico: "https://pawpal.lat/app",
};

/** Store link for a user's devices (pure). */
export function linkPara(plataformas: string[]) {
  const set = new Set(plataformas);
  if (set.size === 1 && set.has("android")) return LINKS.android;
  if (set.size === 1 && set.has("ios")) return LINKS.ios;
  return LINKS.generico;
}

export const AVISO = {
  title: "Hay una versión nueva de PawPal",
  body: "Actualizala desde Google Play o App Store para ver todo lo nuevo: avisos al instante, cuidadores cerca tuyo en el mapa y más.",
};

export const avisarActualizar = internalMutation({
  args: { dryRun: v.optional(v.boolean()), topeMailsDia: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const ahora = Date.now();
    const tope = Math.max(1, args.topeMailsDia ?? TOPE_MAILS_DIA);
    const resumen = {
      dryRun: !!args.dryRun, usuarios: 0, yaAvisados: 0, iphoneAlDia: 0, campanitas: 0,
      conPush: 0, pushAndroid: 0, pushIphone: 0, mails: 0, deBaja: 0, diasDeMails: 0,
    };
    const mails: { to: string; nombre: string; link: string; conPush: boolean }[] = [];
    const users = (await ctx.db.query("users").collect()) as any[];
    for (const user of [...users].sort((a, b) => a._creationTime - b._creationTime)) {
      if (!esDestinatario(user)) continue;
      resumen.usuarios++;
      const previas = await ctx.db.query("notifications").withIndex("by_userId", (q) => q.eq("userId", user._id)).collect();
      if (previas.some((n) => n.type === TIPO)) { resumen.yaAvisados++; continue; }
      const tokens = await ctx.db.query("pushTokens").withIndex("by_userId", (q) => q.eq("userId", user._id)).collect();
      const plataformas = tokens.map((t) => t.platform);
      // iPhone push only exists from 1.0.12 (the latest): someone with only an iPhone token is up to date
      if (plataformas.length && plataformas.every((p) => p === "ios")) { resumen.iphoneAlDia++; continue; }
      const link = linkPara(plataformas);
      resumen.campanitas++;
      if (tokens.length) resumen.conPush++;
      if (plataformas.includes("android")) resumen.pushAndroid++;
      if (plataformas.includes("ios")) resumen.pushIphone++;
      if (deBaja(previas)) resumen.deBaja++;
      else mails.push({ to: user.email, nombre: String(user.name ?? "").trim().split(/\s+/)[0] ?? "", link, conPush: tokens.length > 0 });
      if (args.dryRun) continue;
      await ctx.db.insert("notifications", {
        userId: user._id, title: AVISO.title, body: AVISO.body, type: TIPO, link, isRead: false, updatedAt: ahora,
      });
      if (tokens.length) await programarPush(ctx, { userId: user._id, title: AVISO.title, body: AVISO.body, link, grupo: "actualizar-app" });
    }
    // No push token first: the mail is the only thing that reaches them outside the app
    const orden = [...mails.filter((m) => !m.conPush), ...mails.filter((m) => m.conPush)];
    resumen.mails = orden.length;
    resumen.diasDeMails = Math.ceil(orden.length / tope);
    if (args.dryRun) return resumen;
    for (let i = 0; i < orden.length; i++) {
      const { conPush: _c, ...m } = orden[i];
      const espera = Math.floor(i / tope) * DIA + (i % tope) * ESPACIO_MS;
      await ctx.scheduler.runAfter(espera, internal.avisoActualizar.enviarMail, m);
    }
    return resumen;
  },
});

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Email (pure, for tests and preview). */
export function armarMail(a: { nombre: string; link: string }) {
  const tienda = 'style="color:#006B54;font-weight:600"';
  return {
    subject: `${a.nombre ? `${a.nombre}, actualizá` : "Actualizá"} PawPal en tu celular`,
    html: template({
      preheader: "Hay mejoras nuevas que solo ves con la última versión de la app.",
      title: "Hay una versión nueva de PawPal",
      greeting: a.nombre ? `Hola, ${esc(a.nombre)}` : "Hola",
      lines: [
        "Estuvimos sumando mejoras: avisos al instante cuando te piden una reserva o te escriben, cuidadores cerca tuyo en el mapa y un montón de arreglos.",
        `Si usás PawPal en el celular, actualizala para verlas: entrá a <a href="${LINKS.android}" ${tienda}>Google Play</a> o <a href="${LINKS.ios}" ${tienda}>App Store</a>, buscá PawPal y tocá <b>Actualizar</b>.`,
        "Si entrás desde pawpal.lat en la compu, no tenés que hacer nada: ya tenés todo.",
      ],
      ctaLabel: "Actualizar la app",
      ctaUrl: a.link,
      footerNote: `¿Dudas? Respondé este mail o escribinos a ${SOPORTE}. ${PIE_BAJA}`,
    }),
  };
}

// PM 2026-11-10 (Resend free plan, 100/day): the mails already queued by avisarActualizar are
// checked when they come due. Mail only for whoever has no push (the push already reached the rest),
// never after BAJA, and only inside the shared daily cap; if today is full it moves to tomorrow ~16:32 UTC.
export const MAX_VUELTAS = 14;
const HORA_ENVIO = 16 * 60 * 60 * 1000 + 32 * 60 * 1000;

/** Delay until tomorrow's slot, spread over one hour by email so they don't all fire at once (pure). */
export function esperaHastaManana(ahora: number, to: string) {
  let h = 2166136261;
  for (let i = 0; i < to.length; i++) h = Math.imul(h ^ to.charCodeAt(i), 16777619);
  return inicioDiaUTC(ahora) + DIA + HORA_ENVIO + ((h >>> 0) % 1200) * ESPACIO_MS - ahora;
}

export const tomarCupo = internalMutation({
  args: { to: v.string() },
  handler: async (ctx, { to }): Promise<"ok" | "sin_cupo" | "baja" | "con_push"> => {
    const user = await ctx.db.query("users").withIndex("email", (q) => q.eq("email", to)).first();
    if (user) {
      const previas = await ctx.db.query("notifications").withIndex("by_userId", (q) => q.eq("userId", user._id)).collect();
      if (deBaja(previas)) return "baja";
      const token = await ctx.db.query("pushTokens").withIndex("by_userId", (q) => q.eq("userId", user._id)).first();
      if (token) return "con_push";
    }
    const ahora = Date.now();
    const m = await mailsHoy(ctx, ahora);
    if (cupoLibre(m, "actualizar") <= 0) return "sin_cupo";
    const value = { dia: inicioDiaUTC(ahora), usados: m.usados.actualizar + 1 };
    const fila = await filaCupoActualizar(ctx);
    if (fila) await ctx.db.patch(fila._id, { value, updatedAt: ahora });
    else await ctx.db.insert("settings", { key: CLAVE_CUPO_ACTUALIZAR, value, updatedAt: ahora });
    return "ok";
  },
});

export const enviarMail = internalAction({
  args: { to: v.string(), nombre: v.string(), link: v.string(), vuelta: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const r: string = await ctx.runMutation(internal.avisoActualizar.tomarCupo, { to: args.to });
    if (r === "sin_cupo") {
      const vuelta = (args.vuelta ?? 0) + 1;
      if (vuelta > MAX_VUELTAS) { console.warn(`[actualizar] sin cupo ${MAX_VUELTAS} dias, no se manda: ${args.to}`); return; }
      await ctx.scheduler.runAfter(esperaHastaManana(Date.now(), args.to), internal.avisoActualizar.enviarMail, { ...args, vuelta });
      return;
    }
    if (r !== "ok") return;
    const { subject, html } = armarMail(args);
    await callResend(args.to, subject, html, SOPORTE);
  },
});
