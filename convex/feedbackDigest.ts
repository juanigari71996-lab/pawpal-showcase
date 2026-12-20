import { v } from "convex/values";
import { internalAction, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";
import { callResend } from "./_helpers/email";

// Weekly feedback digest: every Monday the cron in crons.ts collects the last
// 7 days of "Contanos qué mejorar" feedback, support tickets and incoming
// Instagram DMs and emails them to the founder. The Monday Claude routine
// reads this email and turns it into a proposed release.

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
// founder@ is the mailbox the Monday routine reads (Gmail connector); a personal inbox it can't open.
const DIGEST_TO = "founder@pawpal.lat";
const DIGEST_SUBJECT = "PawPal feedback semanal";

export const collect = internalQuery({
  args: { since: v.number() },
  handler: async (ctx, { since }) => {
    const feedbacks = await ctx.db
      .query("feedbacks")
      .withIndex("by_createdAt", (q) => q.gte("createdAt", since))
      .take(500);

    const threads = await ctx.db
      .query("supportThreads")
      .withIndex("by_lastMessageAt", (q) => q.gte("lastMessageAt", since))
      .take(200);

    const tickets = [];
    for (const t of threads) {
      const user = await ctx.db.get(t.userId);
      const messages = await ctx.db
        .query("supportMessages")
        .withIndex("by_threadId", (q) => q.eq("threadId", t._id))
        .take(50);
      tickets.push({
        subject: t.subject,
        category: t.category,
        status: t.status,
        createdAt: t.createdAt,
        user: user ? `${user.name} <${user.email}>` : "desconocido",
        messages: messages.map((m) => ({
          from: m.senderType,
          auto: m.autoReplied ?? false,
          body: m.body,
          at: m.createdAt,
        })),
      });
    }

    const igDms = await ctx.db
      .query("igMessages")
      .withIndex("by_receivedAt", (q) => q.gte("receivedAt", since))
      .take(1000);

    // Fila O (23/11): el @usuario en vez del número de Instagram. Si un mensaje no lo tiene, se toma de otro mensaje de
    // la misma persona (igBot lo guarda desde el 23/11); sin ninguno, queda el número aclarado como tal.
    const usuarioDe = new Map<string, string>();
    for (const m of igDms) if (m.username && !usuarioDe.has(m.igsid)) usuarioDe.set(m.igsid, m.username);
    const sinUsuario = [...new Set(igDms.filter((m) => m.direction === "in" && !usuarioDe.has(m.igsid)).map((m) => m.igsid))];
    for (const igsid of sinUsuario.slice(0, 100)) {
      const otros = await ctx.db
        .query("igMessages")
        .withIndex("by_igsid", (q) => q.eq("igsid", igsid))
        .order("desc")
        .take(50);
      const u = otros.find((m) => m.username)?.username;
      if (u) usuarioDe.set(igsid, u);
    }
    const quien = (igsid: string) => (usuarioDe.has(igsid) ? `@${usuarioDe.get(igsid)}` : `sin usuario (id ${igsid})`);

    return {
      igDms: igDms
        .filter((m) => m.direction === "in")
        .map((m) => ({ from: quien(m.igsid), text: m.text, autoReplied: m.autoReplied, at: m.receivedAt })),
      feedbacks: feedbacks.map((f) => ({
        type: f.type,
        description: f.description,
        page: f.page,
        email: f.email ?? null,
        status: f.status,
        createdAt: f.createdAt,
      })),
      tickets,
    };
  },
});

// Weekly growth numbers for the Monday "mesa de control" routine. Aggregates
// only (counts), no names, emails or addresses. QA test accounts are excluded.
const isQa = (email: string) => /(^qa-|@qa\.pawpal)/i.test(email);

export const metrics = internalQuery({
  args: { since: v.number() },
  handler: async (ctx, { since }) => {
    const users = await ctx.db.query("users").take(8000);
    const real = users.filter((u) => u.isActive && !u.deletedAt && !isQa(u.email));
    const realIds = new Set(real.map((u) => u._id));
    const rolesOf = (u: (typeof real)[number]) => u.roles ?? [u.role];
    const isNew = (u: (typeof real)[number]) => u._creationTime >= since;
    const byCity: Record<string, number> = {};
    for (const u of real.filter(isNew)) {
      // #64: an empty city ("") showed up as " 2" with no name.
      const c = u.city?.trim() || "sin ciudad";
      byCity[c] = (byCity[c] ?? 0) + 1;
    }

    const services = await ctx.db.query("sitterServices").take(8000);
    const sittersWithService = new Set(services.filter((s) => realIds.has(s.sitterId)).map((s) => s.sitterId));
    const profiles = await ctx.db.query("sitterProfiles").take(8000);
    const realProfiles = profiles.filter((p) => realIds.has(p.userId));

    const newBookings = await ctx.db
      .query("bookings")
      .withIndex("by_creation_time", (q) => q.gte("_creationTime", since))
      .take(8000);
    const bookingsByStatus: Record<string, number> = {};
    for (const b of newBookings.filter((b) => realIds.has(b.ownerId))) {
      bookingsByStatus[b.status] = (bookingsByStatus[b.status] ?? 0) + 1;
    }
    const doneStatuses = ["completed", "needs_confirmation", "payout_pending", "paid_out"] as const;
    let completedAllTime = 0;
    for (const st of doneStatuses) {
      const rows = await ctx.db.query("bookings").withIndex("by_status", (q) => q.eq("status", st)).take(8000);
      completedAllTime += rows.filter((b) => realIds.has(b.ownerId)).length;
    }

    const newConversations = await ctx.db
      .query("conversations")
      .withIndex("by_creation_time", (q) => q.gte("_creationTime", since))
      .take(8000);
    const newReviews = await ctx.db
      .query("reviews")
      .withIndex("by_creation_time", (q) => q.gte("_creationTime", since))
      .take(8000);

    return {
      usersTotal: real.length,
      ownersTotal: real.filter((u) => rolesOf(u).includes("owner")).length,
      sittersTotal: real.filter((u) => rolesOf(u).includes("sitter")).length,
      usersNew: real.filter(isNew).length,
      ownersNew: real.filter((u) => isNew(u) && rolesOf(u).includes("owner")).length,
      sittersNew: real.filter((u) => isNew(u) && rolesOf(u).includes("sitter")).length,
      // #63: as a list, not an object keyed by city. Convex rejects field names with accents ("Córdoba"),
      // so the whole query failed and the weekly mail never went out.
      newByCity: Object.entries(byCity).map(([city, n]) => ({ city, n })),
      sittersWithService: sittersWithService.size,
      sittersAvailable: realProfiles.filter((p) => p.isAvailable).length,
      verificationPending: real.filter((u) => u.verificationStatus === "pending").length,
      activeLastWeek: real.filter((u) => (u.lastLoginAt ?? 0) >= since).length,
      bookingsNew: Object.values(bookingsByStatus).reduce((a, b) => a + b, 0),
      bookingsByStatus,
      completedAllTime,
      conversationsNew: newConversations.length,
      reviewsNew: newReviews.length,
    };
  },
});

function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function day(ts: number) {
  return new Date(ts).toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" });
}

// The weekly mail never reached founder@ (02/11, 09/11 = #63, 16/11). Now each part is read on its own: if one
// fails, the mail still goes with "no se pudo leer" and the error, and a failed send is retried every hour
// (3 more tries), so a bad week shows up in the mail instead of only in Convex's logs (kept ~10 h).
const REINTENTOS = 3;
const HORA_MS = 60 * 60 * 1000;

export type CollectData = {
  igDms: { from: string; text: string; autoReplied: boolean; at: number }[];
  feedbacks: { type: string; description: string; page: string; email: string | null; status: string; createdAt: number }[];
  tickets: { subject: string; category: string; status: string; createdAt: number; user: string; messages: { from: string; auto: boolean; body: string; at: number }[] }[];
};
export type Metrics = {
  usersTotal: number; ownersTotal: number; sittersTotal: number; usersNew: number; ownersNew: number; sittersNew: number;
  newByCity: { city: string; n: number }[]; sittersWithService: number; sittersAvailable: number; verificationPending: number;
  activeLastWeek: number; bookingsNew: number; bookingsByStatus: Record<string, number>; completedAllTime: number;
  conversationsNew: number; reviewsNew: number;
};

const msg = (e: unknown) => String((e as Error)?.message ?? e).slice(0, 300);
const noSePudo = (que: string, err: string) => `<li><b>No se pudo leer ${que}:</b> ${esc(err)}</li>`;

/** Pure: the digest HTML. `data` or `m` null = that part failed (`errores` says why). */
export function armarDigest(
  since: number,
  ahora: number,
  data: CollectData | null,
  m: Metrics | null,
  errores: { datos?: string; metricas?: string },
): string {
  const fbHtml = !data
    ? noSePudo("el feedback", errores.datos ?? "")
    : data.feedbacks.length
      ? data.feedbacks
          .map((f) => `<li><b>[${esc(f.type)}]</b> ${esc(f.description)} <i>(${esc(f.page)}, ${day(f.createdAt)}${f.email ? ", " + esc(f.email) : ""})</i></li>`)
          .join("")
      : "<li>Sin feedback esta semana.</li>";

  const tkHtml = !data
    ? noSePudo("los tickets", errores.datos ?? "")
    : data.tickets.length
      ? data.tickets
          .map(
            (t) =>
              `<li><b>${esc(t.subject)}</b> [${esc(t.category)}, ${esc(t.status)}] ${esc(t.user)}<ul>${t.messages
                .map((x) => `<li>${x.from === "user" ? "Usuario" : x.auto ? "PawPal (auto)" : "PawPal"}: ${esc(x.body)}</li>`)
                .join("")}</ul></li>`,
          )
          .join("")
      : "<li>Sin tickets esta semana.</li>";

  const igHtml = !data
    ? noSePudo("los DMs", errores.datos ?? "")
    : data.igDms.length
      ? data.igDms
          .map((x) => `<li><b>${esc(x.from)}</b>: ${esc(x.text)} <i>(${day(x.at)}${x.autoReplied ? ", respondido auto" : ""})</i></li>`)
          .join("")
      : "<li>Sin DMs esta semana.</li>";

  const mHtml = !m
    ? noSePudo("las métricas", errores.metricas ?? "")
    : `<li>Usuarios reales: ${m.usersTotal} (dueños ${m.ownersTotal}, cuidadores ${m.sittersTotal}). Nuevos: ${m.usersNew} (dueños ${m.ownersNew}, cuidadores ${m.sittersNew}).</li>
<li>Nuevos por ciudad: ${esc(m.newByCity.map(({ city, n }) => `${city} ${n}`).join(", ") || "ninguno")}.</li>
<li>Cuidadores con al menos un servicio: ${m.sittersWithService}. Disponibles: ${m.sittersAvailable}. Verificación pendiente: ${m.verificationPending}.</li>
<li>Entraron en la semana: ${m.activeLastWeek}.</li>
<li>Reservas nuevas: ${m.bookingsNew} (${esc(Object.entries(m.bookingsByStatus).map(([st, n]) => `${st} ${n}`).join(", ") || "ninguna")}). Completadas en total: ${m.completedAllTime}.</li>
<li>Conversaciones nuevas: ${m.conversationsNew}. Reseñas nuevas: ${m.reviewsNew}.</li>`;

  const cuenta = (n: number | undefined) => (n === undefined ? "?" : String(n));
  return `<h2>${DIGEST_SUBJECT} (${day(since)} al ${day(ahora)})</h2>
<h3>Métricas de la semana</h3><ul>
${mHtml}
</ul>
<h3>Contanos qué mejorar (${cuenta(data?.feedbacks.length)})</h3><ul>${fbHtml}</ul>
<h3>Tickets de soporte (${cuenta(data?.tickets.length)})</h3><ul>${tkHtml}</ul>
<h3>DMs de Instagram (${cuenta(data?.igDms.length)})</h3><ul>${igHtml}</ul>`;
}

async function enviarDigest(ctx: any, intento: number): Promise<void> {
  const ahora = Date.now();
  const since = ahora - WEEK_MS;
  const errores: { datos?: string; metricas?: string } = {};
  let data: CollectData | null = null;
  let m: Metrics | null = null;
  try {
    data = await ctx.runQuery(internal.feedbackDigest.collect, { since });
  } catch (e) {
    errores.datos = msg(e);
    console.error("[digest] collect falló:", errores.datos);
  }
  try {
    m = await ctx.runQuery(internal.feedbackDigest.metrics, { since });
  } catch (e) {
    errores.metricas = msg(e);
    console.error("[digest] metrics falló:", errores.metricas);
  }

  let html: string;
  try {
    html = armarDigest(since, ahora, data, m, errores);
  } catch (e) {
    console.error("[digest] armar el mail falló:", msg(e));
    html = `<h2>${DIGEST_SUBJECT}</h2><p>No se pudo armar el mail de esta semana: ${esc(msg(e))}</p>`;
  }

  const asunto = `${DIGEST_SUBJECT} ${day(ahora)}${errores.datos || errores.metricas ? " (incompleto)" : ""}`;
  const ok = await callResend(DIGEST_TO, asunto, html);
  if (ok) {
    console.log(`[digest] enviado a ${DIGEST_TO} (intento ${intento + 1})`);
    return;
  }
  console.error(`[digest] no salió el mail (intento ${intento + 1} de ${REINTENTOS + 1})`);
  if (intento < REINTENTOS) {
    await ctx.scheduler.runAfter(HORA_MS, internal.feedbackDigest.reintentarWeekly, { intento: intento + 1 });
  }
}

// The Monday cron calls this one (crons.ts, no args).
export const sendWeekly = internalAction({
  args: {},
  handler: async (ctx): Promise<void> => {
    await enviarDigest(ctx, 0);
  },
});

/** The same mail again, one hour after a send that didn't go out. */
export const reintentarWeekly = internalAction({
  args: { intento: v.number() },
  handler: async (ctx, args): Promise<void> => {
    await enviarDigest(ctx, args.intento);
  },
});
