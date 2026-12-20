import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { callResend, callResendConCupo } from "./_helpers/email";
import { PAWPAL_KNOWLEDGE } from "./supportBot";
import { decideFull, findOpener, outreachKind, type ChatMsg } from "./igOutreach";

// Auto-replies to Instagram DMs through PawPal's own Meta app. Meta posts each DM
// to /ig/webhook (convex/http.ts), which schedules handleWebhookMessage; the reply
// goes out through the Graph API. Every DM in and out is stored in igMessages for
// the weekly feedback digest.
// Env: IG_ACCESS_TOKEN, IG_APP_SECRET (webhook signature: the Meta app's secret),
// ANTHROPIC_API_KEY. With IG_ACCOUNT_ID set, the app uses "Unified login"
// (graph.facebook.com + a system user token that doesn't expire); without it, the
// older Instagram login (graph.instagram.com/me + 60-day tokens renewed in igAuth).

const MODEL = "claude-haiku-5-5";
// Sent when Claude fails or comes back empty, so no DM goes unanswered.
const FALLBACK_FIRST =
  "¡Hola! Gracias por escribirle a PawPal. Soy el asistente automático: contame qué necesitás y te ayudo, y si hace falta te escribe alguien del equipo.";
// Mid-conversation a fresh greeting reads as if the bot forgot the chat.
const FALLBACK_MIDCHAT =
  "Perdón, se me trabó la respuesta. Ya le pasé tu mensaje a alguien del equipo para que te escriba por acá. Si querés, mientras tanto contame un poco más y sigo ayudándote.";
// PM 28/11: al escalar el bot decía "se lo paso a Juan del equipo" / "la charla ya está con Juan". Nunca nombramos a
// nadie del equipo en público, y la promesa se repetía cada vez que la persona volvía a escribir. Ahora la escalada
// dice siempre esta frase, sin nombres, y una sola vez por charla (hasta que alguien del equipo conteste).
export const FRASE_ESCALADA = "Le pasé tu consulta al equipo de PawPal y te respondemos por acá.";
const YA_ESCALADA = "El equipo de PawPal ya tiene tu consulta. Si querés sumar algo, escribilo acá.";
const FALLBACK_YA_ESCALADA = "Perdón, se me trabó la respuesta. El equipo de PawPal ya tiene tu consulta. Si querés sumar algo, escribilo acá.";
const MARCA_YA_ESCALADA = "[Esta charla ya se pasó al equipo]";
/** Hasta cuántos días atrás se mira si el bot ya pasó la charla al equipo. */
const ESCALADA_DIAS = 14;

/** ¿Este mensaje del bot pasó la charla al equipo? La frase de hoy y las de antes del 28/11 ("Juan", "alguien del equipo"). */
export function textoEscalo(t: string): boolean {
  return t.includes(FRASE_ESCALADA) || /\bJuan\b/.test(t) || /(pasé|paso) (tu|la) (consulta|charla|mensaje)/i.test(t);
}

/**
 * Última red antes de mandar: con la charla escalada (ahora o antes), nunca sale un nombre del equipo, y si ya se había
 * escalado no se repite la frase. Afuera de una escalada la respuesta no se toca.
 */
export function limpiarRespuesta(reply: string, escalate: boolean, escaladaAntes: boolean): string {
  let r = reply.trim();
  if (!r || !(escalate || escaladaAntes)) return r;
  if (/\bJuan\b/.test(r)) return escaladaAntes ? YA_ESCALADA : `Gracias por escribirnos. ${FRASE_ESCALADA}`;
  if (escaladaAntes && r.includes(FRASE_ESCALADA)) {
    const resto = r.replace(FRASE_ESCALADA, " ").replace(/\s+/g, " ").trim();
    r = resto.length >= 40 ? resto : YA_ESCALADA;
  }
  return r;
}
const DAY_MS = 24 * 60 * 60 * 1000;
const GRAPH_VERSION = "v26.0";

/** Base URL for our Instagram account on whichever Graph API the token belongs to. */
function accountUrl(): string {
  const id = process.env.IG_ACCOUNT_ID;
  return id
    ? `https://graph.facebook.com/${GRAPH_VERSION}/${id}`
    : `https://graph.instagram.com/${GRAPH_VERSION}/me`;
}

const SYSTEM_PROMPT = `Sos el asistente automático que responde los mensajes directos de Instagram de PawPal (@pawpal.lat).

Lo que sabés de PawPal:
${PAWPAL_KNOWLEDGE}

Cómo escribís:
- Castellano rioplatense con voseo ("vos tenés", "mirá", "contame"), casual y directo, como alguien de Buenos Aires. Nunca "tú" ni español neutro.
- Corto, como un DM: 1 a 3 frases. Sin emojis, sin listas, sin saludos largos.
- Solo en el primer mensaje de la charla (viene marcado "[Primer mensaje de esta charla]") aclarás en pocas palabras que sos el asistente automático de PawPal. Después nunca volvés a saludar ni a presentarte.
- Leé toda la charla antes de contestar. Si la persona responde corto ("sí", "dale", "ok", "no", "gracias", un emoji), está contestando lo último que le dijiste: seguí desde ahí.
- Respondé solo con lo que está arriba. No inventes funciones, precios, plazos ni cantidad de cuidadores o clientes. Nunca digas que todos los cuidadores están verificados ni que PawPal los controla a todos: el chip Verificado es opcional.
- Lo único que podés hacer es contestar por acá y pasarle la charla a alguien del equipo. No podés avisar más adelante, mandar recordatorios, anotar a nadie en una lista, reservar por la persona ni ver perfiles, disponibilidad o reservas. Nunca ofrezcas nada de eso (nada de "¿querés que te avise...?") ni prometas escribir después.
- Si piden algo que PawPal todavía no tiene (por ejemplo, que les avisen cuando haya cuidadores en su zona), decí con honestidad que todavía no existe y qué pueden hacer hoy. Si quieren que alguien del equipo les escriba más adelante, escalá.
- Si alguien ofrece paseos o cuidado de mascotas, invitalo a armar su perfil gratis en la app y pasale el link https://pawpal.lat/app. Si pregunta cómo bajar la app o crear una cuenta: está como PawPal en Google Play (Android) y en el App Store (iPhone), y también se usa desde la web; pasale siempre https://pawpal.lat/app, que abre la tienda de su teléfono. Nunca le digas que la busque en la tienda ni que el link está en la bio.
- Terminá con una sola pregunta corta solo si ayuda a seguir la charla. Si ya diste el paso a seguir, cerrá sin pregunta.

Escalá a una persona (escalate: true) si: proponen una colaboración o canje, es prensa o una marca, hay una queja o un problema con una reserva o un usuario, es un tema de seguridad o maltrato, piden borrar sus datos, o no sabés la respuesta con certeza. En ese caso, en "reply" agradecé y terminá con esta frase, tal cual: "${FRASE_ESCALADA}" Nunca nombres a nadie del equipo.
Si el mensaje de la persona viene marcado "${MARCA_YA_ESCALADA}", esa charla ya la tiene el equipo: no vuelvas a decir que la pasás ni prometas que alguien escribe. Seguí ayudando con lo que puedas y, si preguntan por la respuesta, decí que el equipo ya tiene su consulta. Igual marcá escalate: true si trae algo nuevo para el equipo.
Respondé SIEMPRE, nunca devuelvas reply vacío. Si el mensaje no tiene que ver con PawPal (un saludo suelto, un emoji, un chiste, spam u otro tema), contestá corto y amable: agradecé, contá en una frase qué es PawPal y ofrecé ayuda. Si el mensaje dice "[Mandó sin texto: ...]", la persona mandó una foto, audio, sticker, publicación o mención que no podés ver: agradecé y preguntá en qué la podés ayudar (si es un audio, pedile que te lo escriba).

Tu respuesta tiene tres campos: reply (el mensaje que se manda), escalate (true si hay que pasarlo a una persona) y reason (motivo breve si escalás; vacío si no).`;

// Structured output: the API returns the text block as JSON with exactly these fields.
const REPLY_FORMAT = {
  type: "json_schema",
  schema: {
    type: "object",
    properties: {
      reply: { type: "string" },
      escalate: { type: "boolean" },
      reason: { type: "string" },
    },
    required: ["reply", "escalate", "reason"],
    additionalProperties: false,
  },
};

type BotAnswer = { reply: string; escalate: boolean; reason: string };

/** Reads the model's answer; if it isn't JSON after all, plain text is still a usable reply. */
function parseAnswer(out: string): BotAnswer {
  const body = out.trim();
  try {
    const start = body.indexOf("{");
    const parsed = JSON.parse(start >= 0 ? body.slice(start, body.lastIndexOf("}") + 1) : body);
    return {
      reply: String(parsed.reply ?? "").trim(),
      escalate: parsed.escalate === true,
      reason: String(parsed.reason ?? ""),
    };
  } catch {
    if (body && !body.includes("{")) return { reply: body, escalate: false, reason: "" };
    throw new Error(`Respuesta sin JSON: ${body.slice(0, 200)}`);
  }
}

/**
 * Asks Claude for the reply. Haiku 5.5 thinks by default and thinking counts toward
 * max_tokens, so the cap leaves room for it (a 400 cap ran out before any text on
 * 2026-11-02). One retry on overload, rate limit or a cut-off answer.
 */
async function askClaude(apiKey: string, turns: { role: "user" | "assistant"; content: string }[]): Promise<BotAnswer> {
  let lastError = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 1500));
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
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
    if (json.stop_reason !== "end_turn" || !out.trim()) {
      lastError = `stop_reason ${json.stop_reason}, ${json.usage?.output_tokens ?? "?"} tokens, ${out.length} caracteres de texto`;
      continue;
    }
    return parseAnswer(out);
  }
  throw new Error(lastError);
}

// ─── Data access ─────────────────────────────────────────────────────────────

export const logMessage = internalMutation({
  args: {
    igsid: v.string(),
    username: v.optional(v.string()),
    text: v.string(),
    direction: v.union(v.literal("in"), v.literal("out")),
    autoReplied: v.boolean(),
  },
  handler: async (ctx, args): Promise<number> => {
    const receivedAt = Date.now();
    await ctx.db.insert("igMessages", { ...args, receivedAt });
    return receivedAt;
  },
});

/** El @usuario ya guardado para esta persona (cualquier mensaje suyo que lo tenga). */
export const usernameGuardado = internalQuery({
  args: { igsid: v.string() },
  handler: async (ctx, args): Promise<string | null> => {
    const msgs = await ctx.db
      .query("igMessages")
      .withIndex("by_igsid", (q) => q.eq("igsid", args.igsid))
      .order("desc")
      .take(50);
    return msgs.find((m) => m.username)?.username ?? null;
  },
});

const USERNAME_OK = /^[A-Za-z0-9._]{1,30}$/;

/**
 * Fila O (23/11): el webhook de Meta trae solo el número de la persona (IGSID), así que el mail semanal y los avisos al
 * equipo mostraban "@1784..." en vez del @usuario. Se pide una vez a la Graph API y queda en sus mensajes.
 * Sin token o si la API falla, sigue con el número (nunca frena la respuesta).
 */
async function buscarUsername(ctx: any, igsid: string): Promise<string | undefined> {
  try {
    const guardado: string | null = await ctx.runQuery(internal.igBot.usernameGuardado, { igsid });
    if (guardado) return guardado;
    const token = (await ctx.runQuery(internal.igBot.storedToken, {})) ?? process.env.IG_ACCESS_TOKEN;
    if (!token) return undefined;
    const host = process.env.IG_ACCOUNT_ID ? "graph.facebook.com" : "graph.instagram.com";
    const res = await fetch(`https://${host}/${GRAPH_VERSION}/${encodeURIComponent(igsid)}?fields=username`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return undefined;
    const json: any = await res.json();
    const u = typeof json?.username === "string" ? json.username.replace(/^@/, "") : "";
    return USERNAME_OK.test(u) ? u : undefined;
  } catch {
    return undefined;
  }
}

export const recentHistory = internalQuery({
  args: { igsid: v.string() },
  handler: async (ctx, args) => {
    const since = Date.now() - DAY_MS;
    const recent = await ctx.db
      .query("igMessages")
      .withIndex("by_igsid", (q) => q.eq("igsid", args.igsid))
      .order("desc")
      .take(20);
    return recent.filter((m) => m.receivedAt >= since).reverse();
  },
});

// ─── Bot ─────────────────────────────────────────────────────────────────────

type Turn = { role: "user" | "assistant"; content: string };

/**
 * Si el bot ya pasó esta charla al equipo y nadie del equipo contestó después (mirando hasta ESCALADA_DIAS atrás).
 * Una respuesta escrita por una persona del equipo cierra la escalada anterior.
 */
export const yaEscalada = internalQuery({
  args: { igsid: v.string() },
  handler: async (ctx, args): Promise<boolean> => {
    const desde = Date.now() - ESCALADA_DIAS * DAY_MS;
    const msgs = await ctx.db
      .query("igMessages")
      .withIndex("by_igsid", (q) => q.eq("igsid", args.igsid))
      .order("desc")
      .take(50);
    for (const m of msgs) {
      if (m.receivedAt < desde) break;
      if (m.direction !== "out") continue;
      if (!m.autoReplied) return false;
      if (textoEscalo(m.text)) return true;
    }
    return false;
  },
});

/** The API needs alternating roles starting with "user": consecutive messages are merged. */
function buildTurns(history: { direction: "in" | "out"; text: string }[], text: string, escaladaAntes = false): Turn[] {
  const turns: Turn[] = [];
  for (const m of [...history, { direction: "in" as const, text }]) {
    const role = m.direction === "in" ? ("user" as const) : ("assistant" as const);
    const prev = turns[turns.length - 1];
    if (prev && prev.role === role) prev.content += "\n\n" + m.text;
    else turns.push({ role, content: m.text });
  }
  if (turns[0]?.role !== "user") turns.shift();
  if (turns.length > 0 && history.length === 0) {
    turns[0].content = "[Primer mensaje de esta charla]\n\n" + turns[0].content;
  }
  if (escaladaAntes && turns.length > 0) {
    const ultimo = turns[turns.length - 1];
    ultimo.content = MARCA_YA_ESCALADA + "\n\n" + ultimo.content;
  }
  return turns;
}

/**
 * Read-only check of the bot on a made-up conversation (last message from the user):
 * nothing is stored, sent to Instagram or emailed. Used by probar-bot-contexto.cjs.
 */
export const preview = internalAction({
  args: {
    messages: v.array(
      v.object({
        direction: v.union(v.literal("in"), v.literal("out")),
        text: v.string(),
        // true = sent by hand from @pawpal.lat (an echo), not by the bot
        manual: v.optional(v.boolean()),
      })
    ),
  },
  handler: async (
    _ctx,
    args
  ): Promise<BotAnswer & { error?: string; skipped?: string; outreach?: { kind: string; intent: string; email: string } }> => {
    // Outreach chats (Growth wrote first): only the approved texts, nothing is sent or emailed here.
    const now = Date.now();
    const stored: ChatMsg[] = args.messages.map((m) => ({
      direction: m.direction,
      text: m.text,
      autoReplied: m.direction === "out" && !m.manual,
      receivedAt: now,
    }));
    const opener = findOpener(stored.slice(0, -1), now);
    if (opener) {
      const after = stored.slice(stored.indexOf(opener) + 1);
      const kind = outreachKind(opener.text);
      const d = await decideFull(process.env.ANTHROPIC_API_KEY, kind, opener.text, after, now);
      return {
        reply: d.reply,
        escalate: false,
        reason: "",
        skipped: d.reply ? undefined : "outreach",
        outreach: { kind, intent: d.intent, email: d.email },
      };
    }
    const apiKey = process.env.ANTHROPIC_API_KEY;
    const last = args.messages[args.messages.length - 1];
    if (!apiKey) return { reply: "", escalate: false, reason: "", error: "falta ANTHROPIC_API_KEY" };
    if (!last || last.direction !== "in") {
      return { reply: "", escalate: false, reason: "", error: "el último mensaje tiene que ser de la persona" };
    }
    try {
      const previos = args.messages.slice(0, -1);
      // Misma regla que reply: una respuesta de una persona del equipo cierra la escalada anterior
      let escaladaAntes = false;
      for (const m of [...previos].reverse()) {
        if (m.direction !== "out") continue;
        if (m.manual) break;
        if (textoEscalo(m.text)) { escaladaAntes = true; break; }
      }
      const r = await askClaude(apiKey, buildTurns(previos, last.text, escaladaAntes));
      return { ...r, reply: limpiarRespuesta(r.reply, r.escalate, escaladaAntes) };
    } catch (err) {
      return { reply: "", escalate: true, reason: "", error: (err as Error).message };
    }
  },
});

export const reply = internalAction({
  args: { igsid: v.string(), username: v.optional(v.string()), text: v.string(), adjuntos: v.optional(v.array(v.object({ tipo: v.string(), url: v.string() }))) },
  handler: async (ctx, args): Promise<{ reply: string }> => {
    // Read before this message is stored, so the chat's opener is still what it was.
    const chat: ChatMsg[] = await ctx.runQuery(internal.igOutreach.chat, { igsid: args.igsid });
    const opener = findOpener(chat, Date.now());
    const history = await ctx.runQuery(internal.igBot.recentHistory, { igsid: args.igsid });
    const receivedAt = await ctx.runMutation(internal.igBot.logMessage, {
      igsid: args.igsid,
      username: args.username,
      text: args.text,
      direction: "in",
      autoReplied: false,
    });

    // Concurso navideño (convex/concursoIg.ts): historia que nos menciona o el mail que pedimos para sumar sus puntos.
    // En un chat que abrió Growth o que hoy contestó alguien del equipo se anota y suma igual, pero sin mandar nada.
    const esMencion = (args.adjuntos ?? []).some((a) => a.tipo === "story_mention");
    const humanoHoy = history.some((m: any) => m.direction === "out" && !m.autoReplied);
    const concurso: { reply: string | null } = await ctx.runMutation(internal.concursoIg.procesar, {
      igsid: args.igsid, username: args.username, text: args.text, esMencion, en: receivedAt, callar: !!opener || humanoHoy,
    });
    if (concurso.reply !== null && (!opener || !esMencion)) {
      if (concurso.reply) {
        await ctx.runMutation(internal.igBot.logMessage, {
          igsid: args.igsid, username: args.username, text: concurso.reply, direction: "out", autoReplied: true,
        });
      }
      return { reply: concurso.reply };
    }

    // Growth started this chat: never the generic answer (see igOutreach.ts).
    if (opener) {
      const after = chat.slice(chat.indexOf(opener) + 1);
      const { reply: outreachReply } = await ctx.runAction(internal.igOutreach.handle, {
        igsid: args.igsid,
        username: args.username,
        text: args.text,
        adjuntos: args.adjuntos,
        at: receivedAt,
        opener: opener.text,
        after: after.map((m) => ({
          direction: m.direction,
          text: m.text,
          autoReplied: m.autoReplied,
          receivedAt: m.receivedAt,
        })),
      });
      if (outreachReply) {
        await ctx.runMutation(internal.igBot.logMessage, {
          igsid: args.igsid,
          username: args.username,
          text: outreachReply,
          direction: "out",
          autoReplied: true,
        });
      }
      return { reply: outreachReply };
    }

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) return { reply: "" };
    // Once a person answered from Instagram, the bot stays quiet for the day.
    if (history.some((m) => m.direction === "out" && !m.autoReplied)) return { reply: "" };

    const escaladaAntes: boolean = await ctx.runQuery(internal.igBot.yaEscalada, { igsid: args.igsid });
    const turns = buildTurns(history, args.text, escaladaAntes);
    if (turns.length === 0) return { reply: "" };

    let text = "";
    let escalate = false;
    let reason = "";
    try {
      ({ reply: text, escalate, reason } = await askClaude(apiKey, turns));
    } catch (err) {
      console.error("[igBot] Claude call failed:", (err as Error).message);
      text = "";
      escalate = true;
      reason = "El bot falló al responder";
    }
    text = limpiarRespuesta(text, escalate, escaladaAntes);
    if (!text) {
      text = escaladaAntes ? FALLBACK_YA_ESCALADA : history.some((m) => m.direction === "out") ? FALLBACK_MIDCHAT : FALLBACK_FIRST;
      escalate = true;
      reason = reason || "El bot no generó respuesta";
    }

    if (text) {
      await ctx.runMutation(internal.igBot.logMessage, {
        igsid: args.igsid,
        username: args.username,
        text,
        direction: "out",
        autoReplied: true,
      });
    }

    if (escalate) {
      const to = process.env.SUPPORT_ESCALATION_EMAIL || "founder@pawpal.lat";
      const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      const who = args.username ? `@${esc(args.username)}` : esc(args.igsid);
      // Scheduled so a slow or retried email never delays the DM reply.
      await ctx.scheduler.runAfter(0, internal.igBot.sendEscalationEmail, {
        to,
        subject: `[Instagram] ${escaladaAntes ? "Sigue esperando" : "Necesita respuesta"}: ${args.username ? "@" + args.username : "DM"}`,
        html: `${escaladaAntes ? "<p><b>Ya se había pasado al equipo y nadie le contestó todavía: sigue esperando.</b></p>\n" : ""}<p><b>De:</b> ${who}</p>
<p><b>Motivo:</b> ${esc(reason || "sin motivo")}</p>
<p><b>Mensaje:</b><br>${esc(args.text).replace(/\n/g, "<br>")}</p>
${text ? `<p><b>El bot respondió:</b><br>${esc(text)}</p>` : "<p>El bot no respondió.</p>"}
<p>Contestale desde Instagram o ManyChat.</p>`,
      });
    }

    return { reply: text };
  },
});

export const sendEscalationEmail = internalAction({
  args: { to: v.string(), subject: v.string(), html: v.string() },
  handler: async (ctx, args) => {
    // Any DM can trigger it: inside the "otros" daily cap (Seguridad A3, 16/11).
    await callResendConCupo(ctx, "ig_escalar", args.to, args.subject, args.html);
  },
});

// ─── Instagram Graph API ─────────────────────────────────────────────────────

/** Handles one DM delivered by the Meta webhook: logs it, asks Claude, sends the reply. */
export const handleWebhookMessage = internalAction({
  args: { igsid: v.string(), text: v.string(), adjuntos: v.optional(v.array(v.object({ tipo: v.string(), url: v.string() }))) },
  handler: async (ctx, args) => {
    // Nos mencionó en una historia: si es un aliado activo, se repostea sola (convex/aliados.ts).
    for (const a of args.adjuntos ?? []) {
      if (a.tipo === "story_mention") await ctx.scheduler.runAfter(0, internal.aliados.repostearHistoria, { igsid: args.igsid, url: a.url });
    }
    const username = await buscarUsername(ctx, args.igsid);
    const { reply } = await ctx.runAction(internal.igBot.reply, { igsid: args.igsid, username, text: args.text, adjuntos: args.adjuntos });
    if (!reply) return;
    const token = (await ctx.runQuery(internal.igBot.storedToken, {})) ?? process.env.IG_ACCESS_TOKEN;
    if (!token) {
      console.warn("[igBot] IG_ACCESS_TOKEN not set — reply not sent");
      return;
    }
    const res = await fetch(`${accountUrl()}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ recipient: { id: args.igsid }, message: { text: reply } }),
    });
    if (!res.ok) console.error("[igBot] Send failed:", res.status, await res.text());
  },
});

/** Messages our own account sent (echoes). Bot replies are already logged; anything else is a person answering. */
export const handleEcho = internalMutation({
  args: { igsid: v.string(), text: v.string() },
  handler: async (ctx, args) => {
    // The bot can send two messages in a row (aliados: the notice and the story image), so any of the
    // latest automatic messages with the same text is this echo, not only the last one.
    const recent = await ctx.db
      .query("igMessages")
      .withIndex("by_igsid", (q) => q.eq("igsid", args.igsid))
      .order("desc")
      .take(5);
    if (recent.some((m) => m.direction === "out" && m.autoReplied && m.text === args.text)) return;
    await ctx.db.insert("igMessages", {
      igsid: args.igsid,
      text: args.text,
      direction: "out",
      autoReplied: false,
      receivedAt: Date.now(),
    });
  },
});

// ─── Token renewal ───────────────────────────────────────────────────────────

export const storedToken = internalQuery({
  args: {},
  handler: async (ctx) => {
    const row = await ctx.db.query("igAuth").order("desc").first();
    return row && row.expiresAt > Date.now() ? row.accessToken : null;
  },
});

export const saveToken = internalMutation({
  args: { accessToken: v.string(), expiresAt: v.number() },
  handler: async (ctx, args) => {
    const existing = await ctx.db.query("igAuth").take(10);
    for (const row of existing) await ctx.db.delete(row._id);
    await ctx.db.insert("igAuth", { ...args, refreshedAt: Date.now() });
  },
});

/** Weekly cron: swaps the current long-lived token for a fresh 60-day one. */
export const refreshToken = internalAction({
  args: {},
  handler: async (ctx) => {
    // Unified login system user tokens don't expire and can't be renewed this way.
    if (process.env.IG_ACCOUNT_ID) return;
    const stored = await ctx.runQuery(internal.igBot.storedToken, {});
    const current = stored ?? process.env.IG_ACCESS_TOKEN;
    if (!current) return;
    const res = await fetch(
      `https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(current)}`
    );
    if (!res.ok) {
      const err = await res.text();
      console.error("[igBot] Token refresh failed:", res.status, err);
      // A token fresh from the dashboard can't be renewed in its first 24h; only
      // alert once we're renewing our own stored token.
      if (!stored) return;
      await callResend(
        process.env.SUPPORT_ESCALATION_EMAIL || "founder@pawpal.lat",
        "[Instagram] No se pudo renovar el token del bot",
        `<p>El bot de DMs no pudo renovar su token de Instagram (${res.status}). Si no se arregla, deja de responder cuando venza.</p>`
      );
      return;
    }
    const json = await res.json();
    if (!json.access_token) return;
    await ctx.runMutation(internal.igBot.saveToken, {
      accessToken: json.access_token,
      expiresAt: Date.now() + Number(json.expires_in ?? 60 * 24 * 60 * 60) * 1000,
    });
  },
});

/** One-off: subscribes @pawpal.lat to the "messages" webhook. Run with `convex run --prod igBot:subscribeAccount`. */
export const subscribeAccount = internalAction({
  args: {},
  handler: async (ctx): Promise<{ ok: boolean; detail: string }> => {
    const token: string | undefined = (await ctx.runQuery(internal.igBot.storedToken, {})) ?? process.env.IG_ACCESS_TOKEN;
    if (!token) return { ok: false, detail: "IG_ACCESS_TOKEN not set" };
    if (process.env.IG_ACCOUNT_ID) {
      // Unified login: /me is the system user, so the account ID goes in the path.
      const subRes = await fetch(
        `${accountUrl()}/subscribed_apps?subscribed_fields=messages&access_token=${encodeURIComponent(token)}`,
        { method: "POST" }
      );
      return { ok: subRes.ok, detail: `${process.env.IG_ACCOUNT_ID}: ${await subRes.text()}` };
    }
    const meRes = await fetch(
      `https://graph.instagram.com/${GRAPH_VERSION}/me?fields=user_id,username&access_token=${encodeURIComponent(token)}`
    );
    const me: any = await meRes.json();
    if (!meRes.ok || !me.user_id) return { ok: false, detail: JSON.stringify(me) };
    const subRes = await fetch(
      `https://graph.instagram.com/${GRAPH_VERSION}/${me.user_id}/subscribed_apps?subscribed_fields=messages&access_token=${encodeURIComponent(token)}`,
      { method: "POST" }
    );
    const sub = await subRes.text();
    return { ok: subRes.ok, detail: `@${me.username}: ${sub}` };
  },
});
