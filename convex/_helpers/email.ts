// Shared email helper — used by emails.ts and businesses.ts
// Set RESEND_FROM_EMAIL env var to use verified domain (e.g. "PawPal <noreply@pawpal.lat>")
// Falls back to Resend sandbox address if not configured.

import { internal } from "../_generated/api";

export const EMAIL_FROM = process.env.RESEND_FROM_EMAIL || "PawPal <onboarding@resend.dev>";

export async function callResend(
  to: string,
  subject: string,
  html: string,
  replyTo?: string
): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn("[PawPal] RESEND_API_KEY not configured — email skipped");
    return false;
  }
  const sendOnce = async () => {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from: EMAIL_FROM, to: [to], subject, html, ...(replyTo ? { reply_to: replyTo } : {}) }),
    });
    if (!res.ok) {
      const err = await res.text().catch(() => res.statusText);
      throw new Error(`Resend ${res.status}: ${err}`);
    }
  };

  try {
    await sendOnce();
    return true;
  } catch (firstErr) {
    console.error("[PawPal] Email failed, retrying in 30s:", (firstErr as Error).message);
    // Single retry after 30s
    await new Promise((r) => setTimeout(r, 30000));
    try {
      await sendOnce();
      return true;
    } catch (retryErr) {
      console.error("[PawPal] Email retry also failed:", (retryErr as Error).message);
      return false;
    }
  }
}

/**
 * Mails que nunca esperan (fila S, 17/11): reservas y cambiar contraseña. Salen siempre y se cuentan por día UTC
 * (settings "mails_criticos", primeraReserva.contarCritico): con muchos críticos, el cupo de "otros" y el de las rutinas
 * se achican solos para que estos entren en los 100 por día de Resend. `tipo` en ASCII, sin tildes. Si contar falla, el
 * mail igual salió.
 */
export async function callResendCritico(
  ctx: { runMutation: (ref: any, args: any) => Promise<any> },
  tipo: string,
  to: string,
  subject: string,
  html: string,
  replyTo?: string
): Promise<boolean> {
  const salio = await callResend(to, subject, html, replyTo);
  try {
    await ctx.runMutation(internal.primeraReserva.contarCritico, { tipo, salio });
  } catch (e) {
    console.error(`[cupo] No se pudo contar el mail critico "${tipo}":`, (e as Error).message);
  }
  return salio;
}

/**
 * Mails that anyone from outside can trigger (welcome, chat nudge, bot and feedback notices): they go
 * only while today's "otros" cap has room (primeraReserva.CUPO_OTROS_DIA), so they can never use up
 * Resend's 100 mails a day and leave password and booking mails without room (Seguridad A3, 16/11).
 * `para` names the kind of mail in the daily count (ASCII, no accents). Returns false if it didn't go.
 */
export async function callResendConCupo(
  ctx: { runMutation: (ref: any, args: any) => Promise<any> },
  para: string,
  to: string,
  subject: string,
  html: string,
  replyTo?: string
): Promise<boolean> {
  const hayCupo: boolean = await ctx.runMutation(internal.primeraReserva.tomarCupoOtros, { para });
  if (!hayCupo) {
    console.warn(`[cupo] Sin cupo de mails "otros" hoy: no sale "${para}" a ${to.replace(/^(.).*@/, "$1***@")}`);
    return false;
  }
  return await callResend(to, subject, html, replyTo);
}
