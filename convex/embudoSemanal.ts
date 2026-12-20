import { v } from "convex/values";
import { internalAction, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";
import { callResend } from "./_helpers/email";
import { armarMail, calcularEmbudo, type Tablas } from "./embudoCalculo";

// Weekly funnel (embudo): every Monday the cron in crons.ts computes the owner and sitter funnel and emails it
// to the founder. Replaces EMBUDO.vbs + embudo.ps1 + embudo.py, which only ran with the founder's PC on.
// Read only; the email carries totals, never personal data. One Resend email per week.

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
// founder@ is the mailbox the Monday "Embudo semanal" routine reads (Gmail connector).
const EMBUDO_TO = "founder@pawpal.lat";

export const calcular = internalQuery({
  args: { now: v.number() },
  handler: async (ctx, { now }) => {
    const t: Tablas = {
      users: await ctx.db.query("users").collect(),
      sitterProfiles: await ctx.db.query("sitterProfiles").collect(),
      sitterServices: await ctx.db.query("sitterServices").collect(),
      pets: await ctx.db.query("pets").collect(),
      bookings: await ctx.db.query("bookings").collect(),
      conversations: await ctx.db.query("conversations").collect(),
      messages: await ctx.db.query("messages").collect(),
      visitasCampana: await ctx.db.query("visitasCampana").collect(),
    };
    // "vs. hace 7 días" recomputes the funnel with last week's cutoff, so no history table is needed.
    return { actual: calcularEmbudo(t, now), haceUnaSemana: calcularEmbudo(t, now - WEEK_MS) };
  },
});

// soloVer: true returns the plain-text summary and sends nothing (to check it by hand).
export const enviar = internalAction({
  args: { soloVer: v.optional(v.boolean()) },
  handler: async (ctx, { soloVer }): Promise<string> => {
    const { actual, haceUnaSemana } = await ctx.runQuery(internal.embudoSemanal.calcular, { now: Date.now() });
    const mail = armarMail(actual, haceUnaSemana);
    if (soloVer) return mail.texto;
    const ok = await callResend(EMBUDO_TO, mail.asunto, mail.html);
    if (!ok) throw new Error("No se pudo mandar el mail del embudo semanal");
    return `enviado: ${mail.asunto}`;
  },
});
