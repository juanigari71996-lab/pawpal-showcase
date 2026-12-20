import { internalAction, internalMutation } from "./_generated/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { callResend } from "./_helpers/email";
import { getUserRoles } from "./_helpers/auth";
import { programarPush } from "./_helpers/push";
import { visibilityGaps, RANKING_VERIFICADOS } from "./sitters";
import { template } from "./emails";
import { esDestinatario, deBaja, PIE_BAJA, SOPORTE, DORMIDOS, mailsHoy, cupoLibre, llevaMail } from "./primeraReserva";

// PM 2026-11-09 17:53 UTC: ask sitters to load their DNI so they get the "Verificado" badge,
// framed as a benefit (trust + more visibility). DNI stays optional; never mention age.
// Daily: sitters already visible in Explorar who never sent their DNI get email + bell + push.
// Max 2 sends (the 2nd 7 days after the 1st), cap per day, respects BAJA. Sitters that are not
// visible yet get the "te falta completar el perfil" mail (primeraReserva.cuidadoresDormidos)
// instead, and enter this one once they show in Explorar.
// Marker = bell notification type (dni_campana_1 / dni_campana_2), no schema change.

const HORA = 60 * 60 * 1000;
const DIA = 24 * HORA;

/** Nothing goes out before this moment. */
export const INICIO_DNI = Date.UTC(2026, 10, 12, 15, 37, 0); // Thu 2026-11-12 12:37 ART
export const TOPE_DNI = 30;
export const DNI = {
  tipos: ["dni_campana_1", "dni_campana_2"],
  /** Days between the 1st and the 2nd send. */
  recordatorioDias: 7,
  /** Not before this many days after signup (the hourly bell notice already covers the first hours). */
  minDiasAlta: 2,
  link: "/sitter/profile",
} as const;

/** Which send (0, 1) is due, or null (pure). */
export function dniQueToca(alta: number, previas: { type: string; _creationTime: number }[], ahora: number) {
  const [t1, t2] = DNI.tipos;
  if (previas.some((n) => n.type === t2)) return null;
  const primero = previas.find((n) => n.type === t1);
  if (!primero) return ahora - alta >= DNI.minDiasAlta * DIA ? 0 : null;
  return ahora - primero._creationTime >= DNI.recordatorioDias * DIA ? 1 : null;
}

/** Never sent a DNI (pending, approved and rejected already have their own notices). */
export const sinDni = (u: any) => !u.verificationStatus || u.verificationStatus === "none";

export const pedirDni = internalMutation({
  args: { dryRun: v.optional(v.boolean()), tope: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const ahora = Date.now();
    const tope = args.tope ?? TOPE_DNI;
    const resumen = {
      dryRun: !!args.dryRun, enviados: 0, elegibles: 0, quedanParaManana: 0, deBaja: 0,
      sinDniTotal: 0, sinDniNoVisibles: 0, verificados: 0, porEnvio: [0, 0], mails: 0, cupoMails: 0,
    };
    if (ahora < INICIO_DNI && !args.dryRun) return resumen;
    resumen.cupoMails = cupoLibre(await mailsHoy(ctx, ahora), "dni");
    const users = (await ctx.db.query("users").collect()) as any[];
    const verificados = users.filter((u) => esDestinatario(u) && u.verificationStatus === "approved" && getUserRoles(u).includes("sitter")).length;
    resumen.verificados = verificados;
    for (const user of [...users].sort((a, b) => a._creationTime - b._creationTime)) {
      if (!esDestinatario(user) || !getUserRoles(user).includes("sitter") || !sinDni(user)) continue;
      resumen.sinDniTotal++;
      const profile = await ctx.db.query("sitterProfiles").withIndex("by_userId", (q) => q.eq("userId", user._id)).first();
      const services = await ctx.db.query("sitterServices").withIndex("by_sitterId", (q) => q.eq("sitterId", user._id)).collect();
      if (visibilityGaps(user, profile, services).length) { resumen.sinDniNoVisibles++; continue; }
      const previas = await ctx.db.query("notifications").withIndex("by_userId", (q) => q.eq("userId", user._id)).collect();
      if (deBaja(previas)) { resumen.deBaja++; continue; }
      // Just got the "completá tu perfil" mail: give them 3 days before another one
      if (previas.some((n) => (DORMIDOS.tipos as readonly string[]).includes(n.type) && ahora - n._creationTime < 3 * DIA)) continue;
      const numero = dniQueToca(user._creationTime, previas, ahora);
      if (numero === null) continue;
      resumen.elegibles++;
      // Mail only on the 1st send, inside the shared daily cap (convex/primeraReserva.ts CUPO_MAILS)
      const conMail = llevaMail(numero);
      if (resumen.enviados >= tope || (conMail && resumen.mails >= resumen.cupoMails)) { resumen.quedanParaManana++; continue; }
      resumen.enviados++;
      if (conMail) resumen.mails++;
      resumen.porEnvio[numero]++;
      if (args.dryRun) continue;

      const aviso = textoDni(numero);
      await ctx.db.insert("notifications", {
        userId: user._id, title: aviso.title, body: aviso.body, type: DNI.tipos[numero], link: DNI.link, isRead: false, updatedAt: ahora,
      });
      await programarPush(ctx, { userId: user._id, title: aviso.title, body: aviso.body, link: DNI.link, grupo: "pedir-dni" });
      if (conMail) await ctx.scheduler.runAfter(0, internal.dniCampana.enviarPedidoDni, {
        to: user.email,
        nombre: String(user.name ?? "").trim().split(/\s+/)[0] ?? "",
        numero,
        verificados,
      });
    }
    return resumen;
  },
});

/** Bell + push text (pure). */
export function textoDni(numero: number) {
  const ventaja = RANKING_VERIFICADOS
    ? "Los perfiles verificados aparecen antes en Explorar. Son 2 minutos desde Mi perfil."
    : "Los dueños confían más en los perfiles verificados. Son 2 minutos desde Mi perfil.";
  return [
    { title: "Sumá el badge Verificado a tu perfil", body: ventaja },
    { title: "Tu perfil todavía no tiene el badge Verificado", body: ventaja },
  ][numero];
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Email (pure, for tests and preview). */
export function armarPedidoDni(a: { nombre: string; numero: number; verificados: number }) {
  const url = process.env.APP_URL ?? "https://pawpal.lat";
  const hola = a.nombre ? `Hola, ${esc(a.nombre)}` : "Hola";
  const donde = RANKING_VERIFICADOS
    ? "tu perfil muestra el badge Verificado y aparecés antes en Explorar y en las recomendaciones que les mandamos a los dueños"
    : "tu perfil muestra el badge Verificado en Explorar y en las recomendaciones que les mandamos a los dueños";
  const como = "Es opcional y te lleva 2 minutos: en Mi perfil tocá Verificarme y subí el DNI (frente y dorso) y una selfie con el DNI. Lo revisamos y te avisamos. Las fotos se borran a los 30 días.";
  const subjects = [
    `${a.nombre ? `${a.nombre}, sumá` : "Sumá"} el badge Verificado a tu perfil`,
    "Tu perfil todavía no tiene el badge Verificado",
  ];
  const lines = a.numero === 0
    ? [`Los dueños eligen con más confianza a quien está verificado. Si verificás tu identidad, ${donde}.`, como]
    : [
        a.verificados >= 5
          ? `Ya hay ${a.verificados} cuidadores verificados en PawPal y los dueños los eligen con más confianza.`
          : "Los dueños eligen con más confianza a los cuidadores verificados.",
        `Si verificás tu identidad, ${donde}.`,
        como,
      ];
  return {
    subject: subjects[a.numero],
    html: template({
      preheader: "Es opcional, te lleva 2 minutos y suma confianza con los dueños.",
      title: "Verificá tu identidad",
      greeting: hola,
      lines,
      ctaLabel: "Verificarme",
      ctaUrl: `${url}${DNI.link}`,
      footerNote: `¿Dudas? Respondé este mail o escribinos a ${SOPORTE}. ${PIE_BAJA}`,
    }),
  };
}

export const enviarPedidoDni = internalAction({
  args: { to: v.string(), nombre: v.string(), numero: v.number(), verificados: v.number() },
  handler: async (_ctx, args) => {
    const { subject, html } = armarPedidoDni(args);
    await callResend(args.to, subject, html, SOPORTE);
  },
});
