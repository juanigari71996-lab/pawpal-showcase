import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { FIRMA_PNG_BASE64 } from "./outreachFirma";
import { EMAIL_FROM } from "./_helpers/email";
import { OUTREACH_FAQ } from "./outreachFaq";
import { TEXTO_A } from "./aliados";

// Answers to Growth's outreach DMs (PM, 2026-11-05; spec in growth/bot-outreach-spec.md).
// Growth writes first, by hand, from @pawpal.lat to sitters/walkers and to vets/pet shops
// ("aliados"). Those hand-sent messages reach us as echoes (igBot.handleEcho). When the other
// person answers, the generic bot never replies. Instead:
//   - sitter says yes            -> fixed "cómo sumarte" text
//   - aliado says yes            -> fixed "pasennos logo y dirección" text
//   - aliado gives an email      -> the approved v3 aliados email goes out from founder@ (Resend,
//                                   Reply-To + BCC founder@) and a fixed DM confirms it
//   - business auto-reply        -> nothing
//   - anything else / any doubt  -> no reply, "[Outreach IG]" email to founder@ so Growth answers
// Only the first answer after our opener is handled automatically; once the bot or a person
// wrote again, every new message goes to Growth.

const DAY_MS = 24 * 60 * 60 * 1000;
const GRAPH_VERSION = "v26.0";
const MODEL = "claude-haiku-5-5";
const OUTREACH_WINDOW_MS = 60 * DAY_MS;
const NOTIFY_DELAY_MS = 2 * 60 * 1000;
// After this many automatic answers in one chat, everything goes to a person.
const MAX_AUTO_REPLIES = 10;
const FOUNDER = "founder@pawpal.lat";

const OUTREACH_MARKERS =
  /equipo pawpal|somos pawpal|estamos armando pawpal|tarjetas? con (el )?qr|tienda amiga|armarte el perfil es gratis|lugares para aliados|sumarlos como aliados/i;

export const CUIDADOR_SI =
  "¡Buenísimo! Te bajás PawPal (App Store, Google Play o pawpal.lat), entrás como cuidador y cargás tu servicio con zona y precio. Estamos arrancando, así que hay pocos cuidadores por zona y tu perfil se ve más. Cualquier duda me escribís acá.";
export const ALIADO_SI =
  "¡Buenísimo! Para sumarlos al espacio de aliados, ¿nos pasan su logo o afiche (JPG o PDF) y la dirección del local donde les acercamos el kit? Equipo PawPal";
export const aliadoMailDm = (email: string) =>
  `¡Muchas gracias! Ya les escribimos a ${email} con la propuesta. Saludos, Equipo PawPal`;

export type OutreachKind = "cuidador" | "aliado" | "otro";
export type OutreachIntent = "si" | "pasa_mail" | "auto_respuesta" | "faq" | "faq_revisar" | "otro";
export type ChatMsg = { direction: "in" | "out"; text: string; autoReplied: boolean; receivedAt: number };
export type OutreachDecision = { intent: OutreachIntent; email: string; nombre: string; reply: string };

/** The hand-sent message that opened the chat (or the latest outreach-looking one), if this chat is outreach. */
export function findOpener(chat: ChatMsg[], now: number): ChatMsg | null {
  const first = chat[0];
  if (first && first.direction === "out" && !first.autoReplied) return first;
  const marked = chat.filter(
    (m) =>
      m.direction === "out" &&
      !m.autoReplied &&
      m.receivedAt >= now - OUTREACH_WINDOW_MS &&
      OUTREACH_MARKERS.test(m.text)
  );
  return marked.length ? marked[marked.length - 1] : null;
}

const CREADOR_RE = /colaboraci[oó]n|collab|tarifa|canje|creador(a)? de contenido|publicidad paga/i;
// Creators get only this approved thanks, once per chat, and the chat still goes to Growth (2026-11-13).
export const CREADOR_GRACIAS = "¡Muchas gracias! Lo revisamos con el equipo y te escribimos. Equipo PawPal";

export function outreachKind(opener: string): OutreachKind {
  // Paid collabs with creators (Marketing): never automatic, always to Growth/Marketing.
  if (CREADOR_RE.test(opener)) return "otro";
  // Aliados first: their text also mentions "cuidadores y paseadores".
  if (/aliad|lugares para|kit sin costo|volantes|mostrador|tarjetas/i.test(opener)) return "aliado";
  if (/c[oó]mo funciona|armarte el perfil|tu perfil|paseador|cuidador|pase[aá]s|guarder[ií]a|cat ?sitter/i.test(opener)) {
    return "cuidador";
  }
  return "otro";
}

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

const CLASSIFY_PROMPT = `Clasificás la respuesta a un mensaje de outreach que PawPal le mandó por Instagram a un negocio o a un cuidador de mascotas. No escribís respuestas: solo clasificás.

intent:
- "si": acepta o muestra interés claro y no pide nada más ("sí", "dale", "me interesa", "contame", "¿cómo funciona?", "sí, pasen", "genial"). Si además pregunta precios, costos, comisiones, condiciones, fechas, entregas, o cualquier otra cosa, NO es "si": es "otro".
- "pasa_mail": da una dirección de correo para que le mandemos la propuesta o la info, o pide que le escribamos a esa dirección. Poné en email la dirección exacta, copiada tal cual de su mensaje.
- "auto_respuesta": un mensaje automático del negocio (por ejemplo "¡Gracias por escribirnos! En breve te respondemos", horarios de atención, menú de opciones, "estamos fuera de línea").
- "otro": todo lo demás: preguntas, "no gracias", "no nos interesa", dudas, quejas, pedidos de llamada o reunión, pedidos de hablar con alguien, mensajes ambiguos o que no entendés. Ante la duda, "otro".

nombre: el nombre del negocio o de la persona si aparece claro en la charla; si no, vacío.`;

const CLASSIFY_FORMAT = {
  type: "json_schema",
  schema: {
    type: "object",
    properties: {
      intent: { type: "string", enum: ["si", "pasa_mail", "auto_respuesta", "otro"] },
      email: { type: "string" },
      nombre: { type: "string" },
    },
    required: ["intent", "email", "nombre"],
    additionalProperties: false,
  },
};

async function classify(
  apiKey: string,
  kind: OutreachKind,
  opener: string,
  incoming: string[]
): Promise<{ intent: OutreachIntent; email: string; nombre: string }> {
  const content = `Tipo de contacto: ${kind === "aliado" ? "veterinaria o pet shop (aliado)" : "cuidador o paseador"}

Nuestro mensaje:
${opener}

Su respuesta:
${incoming.join("\n\n")}`;
  let lastError = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 1500));
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 2048,
        output_config: { effort: "medium", format: CLASSIFY_FORMAT },
        system: CLASSIFY_PROMPT,
        messages: [{ role: "user", content }],
      }),
    });
    if (!res.ok) {
      lastError = `Anthropic ${res.status}: ${(await res.text()).slice(0, 300)}`;
      if (res.status === 429 || res.status >= 500) continue;
      break;
    }
    const json = await res.json();
    const out: string = json.content?.find((c: any) => c.type === "text")?.text ?? "";
    try {
      const p = JSON.parse(out.slice(out.indexOf("{"), out.lastIndexOf("}") + 1));
      const intent = ["si", "pasa_mail", "auto_respuesta", "otro"].includes(p.intent) ? p.intent : "otro";
      return { intent, email: String(p.email ?? "").trim(), nombre: String(p.nombre ?? "").trim() };
    } catch {
      lastError = `respuesta sin JSON (${json.stop_reason}): ${out.slice(0, 200)}`;
    }
  }
  console.error("[igOutreach] clasificación falló:", lastError);
  return { intent: "otro", email: "", nombre: "" };
}

/**
 * What the bot does with the answer to an outreach DM. Pure apart from the Claude call, so the
 * read-only preview uses it too. Anything not clearly covered by the approved texts is "otro".
 */
export async function decideOutreach(
  apiKey: string | undefined,
  kind: OutreachKind,
  opener: string,
  incoming: string[]
): Promise<OutreachDecision> {
  const none: OutreachDecision = { intent: "otro", email: "", nombre: "", reply: "" };
  if (!apiKey || kind === "otro" || incoming.length === 0) return none;
  const c = await classify(apiKey, kind, opener, incoming);
  if (c.intent === "auto_respuesta") return { ...c, email: "", reply: "" };
  if (c.intent === "si") {
    return { ...c, email: "", reply: kind === "aliado" ? ALIADO_SI : CUIDADOR_SI };
  }
  if (c.intent === "pasa_mail" && kind === "aliado") {
    // The address must literally be in what they wrote: never mail an invented one.
    const written = incoming.join(" ").match(EMAIL_RE) ?? [];
    const email = written.find((e) => e.toLowerCase() === c.email.toLowerCase()) ?? (written.length === 1 ? written[0] : "");
    if (email) return { ...c, email: email.toLowerCase(), reply: aliadoMailDm(email.toLowerCase()) };
  }
  return { ...none, nombre: c.nombre };
}


const CLOSED = /no te escribo más|no les volvemos a escribir/i;

// Growth's own template messages (openers and day-4/5 follow-ups) sent by hand from the PC. They are not a
// person taking over the chat, so they must not silence the bot for 24 h (PM 2026-11-11).
const GROWTH_TEMPLATE =
  /somos pawpal|estamos armando pawpal|vimos que|pudieron verlo|te cuento algo nuevo|ya est[aá] la app en iphone|todav[ií]a no nos llegaron|les escribimos otra vez por si se perdi[oó]/i;
export const isGrowthTemplate = (m: ChatMsg) => m.direction === "out" && !m.autoReplied && GROWTH_TEMPLATE.test(m.text);

// "Lo veo y te aviso": the contact will answer later. Inside Meta's 24 h window the bot follows up once by
// itself, so nobody has to remember it and the PC is not needed (PM 2026-11-11).
const LATER =
  /lo (veo|vemos|reviso|revisamos|consulto|consultamos|charlo|charlamos|hablo|hablamos|pienso|pensamos)|te (aviso|avisamos)|les? (aviso|avisamos|consulto)|lo veo (al|con el) due[nñ]o|ma[nñ]ana|m[aá]s tarde|a la tarde|a la noche|despu[eé]s te|en (estos|unos) d[ií]as|hoy no (estamos|puedo|podemos)/i;
const BUSINESS_AUTO =
  /gracias por (ponerte|comunicarte|contactarte|escribirnos|tu mensaje)|a la brevedad|en breve|horario de atenci|nos tomamos unos d[ií]as|estoy de viaje|voy a estar de viaje|mensaje autom[aá]tico/i;
const FOLLOWUP_DELAY_MS = 20 * 60 * 60 * 1000; // Meta only lets us write inside 24 h of their last message.
export const SEGUIMIENTO_ALIADO =
  "¡Hola de nuevo! ¿Pudieron verlo? Si les interesa, nos pasan su logo y la dirección del local y los sumamos al espacio de aliados, sin costo hasta el 31 de diciembre. Equipo PawPal";
export const SEGUIMIENTO_CUIDADOR =
  "¡Hola de nuevo! ¿Pudiste verlo? Armarte el perfil en PawPal es gratis: te bajás la app (App Store, Google Play o pawpal.lat), entrás como cuidador y cargás tu servicio con zona y precio. Cualquier duda me escribís acá.";
const isAutoFollowUp = (t: string) => t === SEGUIMIENTO_ALIADO || t === SEGUIMIENTO_CUIDADOR;

/** True when this incoming message deserves the automatic follow-up ~20 h later. */
export function wantsFollowUp(kind: OutreachKind, text: string, after: ChatMsg[], intent: OutreachIntent): boolean {
  if (kind === "otro") return false;
  if (intent === "si" || intent === "pasa_mail") return false;
  if (!LATER.test(text) || BUSINESS_AUTO.test(text)) return false;
  if (after.some((m) => m.direction === "out" && (isAutoFollowUp(m.text) || CLOSED.test(m.text)))) return false;
  return true;
}
const THANKS = /^¡?(de nada|a ustedes)\b/i;
const ALIADO_CONFIRMADO = /quedan sumados como aliados/i;

const FAQ_PROMPT = `Respondés mensajes directos de Instagram de PawPal (@pawpal.lat) en charlas que empezó el equipo de PawPal para invitar a cuidadores de mascotas o a veterinarias y pet shops ("aliados"). La persona está respondiendo a ese mensaje nuestro.

Lo único que sabés y podés decir está acá (FAQ aprobado por el equipo):
<faq>
${OUTREACH_FAQ}
</faq>

Decidí una acción:
- "responder": la respuesta completa sale del FAQ. Escribí reply en castellano rioplatense con voseo (con aliados, "ustedes"), corto como un DM (1 a 3 frases), sin emojis, sin listas. Con aliados, cerrá con "Equipo PawPal". No saludes de nuevo si la charla ya empezó.
- "escalar": cualquier cosa que el FAQ no cubra con certeza, o que esté en la lista de lo que siempre escala, o si dudás. reply vacío.
- "responder_y_escalar": el FAQ dice que se contesta y además escala (por ejemplo, problemas con la app). reply con el texto del FAQ.
- "nada": mensajes automáticos del negocio, o algo que no necesita respuesta (un emoji, "ok", o un "gracias" cuando ya les dijimos "de nada" / "a ustedes" en esta charla). reply vacío.
Con aliados: si mandan una imagen o archivo ("[Mandó sin texto: ...]") después de que les pedimos el logo, tomalo como el logo. Si en la charla ya están el logo y la dirección, usá la respuesta de "Mandan logo y dirección".
Usá los textos del FAQ tal cual o casi tal cual (podés poner el nombre o unir dos respuestas si preguntan dos cosas). Si una parte de lo que preguntan está en "siempre escala" o no está en el FAQ, escalá todo el mensaje.
Nunca inventes datos, montos, porcentajes, fechas, plazos de entrega ni cifras de campañas. Nunca prometas que alguien los va a llamar o visitar en un día concreto. No digas que los cuidadores están verificados.`;

const FAQ_FORMAT = {
  type: "json_schema",
  schema: {
    type: "object",
    properties: {
      action: { type: "string", enum: ["responder", "responder_y_escalar", "escalar", "nada"] },
      reply: { type: "string" },
      reason: { type: "string" },
    },
    required: ["action", "reply", "reason"],
    additionalProperties: false,
  },
};

/** Answers a later message of an outreach chat only from the approved FAQ; anything else escalates. */
async function answerWithFaq(
  apiKey: string,
  kind: OutreachKind,
  opener: string,
  after: ChatMsg[]
): Promise<{ action: "responder" | "responder_y_escalar" | "escalar" | "nada"; reply: string }> {
  if (!OUTREACH_FAQ.trim()) return { action: "escalar", reply: "" };
  const turns: { role: "user" | "assistant"; content: string }[] = [
    { role: "user", content: `[Tipo de contacto: ${kind === "aliado" ? "veterinaria o pet shop (aliado)" : "cuidador o paseador"}. Nuestro primer mensaje fue el de abajo; lo que sigue es la charla.]` },
    { role: "assistant", content: opener },
  ];
  for (const m of after) {
    const role = m.direction === "in" ? ("user" as const) : ("assistant" as const);
    const prev = turns[turns.length - 1];
    if (prev.role === role) prev.content += "\n\n" + m.text;
    else turns.push({ role, content: m.text });
  }
  if (turns[turns.length - 1].role !== "user") return { action: "escalar", reply: "" };
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 1500));
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 4096,
        output_config: { effort: "medium", format: FAQ_FORMAT },
        system: FAQ_PROMPT,
        messages: turns,
      }),
    });
    if (!res.ok) {
      if (res.status === 429 || res.status >= 500) continue;
      console.error("[igOutreach] FAQ:", res.status, (await res.text()).slice(0, 300));
      break;
    }
    const json = await res.json();
    const out: string = json.content?.find((c: any) => c.type === "text")?.text ?? "";
    try {
      const p = JSON.parse(out.slice(out.indexOf("{"), out.lastIndexOf("}") + 1));
      const action = ["responder", "responder_y_escalar", "escalar", "nada"].includes(p.action) ? p.action : "escalar";
      const reply = String(p.reply ?? "").trim();
      const answers = action === "responder" || action === "responder_y_escalar";
      if (answers && !reply) return { action: "escalar", reply: "" };
      return { action, reply: answers ? reply : "" };
    } catch {
      // retry once, then escalate
    }
  }
  return { action: "escalar", reply: "" };
}

/**
 * Full decision for an incoming message in an outreach chat. `after` = everything after our
 * opener, the incoming message last. First answer: fixed approved texts (decideOutreach). Later
 * messages, or a first answer those don't cover: FAQ answer, unless a person already took over,
 * the chat hit MAX_AUTO_REPLIES, or the chat isn't a sitter/aliado one (creators always escalate).
 */
export async function decideFull(
  apiKey: string | undefined,
  kind: OutreachKind,
  opener: string,
  after: ChatMsg[],
  now: number
): Promise<OutreachDecision> {
  const none: OutreachDecision = { intent: "otro", email: "", nombre: "", reply: "" };
  if (!apiKey || kind === "otro") return none;
  let lastOut = -1;
  after.forEach((m, i) => { if (m.direction === "out") lastOut = i; });
  const pendingIn = after.slice(lastOut + 1).filter((m) => m.direction === "in").map((m) => m.text);
  if (lastOut < 0) {
    const d = await decideOutreach(apiKey, kind, opener, pendingIn);
    if (d.intent !== "otro") return d;
  }
  // After our "no te escribimos más" closing, the bot never writes again.
  if (after.some((m) => m.direction === "out" && CLOSED.test(m.text))) return none;
  const humanRecently = after.some(
    (m) => m.direction === "out" && !m.autoReplied && !isGrowthTemplate(m) && m.receivedAt >= now - DAY_MS
  );
  const autoCount = after.filter((m) => m.direction === "out" && m.autoReplied).length;
  if (humanRecently || autoCount >= MAX_AUTO_REPLIES) return none;
  const a = await answerWithFaq(apiKey, kind, opener, after);
  if (a.action === "nada") return { ...none, intent: "auto_respuesta" };
  if (a.action === "escalar") return none;
  // "De nada" / "A ustedes" goes once per chat.
  if (THANKS.test(a.reply) && after.some((m) => m.direction === "out" && THANKS.test(m.text))) {
    return { ...none, intent: "auto_respuesta" };
  }
  return { ...none, intent: a.action === "responder_y_escalar" ? "faq_revisar" : "faq", reply: a.reply };
}

// ─── Data ────────────────────────────────────────────────────────────────────

/** Whole chat with one person (latest 50 messages), oldest first. */
export const chat = internalQuery({
  args: { igsid: v.string() },
  handler: async (ctx, args) => {
    const byPerson = () => ctx.db.query("igMessages").withIndex("by_igsid", (q) => q.eq("igsid", args.igsid));
    const first = await byPerson().order("asc").first();
    const recent = (await byPerson().order("desc").take(50)).reverse();
    if (first && recent.length && recent[0]._id !== first._id) recent.unshift(first);
    return recent;
  },
});

export const log = internalMutation({
  args: {
    igsid: v.string(),
    username: v.optional(v.string()),
    kind: v.string(),
    intent: v.string(),
    received: v.string(),
    sent: v.optional(v.string()),
    email: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("outreachLog", { ...args, at: Date.now() });
  },
});

export const emailAlreadySent = internalQuery({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    const rows = await ctx.db
      .query("outreachLog")
      .withIndex("by_email", (q) => q.eq("email", args.email))
      .take(10);
    return rows.some((r) => r.intent === "mail_enviado");
  },
});

/** Read-only: outreach chats seen in the last `days` days (used by the deploy test). */
export const chats = internalQuery({
  args: { days: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const now = Date.now();
    const msgs = await ctx.db
      .query("igMessages")
      .withIndex("by_receivedAt", (q) => q.gte("receivedAt", now - (args.days ?? 14) * DAY_MS))
      .take(5000);
    const out: { igsid: string; kind: OutreachKind; opener: string; sentAt: number; answers: number }[] = [];
    for (const igsid of new Set(msgs.map((m) => m.igsid))) {
      const byPerson = () => ctx.db.query("igMessages").withIndex("by_igsid", (q) => q.eq("igsid", igsid));
      const first = await byPerson().order("asc").first();
      const recent = (await byPerson().order("desc").take(50)).reverse();
      const all = first && recent.length && recent[0]._id !== first._id ? [first, ...recent] : recent;
      const opener = findOpener(all, now);
      if (!opener) continue;
      out.push({
        igsid,
        kind: outreachKind(opener.text),
        opener: opener.text.slice(0, 80),
        sentAt: opener.receivedAt,
        answers: all.filter((m) => m.direction === "in" && m.receivedAt >= opener.receivedAt).length,
      });
    }
    return out;
  },
});

// ─── Instagram profile + email ───────────────────────────────────────────────

async function profileOf(ctx: any, igsid: string): Promise<{ username: string; name: string }> {
  try {
    const token = (await ctx.runQuery(internal.igBot.storedToken, {})) ?? process.env.IG_ACCESS_TOKEN;
    if (!token) return { username: "", name: "" };
    const base = process.env.IG_ACCOUNT_ID
      ? `https://graph.facebook.com/${GRAPH_VERSION}`
      : `https://graph.instagram.com/${GRAPH_VERSION}`;
    const res = await fetch(`${base}/${encodeURIComponent(igsid)}?fields=username,name&access_token=${encodeURIComponent(token)}`);
    if (!res.ok) return { username: "", name: "" };
    const p: any = await res.json();
    return { username: String(p.username ?? ""), name: String(p.name ?? "") };
  } catch {
    return { username: "", name: "" };
  }
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const br = (s: string) => esc(s).replace(/\n/g, "<br>");

async function resend(body: Record<string, unknown>): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error("falta RESEND_API_KEY");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 300)}`);
}

/** Internal notice to founder@ (Growth reads it). Subject always starts with "[Outreach IG]". */
async function notice(subject: string, html: string): Promise<void> {
  const to = process.env.GROWTH_ESCALATION_EMAIL || process.env.SUPPORT_ESCALATION_EMAIL || FOUNDER;
  await resend({ from: EMAIL_FROM, to: [to], subject: `[Outreach IG] ${subject}`, html });
}

function whoLabel(igsid: string, p: { username: string; name: string }) {
  return p.username ? `@${p.username}` : p.name || igsid;
}
function profileLinks(p: { username: string }) {
  return p.username
    ? `<p><a href="https://instagram.com/${encodeURIComponent(p.username)}">instagram.com/${esc(p.username)}</a> · <a href="https://ig.me/m/${encodeURIComponent(p.username)}">abrir el chat</a></p>`
    : "";
}

/**
 * No automatic answer: emails the unanswered part of the chat to Growth. If more messages
 * arrive meanwhile, only the job for the last one sends, with all of them.
 */
export const notifyEscalation = internalAction({
  args: { igsid: v.string(), at: v.number(), kind: v.string() },
  handler: async (ctx, args) => {
    const msgs: ChatMsg[] = await ctx.runQuery(internal.igOutreach.chat, { igsid: args.igsid });
    const lastIn = [...msgs].reverse().find((m) => m.direction === "in");
    if (lastIn && lastIn.receivedAt > args.at) return;
    let lastOut = -1;
    msgs.forEach((m, i) => { if (m.direction === "out" && m.text !== CREADOR_GRACIAS) lastOut = i; });
    const pending = msgs.slice(lastOut + 1).filter((m) => m.direction === "in");
    const ours = lastOut >= 0 ? msgs[lastOut] : null;
    const p = await profileOf(ctx, args.igsid);
    const who = whoLabel(args.igsid, p);
    console.log(`[igOutreach] ${who}: no contesta el bot, va a Growth`);
    await notice(
      `Respondió ${who}`,
      `<p><b>${esc(who)}</b>${p.name && p.username ? ` (${esc(p.name)})` : ""} respondió a un DM de outreach (${esc(args.kind)}). El bot NO contestó: lo tiene que contestar Growth a mano desde @pawpal.lat.</p>
${profileLinks(p)}
${ours ? `<p><b>Nuestro último mensaje${ours.autoReplied ? " (bot)" : ""}:</b><br>${br(ours.text)}</p>` : ""}
<p><b>Su respuesta:</b><br>${pending.map((m) => br(m.text)).join("<br><br>")}</p>
<p>Anotalo en growth/outreach-registro.md.</p>`
    );
  },
});

/** The bot answered with an approved text: tells Growth so the log and counters stay right. */
export const notifyAutoAnswer = internalAction({
  args: { igsid: v.string(), kind: v.string(), intent: v.string(), received: v.string(), sent: v.string(), email: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const p = await profileOf(ctx, args.igsid);
    const who = whoLabel(args.igsid, p);
    const subject =
      args.intent === "pasa_mail"
        ? `Mail de aliados enviado a ${args.email} (${who})`
        : args.intent === "faq_revisar"
          ? `Revisar: el bot contestó a ${who}`
          : args.intent === "faq" && ALIADO_CONFIRMADO.test(args.sent)
            ? `Aliado confirmado (logo y dirección): ${who}`
          : args.intent === "faq"
          ? `Bot contestó a ${who}`
          : args.kind === "aliado"
            ? `Aliado confirmado: ${who}`
            : `Cuidador interesado: ${who}`;
    await notice(
      subject,
      `<p><b>${esc(who)}</b>${p.name && p.username ? ` (${esc(p.name)})` : ""} respondió al outreach (${esc(args.kind)}) y el bot contestó solo con el texto aprobado.</p>
${profileLinks(p)}
<p><b>Su mensaje:</b><br>${br(args.received)}</p>
<p><b>El bot respondió:</b><br>${br(args.sent)}</p>
${args.intent === "pasa_mail" ? `<p>Salió el mail v3 de aliados a ${esc(args.email ?? "")} desde founder@ (con copia oculta a founder@).</p>` : ""}
${args.intent === "faq" && ALIADO_CONFIRMADO.test(args.sent) ? "<p>Mandaron logo y dirección: ya quedaron publicados solos en la app y en pawpal.lat/aliados (te llega otro mail con los datos para revisar). Sumalos en growth/aliados-programa.md.</p>" : ""}
${args.intent === "faq_revisar" ? "<p>El FAQ pide que además lo revise una persona (por ejemplo, un problema con la app).</p>" : ""}
${args.intent === "faq" || args.intent === "faq_revisar" ? "<p>Contestó con el FAQ aprobado. Si algo no va, contestá a mano desde @pawpal.lat (el bot se calla 24 h después de un mensaje tuyo).</p>" : ""}
${args.kind === "aliado" && args.intent === "si" ? "<p>Siguiente paso: que manden logo y dirección (las respuestas que sigan te llegan como \"Respondió\").</p>" : ""}
<p>Actualizá growth/outreach-registro.md.</p>`
    );
  },
});

/** Sends the approved v3 aliados email (growth/mensajes-outreach.md, section 5) once per address. */
export const sendAliadoEmail = internalAction({
  args: { igsid: v.string(), email: v.string(), nombre: v.string(), received: v.string() },
  handler: async (ctx, args) => {
    if (await ctx.runQuery(internal.igOutreach.emailAlreadySent, { email: args.email })) {
      console.log(`[igOutreach] ${args.email} ya recibió el mail de aliados, no lo reenvío`);
      return;
    }
    const p = await profileOf(ctx, args.igsid);
    const nombre = args.nombre || p.name || (p.username ? `@${p.username}` : "su local");
    const n = esc(nombre);
    const html = `<p>Hola, equipo de ${n}:</p>
<p>Nos pasaron este correo desde el Instagram de ${n}.</p>
<p>Les escribimos de PawPal (<a href="https://pawpal.lat">pawpal.lat</a>), una app que conecta a dueños de perros y gatos con cuidadores y paseadores de mascotas.</p>
<p>Estamos lanzando y vamos a invertir en marketing online y presencial. Queremos sumar 25 veterinarias y tiendas de mascotas como aliados, para que también reciban parte de ese movimiento. Es sin costo y va hasta el 31 de diciembre:</p>
<ul>
<li><b>Nosotros</b> publicamos a ${n} en el espacio de aliados de nuestra web y en nuestras redes, con su logo, dirección y contacto.</li>
<li><b>Ustedes</b> pegan en el local un afiche A3 de PawPal y tienen 50 tarjetas y 50 volantes a disposición de sus clientes, para cuando les pregunten con quién dejar a su mascota. Con las fiestas y enero, es una pregunta que les va a llegar seguido.</li>
</ul>
<p>El kit se lo acercamos al local. No les pedimos plata ni exclusividad.</p>
<p>Si les interesa, respondan este mail con su logo o afiche (JPG o PDF) y los sumamos.</p>
<p>Saludos,</p>
<p><img src="cid:firma-pawpal" alt="Equipo PawPal" width="600" style="display:block;max-width:100%;height:auto"></p>`;
    try {
      await resend({
        from: `PawPal <${FOUNDER}>`,
        to: [args.email],
        bcc: [FOUNDER],
        reply_to: FOUNDER,
        subject: `${nombre}: espacio sin costo en PawPal hasta fin de año`,
        html,
        attachments: [{ filename: "firma-pawpal.png", content: FIRMA_PNG_BASE64, content_id: "firma-pawpal" }],
      });
    } catch (err) {
      console.error("[igOutreach] no salió el mail de aliados:", (err as Error).message);
      await notice(
        `NO salió el mail a ${args.email}`,
        `<p>${esc(whoLabel(args.igsid, p))} pidió la propuesta a ${esc(args.email)} y el envío automático falló (${esc((err as Error).message)}). Mandalo a mano desde founder@ (mail v3 de aliados).</p>`
      );
      return;
    }
    await ctx.runMutation(internal.igOutreach.log, {
      igsid: args.igsid,
      username: p.username || undefined,
      kind: "aliado",
      intent: "mail_enviado",
      received: args.received,
      email: args.email,
    });
  },
});

/**
 * Called by igBot.reply for every incoming DM in an outreach chat (before it is stored).
 * Returns the DM to send ("" = stay quiet) and schedules the emails.
 */
export const handle = internalAction({
  args: {
    igsid: v.string(),
    username: v.optional(v.string()),
    text: v.string(),
    adjuntos: v.optional(v.array(v.object({ tipo: v.string(), url: v.string() }))),
    at: v.number(),
    opener: v.string(),
    // everything after our opener, oldest first (without the incoming message)
    after: v.array(
      v.object({
        direction: v.union(v.literal("in"), v.literal("out")),
        text: v.string(),
        autoReplied: v.boolean(),
        receivedAt: v.number(),
      })
    ),
  },
  handler: async (ctx, args): Promise<{ reply: string }> => {
    const kind = outreachKind(args.opener);
    const after: ChatMsg[] = [...args.after, { direction: "in", text: args.text, autoReplied: false, receivedAt: args.at }];
    let lastOut = -1;
    after.forEach((m, i) => { if (m.direction === "out") lastOut = i; });
    const received = after.slice(lastOut + 1).filter((m) => m.direction === "in").map((m) => m.text);

    // Aliados (convex/aliados.ts): las imágenes que mandan se guardan (logo, banner). Si ya es aliado, este
    // mensaje puede ser el banner o el "sí" al consentimiento, y de ahí sale solo el aviso con el link.
    let esAliado = false;
    if (kind === "aliado") {
      const adjuntos = args.adjuntos ?? [];
      const imagenes = adjuntos.some((a) => a.tipo === "image")
        ? await ctx.runAction(internal.aliados.guardarImagenes, { igsid: args.igsid, adjuntos, recibidoEn: args.at })
        : 0;
      const soloHistoria = adjuntos.some((a) => a.tipo === "story_mention") && /^\[Mandó sin texto/.test(args.text.trim());
      const r = await ctx.runAction(internal.aliados.despuesDelAlta, { igsid: args.igsid, text: args.text, imagenes, soloHistoria });
      esAliado = r.esAliado;
      if (r.manejado) {
        await ctx.runMutation(internal.igOutreach.log, { igsid: args.igsid, username: args.username, kind, intent: "aliado_auto", received: args.text });
        return { reply: "" };
      }
    }

    let d = await decideFull(process.env.ANTHROPIC_API_KEY, kind, args.opener, after, args.at);
    if (kind === "aliado" && ALIADO_CONFIRMADO.test(d.reply)) {
      if (esAliado) {
        // Ya les mandamos la bienvenida: no se repite. Lo contesta Growth.
        d = { intent: "otro", email: "", nombre: "", reply: "" };
      } else {
        // Bienvenida aprobada tal cual (con el pedido de banner) y alta automática del aliado.
        d = { ...d, reply: TEXTO_A };
        await ctx.scheduler.runAfter(0, internal.aliados.altaDesdeBot, { igsid: args.igsid });
      }
    }
    await ctx.runMutation(internal.igOutreach.log, {
      igsid: args.igsid,
      username: args.username,
      kind,
      intent: d.intent,
      received: args.text,
      sent: d.reply || undefined,
      email: d.email || undefined,
    });
    if (wantsFollowUp(kind, args.text, after, d.intent)) {
      await ctx.scheduler.runAfter(FOLLOWUP_DELAY_MS, internal.igOutreach.sendFollowUp, { igsid: args.igsid, at: args.at, kind });
    }
    if (d.intent === "auto_respuesta") return { reply: "" };
    if (!d.reply) {
      await ctx.scheduler.runAfter(NOTIFY_DELAY_MS, internal.igOutreach.notifyEscalation, {
        igsid: args.igsid,
        at: args.at,
        kind,
      });
      // A creator answered: the approved thanks goes once (inside Meta's 24 h window, no browser needed),
      // unless someone from the team already wrote in this chat in the last 24 h. Growth still gets the mail.
      const humanRecently = after.some(
        (m) => m.direction === "out" && !m.autoReplied && !isGrowthTemplate(m) && m.receivedAt >= args.at - DAY_MS
      );
      const thanked = after.some((m) => m.direction === "out" && m.text === CREADOR_GRACIAS);
      if (kind === "otro" && CREADOR_RE.test(args.opener) && !humanRecently && !thanked) {
        return { reply: CREADOR_GRACIAS };
      }
      return { reply: "" };
    }
    if (d.intent === "pasa_mail") {
      await ctx.scheduler.runAfter(0, internal.igOutreach.sendAliadoEmail, {
        igsid: args.igsid,
        email: d.email,
        nombre: d.nombre,
        received: received.join("\n"),
      });
    }
    await ctx.scheduler.runAfter(0, internal.igOutreach.notifyAutoAnswer, {
      igsid: args.igsid,
      kind,
      intent: d.intent,
      received: received.join("\n"),
      sent: d.reply,
      email: d.email || undefined,
    });
    return { reply: d.reply };
  },
});

/**
 * ~20 h after a "lo veo y te aviso", if nobody wrote since (them, the bot or Growth), sends the approved
 * follow-up once via the Instagram API. Still inside Meta's 24 h window, so no PC and no browser.
 */
export const sendFollowUp = internalAction({
  args: { igsid: v.string(), at: v.number(), kind: v.string() },
  handler: async (ctx, args) => {
    const chat: ChatMsg[] = await ctx.runQuery(internal.igOutreach.chat, { igsid: args.igsid });
    // Only the bot's own immediate answer to that message may come after it; anything else = someone wrote.
    const since = chat.filter((m) => m.receivedAt > args.at + 1000);
    if (since.some((m) => m.direction === "in" || !m.autoReplied || m.receivedAt > args.at + 5 * 60 * 1000)) return;
    if (Date.now() - args.at > 23.5 * 60 * 60 * 1000) return; // Meta's 24 h window closed
    if (chat.some((m) => m.direction === "out" && (isAutoFollowUp(m.text) || CLOSED.test(m.text)))) return;
    const text = args.kind === "aliado" ? SEGUIMIENTO_ALIADO : SEGUIMIENTO_CUIDADOR;
    const token = (await ctx.runQuery(internal.igBot.storedToken, {})) ?? process.env.IG_ACCESS_TOKEN;
    const id = process.env.IG_ACCOUNT_ID;
    if (!token || !id) return;
    // Logged first so the echo of this send is recognised as the bot's (igBot.handleEcho).
    await ctx.runMutation(internal.igBot.logMessage, { igsid: args.igsid, text, direction: "out", autoReplied: true });
    const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${id}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ recipient: { id: args.igsid }, message: { text } }),
    });
    if (!res.ok) console.error("[igOutreach] follow-up failed:", res.status, (await res.text()).slice(0, 300));
    await ctx.runMutation(internal.igOutreach.log, { igsid: args.igsid, kind: args.kind, intent: "seguimiento_auto", received: "", sent: text });
  },
});

/**
 * Growth answers a DM by API, without the browser (PM 2026-11-13: "no quiero loguearme a IG").
 * Only inside Meta's 24 h window after the person's last message. Run from the PC with
 * Pawpal\RESPONDER-IG.vbs (reads ig-responder\cola.json). The echo of this send is stored as a
 * person's message, so the bot stays quiet in that chat for 24 h, as when Growth wrote by hand.
 */
export const responder = internalAction({
  args: { igsid: v.string(), text: v.string() },
  handler: async (ctx, args): Promise<{ ok: boolean; detail: string }> => {
    const text = args.text.trim();
    if (!text) return { ok: false, detail: "texto vacío" };
    if (text.length > 1000) return { ok: false, detail: "texto de más de 1000 caracteres" };
    const chat: ChatMsg[] = await ctx.runQuery(internal.igOutreach.chat, { igsid: args.igsid });
    const lastIn = [...chat].reverse().find((m) => m.direction === "in");
    if (!lastIn) return { ok: false, detail: "esa persona nunca nos escribió: Meta no deja mandarle por API" };
    const hours = (Date.now() - lastIn.receivedAt) / 3600000;
    if (hours > 23.9) return { ok: false, detail: `su último mensaje es de hace ${hours.toFixed(1)} h: pasó la ventana de 24 h` };
    if (chat.some((m) => m.direction === "out" && m.text === text && m.receivedAt > lastIn.receivedAt)) {
      return { ok: false, detail: "ese texto ya salió después de su último mensaje" };
    }
    const token = (await ctx.runQuery(internal.igBot.storedToken, {})) ?? process.env.IG_ACCESS_TOKEN;
    const id = process.env.IG_ACCOUNT_ID;
    if (!token || !id) return { ok: false, detail: "falta el token de IG" };
    const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${id}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ recipient: { id: args.igsid }, message: { text } }),
    });
    const body = (await res.text()).slice(0, 300);
    await ctx.runMutation(internal.igOutreach.log, {
      igsid: args.igsid,
      kind: "growth",
      intent: res.ok ? "growth_api" : "growth_api_error",
      received: "",
      sent: text,
    });
    return res.ok ? { ok: true, detail: "enviado" } : { ok: false, detail: `Meta ${res.status}: ${body}` };
  },
});
