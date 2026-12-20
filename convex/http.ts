import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { leerForm, paginaAviso, paginaGracias, paginaPregunta, paginaSimple, type Segmento } from "./trabasLogica";
import { auth } from "./auth";

const http = httpRouter();

auth.addHttpRoutes(http);

// ── MercadoPago webhook signature validation ──────────────────────────────────
// MP sends x-signature: ts=<timestamp>,v1=<hex_hmac>
// Template signed: id:<data.id>;request-id:<x-request-id>;ts:<ts>
// Secret: MP_WEBHOOK_SECRET env var (from MP developer dashboard → webhooks)
async function verifyMPSignature(
  request: Request,
  paymentId: string | number
): Promise<boolean> {
  const secret = process.env.MP_WEBHOOK_SECRET;
  if (!secret) {
    // SECURITY: Fail closed — never process webhooks without signature verification
    console.error(
      "[PawPal] CRITICAL: MP_WEBHOOK_SECRET not set — rejecting webhook. " +
      "Set this env var in Convex dashboard to enable webhook processing."
    );
    return false;
  }

  const xSignature = request.headers.get("x-signature");
  const xRequestId = request.headers.get("x-request-id") ?? "";

  if (!xSignature) return false;

  // Parse ts and v1 from "ts=<timestamp>,v1=<hex>"
  const parts = Object.fromEntries(
    xSignature.split(",").map((part) => part.split("=") as [string, string])
  );
  const ts = parts["ts"];
  const v1 = parts["v1"];
  if (!ts || !v1) return false;

  // Build signed template
  const template = `id:${paymentId};request-id:${xRequestId};ts:${ts}`;

  // HMAC-SHA256 using Web Crypto API (available in Convex runtime)
  const encoder = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signatureBytes = await crypto.subtle.sign(
    "HMAC",
    cryptoKey,
    encoder.encode(template)
  );
  const computedHex = Array.from(new Uint8Array(signatureBytes))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  return computedHex === v1;
}

// ── MercadoPago webhook ───────────────────────────────────────────────────────
// MP posts here when a payment status changes.
// Docs: https://www.mercadopago.com.ar/developers/en/docs/your-integrations/notifications/webhooks
http.route({
  path: "/mercadopago/webhook",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    let body: Record<string, unknown>;
    try {
      body = await request.json();
    } catch {
      return new Response("Invalid JSON", { status: 400 });
    }

    // MP sends two formats: Webhooks (type + data.id) and IPN (topic + resource)
    const type = (body.type ?? body.topic) as string | undefined;
    const paymentId = (
      (body.data as Record<string, unknown> | undefined)?.id ?? body.id
    ) as string | number | undefined;

    // Ignore non-payment notifications (merchant_order, etc.)
    if (type !== "payment" || !paymentId) {
      return new Response("OK", { status: 200 });
    }

    // Validate MP signature before processing
    const signatureValid = await verifyMPSignature(request, paymentId);
    if (!signatureValid) {
      console.error("[PawPal] Invalid MP webhook signature — request rejected");
      return new Response("Unauthorized", { status: 401 });
    }

    const accessToken = process.env.MP_ACCESS_TOKEN;
    if (!accessToken) {
      return new Response("Server misconfigured", { status: 500 });
    }

    // Fetch the full payment object from MP to get authoritative status
    const mpResponse = await fetch(
      `https://api.mercadopago.com/v1/payments/${paymentId}`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );

    if (!mpResponse.ok) {
      console.error("Failed to fetch MP payment", mpResponse.status);
      return new Response("Failed to fetch payment", { status: 500 });
    }

    const payment = (await mpResponse.json()) as {
      id: number;
      status: string;
      external_reference: string | null;
    };

    if (!payment.external_reference) {
      // Not a PawPal payment (e.g. a test ping)
      return new Response("OK", { status: 200 });
    }

    await ctx.runMutation(internal.payments.markPaymentCompleted, {
      bookingId: payment.external_reference,
      mpPaymentId: String(payment.id),
      mpStatus: payment.status,
    });

    return new Response("OK", { status: 200 });
  }),
});

// ── MercadoPago Marketplace OAuth callback ───────────────────────────────────
// Sitters redirect here after authorizing PawPal to access their MP account.
http.route({
  path: "/api/mp-oauth-callback",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const url = new URL(request.url);
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state"); // sitterId
    const appUrl = process.env.APP_URL ?? "https://pawpal.lat";

    if (!code || !state) {
      return Response.redirect(`${appUrl}/sitter/dashboard?mp_error=true`, 302);
    }

    const clientId = process.env.MP_MARKETPLACE_CLIENT_ID;
    const clientSecret = process.env.MP_MARKETPLACE_CLIENT_SECRET;
    const siteUrl = process.env.CONVEX_SITE_URL;

    if (!clientId || !clientSecret || !siteUrl) {
      console.error("[PawPal] MP Marketplace credentials not configured");
      return Response.redirect(`${appUrl}/sitter/dashboard?mp_error=true`, 302);
    }

    try {
      // Exchange authorization code for access token
      const tokenResponse = await fetch("https://api.mercadopago.com/oauth/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_id: clientId,
          client_secret: clientSecret,
          grant_type: "authorization_code",
          code,
          redirect_uri: `${siteUrl}/api/mp-oauth-callback`,
        }),
      });

      if (!tokenResponse.ok) {
        const err = await tokenResponse.text().catch(() => "Unknown error");
        console.error("[PawPal] MP token exchange failed:", tokenResponse.status, err);
        return Response.redirect(`${appUrl}/sitter/dashboard?mp_error=true`, 302);
      }

      const tokenData = (await tokenResponse.json()) as {
        access_token: string;
        refresh_token: string;
        user_id: number;
        expires_in: number;
      };

      // Save tokens to sitter profile
      await ctx.runMutation(internal.mpMarketplace.saveMpTokens, {
        sitterId: state,
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token,
        mpUserId: String(tokenData.user_id),
        expiresIn: tokenData.expires_in,
      });

      return Response.redirect(`${appUrl}/sitter/dashboard?mp_connected=true`, 302);
    } catch (error) {
      console.error("[PawPal] MP OAuth error:", error);
      return Response.redirect(`${appUrl}/sitter/dashboard?mp_error=true`, 302);
    }
  }),
});

// ── Instagram webhook (PawPal's own Meta app) ────────────────────────────────
// GET: Meta's verification handshake; the verify token is IG_VERIFY_TOKEN.
// POST: DMs, signed with IG_APP_SECRET (X-Hub-Signature-256). Always answers 200
// quickly; the reply is generated and sent by igBot.handleWebhookMessage.
// DMs usually arrive as entry[].messaging[]; a changes[] "messages" item is read
// the same way, and any other shape is logged so it can be handled. DMs without
// text are described by their attachment types so the bot still answers them.
http.route({
  path: "/ig/webhook",
  method: "GET",
  handler: httpAction(async (_ctx, request) => {
    const url = new URL(request.url);
    const expected = process.env.IG_VERIFY_TOKEN || "pawpal-ig-webhook";
    if (
      url.searchParams.get("hub.mode") === "subscribe" &&
      url.searchParams.get("hub.verify_token") === expected
    ) {
      return new Response(url.searchParams.get("hub.challenge") ?? "", { status: 200 });
    }
    return new Response("Forbidden", { status: 403 });
  }),
});

/** DMs without text (photo, audio, sticker, shared post, story mention) still get an answer. */
function describeAttachments(message: any): string {
  const types = (message?.attachments ?? []).map((a: any) => String(a?.type ?? "adjunto"));
  if (message?.is_unsupported) types.push("mensaje no soportado");
  return types.length ? `[Mandó sin texto: ${types.join(", ")}]` : "";
}

async function verifyMetaSignature(
  rawBody: string,
  header: string | null,
  secret = process.env.IG_APP_SECRET
): Promise<boolean> {
  if (!secret || !header?.startsWith("sha256=")) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(rawBody));
  const hex = Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const given = header.slice("sha256=".length);
  if (given.length !== hex.length) return false;
  let diff = 0;
  for (let i = 0; i < hex.length; i++) diff |= hex.charCodeAt(i) ^ given.charCodeAt(i);
  return diff === 0;
}

http.route({
  path: "/ig/webhook",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const raw = await request.text();
    if (!(await verifyMetaSignature(raw, request.headers.get("x-hub-signature-256")))) {
      return new Response("Unauthorized", { status: 401 });
    }
    let body: any;
    try {
      body = JSON.parse(raw);
    } catch {
      return new Response("Bad JSON", { status: 400 });
    }
    for (const entry of body?.entry ?? []) {
      const events = [
        ...(entry?.messaging ?? []),
        ...(entry?.changes ?? []).filter((c: any) => c?.field === "messages").map((c: any) => c.value),
      ];
      if (events.length === 0) console.log("[igBot] Webhook entry without DMs:", raw.slice(0, 1000));
      for (const event of events) {
        if (!event?.message || event.message.is_deleted) continue;
        const text = String(event.message.text ?? "").trim() || describeAttachments(event.message);
        if (!text) continue;
        if (event.message.is_echo) {
          const igsid = String(event?.recipient?.id ?? "");
          if (igsid) await ctx.runMutation(internal.igBot.handleEcho, { igsid, text });
          continue;
        }
        const igsid = String(event?.sender?.id ?? "");
        if (!igsid || igsid === String(entry?.id ?? "")) continue;
        // Imágenes y menciones en historias: el link al archivo (aliados: logo, banner y repost de historias)
        const adjuntos = (event.message.attachments ?? [])
          .map((a: any) => ({ tipo: String(a?.type ?? ""), url: String(a?.payload?.url ?? "") }))
          .filter((a: { tipo: string; url: string }) => a.tipo && /^https:\/\//.test(a.url))
          .slice(0, 5);
        await ctx.scheduler.runAfter(0, internal.igBot.handleWebhookMessage, {
          igsid,
          text: text.slice(0, 2000),
          ...(adjuntos.length ? { adjuntos } : {}),
        });
      }
    }
    return new Response("EVENT_RECEIVED", { status: 200 });
  }),
});

// ── WhatsApp webhook (API oficial, mismo app de Meta "Pawpal") ───────────────
// GET: handshake with WA_VERIFY_TOKEN. POST: signed with the app secret (X-Hub-Signature-256);
// messages go to waBot.handleIncoming, delivery statuses to waBot.updateStatus.
http.route({
  path: "/wa/webhook",
  method: "GET",
  handler: httpAction(async (_ctx, request) => {
    const url = new URL(request.url);
    const expected = process.env.WA_VERIFY_TOKEN || "pawpal-wa-webhook";
    if (url.searchParams.get("hub.mode") === "subscribe" && url.searchParams.get("hub.verify_token") === expected) {
      return new Response(url.searchParams.get("hub.challenge") ?? "", { status: 200 });
    }
    return new Response("Forbidden", { status: 403 });
  }),
});

/** Text of an incoming WhatsApp message; buttons and lists by their label, media described. */
function waText(m: any): string {
  switch (m?.type) {
    case "text":
      return String(m.text?.body ?? "");
    case "button":
      return String(m.button?.text ?? m.button?.payload ?? "");
    case "interactive":
      return String(m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? "");
    case "reaction":
      return ""; // a reaction to our message needs no answer
    default:
      return `[Mandó sin texto: ${m?.type ?? "mensaje"}]`;
  }
}

http.route({
  path: "/wa/webhook",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const raw = await request.text();
    const secret = process.env.WA_APP_SECRET || process.env.IG_APP_SECRET;
    if (!(await verifyMetaSignature(raw, request.headers.get("x-hub-signature-256"), secret))) {
      return new Response("Unauthorized", { status: 401 });
    }
    let body: any;
    try {
      body = JSON.parse(raw);
    } catch {
      return new Response("Bad JSON", { status: 400 });
    }
    for (const entry of body?.entry ?? []) {
      for (const change of entry?.changes ?? []) {
        if (change?.field !== "messages") continue;
        const value = change.value ?? {};
        const names: Record<string, string> = {};
        for (const c of value.contacts ?? []) if (c?.wa_id) names[String(c.wa_id)] = String(c?.profile?.name ?? "");
        for (const m of value.messages ?? []) {
          const waId = String(m?.from ?? "");
          const text = waText(m).trim();
          if (!waId || !text || !m?.id) continue;
          await ctx.scheduler.runAfter(0, internal.waBot.handleIncoming, {
            waId,
            name: names[waId] || undefined,
            text: text.slice(0, 2000),
            waMessageId: String(m.id),
          });
        }
        for (const s of value.statuses ?? []) {
          if (!s?.id || !s?.status) continue;
          const error = s.errors?.length ? JSON.stringify(s.errors).slice(0, 500) : undefined;
          if (error) console.error("[waBot] Delivery failed:", error);
          await ctx.runMutation(internal.waBot.updateStatus, { waMessageId: String(s.id), status: String(s.status), error });
        }
      }
    }
    return new Response("EVENT_RECEIVED", { status: 200 });
  }),
});

// ── Instagram DM auto-reply (called by ManyChat's External Request) ──────────
// Header x-pawpal-secret must match IG_WEBHOOK_SECRET. Body: { igsid, username?, text }.
// Returns { reply }; an empty reply means "don't answer".
http.route({
  path: "/ig/reply",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const secret = process.env.IG_WEBHOOK_SECRET;
    if (!secret || request.headers.get("x-pawpal-secret") !== secret) {
      return new Response("Unauthorized", { status: 401 });
    }
    let body: any;
    try {
      body = await request.json();
    } catch {
      return new Response("Bad JSON", { status: 400 });
    }
    const igsid = String(body?.igsid ?? "").trim();
    const text = String(body?.text ?? "").trim();
    if (!igsid || !text) return Response.json({ reply: "" });
    const username = body?.username ? String(body.username).replace(/^@/, "") : undefined;
    const result = await ctx.runAction(internal.igBot.reply, { igsid, username, text: text.slice(0, 2000) });
    return Response.json(result);
  }),
});

// ── Dueños trabados (convex/trabas.ts): la página que abre el mail con la pregunta ──────────────
// GET muestra la página; la respuesta se guarda solo con el POST del form (los escáneres de mail abren links solos).
const html = (cuerpo: string, status = 200) =>
  new Response(cuerpo, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
const NO_ENCONTRADO = () => html(paginaSimple("Este link ya no sirve", "Puede que el mail sea viejo. Si querés contarnos algo, respondé el mail o escribinos a soporte@pawpal.lat."), 404);

http.route({
  path: "/traba",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const url = new URL(request.url);
    const t = await ctx.runQuery(internal.trabas.porToken, { token: url.searchParams.get("t") ?? "" });
    if (!t) return NO_ENCONTRADO();
    return html(paginaPregunta({
      token: url.searchParams.get("t") ?? "", segmento: t.segmento as Segmento, apuesta: t.apuesta,
      r: url.searchParams.get("r") ?? undefined, mascota: t.mascota ?? undefined, opcionPrevia: t.opcion ?? undefined,
    }));
  }),
});

http.route({
  path: "/traba",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const f = leerForm((await request.text()).slice(0, 8000));
    const r = await ctx.runMutation(internal.trabas.responder, { token: f.t ?? "", opcion: f.opcion ?? "", texto: f.texto });
    if (!r) return NO_ENCONTRADO();
    return html(paginaGracias({ segmento: r.segmento as Segmento, opcion: r.opcion ?? "", appUrl: process.env.APP_URL ?? "https://pawpal.lat" }));
  }),
});

http.route({
  path: "/traba/arreglo",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const url = new URL(request.url);
    const token = url.searchParams.get("t") ?? "";
    const t = await ctx.runQuery(internal.trabas.porToken, { token });
    if (!t) return NO_ENCONTRADO();
    if (t.estado !== "avisado") return html(paginaSimple("Gracias", "Ya tenemos tu respuesta."));
    return html(paginaAviso({ token, r: url.searchParams.get("r") ?? undefined }));
  }),
});

http.route({
  path: "/traba/arreglo",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const f = leerForm((await request.text()).slice(0, 8000));
    const ok = await ctx.runMutation(internal.trabas.responderAviso, { token: f.t ?? "", r: f.r ?? "", texto: f.texto });
    if (!ok) return html(paginaSimple("Gracias", "Ya tenemos tu respuesta."));
    return html(f.r === "funciona"
      ? paginaSimple("¡Qué bueno!", "Gracias por avisarnos. Que lo disfrutes.")
      : paginaSimple("Gracias, lo seguimos mirando", "Lo volvemos a revisar con lo que nos contaste."));
  }),
});

export default http;
