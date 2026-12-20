import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { callResendConCupo } from "./_helpers/email";
import { accountDiagnostics } from "./_helpers/diagnostico";
import { PAWPAL_KNOWLEDGE } from "./supportBot";

// Handles every "Contanos qué mejorar" feedback on its own, 24/7 (PM, 2026-11-07):
// - junk/tests ("asdf") are closed without writing to anyone;
// - otherwise the user gets an email answer right away (reply-to soporte@), using the facts of their own account;
// - bugs and anything the bot can't solve are escalated by email to SUPPORT_ESCALATION_EMAIL (founder@).
// Needs ANTHROPIC_API_KEY; without it nothing happens and the feedback stays "new" for a human.

const MODEL = "claude-haiku-5-5";
const REPLY_TO = "soporte@pawpal.lat";

const SYSTEM_PROMPT = `Sos el asistente automático de soporte de PawPal. Un usuario dejó un comentario en el formulario "Contanos qué mejorar" de la app, y le vas a contestar por mail.

Lo que sabés de PawPal:
${PAWPAL_KNOWLEDGE}

Te pasamos el comentario, la pantalla desde donde lo mandó y "Datos de su cuenta", leídos de la base de datos.

Decidí una de tres:
- "basura": texto sin sentido, pruebas o teclas al azar ("asdf", "Bggg", "hola" solo). No se le escribe a nadie.
- "responder": se resuelve con lo que sabés o con los datos de su cuenta (por ejemplo, un cuidador que no aparece en Explorar y le falta algo, o una duda de cómo funciona). Escribile qué pasa y qué tiene que hacer, paso a paso y concreto.
- "escalar": un error de la app, algo que los datos de su cuenta no explican, un problema con una reserva o con otra persona, seguridad, dinero, una sugerencia de mejora, o cualquier cosa que no sepas con certeza. Igual escribile: agradecé, decí que lo pasaste al equipo y que le escriben en menos de 24 horas; si falta un dato para entender el problema (qué pantalla, qué mensaje de error, qué teléfono), pedíselo.

Reglas para el mail:
- Castellano rioplatense con voseo, cálido y directo. 3 a 7 frases. Sin emojis. Empezá con "Hola" y el nombre si lo tenés.
- No inventes funciones, plazos, precios ni promesas. Nunca digas que todos los cuidadores están verificados ni que PawPal los controla a todos: el chip Verificado es opcional. No muestres datos internos que no hacen falta.
- No firmes: la firma la agregamos nosotros.
- Si la decisión es "basura", el mail va vacío.

Tu respuesta tiene cuatro campos: decision ("basura", "responder" o "escalar"), subject (asunto corto del mail), reply (el mail) y reason (motivo breve, para el equipo).`;

const FORMAT = {
  type: "json_schema",
  schema: {
    type: "object",
    properties: {
      decision: { type: "string", enum: ["basura", "responder", "escalar"] },
      subject: { type: "string" },
      reply: { type: "string" },
      reason: { type: "string" },
    },
    required: ["decision", "subject", "reply", "reason"],
    additionalProperties: false,
  },
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const toHtml = (s: string) => esc(s).replace(/\n/g, "<br>");

export const getContext = internalQuery({
  args: { feedbackId: v.id("feedbacks") },
  handler: async (ctx, args) => {
    const fb = await ctx.db.get(args.feedbackId);
    if (!fb) return null;
    const user = fb.userId ? await ctx.db.get(fb.userId) : null;
    return {
      fb,
      userName: ((user as any)?.name ?? "").trim(),
      // Seguridad A3 (16/11): the bot answers by mail only to accounts with a session (their own email).
      // A mail typed in anonymous feedback could be anyone's, so that one goes to the founder@ notice instead.
      to: fb.userId ? ((user as any)?.email ?? "").trim() : "",
      mailEscrito: (fb.email ?? "").trim(),
      diagnostics: await accountDiagnostics(ctx, fb.userId),
    };
  },
});

export const saveResult = internalMutation({
  args: {
    feedbackId: v.id("feedbacks"),
    status: v.union(v.literal("new"), v.literal("reviewed"), v.literal("resolved")),
    botReply: v.optional(v.string()),
    botEscalated: v.boolean(),
    botReason: v.string(),
  },
  handler: async (ctx, { feedbackId, ...rest }) => {
    await ctx.db.patch(feedbackId, { ...rest, botRepliedAt: Date.now() });
  },
});

/** One-off, for the backlog: set a feedback's status (used by the deploy script with explicit ids). */
export const setStatus = internalMutation({
  args: {
    feedbackId: v.id("feedbacks"),
    status: v.union(v.literal("new"), v.literal("reviewed"), v.literal("resolved")),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.feedbackId, { status: args.status });
  },
});

export const autoHandle = internalAction({
  args: { feedbackId: v.id("feedbacks"), dryRun: v.optional(v.boolean()) },
  handler: async (ctx, args): Promise<{ decision: string; subject: string; reply: string; reason: string } | null> => {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) return null;
    const data = await ctx.runQuery(internal.feedbackBot.getContext, { feedbackId: args.feedbackId });
    if (!data) return null;
    const { fb } = data;
    // Once per feedback; a human may already have handled it.
    if (!args.dryRun && (fb.botRepliedAt || fb.status !== "new")) return null;

    let decision = "escalar";
    let subject = "Recibimos tu comentario";
    let reply = "";
    let reason = "";
    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
        body: JSON.stringify({
          model: MODEL,
          max_tokens: 4096,
          output_config: { effort: "medium", format: FORMAT },
          system: SYSTEM_PROMPT,
          messages: [
            {
              role: "user",
              content:
                `Tipo: ${fb.type}. Pantalla: ${fb.page}. Nombre: ${data.userName || "sin nombre"}. ` +
                `Mail para responder: ${data.to ? "sí" : "NO (no se le puede escribir)"}.\n` +
                `Datos de su cuenta (base de datos, ahora):\n${data.diagnostics}\n\nComentario:\n${fb.description}`,
            },
          ],
        }),
      });
      if (!res.ok) throw new Error(`Anthropic ${res.status}: ${await res.text()}`);
      const json = await res.json();
      const text: string = json.content?.find((c: any) => c.type === "text")?.text ?? "";
      const parsed = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
      decision = ["basura", "responder", "escalar"].includes(parsed.decision) ? parsed.decision : "escalar";
      subject = String(parsed.subject || subject).trim().slice(0, 120);
      reply = String(parsed.reply ?? "").trim();
      reason = String(parsed.reason ?? "");
    } catch (err) {
      console.error("[feedbackBot] Claude call failed:", (err as Error).message);
      decision = "escalar";
      reply = "";
      reason = "El bot falló al responder";
    }
    if (args.dryRun) return { decision, subject, reply, reason };

    if (decision === "basura") {
      await ctx.runMutation(internal.feedbackBot.saveResult, {
        feedbackId: args.feedbackId,
        status: "resolved",
        botEscalated: false,
        botReason: reason || "basura",
      });
      return { decision, subject, reply, reason };
    }

    let sent = false;
    if (reply && data.to) {
      const html =
        `<p>${toHtml(reply)}</p>` +
        `<p>— Asistente automático de PawPal. Si necesitás hablar con una persona, respondé este mail.</p>` +
        `<p style="color:#888;font-size:12px">Tu comentario: “${toHtml(fb.description)}”</p>`;
      sent = await callResendConCupo(ctx, "feedback_respuesta", data.to, `PawPal: ${subject}`, html, REPLY_TO);
    }
    const escalate = decision === "escalar" || !sent;
    await ctx.runMutation(internal.feedbackBot.saveResult, {
      feedbackId: args.feedbackId,
      status: escalate ? "reviewed" : "resolved",
      botReply: sent ? reply : undefined,
      botEscalated: escalate,
      botReason: reason,
    });

    if (escalate) {
      const to = process.env.SUPPORT_ESCALATION_EMAIL || "founder@pawpal.lat";
      const html = `<p><b>Feedback (${esc(fb.type)}) desde ${esc(fb.page)}</b></p>
<p><b>Usuario:</b> ${esc(data.userName || "sin cuenta")} ${esc(data.to || "sin mail de cuenta")}${data.mailEscrito && data.mailEscrito !== data.to ? ` · dejó este mail: ${esc(data.mailEscrito)} (sin sesión: el bot no le escribe)` : ""}</p>
<p><b>Comentario:</b><br>${toHtml(fb.description)}</p>
<p><b>Motivo:</b> ${esc(reason || "sin motivo")}</p>
<p><b>Datos de la cuenta:</b><br>${toHtml(data.diagnostics)}</p>
${sent ? `<p><b>El bot le respondió por mail:</b><br>${toHtml(reply)}</p>` : "<p>El bot NO le pudo escribir (sin mail o sin respuesta).</p>"}`;
      await callResendConCupo(ctx, "feedback_escalar", to, `[Feedback] Necesita revisión: ${fb.description.slice(0, 60)}`, html);
    }
    return { decision, subject, reply, reason };
  },
});
