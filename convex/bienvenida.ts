import { internalAction, internalMutation } from "./_generated/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { callResendConCupo } from "./_helpers/email";
import { getUserRoles } from "./_helpers/auth";
import { isSeedUser, visibilityGaps } from "./sitters";
import { template } from "./emails";
import { estaDeBaja, PIE_BAJA } from "./primeraReserva";

// Welcome email, once per new account (PM 2026-11-07: the admin panel promised it, it didn't exist).
// A cron (crons.ts, every 10 min) picks accounts created at least ESPERA ago, so the signup form
// has time to save role, city, photo and services, and sends one email to each.

const MINUTO = 60 * 1000;
/** Wait after signup before sending (lets the signup finish saving). */
export const ESPERA = 15 * MINUTO;
/** Accounts older than this when the cron sees them don't get it (no backlog after downtime). */
export const VENTANA = 3 * 24 * 60 * MINUTO;
/** Only accounts created from this moment on: the users who signed up before never get it. */
export const DESDE = Date.UTC(2026, 10, 7, 20, 0, 0); // 2026-11-07 20:00 UTC
/** Max emails per run. */
const POR_PASADA = 25;
export const SOPORTE = "soporte@pawpal.lat";

type Rol = "sitter" | "owner";

/** Which welcome an account gets now, or null (pure, for tests). */
export function bienvenidaQueToca(user: any, ahora: number): Rol | null {
  if (!user || user.welcomeEmailSentAt) return null;
  if (user._creationTime < DESDE) return null;
  if (ahora - user._creationTime < ESPERA || ahora - user._creationTime > VENTANA) return null;
  const email = String(user.email ?? "").toLowerCase();
  if (!email.includes("@") || isSeedUser(user) || email.endsWith("pawpal.deleted")) return null;
  if (user.isActive === false || user.deletedAt || user.isDeleted) return null;
  if (user.needsRoleConfirmation) return null; // Google signup that hasn't picked a role yet
  const roles = getUserRoles(user);
  if (roles.includes("sitter")) return "sitter";
  if (roles.includes("owner")) return "owner";
  return null;
}

export const enviarPendientes = internalMutation({
  args: { dryRun: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const ahora = Date.now();
    const desde = Math.max(DESDE, ahora - VENTANA);
    const enviados: { rol: Rol }[] = [];
    // Newest first; stop at the first account older than the window
    for await (const user of ctx.db.query("users").order("desc")) {
      if (user._creationTime < desde) break;
      if (enviados.length >= POR_PASADA) break;
      const rol = bienvenidaQueToca(user, ahora);
      if (!rol) continue;
      if (await estaDeBaja(ctx, user._id)) continue; // answered BAJA (Ley 25.326 / 18.331)

      let faltan: string[] = [];
      if (rol === "sitter") {
        const profile = await ctx.db
          .query("sitterProfiles")
          .withIndex("by_userId", (q) => q.eq("userId", user._id))
          .first();
        const services = await ctx.db
          .query("sitterServices")
          .withIndex("by_sitterId", (q) => q.eq("sitterId", user._id))
          .collect();
        faltan = visibilityGaps(user, profile, services)
          .filter((g) => g.key !== "inactive")
          .map((g) => g.label);
      }
      enviados.push({ rol });
      if (args.dryRun) continue;
      await ctx.db.patch(user._id, { welcomeEmailSentAt: ahora });
      await ctx.scheduler.runAfter(0, internal.bienvenida.enviar, {
        to: user.email as string,
        nombre: String(user.name ?? "").trim().split(/\s+/)[0] ?? "",
        rol,
        ciudad: (user.city as string | undefined) ?? undefined,
        faltan,
      });
    }
    return {
      dryRun: !!args.dryRun,
      cuidadores: enviados.filter((e) => e.rol === "sitter").length,
      duenos: enviados.filter((e) => e.rol === "owner").length,
    };
  },
});

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Subject + html of the welcome email (pure, for tests and previews). */
export function armarBienvenida(a: { nombre: string; rol: Rol; ciudad?: string; faltan: string[] }) {
  const appUrl = process.env.APP_URL ?? "https://pawpal.lat";
  const hola = a.nombre ? `Hola, ${esc(a.nombre)}` : "Hola";
  const footerNote = `¿Dudas? Respondé este mail o escribinos a ${SOPORTE}. ${PIE_BAJA}`;
  if (a.rol === "sitter") {
    const zona = a.ciudad ? ` de ${esc(a.ciudad)}` : "";
    const lines = [
      `Gracias por sumarte como cuidador. En PawPal los dueños${zona} buscan quién pasee, visite o cuide a su mascota, y te encuentran en Explorar.`,
      a.faltan.length
        ? `Para aparecer en Explorar te falta:<br/>${a.faltan.map((f) => `• ${esc(f)}`).join("<br/>")}`
        : "Tu perfil ya aparece en Explorar. Cuando un dueño te pida una reserva te avisamos.",
      "Tip: los perfiles con una foto clara, una descripción que cuente tu experiencia y precios claros reciben más consultas.",
      "PawPal no te cobra comisión.",
    ];
    return {
      subject: "Te damos la bienvenida a PawPal",
      html: template({
        preheader: a.faltan.length ? "Te falta poco para aparecer en Explorar." : "Ya aparecés en Explorar.",
        title: "Ya sos parte de PawPal",
        greeting: hola,
        lines,
        ctaLabel: a.faltan.length ? "Completar mi perfil" : "Ver mi panel",
        ctaUrl: `${appUrl}/sitter/dashboard`,
        footerNote,
      }),
    };
  }
  return {
    subject: "Te damos la bienvenida a PawPal",
    html: template({
      preheader: "Encontrá quién cuide a tu mascota cerca tuyo.",
      title: "Ya sos parte de PawPal",
      greeting: hola,
      lines: [
        "En PawPal encontrás cuidadores cerca tuyo para paseos, visitas, guardería y entrenamiento.",
        "Mirá sus perfiles, precios y reseñas, y elegí con tranquilidad.",
        "Cargá a tu mascota una vez y después reservás en un par de toques.",
      ],
      ctaLabel: "Buscar cuidador",
      ctaUrl: `${appUrl}/search`,
      footerNote,
    }),
  };
}

export const enviar = internalAction({
  args: {
    to: v.string(),
    nombre: v.string(),
    rol: v.union(v.literal("sitter"), v.literal("owner")),
    ciudad: v.optional(v.string()),
    faltan: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    const { subject, html } = armarBienvenida(args);
    // Anyone can sign up with any email: the welcome goes inside the "otros" daily cap (Seguridad A3, 16/11).
    await callResendConCupo(ctx, "bienvenida", args.to, subject, html, SOPORTE);
  },
});
