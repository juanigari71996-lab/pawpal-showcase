import { query, mutation, internalMutation, internalAction, MutationCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { callResend } from "./_helpers/email";
import { template } from "./emails";
import { v } from "convex/values";
import { resolveUser, getUserRoles } from "./_helpers/auth";
import { refrescarExplorar } from "./explorar";

// ── Aviso al cuidador cuando PM aprueba o rechaza (campana + mail) ────────
// PM 2026-11-07: el DNI es opcional, aprobado = badge "Verificado". Nunca hablar de edad.

const SOPORTE = "soporte@pawpal.lat";

export function textoResultado(aprobada: boolean, motivo?: string) {
  if (aprobada) {
    return {
      title: "Tu identidad está verificada",
      body: "Ya tenés el badge Verificado. Los dueños lo ven en tu perfil y en Explorar.",
    };
  }
  return {
    title: "No pudimos verificar tu identidad",
    body: `${motivo ? `Motivo: ${motivo}. ` : ""}Podés volver a mandar las fotos de tu DNI desde Mi perfil.`,
  };
}

async function avisarResultado(ctx: MutationCtx, user: any, aprobada: boolean, motivo?: string) {
  const { title, body } = textoResultado(aprobada, motivo);
  await ctx.db.insert("notifications", {
    userId: user._id,
    title,
    body,
    type: aprobada ? "verificacion_aprobada" : "verificacion_rechazada",
    link: "/sitter/profile",
    isRead: false,
    updatedAt: Date.now(),
  });
  const email = String(user.email ?? "");
  if (email.includes("@") && !email.endsWith("pawpal.deleted")) {
    await ctx.scheduler.runAfter(0, internal.verification.enviarMailResultado, {
      to: email,
      nombre: String(user.name ?? "").trim().split(/\s+/)[0] ?? "",
      aprobada,
      motivo,
    });
  }
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function armarMailResultado(a: { nombre: string; aprobada: boolean; motivo?: string }) {
  const appUrl = process.env.APP_URL ?? "https://pawpal.lat";
  const greeting = a.nombre ? `Hola, ${esc(a.nombre)}` : "Hola";
  const footerNote = `¿Dudas? Respondé este mail o escribinos a ${SOPORTE}.`;
  if (a.aprobada) {
    return {
      subject: "Tu identidad en PawPal está verificada",
      html: template({
        preheader: "Ya tenés el badge Verificado.",
        title: "Identidad verificada",
        greeting,
        lines: [
          "Revisamos tus fotos y ya está: tu perfil muestra el badge Verificado.",
          "Los dueños lo ven en tu perfil y en Explorar. Es una señal más de confianza a la hora de elegir.",
        ],
        ctaLabel: "Ver mi perfil",
        ctaUrl: `${appUrl}/sitter/profile`,
        footerNote,
      }),
    };
  }
  return {
    subject: "No pudimos verificar tu identidad en PawPal",
    html: template({
      preheader: "Podés volver a mandar las fotos.",
      title: "Verificación no aprobada",
      greeting,
      lines: [
        "Revisamos las fotos que mandaste y esta vez no pudimos verificar tu identidad.",
        ...(a.motivo ? [`Motivo: ${esc(a.motivo)}`] : []),
        "Podés volver a mandarlas cuando quieras desde Mi perfil, en Verificación de identidad. Tu perfil sigue visible igual: la verificación es opcional.",
      ],
      ctaLabel: "Volver a mandar las fotos",
      ctaUrl: `${appUrl}/sitter/profile`,
      footerNote,
    }),
  };
}

export const enviarMailResultado = internalAction({
  args: { to: v.string(), nombre: v.string(), aprobada: v.boolean(), motivo: v.optional(v.string()) },
  handler: async (_ctx, args) => {
    const { subject, html } = armarMailResultado(args);
    await callResend(args.to, subject, html, SOPORTE);
  },
});

// ── Queries ─────────────────────────────────────────────────────────────────

// Get verification status for current user
export const getMyVerification = query({
  args: {},
  handler: async (ctx) => {
    const user = await resolveUser(ctx);
    if (!user) return null;
    return {
      status: (user as any).verificationStatus ?? "none",
      submittedAt: (user as any).verificationSubmittedAt ?? null,
      reviewedAt: (user as any).verificationReviewedAt ?? null,
      rejectionReason: (user as any).verificationRejectionReason ?? null,
    };
  },
});

// Get verification details for admin (includes storage URLs)
export const getVerificationDetails = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    // Verify caller is admin (resolveUser also finds accounts linked by authId)
    const caller = await resolveUser(ctx);
    if (!caller) return null;
    if (!getUserRoles(caller).includes("admin")) return null;

    const user = await ctx.db.get(args.userId);
    if (!user) return null;

    const u = user as any;
    const dniFrontUrl = u.verificationDniFront ? await ctx.storage.getUrl(u.verificationDniFront) : null;
    const dniBackUrl = u.verificationDniBack ? await ctx.storage.getUrl(u.verificationDniBack) : null;
    const selfieUrl = u.verificationSelfie ? await ctx.storage.getUrl(u.verificationSelfie) : null;

    return {
      status: u.verificationStatus ?? "none",
      dniFrontUrl,
      dniBackUrl,
      selfieUrl,
      submittedAt: u.verificationSubmittedAt ?? null,
      reviewedAt: u.verificationReviewedAt ?? null,
      reviewedBy: u.verificationReviewedBy ?? null,
      rejectionReason: u.verificationRejectionReason ?? null,
    };
  },
});

// ── Mutations ───────────────────────────────────────────────────────────────

// Sitter submits verification documents
export const submitVerification = mutation({
  args: {
    dniFrontStorageId: v.id("_storage"),
    dniBackStorageId: v.id("_storage"),
    selfieStorageId: v.id("_storage"),
  },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) throw new Error("No autenticado");

    if (!getUserRoles(user).includes("sitter")) throw new Error("Solo cuidadores pueden verificarse");

    const currentStatus = (user as any).verificationStatus;
    if (currentStatus === "pending") throw new Error("Ya tenés una verificación pendiente de revisión");
    if (currentStatus === "approved") throw new Error("Tu identidad ya fue verificada");

    await ctx.db.patch(user._id, {
      verificationStatus: "pending",
      verificationDniFront: args.dniFrontStorageId,
      verificationDniBack: args.dniBackStorageId,
      verificationSelfie: args.selfieStorageId,
      verificationSubmittedAt: Date.now(),
      verificationRejectionReason: undefined,
      updatedAt: Date.now(),
    } as any);
  },
});

// Admin approves verification
export const approveVerification = mutation({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    const admin = await resolveUser(ctx);
    if (!admin) throw new Error("No autenticado");
    if (!getUserRoles(admin).includes("admin")) throw new Error("Solo admins pueden aprobar verificaciones");

    const user = await ctx.db.get(args.userId);
    if (!user) throw new Error("Usuario no encontrado");
    if ((user as any).verificationStatus !== "pending") throw new Error("La verificación no está pendiente");

    await ctx.db.patch(args.userId, {
      verificationStatus: "approved",
      verificationReviewedAt: Date.now(),
      verificationReviewedBy: admin._id,
      updatedAt: Date.now(),
    } as any);
    // DNI aprobado = sube al grupo de verificados en Explorar
    await refrescarExplorar(ctx, args.userId);
    await avisarResultado(ctx, user, true);
  },
});

// Admin rejects verification
export const rejectVerification = mutation({
  args: {
    userId: v.id("users"),
    reason: v.string(),
  },
  handler: async (ctx, args) => {
    const admin = await resolveUser(ctx);
    if (!admin) throw new Error("No autenticado");
    if (!getUserRoles(admin).includes("admin")) throw new Error("Solo admins pueden rechazar verificaciones");

    const user = await ctx.db.get(args.userId);
    if (!user) throw new Error("Usuario no encontrado");
    if ((user as any).verificationStatus !== "pending") throw new Error("La verificación no está pendiente");
    const motivo = args.reason.trim().slice(0, 300);

    await ctx.db.patch(args.userId, {
      verificationStatus: "rejected",
      verificationReviewedAt: Date.now(),
      verificationReviewedBy: admin._id,
      verificationRejectionReason: motivo,
      updatedAt: Date.now(),
    } as any);
    await avisarResultado(ctx, user, false, motivo);
  },
});

// ── Retention ───────────────────────────────────────────────────────────────

// Daily: delete DNI and selfie photos 30 days after the admin approved or
// rejected the verification. Keeps the status, drops the documents (data minimization).
export const purgeReviewedDocuments = internalMutation({
  args: {},
  handler: async (ctx) => {
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const users = await ctx.db.query("users").collect();
    let purged = 0;
    for (const u of users as any[]) {
      if (!u.verificationReviewedAt || u.verificationReviewedAt > cutoff) continue;
      if (u.verificationStatus !== "approved" && u.verificationStatus !== "rejected") continue;
      const ids = [u.verificationDniFront, u.verificationDniBack, u.verificationSelfie].filter(Boolean);
      if (ids.length === 0) continue;
      for (const id of ids) {
        try { await ctx.storage.delete(id); } catch {}
      }
      await ctx.db.patch(u._id, {
        verificationDniFront: undefined,
        verificationDniBack: undefined,
        verificationSelfie: undefined,
      } as any);
      purged++;
    }
    return { purged };
  },
});
