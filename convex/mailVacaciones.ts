import { internalAction, internalMutation } from "./_generated/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { callResend } from "./_helpers/email";
import { getUserRoles } from "./_helpers/auth";
import { template } from "./emails";
import { cupoLibre, deBaja, esDestinatario, mailsHoy, PIE_BAJA, SOPORTE } from "./primeraReserva";

// Mail único de vacaciones a dueños sin mascota (texto aprobado por PM el 14/12).
// No es un cron: se corre a mano, primero en seco para contar, y después en tandas chicas para no
// pasarse del tope diario de Resend (lo comparte con las rutinas, conviene correrlo después de las 16:40 UTC).
//   Contar:  npx convex run --prod mailVacaciones:mandar '{"dryRun":true}'
//   Mandar:  npx convex run --prod mailVacaciones:mandar '{"tope":10}'
// Quién: dueños reales (no cuidadores en modo cliente), sin mascota activa, que no pidieron BAJA,
// con rol ya elegido (los que no lo eligieron reciben el mail de rescate) y que no lo recibieron antes.
// La marca de "ya enviado" es una notificación de campanita de tipo VACACIONES.tipo (sin cambio de esquema).
// Sin push: el texto aprobado es solo el mail.

export const VACACIONES = {
  tipo: "vacaciones_sin_mascota_1",
  asunto: "¿Te vas en las fiestas o en enero? Dejá lista a tu mascota",
  link: "/owner/pets?concurso=1",
  topePorCorrida: 10,
} as const;

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
const primerNombre = (u: any) => String(u?.name ?? "").trim().split(/\s+/)[0] ?? "";
const appUrl = () => process.env.APP_URL ?? "https://pawpal.lat";

/** ¿Le toca el mail? (pura, para pruebas) */
export function vacacionesQueToca(a: {
  owner: any; previas: { type: string }[]; tieneMascota: boolean; esCuidador: boolean;
}) {
  const { owner } = a;
  if (!esDestinatario(owner) || owner.needsRoleConfirmation) return false;
  if (!getUserRoles(owner).includes("owner") || a.esCuidador || a.tieneMascota) return false;
  if (deBaja(a.previas)) return false;
  return !a.previas.some((n) => n.type === VACACIONES.tipo);
}

/** El mail (puro, para pruebas y vista previa). */
export function armarVacaciones(a: { nombre: string }) {
  const url = appUrl();
  return {
    subject: VACACIONES.asunto,
    html: template({
      preheader: "Cargala en 20 segundos y anotala en La mascota del verano.",
      title: "Dejá lista a tu mascota",
      greeting: a.nombre ? `Hola, ${esc(a.nombre)}` : "Hola",
      lines: [
        "Si viajás en estas semanas, conviene resolver con tiempo quién cuida a tu mascota. Cargala en PawPal en 20 segundos (nombre, perro o gato y tamaño) y los cuidadores van a saber a quién cuidan.",
        "Además, del 21/12 al 31/1 podés anotarla en La mascota del verano. La más votada de Argentina y la más votada de Uruguay se ganan una bolsa grande de alimento con envío a su casa.",
      ],
      ctaLabel: "Cargar a mi mascota",
      ctaUrl: `${url}${VACACIONES.link}`,
      footerNote: `El equipo de PawPal. ${PIE_BAJA}`,
    }),
  };
}

export const mandar = internalMutation({
  args: { dryRun: v.optional(v.boolean()), tope: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const ahora = Date.now();
    const tope = Math.min(args.tope ?? VACACIONES.topePorCorrida, 25);
    const resumen = { dryRun: !!args.dryRun, elegibles: 0, enviados: 0, cupoMails: 0, quedan: 0 };
    // Usa lo que queda libre del tope diario total, sin comerse la parte de ninguna rutina en particular
    resumen.cupoMails = cupoLibre(await mailsHoy(ctx, ahora), "actualizar");
    const cuidadores = new Set((await ctx.db.query("sitterProfiles").collect()).map((p: any) => String(p.userId)));
    const usuarios = (await ctx.db.query("users").collect()) as any[];
    for (const owner of usuarios.sort((a, b) => a._creationTime - b._creationTime)) {
      if (!esDestinatario(owner)) continue;
      const tieneMascota = (await ctx.db.query("pets").withIndex("by_ownerId", (q) => q.eq("ownerId", owner._id)).collect())
        .some((p: any) => p.isActive !== false);
      const previas = await ctx.db.query("notifications").withIndex("by_userId", (q) => q.eq("userId", owner._id)).collect();
      if (!vacacionesQueToca({ owner, previas, tieneMascota, esCuidador: cuidadores.has(String(owner._id)) })) continue;
      resumen.elegibles++;
      if (resumen.enviados >= tope || resumen.enviados >= resumen.cupoMails) { resumen.quedan++; continue; }
      resumen.enviados++;
      if (args.dryRun) continue;
      await ctx.db.insert("notifications", {
        userId: owner._id,
        title: "Dejá lista a tu mascota para las vacaciones",
        body: "Cargala en 20 segundos y anotala en La mascota del verano.",
        type: VACACIONES.tipo,
        link: VACACIONES.link,
        isRead: false,
        updatedAt: ahora,
      } as any);
      await ctx.scheduler.runAfter(0, internal.mailVacaciones.enviar, { to: owner.email, nombre: primerNombre(owner) });
    }
    return resumen;
  },
});

export const enviar = internalAction({
  args: { to: v.string(), nombre: v.string() },
  handler: async (_ctx, args) => {
    const { subject, html } = armarVacaciones(args);
    await callResend(args.to, subject, html, SOPORTE);
  },
});
