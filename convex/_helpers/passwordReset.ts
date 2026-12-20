import { EMAIL_FROM } from "./email";
import { internal } from "../_generated/api";

/** Fila S (17/11): cuenta el mail en los críticos del día, para que los mails que pueden esperar le dejen lugar. */
async function contar(ctx: any, salio: boolean) {
  try {
    if (ctx?.runMutation) await ctx.runMutation(internal.primeraReserva.contarCritico, { tipo: "contrasena", salio });
  } catch (e) {
    console.error("[cupo] No se pudo contar el mail de contraseña:", (e as Error).message);
  }
}

// Email provider for the Password "reset" flow. Sends a link to /reset-password
// with the code and email, which the reset page passes back to signIn.
const ONE_HOUR_S = 60 * 60;

export const PasswordResetEmail = {
  id: "password-reset",
  type: "email" as const,
  name: "Password reset",
  from: EMAIL_FROM,
  maxAge: ONE_HOUR_S,
  options: {},
  // Convex Auth pasa ctx como segundo argumento (signIn.js: sendVerificationRequest({...}, ctx))
  async sendVerificationRequest({ identifier, token }: { identifier: string; token: string }, ctx?: any) {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) throw new Error("RESEND_API_KEY no configurada");

    const appUrl = (process.env.APP_URL ?? "https://pawpal.lat").replace(/\/$/, "");
    const link = `${appUrl}/reset-password?code=${encodeURIComponent(token)}&email=${encodeURIComponent(identifier)}`;

    const html = `<!DOCTYPE html>
<html lang="es"><body style="margin:0;padding:0;background:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 20px"><tr><td align="center">
    <table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px">
      <tr><td style="padding-bottom:24px;font-size:22px;font-weight:500;color:#04241C">PawPal</td></tr>
      <tr><td style="font-size:16px;line-height:1.6;color:#04241C">
        <p style="margin:0 0 16px">Recibimos un pedido para cambiar la contraseña de tu cuenta.</p>
        <p style="margin:0 0 24px">Tocá el botón para elegir una nueva. El enlace vence en 1 hora.</p>
        <a href="${link}" style="display:inline-block;background:#006B54;color:#ffffff;text-decoration:none;padding:14px 28px;border-radius:999px;font-weight:500">Cambiar contraseña</a>
        <p style="margin:24px 0 0;font-size:13px;color:#5b6b66">Si no pediste este cambio, ignorá este mail. Tu contraseña sigue igual.</p>
      </td></tr>
    </table>
  </td></tr></table>
</body></html>`;

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: EMAIL_FROM,
        to: [identifier],
        subject: "Cambiá tu contraseña de PawPal",
        html,
      }),
    });
    if (!res.ok) {
      const err = await res.text().catch(() => res.statusText);
      await contar(ctx, false);
      throw new Error(`Resend ${res.status}: ${err}`);
    }
    await contar(ctx, true);
  },
};
