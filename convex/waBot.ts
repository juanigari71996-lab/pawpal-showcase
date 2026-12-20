import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { callResendConCupo } from "./_helpers/email";
import { PAWPAL_KNOWLEDGE } from "./supportBot";
import { decideFull, findOpener, outreachKind, type ChatMsg } from "./igOutreach";

// PawPal's own WhatsApp number through the official WhatsApp Business Cloud API (Meta).
// Meta posts each message to /wa/webhook (convex/http.ts), which schedules handleIncoming.
// Same brain as the Instagram bot: generic chats get the support/IG answer (PAWPAL_KNOWLEDGE),
// chats we opened with an outreach template get the approved outreach texts + FAQ
// (igOutreach.decideFull). Anything doubtful is emailed to founder@ ("[WhatsApp] ...").
//
// Rules from Meta that shape this file:
// - Free-form messages only inside 24 h from the person's last message. Bot replies always are.
//   enviarManual refuses outside that window; then only a template can open the chat again.
// - Starting a chat needs an approved template (PLANTILLAS) and costs per message.
//   enviarPlantilla caps the day (WA_DAILY_CAP, default 20), never writes twice in 60 days
//   and never writes to anyone who opted out (BAJA / "No, gracias").
//
// Env: WA_PHONE_NUMBER_ID, WA_WABA_ID, WA_ACCESS_TOKEN (system user token with
// whatsapp_business_messaging + whatsapp_business_management; falls back to IG_ACCESS_TOKEN),
// WA_APP_SECRET (falls back to IG_APP_SECRET: same Meta app "Pawpal"), WA_VERIFY_TOKEN
// (default pawpal-wa-webhook), WA_2FA_PIN (6 digits, for register), WA_DAILY_CAP, ANTHROPIC_API_KEY.

const MODEL = "claude-haiku-5-5";
const GRAPH = "https://graph.facebook.com/v26.0";
const DAY_MS = 24 * 60 * 60 * 1000;
const RECONTACT_MS = 60 * DAY_MS;
const FOUNDER = "founder@pawpal.lat";
const APP_ID = "2535088970304174";

const FALLBACK_FIRST =
  "¡Hola! Gracias por escribirle a PawPal. Soy el asistente automático: contame qué necesitás y te ayudo, y si hace falta te escribe alguien del equipo.";
const FALLBACK_MIDCHAT =
  "Perdón, se me trabó la respuesta. Ya le pasé tu mensaje a alguien del equipo para que te escriba por acá. Si querés, mientras tanto contame un poco más y sigo ayudándote.";
// Ends with "no te escribo más" so igOutreach.decideFull treats the chat as closed.
export const BAJA_REPLY = "Listo, no te escribo más. Si algún día te sirve, PawPal sigue acá: pawpal.lat";
const BAJA_RE = /^\s*(baja|stop|no,? gracias|no me escriban( más)?|no me interesa)[.!\s]*$/i;

// ─── Templates (submitted to Meta from plantillas.md; text here must match word for word) ──

type Plantilla = { name: string; language: string; category: "MARKETING" | "UTILITY"; body: string; params: number };
export const PLANTILLAS: Record<string, Plantilla> = {
  invitacion_cuidador: {
    name: "invitacion_cuidador",
    language: "es_AR",
    category: "MARKETING",
    params: 2,
    body:
      "Hola {{1}}! Te escribe el equipo PawPal. Vimos que {{2}}. Estamos armando PawPal, una app (Google Play, App Store y pawpal.lat) para que los dueños de perros y gatos de tu zona encuentren cuidadores, y armarte el perfil es gratis: ponés tus servicios, tu zona y tu precio. No cobramos comisión. ¿Te paso cómo funciona?",
  },
  invitacion_aliado: {
    name: "invitacion_aliado",
    language: "es_AR",
    category: "MARKETING",
    params: 1,
    body:
      "Hola! Les escribe el equipo PawPal, una app nueva (en Google Play y App Store) que conecta a dueños de perros y gatos con cuidadores y paseadores de mascotas en Buenos Aires. Vimos que {{1}} y nos encantaría sumarlos como aliados: hasta el 31 de diciembre los mostramos sin costo en el espacio de aliados de nuestra web y en nuestras redes, y les acercamos un kit sin costo con un afiche A3, 50 tarjetas y 50 volantes para sus clientes. Tenemos 25 lugares para aliados y no les pedimos plata ni exclusividad. ¿Les interesa?",
  },
  retomar_consulta: {
    name: "retomar_consulta",
    language: "es_AR",
    category: "UTILITY",
    params: 1,
    body:
      "Hola {{1}}, te escribimos de PawPal por la consulta que nos dejaste. Ya tenemos la respuesta: escribinos por acá y te la pasamos.",
  },
};

export function renderPlantilla(p: Plantilla, params: string[]): string {
  return p.body.replace(/\{\{(\d+)\}\}/g, (_, n) => params[Number(n) - 1] ?? "");
}

/** Argentine numbers as WhatsApp wants them: 549 + area + number, digits only. */
export function normalizarNumero(raw: string): string {
  let d = raw.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("0")) d = d.slice(1);
  if (d.length === 10) d = "549" + d; // 11 5515 2302
  if (d.length === 12 && d.startsWith("54") && !d.startsWith("549")) d = "549" + d.slice(2);
  // 54 9 11 15 xxxx xxxx: the "15" mobile prefix is not dialed from abroad
  if (d.length === 15 && d.startsWith("549") && d.slice(5, 7) === "15") d = d.slice(0, 5) + d.slice(7);
  return d;
}

// ─── Prompt (same voice and rules as the Instagram bot) ─────────────────────

const SYSTEM_PROMPT = `Sos el asistente automático que responde el WhatsApp de PawPal.

Lo que sabés de PawPal:
${PAWPAL_KNOWLEDGE}

Cómo escribís:
- Castellano rioplatense con voseo ("vos tenés", "mirá", "contame"), casual y directo, como alguien de Buenos Aires. Nunca "tú" ni español neutro.
- Corto, como un WhatsApp: 1 a 3 frases. Sin emojis, sin listas, sin saludos largos.
- Solo en el primer mensaje de la charla (viene marcado "[Primer mensaje de esta charla]") aclarás en pocas palabras que sos el asistente automático de PawPal. Después nunca volvés a saludar ni a presentarte.
- Leé toda la charla antes de contestar. Si la persona responde corto ("sí", "dale", "ok", "no", "gracias", un emoji), está contestando lo último que le dijiste: seguí desde ahí.
- Respondé solo con lo que está arriba. No inventes funciones, precios, plazos ni cantidad de cuidadores o clientes. Nunca digas que todos los cuidadores están verificados ni que PawPal los controla a todos: el chip Verificado es opcional.
- Lo único que podés hacer es contestar por acá y pasarle la charla a alguien del equipo. No podés avisar más adelante, mandar recordatorios, anotar a nadie en una lista, reservar por la persona ni ver perfiles, disponibilidad o reservas. Nunca ofrezcas nada de eso ni prometas escribir después.
- Si piden algo que PawPal todavía no tiene, decí con honestidad que todavía no existe y qué pueden hacer hoy.
- Si alguien ofrece paseos o cuidado de mascotas, invitalo a armar su perfil gratis en la app. Para bajarla o crear una cuenta: PawPal en Google Play (Android) y en el App Store (iPhone), y también desde la web, pawpal.lat. Pasale siempre el link https://pawpal.lat/app, que abre la tienda de su teléfono; no le digas que la busque en la tienda.
- Terminá con una sola pregunta corta solo si ayuda a seguir la charla. Si ya diste el paso a seguir, cerrá sin pregunta.

Escalá a una persona (escalate: true) si: proponen una colaboración o canje, es prensa o una marca, hay una queja o un problema con una reserva o un usuario, es un tema de seguridad o maltrato, piden borrar sus datos, o no sabés la respuesta con certeza. En ese caso, en "reply" agradecé y decí que se lo pasás a alguien del equipo, que le escribe por acá.
Respondé SIEMPRE, nunca devuelvas reply vacío. Si el mensaje no tiene que ver con PawPal, contestá corto y amable: agradecé, contá en una frase qué es PawPal y ofrecé ayuda. Si el mensaje dice "[Mandó sin texto: ...]", la persona mandó una foto, audio, sticker, ubicación o archivo que no podés ver: agradecé y preguntá en qué la podés ayudar (si es un audio, pedile que te lo escriba).

Tu respuesta tiene tres campos: reply (el mensaje que se manda), escalate (true si hay que pasarlo a una persona) y reason (motivo breve si escalás; vacío si no).`;

const REPLY_FORMAT = {
  type: "json_schema",
  schema: {
    type: "object",
    properties: { reply: { type: "string" }, escalate: { type: "boolean" }, reason: { type: "string" } },
    required: ["reply", "escalate", "reason"],
    additionalProperties: false,
  },
};

type BotAnswer = { reply: string; escalate: boolean; reason: string };
type Turn = { role: "user" | "assistant"; content: string };

function parseAnswer(out: string): BotAnswer {
  const body = out.trim();
  try {
    const start = body.indexOf("{");
    const p = JSON.parse(start >= 0 ? body.slice(start, body.lastIndexOf("}") + 1) : body);
    return { reply: String(p.reply ?? "").trim(), escalate: p.escalate === true, reason: String(p.reason ?? "") };
  } catch {
    if (body && !body.includes("{")) return { reply: body, escalate: false, reason: "" };
    throw new Error(`Respuesta sin JSON: ${body.slice(0, 200)}`);
  }
}

async function askClaude(apiKey: string, turns: Turn[]): Promise<BotAnswer> {
  let lastError = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 1500));
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 4096,
        output_config: { effort: "medium", format: REPLY_FORMAT },
        system: SYSTEM_PROMPT,
        messages: turns,
      }),
    });
    if (!res.ok) {
      lastError = `Anthropic ${res.status}: ${(await res.text()).slice(0, 300)}`;
      if (res.status === 429 || res.status >= 500) continue;
      throw new Error(lastError);
    }
    const json = await res.json();
    const out: string = json.content?.find((c: any) => c.type === "text")?.text ?? "";
    if ((json.stop_reason && json.stop_reason !== "end_turn") || !out.trim()) {
      lastError = `stop_reason ${json.stop_reason}, ${out.length} caracteres de texto`;
      continue;
    }
    return parseAnswer(out);
  }
  throw new Error(lastError);
}

function buildTurns(history: { direction: "in" | "out"; text: string }[], text: string): Turn[] {
  const turns: Turn[] = [];
  for (const m of [...history, { direction: "in" as const, text }]) {
    const role = m.direction === "in" ? ("user" as const) : ("assistant" as const);
    const prev = turns[turns.length - 1];
    if (prev && prev.role === role) prev.content += "\n\n" + m.text;
    else turns.push({ role, content: m.text });
  }
  if (turns[0]?.role !== "user") turns.shift();
  if (turns.length > 0 && history.length === 0) turns[0].content = "[Primer mensaje de esta charla]\n\n" + turns[0].content;
  return turns;
}

// ─── Data ────────────────────────────────────────────────────────────────────

const via = v.union(v.literal("usuario"), v.literal("bot"), v.literal("manual"), v.literal("plantilla"));

export const logMessage = internalMutation({
  args: {
    waId: v.string(),
    name: v.optional(v.string()),
    text: v.string(),
    direction: v.union(v.literal("in"), v.literal("out")),
    via,
    template: v.optional(v.string()),
    waMessageId: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<number> => {
    const receivedAt = Date.now();
    await ctx.db.insert("waMessages", {
      ...args,
      // Same meaning as igMessages: an "out" that is not autoReplied was written by a person
      // (or is our outreach template), so findOpener/decideFull work unchanged.
      autoReplied: args.via === "bot",
      receivedAt,
    });
    const contact = await ctx.db.query("waContacts").withIndex("by_waId", (q) => q.eq("waId", args.waId)).first();
    const patch: Record<string, unknown> = {};
    if (args.direction === "in") patch.lastInboundAt = receivedAt;
    if (args.via === "plantilla") patch.lastTemplateAt = receivedAt;
    if (args.name) patch.name = args.name;
    if (contact) await ctx.db.patch(contact._id, patch);
    else await ctx.db.insert("waContacts", { waId: args.waId, optOut: false, ...patch });
    return receivedAt;
  },
});

/** Whole chat with one number (latest 50 messages), oldest first, in igOutreach's ChatMsg shape. */
export const chat = internalQuery({
  args: { waId: v.string() },
  handler: async (ctx, args): Promise<ChatMsg[]> => {
    const rows = await ctx.db
      .query("waMessages")
      .withIndex("by_waId", (q) => q.eq("waId", args.waId))
      .order("desc")
      .take(50);
    return rows.reverse().map((m) => ({
      direction: m.direction,
      text: m.text,
      autoReplied: m.autoReplied,
      receivedAt: m.receivedAt,
    }));
  },
});

export const contact = internalQuery({
  args: { waId: v.string() },
  handler: async (ctx, args) =>
    ctx.db.query("waContacts").withIndex("by_waId", (q) => q.eq("waId", args.waId)).first(),
});

export const setOptOut = internalMutation({
  args: { waId: v.string() },
  handler: async (ctx, args) => {
    const c = await ctx.db.query("waContacts").withIndex("by_waId", (q) => q.eq("waId", args.waId)).first();
    if (c) await ctx.db.patch(c._id, { optOut: true, optOutAt: Date.now() });
    else await ctx.db.insert("waContacts", { waId: args.waId, optOut: true, optOutAt: Date.now() });
  },
});

/** Templates sent in the last 24 h (daily cap). */
export const templatesSentToday = internalQuery({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db
      .query("waMessages")
      .withIndex("by_receivedAt", (q) => q.gte("receivedAt", Date.now() - DAY_MS))
      .collect();
    return rows.filter((m) => m.via === "plantilla").length;
  },
});

/** Delivery status from Meta (sent, delivered, read, failed). */
export const updateStatus = internalMutation({
  args: { waMessageId: v.string(), status: v.string(), error: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const m = await ctx.db
      .query("waMessages")
      .withIndex("by_waMessageId", (q) => q.eq("waMessageId", args.waMessageId))
      .first();
    if (!m) return;
    await ctx.db.patch(m._id, { status: args.status, ...(args.error ? { error: args.error } : {}) });
  },
});

// ─── Graph API ───────────────────────────────────────────────────────────────

function creds(): { token: string; phoneId: string } | null {
  const token = process.env.WA_ACCESS_TOKEN || process.env.IG_ACCESS_TOKEN;
  const phoneId = process.env.WA_PHONE_NUMBER_ID;
  return token && phoneId ? { token, phoneId } : null;
}

async function graphSend(payload: Record<string, unknown>): Promise<{ ok: boolean; id?: string; error?: string }> {
  const c = creds();
  if (!c) return { ok: false, error: "faltan WA_PHONE_NUMBER_ID o WA_ACCESS_TOKEN" };
  const res = await fetch(`${GRAPH}/${c.phoneId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${c.token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", ...payload }),
  });
  const body: any = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, error: `${res.status}: ${JSON.stringify(body?.error ?? body).slice(0, 300)}` };
  return { ok: true, id: body?.messages?.[0]?.id };
}

const sendText = (to: string, text: string) =>
  graphSend({ recipient_type: "individual", to, type: "text", text: { body: text, preview_url: true } });

// ─── Bot ─────────────────────────────────────────────────────────────────────

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const sendEmail = internalAction({
  args: { subject: v.string(), html: v.string() },
  handler: async (ctx, args) => {
    // Any WhatsApp message can trigger it: inside the "otros" daily cap (Seguridad A3, 16/11).
    await callResendConCupo(ctx, "wa_escalar", process.env.SUPPORT_ESCALATION_EMAIL || FOUNDER, args.subject, args.html);
  },
});

/**
 * Decides the answer to one incoming message and stores both. Returns "" when the bot stays
 * quiet (a person took over, outreach answer that needs Growth, business auto-reply).
 */
export const reply = internalAction({
  args: { waId: v.string(), name: v.optional(v.string()), text: v.string() },
  handler: async (ctx, args): Promise<{ reply: string }> => {
    const now = Date.now();
    const chat: ChatMsg[] = await ctx.runQuery(internal.waBot.chat, { waId: args.waId });
    const opener = findOpener(chat, now);
    const at = await ctx.runMutation(internal.waBot.logMessage, {
      waId: args.waId,
      name: args.name,
      text: args.text,
      direction: "in",
      via: "usuario",
    });
    const who = `${args.name ? esc(args.name) + " · " : ""}+${args.waId}`;
    const link = `https://wa.me/${args.waId}`;

    const store = async (text: string) => {
      await ctx.runMutation(internal.waBot.logMessage, { waId: args.waId, text, direction: "out", via: "bot" });
      return { reply: text };
    };

    // Opt-out: always honored, and outreach never writes to this number again.
    if (BAJA_RE.test(args.text) && (opener || /^\s*(baja|stop)/i.test(args.text))) {
      await ctx.runMutation(internal.waBot.setOptOut, { waId: args.waId });
      return store(BAJA_REPLY);
    }

    if (opener) {
      const kind = outreachKind(opener.text);
      const after = [...chat.slice(chat.indexOf(opener) + 1), { direction: "in" as const, text: args.text, autoReplied: false, receivedAt: at }];
      const d = await decideFull(process.env.ANTHROPIC_API_KEY, kind, opener.text, after, at);
      if (d.intent === "auto_respuesta") return { reply: "" };
      // The aliados email goes out by hand from founder@ for now (the IG flow needs an IG profile).
      const sendIt = d.reply && d.intent !== "pasa_mail";
      await ctx.scheduler.runAfter(0, internal.waBot.sendEmail, {
        subject: `[WhatsApp outreach] ${sendIt ? "Respondió" : "Necesita respuesta"}: ${args.name ?? "+" + args.waId}`,
        html: `<p><b>De:</b> ${who} (${kind}) · <a href="${link}">${link}</a></p>
<p><b>Escribió:</b><br>${esc(args.text).replace(/\n/g, "<br>")}</p>
${sendIt ? `<p><b>El bot respondió:</b><br>${esc(d.reply)}</p>` : `<p>El bot no respondió${d.email ? `. Pasó el mail <b>${esc(d.email)}</b>: mandarle el mail de aliados v3 desde founder@` : ""}. Decile a Claude qué contestar (va por waBot:enviarManual, dentro de las 24 h).</p>`}`,
      });
      return sendIt ? store(d.reply) : { reply: "" };
    }

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) return { reply: "" };
    const history = chat.filter((m) => m.receivedAt >= now - DAY_MS).slice(-20);
    // Once a person answered by hand, the bot stays quiet for the day.
    if (history.some((m) => m.direction === "out" && !m.autoReplied)) return { reply: "" };

    let text = "";
    let escalate = false;
    let reason = "";
    try {
      ({ reply: text, escalate, reason } = await askClaude(apiKey, buildTurns(history, args.text)));
    } catch (err) {
      console.error("[waBot] Claude call failed:", (err as Error).message);
      escalate = true;
      reason = "El bot falló al responder";
    }
    if (!text) {
      text = history.some((m) => m.direction === "out") ? FALLBACK_MIDCHAT : FALLBACK_FIRST;
      escalate = true;
      reason = reason || "El bot no generó respuesta";
    }
    if (escalate) {
      await ctx.scheduler.runAfter(0, internal.waBot.sendEmail, {
        subject: `[WhatsApp] Necesita respuesta: ${args.name ?? "+" + args.waId}`,
        html: `<p><b>De:</b> ${who} · <a href="${link}">${link}</a></p>
<p><b>Motivo:</b> ${esc(reason || "sin motivo")}</p>
<p><b>Mensaje:</b><br>${esc(args.text).replace(/\n/g, "<br>")}</p>
<p><b>El bot respondió:</b><br>${esc(text)}</p>
<p>Para contestar: decile a Claude qué responder (waBot:enviarManual). Hay 24 h desde su último mensaje; después solo se puede con una plantilla.</p>`,
      });
    }
    return store(text);
  },
});

/** One incoming WhatsApp message from the webhook: blue ticks, answer, send. */
export const handleIncoming = internalAction({
  args: { waId: v.string(), name: v.optional(v.string()), text: v.string(), waMessageId: v.string() },
  handler: async (ctx, args) => {
    await graphSend({ status: "read", message_id: args.waMessageId });
    const { reply } = await ctx.runAction(internal.waBot.reply, { waId: args.waId, name: args.name, text: args.text });
    if (!reply) return;
    const r = await sendText(args.waId, reply);
    if (!r.ok) console.error("[waBot] Send failed:", r.error);
  },
});

/** Read-only check on a made-up chat: nothing stored, sent or emailed. */
export const preview = internalAction({
  args: {
    messages: v.array(v.object({ direction: v.union(v.literal("in"), v.literal("out")), text: v.string(), manual: v.optional(v.boolean()) })),
  },
  handler: async (_ctx, args): Promise<BotAnswer & { error?: string; outreach?: string }> => {
    const now = Date.now();
    const chat: ChatMsg[] = args.messages.map((m) => ({ direction: m.direction, text: m.text, autoReplied: m.direction === "out" && !m.manual, receivedAt: now }));
    const last = chat[chat.length - 1];
    if (!last || last.direction !== "in") return { reply: "", escalate: false, reason: "", error: "el último mensaje tiene que ser de la persona" };
    if (BAJA_RE.test(last.text)) return { reply: BAJA_REPLY, escalate: false, reason: "baja" };
    const opener = findOpener(chat.slice(0, -1), now);
    if (opener) {
      const kind = outreachKind(opener.text);
      const d = await decideFull(process.env.ANTHROPIC_API_KEY, kind, opener.text, chat.slice(chat.indexOf(opener) + 1), now);
      return { reply: d.intent === "pasa_mail" ? "" : d.reply, escalate: !d.reply, reason: "", outreach: `${kind}/${d.intent}` };
    }
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) return { reply: "", escalate: false, reason: "", error: "falta ANTHROPIC_API_KEY" };
    try {
      return await askClaude(apiKey, buildTurns(args.messages.slice(0, -1), last.text));
    } catch (err) {
      return { reply: "", escalate: true, reason: "", error: (err as Error).message };
    }
  },
});

// ─── Sending (run by Claude with `convex run --prod`) ────────────────────────

/** A person's answer typed by PM or Claude. Only inside 24 h from their last message. */
export const enviarManual = internalAction({
  args: { to: v.string(), text: v.string() },
  handler: async (ctx, args): Promise<{ ok: boolean; detalle: string }> => {
    const waId = normalizarNumero(args.to);
    const c = await ctx.runQuery(internal.waBot.contact, { waId });
    if (!c?.lastInboundAt || c.lastInboundAt < Date.now() - DAY_MS) {
      return { ok: false, detalle: "pasaron más de 24 h desde su último mensaje: solo se puede con una plantilla (retomar_consulta)" };
    }
    const r = await sendText(waId, args.text);
    if (!r.ok) return { ok: false, detalle: r.error ?? "" };
    await ctx.runMutation(internal.waBot.logMessage, { waId, text: args.text, direction: "out", via: "manual", waMessageId: r.id });
    return { ok: true, detalle: `enviado a +${waId}` };
  },
});

/**
 * Outreach: opens a chat with an approved template. Refuses opt-outs, anyone contacted in the
 * last 60 days and anything over the daily cap. dryRun = only says what it would send.
 */
export const enviarPlantilla = internalAction({
  args: {
    to: v.string(),
    plantilla: v.string(),
    params: v.optional(v.array(v.string())),
    dryRun: v.optional(v.boolean()),
  },
  handler: async (ctx, args): Promise<{ ok: boolean; detalle: string; texto?: string }> => {
    const p = PLANTILLAS[args.plantilla];
    if (!p) return { ok: false, detalle: `no existe la plantilla ${args.plantilla}` };
    const params = (args.params ?? []).map((s) => s.trim().replace(/\s+/g, " "));
    if (params.length !== p.params || params.some((s) => !s)) {
      return { ok: false, detalle: `${p.name} necesita ${p.params} datos y llegaron ${params.length}` };
    }
    const waId = normalizarNumero(args.to);
    if (!/^549\d{10}$/.test(waId)) return { ok: false, detalle: `número raro: ${args.to} -> ${waId}` };
    const c = await ctx.runQuery(internal.waBot.contact, { waId });
    if (c?.optOut) return { ok: false, detalle: "pidió la baja" };
    if (c?.lastTemplateAt && c.lastTemplateAt > Date.now() - RECONTACT_MS && p.category === "MARKETING") {
      return { ok: false, detalle: "ya le escribimos en los últimos 60 días" };
    }
    const cap = Number(process.env.WA_DAILY_CAP ?? 20);
    const today = await ctx.runQuery(internal.waBot.templatesSentToday, {});
    if (today >= cap) return { ok: false, detalle: `tope del día (${cap}) alcanzado` };
    const texto = renderPlantilla(p, params);
    if (args.dryRun) return { ok: true, detalle: `(prueba) iría a +${waId}`, texto };
    const r = await graphSend({
      to: waId,
      type: "template",
      template: {
        name: p.name,
        language: { code: p.language },
        components: [{ type: "body", parameters: params.map((text) => ({ type: "text", text })) }],
      },
    });
    if (!r.ok) return { ok: false, detalle: r.error ?? "" };
    await ctx.runMutation(internal.waBot.logMessage, { waId, text: texto, direction: "out", via: "plantilla", template: p.name, waMessageId: r.id });
    return { ok: true, detalle: `enviado a +${waId}`, texto };
  },
});

// ─── Setup (run once by Claude when the SIM is active) ───────────────────────

async function graph(method: "GET" | "POST", path: string, params: Record<string, string> = {}, token?: string) {
  const t = token ?? (process.env.WA_ACCESS_TOKEN || process.env.IG_ACCESS_TOKEN);
  const qs = new URLSearchParams(params).toString();
  const res = await fetch(`${GRAPH}/${path}${qs ? "?" + qs : ""}`, {
    method,
    headers: t ? { Authorization: `Bearer ${t}` } : {},
  });
  const text = await res.text();
  return { ok: res.ok, status: res.status, body: text.slice(0, 1500) };
}

/** Read-only: number, display-name review, quality, limits, templates and webhook subscription. */
export const estado = internalAction({
  args: {},
  handler: async () => {
    const phone = process.env.WA_PHONE_NUMBER_ID;
    const waba = process.env.WA_WABA_ID;
    const out: Record<string, unknown> = { phoneId: phone ?? "falta", wabaId: waba ?? "falta" };
    if (waba) {
      out.numeros = await graph("GET", `${waba}/phone_numbers`, {
        fields: "id,display_phone_number,verified_name,name_status,code_verification_status,quality_rating,messaging_limit_tier,status,platform_type",
      });
      out.plantillas = await graph("GET", `${waba}/message_templates`, { fields: "name,status,category,language,rejected_reason" });
      out.apps = await graph("GET", `${waba}/subscribed_apps`);
    }
    return out;
  },
});

const EJEMPLOS: Record<string, string[]> = {
  invitacion_cuidador: ["Sofi", "paseás perros en Belgrano"],
  invitacion_aliado: ["tienen clínica veterinaria 24 h en Palermo"],
  retomar_consulta: ["Sofi"],
};

/** Submits PLANTILLAS to Meta for review (once; existing names come back as an error, harmless). */
export const crearPlantillas = internalAction({
  args: {},
  handler: async () => {
    const waba = process.env.WA_WABA_ID;
    const token = process.env.WA_ACCESS_TOKEN || process.env.IG_ACCESS_TOKEN;
    if (!waba || !token) return { ok: false, body: "faltan WA_WABA_ID o WA_ACCESS_TOKEN" };
    const out: Record<string, string> = {};
    for (const p of Object.values(PLANTILLAS)) {
      const components: any[] = [{ type: "BODY", text: p.body, example: { body_text: [EJEMPLOS[p.name]] } }];
      if (p.category === "MARKETING") {
        components.push({ type: "BUTTONS", buttons: [{ type: "QUICK_REPLY", text: "Sí, contame" }, { type: "QUICK_REPLY", text: "No, gracias" }] });
      }
      const res = await fetch(`${GRAPH}/${waba}/message_templates`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ name: p.name, language: p.language, category: p.category, components }),
      });
      out[p.name] = `${res.status} ${(await res.text()).slice(0, 300)}`;
    }
    return out;
  },
});

/** Adds the new number to the WABA with display name PawPal. Returns its phone number id. */
export const agregarNumero = internalAction({
  args: { numero: v.string() },
  handler: async (_ctx, args) => {
    const waba = process.env.WA_WABA_ID;
    if (!waba) return { ok: false, body: "falta WA_WABA_ID" };
    const d = normalizarNumero(args.numero); // 549 11 xxxx xxxx
    return graph("POST", `${waba}/phone_numbers`, { cc: "54", phone_number: d.slice(2), verified_name: "PawPal" });
  },
});

/** Step 1 with the SIM: Meta sends the code by SMS (or VOICE) to the number. */
export const pedirCodigo = internalAction({
  args: {},
  handler: async () => {
    const phone = process.env.WA_PHONE_NUMBER_ID;
    if (!phone) return { ok: false, body: "falta WA_PHONE_NUMBER_ID" };
    return graph("POST", `${phone}/request_code`, { code_method: "SMS", language: "es" });
  },
});

export const pedirCodigoPorLlamada = internalAction({
  args: {},
  handler: async () => {
    const phone = process.env.WA_PHONE_NUMBER_ID;
    if (!phone) return { ok: false, body: "falta WA_PHONE_NUMBER_ID" };
    return graph("POST", `${phone}/request_code`, { code_method: "VOICE", language: "es" });
  },
});

/** Step 2: the code PM got on the SIM, then register on Cloud API and subscribe the WABA. */
export const verificarYRegistrar = internalAction({
  args: { codigo: v.string() },
  handler: async (_ctx, args) => {
    const phone = process.env.WA_PHONE_NUMBER_ID;
    const waba = process.env.WA_WABA_ID;
    const pin = process.env.WA_2FA_PIN;
    if (!phone || !waba || !pin) return { ok: false, paso: "env", body: "faltan WA_PHONE_NUMBER_ID, WA_WABA_ID o WA_2FA_PIN" };
    const code = args.codigo.replace(/\D/g, "");
    const verify = await graph("POST", `${phone}/verify_code`, { code });
    if (!verify.ok) return { ...verify, ok: false, paso: "verify_code" };
    const register = await graph("POST", `${phone}/register`, { messaging_product: "whatsapp", pin });
    if (!register.ok) return { ...register, ok: false, paso: "register" };
    const sub = await graph("POST", `${waba}/subscribed_apps`);
    return { ok: sub.ok, paso: "listo", verify: verify.body, register: register.body, subscribed: sub.body };
  },
});

/** Points the app's whatsapp_business_account webhook at Convex (app token = app id|secret). */
export const suscribirWebhook = internalAction({
  args: {},
  handler: async () => {
    const secret = process.env.WA_APP_SECRET || process.env.IG_APP_SECRET;
    const site = process.env.CONVEX_SITE_URL || "";
    if (!secret) return { ok: false, body: "falta el secreto de la app" };
    return graph(
      "POST",
      `${APP_ID}/subscriptions`,
      {
        object: "whatsapp_business_account",
        callback_url: `${site}/wa/webhook`,
        verify_token: process.env.WA_VERIFY_TOKEN || "pawpal-wa-webhook",
        fields: "messages",
      },
      `${APP_ID}|${secret}`
    );
  },
});

/** Profile shown in WhatsApp: about, description, email, website. Photo goes in WhatsApp Manager. */
export const actualizarPerfil = internalAction({
  args: {},
  handler: async () => {
    const c = creds();
    if (!c) return { ok: false, body: "faltan credenciales" };
    const res = await fetch(`${GRAPH}/${c.phoneId}/whatsapp_business_profile`, {
      method: "POST",
      headers: { Authorization: `Bearer ${c.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        about: "Cuidadores y paseadores de mascotas en Buenos Aires",
        description:
          "PawPal conecta a dueños de perros y gatos con cuidadores y paseadores de su barrio. Gratis, sin comisión. Bajala en Google Play, App Store o usala en pawpal.lat",
        email: "soporte@pawpal.lat",
        websites: ["https://pawpal.lat"],
        vertical: "OTHER",
      }),
    });
    return { ok: res.ok, body: (await res.text()).slice(0, 500) };
  },
});
