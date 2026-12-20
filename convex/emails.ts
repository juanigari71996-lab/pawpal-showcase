import { internalAction } from "./_generated/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { callResendCritico } from "./_helpers/email";

/** Seguridad A1 (16/11): names and service titles are typed by users; escape them before they go into the HTML. */
function esc(s: unknown): string {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// ── HTML template ─────────────────────────────────────────────────────────────

export function template({
  preheader,
  title,
  greeting,
  lines,
  details,
  ctaLabel,
  ctaUrl,
  footerNote,
}: {
  preheader: string;
  title: string;
  greeting: string;
  lines: string[];
  details?: { label: string; value: string }[];
  ctaLabel: string;
  ctaUrl: string;
  footerNote?: string;
}): string {
  const appUrl = process.env.APP_URL ?? "https://pawpal.lat";
  const detailRows = details
    ? details
        .map(
          (d) => `
      <tr>
        <td style="padding:6px 0;color:#6b7280;font-size:14px;width:40%">${d.label}</td>
        <td style="padding:6px 0;color:#111827;font-size:14px;font-weight:600">${d.value}</td>
      </tr>`
        )
        .join("")
    : "";

  const bodyLines = lines
    .map((l) => `<p style="margin:0 0 12px;color:#374151;font-size:15px;line-height:1.6">${l}</p>`)
    .join("");

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${title}</title>
</head>
<body style="margin:0;padding:0;background:#f9fafb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif">
  <div style="display:none;max-height:0;overflow:hidden">${preheader}</div>
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f9fafb;padding:40px 20px">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:580px">

          <!-- Header -->
          <tr>
            <td style="background:#00C48C;border-radius:16px 16px 0 0;padding:28px 32px;text-align:center">
              <span style="color:white;font-size:24px;font-weight:900;letter-spacing:-0.5px">🐾 PawPal</span>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="background:#ffffff;padding:32px;border-left:1px solid #e5e7eb;border-right:1px solid #e5e7eb">
              <h1 style="margin:0 0 8px;font-size:22px;font-weight:800;color:#111827">${title}</h1>
              <p style="margin:0 0 24px;color:#6b7280;font-size:14px">${greeting}</p>

              ${bodyLines}

              ${
                detailRows
                  ? `<table width="100%" cellpadding="0" cellspacing="0"
                      style="background:#f9fafb;border-radius:12px;padding:16px 20px;margin:20px 0">
                      <tbody>${detailRows}</tbody>
                    </table>`
                  : ""
              }

              <!-- CTA Button -->
              <div style="text-align:center;margin:28px 0 8px">
                <a href="${ctaUrl}"
                   style="display:inline-block;background:#00C48C;color:#ffffff;font-weight:700;
                          font-size:15px;text-decoration:none;padding:14px 32px;
                          border-radius:100px">
                  ${ctaLabel}
                </a>
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background:#f3f4f6;border-radius:0 0 16px 16px;padding:20px 32px;
                       border:1px solid #e5e7eb;border-top:none;text-align:center">
              ${
                footerNote
                  ? `<p style="margin:0 0 8px;color:#6b7280;font-size:12px">${footerNote}</p>`
                  : ""
              }
              <p style="margin:0;color:#9ca3af;font-size:12px">
                © 2026 PawPal · Buenos Aires · Montevideo<br/>
                <a href="${appUrl}/terms" style="color:#9ca3af">Términos</a> ·
                <a href="${appUrl}/privacy" style="color:#9ca3af">Privacidad</a>
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

// ── Date formatter ─────────────────────────────────────────────────────────────

function fmtDate(dateStr: string): string {
  try {
    return new Date(dateStr + "T12:00:00").toLocaleDateString("es-AR", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  } catch {
    return dateStr;
  }
}

// Booking amounts are in the sitter's local currency (bookings.currency: UYU in Uruguay, ARS elsewhere).
function fmtMoney(amount: number, currency?: string): string {
  const n = amount.toLocaleString("es-AR");
  return currency === "UYU" ? `$U ${n}` : `$ ${n} ARS`;
}

// ── 1. Booking confirmation → owner ──────────────────────────────────────────

export const sendBookingConfirmationToOwner = internalAction({
  args: { bookingId: v.id("bookings") },
  handler: async (ctx, args) => {
    const data = await ctx.runQuery(internal.payments.getBookingForPayment, {
      bookingId: args.bookingId,
    });
    if (!data || !data.owner?.email) return;

    const appUrl = process.env.APP_URL ?? "https://pawpal.lat";
    const serviceName = (data.service as any)?.name ?? "Servicio";
    const petsLabel = `${data.petsCount} mascota${data.petsCount !== 1 ? "s" : ""}`;
    const total = fmtMoney(data.totalPrice, data.currency);

    const html = template({
      preheader: `Tu solicitud para ${esc(serviceName)} con ${esc(data.sitter.name)} fue enviada.`,
      title: "Solicitud enviada",
      greeting: `Hola ${esc(data.owner.name)} 👋`,
      lines: [
        `Tu solicitud de reserva fue enviada a <strong>${esc(data.sitter.name)}</strong>. Te avisaremos cuando la acepte.`,
      ],
      details: [
        { label: "Servicio", value: esc(serviceName) },
        { label: "Fecha", value: fmtDate(data.startDate ?? "") },
        { label: "Mascotas", value: petsLabel },
        { label: "Total", value: total },
      ],
      ctaLabel: "Ver mi reserva",
      ctaUrl: `${appUrl}/owner/bookings`,
      footerNote: "Si no creaste esta reserva, contactá a soporte.",
    });

    await callResendCritico(
      ctx,
      "reserva_solicitud_dueno",
      data.owner.email,
      `Solicitud enviada a ${data.sitter.name} — PawPal`,
      html
    );
  },
});

// ── 2. New booking request → sitter ──────────────────────────────────────────

export const sendBookingRequestToSitter = internalAction({
  args: { bookingId: v.id("bookings") },
  handler: async (ctx, args) => {
    const data = await ctx.runQuery(internal.payments.getBookingForPayment, {
      bookingId: args.bookingId,
    });
    if (!data || !data.sitter?.email) return;

    const appUrl = process.env.APP_URL ?? "https://pawpal.lat";
    const serviceName = (data.service as any)?.name ?? "Servicio";
    const petsLabel = `${data.petsCount} mascota${data.petsCount !== 1 ? "s" : ""}`;
    const total = fmtMoney(data.totalPrice, data.currency);

    const html = template({
      preheader: `${esc(data.owner.name)} quiere reservar ${esc(serviceName)} con vos.`,
      title: "Nueva solicitud de reserva",
      greeting: `Hola ${esc(data.sitter.name)} 👋`,
      lines: [
        `<strong>${esc(data.owner.name)}</strong> quiere reservar un servicio con vos. Aceptala o rechazala desde la app antes de la fecha: si no respondés, la solicitud se cancela sola.`,
      ],
      details: [
        { label: "Servicio", value: esc(serviceName) },
        { label: "Fecha", value: fmtDate(data.startDate ?? "") },
        { label: "Mascotas", value: petsLabel },
        { label: "Precio", value: total },
      ],
      ctaLabel: "Ver solicitud",
      ctaUrl: `${appUrl}/sitter/bookings`,
    });

    await callResendCritico(
      ctx,
      "reserva_pedido_cuidador",
      data.sitter.email,
      `Nueva solicitud de ${data.owner.name} — PawPal`,
      html
    );
  },
});

// ── 3. Booking accepted → owner ───────────────────────────────────────────────

export const sendBookingAcceptedToOwner = internalAction({
  args: { bookingId: v.id("bookings") },
  handler: async (ctx, args) => {
    const data = await ctx.runQuery(internal.payments.getBookingForPayment, {
      bookingId: args.bookingId,
    });
    if (!data || !data.owner?.email) return;

    const appUrl = process.env.APP_URL ?? "https://pawpal.lat";
    const serviceName = (data.service as any)?.name ?? "Servicio";
    const total = fmtMoney(data.totalPrice, data.currency);

    const html = template({
      preheader: `${esc(data.sitter.name)} aceptó tu reserva. Coordinen los detalles por el chat.`,
      title: "¡Reserva aceptada!",
      greeting: `Hola ${esc(data.owner.name)} 👋`,
      lines: [
        `<strong>${esc(data.sitter.name)}</strong> aceptó tu solicitud. Coordinen los detalles por el chat de la app; el pago lo arreglás directo con el cuidador.`,
      ],
      details: [
        { label: "Servicio", value: esc(serviceName) },
        { label: "Fecha", value: fmtDate(data.startDate ?? "") },
        { label: "Cuidador", value: esc(data.sitter.name) },
        { label: "Total", value: total },
      ],
      ctaLabel: "Ver mi reserva",
      ctaUrl: `${appUrl}/owner/bookings`,
    });

    await callResendCritico(
      ctx,
      "reserva_aceptada",
      data.owner.email,
      `${data.sitter.name} aceptó tu reserva — PawPal`,
      html
    );
  },
});

// ── 4. Payment confirmed → owner ──────────────────────────────────────────────

export const sendPaymentConfirmedToOwner = internalAction({
  args: { bookingId: v.id("bookings") },
  handler: async (ctx, args) => {
    const data = await ctx.runQuery(internal.payments.getBookingForPayment, {
      bookingId: args.bookingId,
    });
    if (!data || !data.owner?.email) return;

    const appUrl = process.env.APP_URL ?? "https://pawpal.lat";
    const serviceName = (data.service as any)?.name ?? "Servicio";
    const totalArs = data.totalPrice.toLocaleString("es-AR");
    const petsLabel = `${data.petsCount} mascota${data.petsCount !== 1 ? "s" : ""}`;

    const html = template({
      preheader: `Tu pago de $ ${totalArs} ARS fue confirmado. El servicio está en curso.`,
      title: "Pago confirmado ✅",
      greeting: `Hola ${esc(data.owner.name)} 👋`,
      lines: [
        `Tu pago fue procesado exitosamente. <strong>${esc(data.sitter.name)}</strong> ya está al tanto y el servicio está en curso.`,
      ],
      details: [
        { label: "Servicio", value: esc(serviceName) },
        { label: "Fecha", value: fmtDate(data.startDate ?? "") },
        { label: "Cuidador", value: esc(data.sitter.name) },
        { label: "Mascotas", value: petsLabel },
        { label: "Total pagado", value: `$ ${totalArs} ARS` },
      ],
      ctaLabel: "Ver mis reservas",
      ctaUrl: `${appUrl}/owner/bookings`,
      footerNote: "Guardá este email como comprobante de pago.",
    });

    await callResendCritico(
      ctx,
      "reserva_pago_confirmado",
      data.owner.email,
      `Pago confirmado — $ ${totalArs} ARS — PawPal`,
      html
    );
  },
});

// ── 5. Payout released → sitter ───────────────────────────────────────────────

export const sendPayoutReleasedToSitter = internalAction({
  args: { bookingId: v.id("bookings") },
  handler: async (ctx, args) => {
    const data = await ctx.runQuery(internal.payments.getBookingForPayment, {
      bookingId: args.bookingId,
    });
    if (!data || !data.sitter?.email) return;

    const appUrl = process.env.APP_URL ?? "https://pawpal.lat";
    const serviceName = (data.service as any)?.name ?? "Servicio";
    const net = data.totalPrice - data.platformFee;
    const netMoney = fmtMoney(net, (data as any).currency);
    // En efectivo no hay nada que "liberar": el cuidador ya cobró en mano (hallazgo #42)
    const cash = (data as any).paymentMethod !== "mercadopago";
    // Pago directo (transferencia, link de MP o USDT): tampoco pasó por PawPal (revisión 10/11, L11)
    const directo = (data as any).paymentMethod === "transfer";

    const html = template({
      preheader: cash ? `${esc(data.owner.name)} confirmó el servicio.` : `Tu cobro de ${netMoney} fue liberado.`,
      title: cash ? "Servicio confirmado ✅" : "¡Cobro liberado! 💸",
      greeting: `Hola ${esc(data.sitter.name)} 👋`,
      lines: [
        cash
          ? `El servicio con <strong>${esc(data.owner.name)}</strong> quedó confirmado. ${directo ? "Te pagó directo" : "Era en efectivo"}, así que el cobro lo arreglaron entre ustedes; ya figura en tus ganancias.`
          : `El servicio con <strong>${esc(data.owner.name)}</strong> fue confirmado y tu pago ya está disponible en tus ganancias.`,
      ],
      details: [
        { label: "Servicio", value: esc(serviceName) },
        { label: "Fecha", value: fmtDate(data.startDate ?? "") },
        { label: "Dueño", value: esc(data.owner.name) },
        { label: cash ? (directo ? "Monto (pago directo)" : "Monto (efectivo)") : "Monto recibido", value: netMoney },
      ],
      ctaLabel: "Ver mis ganancias",
      ctaUrl: `${appUrl}/sitter/earnings`,
    });

    await callResendCritico(
      ctx,
      "reserva_cobro_cuidador",
      data.sitter.email,
      cash ? `Servicio confirmado — ${netMoney} — PawPal` : `Cobro liberado — ${netMoney} — PawPal`,
      html
    );
  },
});
