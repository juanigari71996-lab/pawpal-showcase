import { internalAction, internalMutation } from "./_generated/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { callResend, callResendConCupo } from "./_helpers/email";
import { getUserRoles } from "./_helpers/auth";
import { programarPush } from "./_helpers/push";
import { acceptsDogSize } from "./_helpers/bookingRules";
import { isSeedUser, visibilityGaps } from "./sitters";
import { template } from "./emails";
import { currencyForCity } from "../src/lib/cities";

// Routines to unlock the first real booking (PM 2026-11-08: 155 users, 0 real bookings).
//  1. sugerirCuidadores (daily): owners who never booked get 2-3 complete sitters of their zone
//     (email + bell + push). Max 2 sends per owner, 7 days apart.
//  2. chatsSinRespuesta (hourly): someone wrote in a chat and the other side hasn't answered in 3 h
//     -> one nudge to whoever has to answer (email + bell + push), once per unanswered message.
//  3. cuidadoresDormidos (daily): sitters who don't show in Explorar get an email with exactly
//     what is missing (+ bell + push). Max 3 sends, at day 2, 9 and 23 after signup.
// Each send leaves a bell notification whose `type` is also the "already sent" marker (no schema change).
// PawPal charges no commission and doesn't handle payments; never mention age.

const MIN = 60 * 1000;
const HORA = 60 * MIN;
const DIA = 24 * HORA;
export const SOPORTE = "soporte@pawpal.lat";

/** Owners and chats: nothing goes out before this moment (PM 2026-11-08: start owners earlier). */
export const INICIO = Date.UTC(2026, 10, 8, 21, 0, 0); // Sun 2026-11-08 18:00 ART (PM: "hoy, ya")
/** Sitters: not before this moment (Growth emailed the sitters without a service on 7 Nov). */
export const INICIO_CUIDADORES = Date.UTC(2026, 10, 10, 12, 0, 0); // Tue 2026-11-10 09:00 ART
/** Max emails per run, per routine (Resend volume + reputation). */
export const TOPE_DUENOS = 25;
export const TOPE_CUIDADORES = 30;
export const TOPE_CHATS = 40;
/** Experiment "mascota primero" (PM 2026-11-09, goal: owners with a pet 2% -> 15% in 7 days). */
export const MASCOTA_PRIMERO = true;

// ── who never gets these mails ────────────────────────────────────────────────
// Team and internal test accounts never get these mails. Set TEAM_EMAILS (comma-separated) in the Convex env.
const EQUIPO = new Set(["founder@pawpal.lat", "soporte@pawpal.lat", ...String(process.env.TEAM_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean)]);
const PRUEBA = /(test|prueba|ejemplo|example|deleted|borrad|mailinator|yopmail|tempmail|guerrilla|10minute|sharklasers|trashmail|discard|fake)/i;

/** Real, reachable account (pure, for tests). */
export function esDestinatario(user: any): boolean {
  if (!user || user.isActive === false || user.deletedAt || user.isDeleted) return false;
  const email = String(user.email ?? "").toLowerCase().trim();
  if (!email.includes("@") || isSeedUser(user) || EQUIPO.has(email)) return false;
  if (email.endsWith("pawpal.deleted") || PRUEBA.test(email.replace(/@qa\.pawpal\.test$/, "@ok"))) return false;
  return true;
}

// ── opt-out ("respondé BAJA", Ley 25.326 AR / 18.331 UY) ──────────────────────
// Marker = a bell notification of type TIPO_BAJA (also tells the user it worked). Routine mails
// (this file + welcome) skip anyone who has it; booking and chat mails from the app are not affected.
export const TIPO_BAJA = "baja_mails";
export const PIE_BAJA = "¿No querés recibir más estos mails? Respondé BAJA a este mail.";
export const deBaja = (previas: { type: string }[]) => previas.some((n) => n.type === TIPO_BAJA);

// ── fewer mails, shared daily cap (PM 2026-11-10) ─────────────────────────
// Resend free plan = 100 mails/day for everything (bookings, password, chats included). So:
//  - Routine reminders go by bell + push only; mail only for the FIRST send of each routine
//    ("solo mail para las cosas importantes o BIG FOLLOW-UPS").
//  - Routine mails share CUPO_MAILS.totalDia per UTC day. Each routine has its share; the "actualizar
//    la app" mails (last of the day, ~16:32 UTC) use whatever is left. Whoever doesn't fit waits for
//    the next day (mail + bell + push go together).
//  Bookings, password and verification result: never capped. Welcome, chat nudge and the bot/feedback
//  notices have their own cap, CUPO_OTROS_DIA (below), so 100 − 50 − 30 = 20 stay for those.
//  Fila S (17/11): with many critical mails, both caps shrink by themselves (presupuestoMails, below).
export const MAIL_SOLO_PRIMERO = true;
// rescate (08/12): Google/Apple accounts that never picked a role. 10 + 10 + 15 + 10 = 45, still inside the 50.
// trabas (16/12, convex/trabas.ts): one question to stuck owners, 5 a day. 45 + 5 = 50 ("actualizar" uses what's left).
export const CUPO_MAILS = { totalDia: 50, duenos: 10, dormidos: 15, dni: 10, rescate: 10, trabas: 5 } as const;
export type RutinaMail = "duenos" | "dormidos" | "dni" | "rescate" | "trabas" | "actualizar";
/** Bell types that mean "this send also had a mail" (with MAIL_SOLO_PRIMERO only the 1st send does). */
const TIPOS_MAIL: Record<string, Exclude<RutinaMail, "actualizar" | "trabas">> = {
  primera_reserva_1: "duenos", reactivar_cuidador_1: "dormidos", dni_campana_1: "dni", rescate_rol_1: "rescate",
  ...(MAIL_SOLO_PRIMERO ? {} : {
    primera_reserva_2: "duenos", reactivar_cuidador_2: "dormidos", reactivar_cuidador_3: "dormidos", dni_campana_2: "dni",
  }),
};
/** settings row that counts the "actualizar" mails really sent today (their bell went out on 10/11). */
export const CLAVE_CUPO_ACTUALIZAR = "cupo_mails_actualizar";
export const inicioDiaUTC = (ms: number) => {
  const d = new Date(ms);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
};
/** Does this send carry a mail? (pure) */
export const llevaMail = (numero: number) => !MAIL_SOLO_PRIMERO || numero === 0;

export async function filaCupoActualizar(ctx: any) {
  return ((await ctx.db.query("settings").collect()) as any[]).find((s) => s.key === CLAVE_CUPO_ACTUALIZAR) ?? null;
}

/** Routine mails already sent today (UTC), per routine. Reads only today's notifications. */
export async function mailsHoy(ctx: any, ahora: number) {
  // Fila S: el tope de las rutinas se achica cuando hay muchos mails críticos (contraseña, reservas)
  const tope = presupuestoMails(await leerCriticos(ctx, ahora)).rutinas;
  const desde = inicioDiaUTC(ahora);
  const usados: Record<RutinaMail, number> = { duenos: 0, dormidos: 0, dni: 0, rescate: 0, trabas: 0, actualizar: 0 };
  for await (const n of ctx.db.query("notifications").order("desc")) {
    if (n._creationTime < desde) break;
    const r = TIPOS_MAIL[n.type];
    if (r) usados[r]++;
  }
  // trabas (convex/trabas.ts): no bell, so they're counted from their own table (questions + "we fixed it" notices)
  for (const t of await ctx.db.query("trabas").withIndex("by_preguntadoEn", (q: any) => q.gte("preguntadoEn", desde)).collect()) {
    if (!t.esPrueba) usados.trabas++;
  }
  for (const t of await ctx.db.query("trabas").withIndex("by_avisadoEn", (q: any) => q.gte("avisadoEn", desde)).collect()) {
    if (!t.esPrueba) usados.trabas++;
  }
  const fila = await filaCupoActualizar(ctx);
  if (fila?.value?.dia === desde) usados.actualizar = Number(fila.value.usados) || 0;
  const total = usados.duenos + usados.dormidos + usados.dni + usados.rescate + usados.trabas + usados.actualizar;
  return { usados, total, tope };
}

/**
 * "Otros" mails (Seguridad A3, 16/11): welcome, chat nudge, the feedback bot's answer and the notices to
 * founder@ from the support, feedback, Instagram and WhatsApp bots. Anyone from outside can trigger them
 * (signing up, writing in a chat, a DM), so they share their own daily cap. Whoever doesn't fit doesn't
 * get the mail (the bell and push still go); the count stays in settings "cupo_mails_otros".
 */
export const CUPO_OTROS_DIA = 30;
export const CLAVE_CUPO_OTROS = "cupo_mails_otros";

/** Pure: takes one "otros" mail from today's count. `fila` = settings value or null. */
export function cupoOtrosSiguiente(fila: any, dia: number, para: string, tope: number = CUPO_OTROS_DIA) {
  const prev = fila && fila.dia === dia
    ? { dia, usados: Number(fila.usados) || 0, rechazados: Number(fila.rechazados) || 0, porTipo: { ...(fila.porTipo ?? {}) } }
    : { dia, usados: 0, rechazados: 0, porTipo: {} as Record<string, number> };
  const clave = para.replace(/[^a-z0-9_]/gi, "_").slice(0, 40) || "otro";
  if (prev.usados >= tope) return { ok: false, value: { ...prev, rechazados: prev.rechazados + 1 } };
  return { ok: true, value: { ...prev, usados: prev.usados + 1, porTipo: { ...prev.porTipo, [clave]: (prev.porTipo[clave] ?? 0) + 1 } } };
}

/** Used by callResendConCupo (convex/_helpers/email.ts). true = the mail may go. */
export const tomarCupoOtros = internalMutation({
  args: { para: v.string() },
  handler: async (ctx, args) => {
    const ahora = Date.now();
    const fila = ((await ctx.db.query("settings").collect()) as any[]).find((s) => s.key === CLAVE_CUPO_OTROS) ?? null;
    const tope = presupuestoMails(await leerCriticos(ctx, ahora)).otros;
    const { ok, value } = cupoOtrosSiguiente(fila?.value ?? null, inicioDiaUTC(ahora), args.para, tope);
    if (fila) await ctx.db.patch(fila._id, { value, updatedAt: ahora });
    else await ctx.db.insert("settings", { key: CLAVE_CUPO_OTROS, value, updatedAt: ahora });
    return ok;
  },
});

// ── Prioridad (fila S, 17/11): contraseña y reservas primero ────────────────────
// Resend gratis = 100 mails por día para todo. Los críticos (cambiar contraseña, reservas) nunca esperan y se cuentan
// por día en settings "mails_criticos". Cuántos críticos pueden llegar hoy: 1,3 × los de ayer, mínimo 20, y siempre 10
// más de los que ya salieron hoy. Lo que sobra de 100 se reparte 30/80 para "otros" y 50/80 para las rutinas (con un
// día normal da 30 y 50, como antes). Lo que no entra sale solo por campanita + push.
export const LIMITE_RESEND_DIA = 100;
export const CLAVE_MAILS_CRITICOS = "mails_criticos";
const DIA_MS = 86_400_000;

/** Pure: suma un mail crítico al día UTC `dia`. Guarda cuántos hubo ayer (para el cálculo de hoy). */
export function criticosSiguiente(fila: any, dia: number, tipo: string, salio: boolean) {
  const mismo = !!fila && fila.dia === dia;
  const ayer = mismo ? Number(fila.ayer) || 0 : fila && fila.dia === dia - DIA_MS ? Number(fila.criticos) || 0 : 0;
  const prev = mismo
    ? { criticos: Number(fila.criticos) || 0, fallidos: Number(fila.fallidos) || 0, porTipo: { ...(fila.porTipo ?? {}) } }
    : { criticos: 0, fallidos: 0, porTipo: {} as Record<string, number> };
  const clave = tipo.replace(/[^a-z0-9_]/gi, "_").slice(0, 40) || "otro";
  return {
    dia,
    ayer,
    criticos: prev.criticos + 1,
    fallidos: prev.fallidos + (salio ? 0 : 1),
    porTipo: { ...prev.porTipo, [clave]: (prev.porTipo[clave] ?? 0) + 1 },
  };
}

/** Pure: cuánto queda hoy para los mails que pueden esperar. */
export function presupuestoMails(c: { criticos: number; ayer: number }) {
  const esperados = Math.max(20, Math.ceil(1.3 * c.ayer), c.criticos + 10);
  const libres = Math.max(0, LIMITE_RESEND_DIA - esperados);
  const otros = Math.min(CUPO_OTROS_DIA, Math.floor((libres * CUPO_OTROS_DIA) / (CUPO_OTROS_DIA + CUPO_MAILS.totalDia)));
  const rutinas = Math.min(CUPO_MAILS.totalDia, libres - otros);
  return { esperados, otros, rutinas };
}

/** Críticos de hoy y de ayer (día UTC). */
export async function leerCriticos(ctx: any, ahora: number) {
  const dia = inicioDiaUTC(ahora);
  const fila = ((await ctx.db.query("settings").collect()) as any[]).find((s) => s.key === CLAVE_MAILS_CRITICOS) ?? null;
  const val = fila?.value;
  if (val && val.dia === dia) return { criticos: Number(val.criticos) || 0, ayer: Number(val.ayer) || 0 };
  if (val && val.dia === dia - DIA_MS) return { criticos: 0, ayer: Number(val.criticos) || 0 };
  return { criticos: 0, ayer: 0 };
}

/** Lo llama callResendCritico (convex/_helpers/email.ts) y el mail de cambiar contraseña, después de mandar. */
export const contarCritico = internalMutation({
  args: { tipo: v.string(), salio: v.boolean() },
  handler: async (ctx, args) => {
    const ahora = Date.now();
    const fila = ((await ctx.db.query("settings").collect()) as any[]).find((s) => s.key === CLAVE_MAILS_CRITICOS) ?? null;
    const value = criticosSiguiente(fila?.value ?? null, inicioDiaUTC(ahora), args.tipo, args.salio);
    if (fila) await ctx.db.patch(fila._id, { value, updatedAt: ahora });
    else await ctx.db.insert("settings", { key: CLAVE_MAILS_CRITICOS, value, updatedAt: ahora });
    return null;
  },
});

/** How many more mails this routine may send today (pure). */
export function cupoLibre(m: { usados: Record<RutinaMail, number>; total: number; tope?: number }, rutina: RutinaMail) {
  const libreTotal = Math.max(0, (m.tope ?? CUPO_MAILS.totalDia) - m.total);
  if (rutina === "actualizar") return libreTotal;
  return Math.min(libreTotal, Math.max(0, CUPO_MAILS[rutina] - m.usados[rutina]));
}

/**
 * Unsubscribe by email (whoever answered BAJA). `emails`: separated by commas/spaces/newlines.
 * `npx convex run --prod primeraReserva:darDeBaja '{"emails":"a@b.com,c@d.com"}'`
 */
export const darDeBaja = internalMutation({
  args: { emails: v.string(), dryRun: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const lista = [...new Set(args.emails.toLowerCase().split(/[\s,;]+/).map((e) => e.trim()).filter((e) => e.includes("@")))];
    const res = { dryRun: !!args.dryRun, dadosDeBaja: 0, yaEstaban: 0, noEncontrados: [] as string[] };
    for (const email of lista) {
      const users = (await ctx.db.query("users").collect()).filter((u: any) => String(u.email ?? "").toLowerCase().trim() === email);
      if (!users.length) { res.noEncontrados.push(email); continue; }
      for (const u of users) {
        const previas = await ctx.db.query("notifications").withIndex("by_userId", (q) => q.eq("userId", u._id)).collect();
        if (deBaja(previas)) { res.yaEstaban++; continue; }
        res.dadosDeBaja++;
        if (args.dryRun) continue;
        await marcar(ctx, u._id, TIPO_BAJA, "Listo, no te mandamos más estos mails",
          "Te diste de baja de los mails de novedades y recordatorios. Seguís recibiendo los avisos de tus reservas y mensajes.", "/help");
      }
    }
    return res;
  },
});

/** For bienvenida.ts and others: is this user unsubscribed? */
export async function estaDeBaja(ctx: any, userId: Id<"users">) {
  const previas = await ctx.db.query("notifications").withIndex("by_userId", (q: any) => q.eq("userId", userId)).collect();
  return deBaja(previas);
}

// ── shared helpers ────────────────────────────────────────────────────────────
function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
const primerNombre = (u: any) => String(u?.name ?? "").trim().split(/\s+/)[0] ?? "";
const appUrl = () => process.env.APP_URL ?? "https://pawpal.lat";

const ETIQUETA: Record<string, string> = {
  paseo: "Paseo", walking: "Paseo",
  visita: "Visita", visit: "Visita", home_visit: "Visita",
  guarderia: "Guardería", home_care: "Guardería", daycare: "Guardería", overnight: "Guardería", boarding: "Guardería",
  entrenamiento: "Entrenamiento", training: "Entrenamiento",
};

function precio(n: number, city?: string) {
  const s = Math.round(n).toLocaleString("es-AR");
  return currencyForCity(city) === "UYU" ? `$U ${s}` : `$${s}`;
}

/** "Paseo desde $10.000" for the cheapest enabled service with a price. */
function servicioDestacado(services: any[], city?: string): string {
  const conPrecio = services
    .filter((s) => s.isEnabled && (s.basePrice ?? s.price) > 0)
    .sort((a, b) => (a.basePrice ?? a.price) - (b.basePrice ?? b.price));
  const s = conPrecio[0];
  if (!s) return "";
  return `${ETIQUETA[s.type] ?? s.name ?? "Servicio"} desde ${precio(s.basePrice ?? s.price, city)}`;
}

function km(a: any, b: any) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad, dLng = (b.longitude - a.longitude) * rad;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

/** Stable pseudo-random number per (owner, sitter, send) so suggestions rotate fairly among sitters. */
function mezcla(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
}

async function marcar(ctx: any, userId: Id<"users">, type: string, title: string, body: string, link: string) {
  await ctx.db.insert("notifications", { userId, title, body, type, link, isRead: false, updatedAt: Date.now() });
}

// ══════════════════════════════════════════════════════════════════════════════
// 1. Owners who never booked: 2-3 sitters of their zone
// ══════════════════════════════════════════════════════════════════════════════
export const SUGERENCIA = {
  tipos: ["primera_reserva_1", "primera_reserva_2"],
  /** First send this long after signup. */
  espera: 1 * DIA,
  /** Second send this long after the first, if they still didn't book. */
  recordatorio: 7 * DIA,
  /** Sitters within this distance count as "your zone" when both have coordinates. */
  radioKm: 10,
  maxCuidadores: 3,
} as const;

export type Sugerido = { id: string; nombre: string; foto?: string; servicio: string; verificado: boolean; distanciaKm?: number };

/** Which send (0 = first, 1 = reminder) is due, or null (pure, for tests). */
export function sugerenciaQueToca(alta: number, previas: { type: string; _creationTime: number }[], ahora: number) {
  const [t1, t2] = SUGERENCIA.tipos;
  if (previas.some((n) => n.type === t2)) return null;
  const primera = previas.find((n) => n.type === t1);
  if (!primera) return ahora - alta >= SUGERENCIA.espera ? 0 : null;
  return ahora - primera._creationTime >= SUGERENCIA.recordatorio ? 1 : null;
}

export const sugerirCuidadores = internalMutation({
  args: { dryRun: v.optional(v.boolean()), tope: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const ahora = Date.now();
    const tope = args.tope ?? TOPE_DUENOS;
    const resumen = { dryRun: !!args.dryRun, enviados: 0, conCuidadores: 0, sinZona: 0, sinMascota: 0, quedanParaManana: 0, elegibles: 0, deBaja: 0, mails: 0, cupoMails: 0 };
    if (ahora < INICIO && !args.dryRun) return resumen;
    resumen.cupoMails = cupoLibre(await mailsHoy(ctx, ahora), "duenos");

    const users = await ctx.db.query("users").collect();
    const profiles = new Map((await ctx.db.query("sitterProfiles").collect()).map((p) => [String(p.userId), p]));
    const servicios = new Map<string, any[]>();
    for (const s of await ctx.db.query("sitterServices").collect()) {
      const k = String(s.sitterId);
      if (!servicios.has(k)) servicios.set(k, []);
      servicios.get(k)!.push(s);
    }
    // Sitters that show in Explorar (same rule as getSittersByLocation)
    const visibles = users.filter((u: any) => {
      if (!getUserRoles(u).includes("sitter") || !u.isActive || isSeedUser(u)) return false;
      return visibilityGaps(u, profiles.get(String(u._id)), servicios.get(String(u._id)) ?? []).length === 0;
    });

    // Oldest signup first, so nobody waits forever behind the daily cap
    for (const owner of [...users].sort((a, b) => a._creationTime - b._creationTime) as any[]) {
      if (!esDestinatario(owner) || !getUserRoles(owner).includes("owner")) continue;
      // A working sitter who also ticked "owner" doesn't need a list of competitors
      if ((servicios.get(String(owner._id)) ?? []).some((s) => s.isEnabled)) continue;
      const reserva = await ctx.db.query("bookings").withIndex("by_ownerId", (q) => q.eq("ownerId", owner._id)).first();
      if (reserva) continue;
      const previas = await ctx.db.query("notifications").withIndex("by_userId", (q) => q.eq("userId", owner._id)).collect();
      if (deBaja(previas)) { resumen.deBaja++; continue; }
      // Google/Apple without a role (08/12): first the rescue notice (rescatarSinRol), this routine a day later
      if (owner.needsRoleConfirmation && !rescateYaPaso(previas, ahora)) continue;
      const numero = sugerenciaQueToca(owner._creationTime, previas, ahora);
      if (numero === null) continue;
      resumen.elegibles++;
      const conMail = llevaMail(numero);
      if (resumen.enviados >= tope || (conMail && resumen.mails >= resumen.cupoMails)) { resumen.quedanParaManana++; continue; }

      const pets = (await ctx.db.query("pets").withIndex("by_ownerId", (q) => q.eq("ownerId", owner._id)).collect())
        .filter((p: any) => p.isActive !== false);
      const tieneCoords = owner.latitude != null && owner.longitude != null;
      const candidatos = visibles
        .filter((s: any) => s._id !== owner._id)
        .map((s: any) => {
          const d = tieneCoords && s.latitude != null && s.longitude != null ? km(owner, s) : undefined;
          return { s, d };
        })
        .filter(({ s, d }) => (d !== undefined ? d <= SUGERENCIA.radioKm : !!owner.city && s.city === owner.city))
        .filter(({ s }) => {
          const p: any = profiles.get(String(s._id));
          return pets.every((pet: any) =>
            pet.type === "dog" ? p.acceptsDogs && acceptsDogSize(p, pet.size)
            : pet.type === "cat" ? p.acceptsCats
            : (p.acceptsOtherPets ?? p.acceptsOther) === true);
        })
        .map(({ s, d }) => {
          const p: any = profiles.get(String(s._id));
          const verificado = s.verificationStatus === "approved";
          // DNI-verified first, then reviews, then a fair rotation (different order on the 2nd send)
          const puntaje = (verificado ? 100 : 0) + Math.min(p.reviewCount ?? 0, 20) * 2 + (p.rating ?? 0) +
            mezcla(`${owner._id}:${s._id}:${numero}`) * 10;
          return { s, d, verificado, puntaje };
        })
        .sort((a, b) => b.puntaje - a.puntaje)
        .slice(0, SUGERENCIA.maxCuidadores);

      const sugeridos: Sugerido[] = candidatos.map(({ s, d, verificado }) => ({
        id: String(s._id),
        nombre: primerNombre(s),
        foto: s.avatarUrl,
        servicio: servicioDestacado(servicios.get(String(s._id)) ?? [], s.city),
        verificado,
        distanciaKm: d !== undefined ? Math.max(1, Math.round(d)) : undefined,
      }));
      // Fewer than 2 nearby: no names, just help them find one (and pick their zone)
      const lista = sugeridos.length >= 2 ? sugeridos : [];
      if (lista.length) resumen.conCuidadores++; else resumen.sinZona++;
      // Experiment "mascota primero" (PM 2026-11-09): owners without a pet are asked to add it first
      const sinMascota = MASCOTA_PRIMERO && pets.length === 0;
      if (sinMascota) resumen.sinMascota++;
      resumen.enviados++;
      if (conMail) resumen.mails++;
      if (args.dryRun) continue;

      const mascota = pets.length === 1 ? String(pets[0].name ?? "").trim() : "";
      const aviso = textoSugerencia({ numero, ciudad: owner.city, cantidad: lista.length, sinMascota });
      await marcar(ctx, owner._id, SUGERENCIA.tipos[numero], aviso.title, aviso.body, aviso.link);
      await programarPush(ctx, { userId: owner._id, title: aviso.title, body: aviso.body, link: aviso.link, grupo: "primera-reserva" });
      if (conMail) await ctx.scheduler.runAfter(0, internal.primeraReserva.enviarSugerencia, {
        to: owner.email, nombre: primerNombre(owner), ciudad: owner.city ?? undefined, mascota, numero, sugeridos: lista, sinMascota,
      });
    }
    return resumen;
  },
});

// ══════════════════════════════════════════════════════════════════════════════
// 1b. Google/Apple accounts that never picked a role (PM 06/12: "5 mascotas cargadas es un desastre")
// ══════════════════════════════════════════════════════════════════════════════
// Google and Apple never send a role, so every account they create is an owner with needsRoleConfirmation.
// The welcome mail and routine 1 skipped them: 54 of 74 owner-only accounts (08/12) never got anything, and
// none of them has a pet. One notice asks what they came for: owner -> load the pet, sitter -> sitter profile.
// Routine 1 (sugerirCuidadores) takes them a day after this notice.
export const RESCATE = {
  tipo: "rescate_rol_1",
  /** Not before this long after signup (the signup screen may still fix the role). */
  espera: 30 * MIN,
  /** Routine 1 picks them up this long after the notice. */
  despues: 1 * DIA,
  tope: 25,
} as const;

/** Has the rescue notice gone out at least RESCATE.despues ago? (pure) */
export function rescateYaPaso(previas: { type: string; _creationTime: number }[], ahora: number) {
  const r = previas.find((n) => n.type === RESCATE.tipo);
  return !!r && ahora - r._creationTime >= RESCATE.despues;
}

/** Who gets the rescue notice now (pure, for tests). */
export function rescateQueToca(a: {
  owner: any; previas: { type: string }[]; tieneMascota: boolean; esCuidador: boolean; ahora: number;
}) {
  const { owner } = a;
  if (!esDestinatario(owner) || !owner.needsRoleConfirmation) return false;
  if (!getUserRoles(owner).includes("owner") || a.esCuidador || a.tieneMascota) return false;
  if (a.ahora - owner._creationTime < RESCATE.espera) return false;
  return !a.previas.some((n) => n.type === RESCATE.tipo || n.type === TIPO_BAJA);
}

export function textoRescate() {
  return {
    title: "¿Buscás cuidador o sos cuidador? 🐾",
    body: "Si buscás quién cuide a tu perro o gato, cargalo en 1 minuto y te mostramos cuidadores cerca. Si cuidás mascotas, activá tu perfil de cuidador.",
    link: "/owner/pets",
  };
}

/** Rescue email (pure, for tests and previews). */
export function armarRescate(a: { nombre: string }) {
  const url = appUrl();
  return {
    subject: `${a.nombre ? `${a.nombre}, ¿buscás` : "¿Buscás"} cuidador o sos cuidador?`,
    html: template({
      preheader: "Contanos qué buscás y te mostramos lo que te sirve.",
      title: "¿Qué venís a buscar a PawPal?",
      greeting: a.nombre ? `Hola, ${esc(a.nombre)}` : "Hola",
      lines: [
        "Entraste a PawPal con Google o Apple y todavía no sabemos qué buscás.",
        "<strong>Si buscás quién cuide a tu perro o gato:</strong> cargalo en 1 minuto (nombre y si es perro o gato). Así los cuidadores saben a quién van a cuidar y te mostramos solo los que lo aceptan.",
        `<strong>Si cuidás mascotas:</strong> <a href="${url}/become-sitter">activá tu perfil de cuidador</a> y aparecé en Explorar para los dueños de tu zona.`,
        "PawPal no cobra comisión: el precio y el pago los acordás directo.",
      ],
      ctaLabel: "Busco cuidador: cargar a mi mascota",
      ctaUrl: `${url}/owner/pets`,
      footerNote: `¿Dudas? Respondé este mail o escribinos a ${SOPORTE}. ${PIE_BAJA}`,
    }),
  };
}

export const rescatarSinRol = internalMutation({
  args: { dryRun: v.optional(v.boolean()), tope: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const ahora = Date.now();
    const tope = args.tope ?? RESCATE.tope;
    const resumen = { dryRun: !!args.dryRun, elegibles: 0, enviados: 0, mails: 0, cupoMails: 0, quedanParaManana: 0 };
    resumen.cupoMails = cupoLibre(await mailsHoy(ctx, ahora), "rescate");
    const cuidadores = new Set((await ctx.db.query("sitterProfiles").collect()).map((p) => String(p.userId)));
    for (const owner of (await ctx.db.query("users").collect()).sort((a, b) => a._creationTime - b._creationTime) as any[]) {
      if (!owner.needsRoleConfirmation || !esDestinatario(owner)) continue;
      const tieneMascota = (await ctx.db.query("pets").withIndex("by_ownerId", (q) => q.eq("ownerId", owner._id)).collect())
        .some((p: any) => p.isActive !== false);
      const previas = await ctx.db.query("notifications").withIndex("by_userId", (q) => q.eq("userId", owner._id)).collect();
      if (!rescateQueToca({ owner, previas, tieneMascota, esCuidador: cuidadores.has(String(owner._id)), ahora })) continue;
      resumen.elegibles++;
      // Bell, push and mail go together: whoever doesn't fit in today's mail share waits for tomorrow
      if (resumen.enviados >= tope || resumen.mails >= resumen.cupoMails) { resumen.quedanParaManana++; continue; }
      resumen.enviados++;
      resumen.mails++;
      if (args.dryRun) continue;
      const t = textoRescate();
      await marcar(ctx, owner._id, RESCATE.tipo, t.title, t.body, t.link);
      await programarPush(ctx, { userId: owner._id, title: t.title, body: t.body, link: t.link, grupo: "rescate-rol" });
      await ctx.scheduler.runAfter(0, internal.primeraReserva.enviarRescate, { to: owner.email, nombre: primerNombre(owner) });
    }
    return resumen;
  },
});

export const enviarRescate = internalAction({
  args: { to: v.string(), nombre: v.string() },
  handler: async (_ctx, args) => {
    const { subject, html } = armarRescate(args);
    await callResend(args.to, subject, html, SOPORTE);
  },
});

/** Bell + push text for the owner (pure). */
export function textoSugerencia(a: { numero: number; ciudad?: string; cantidad: number; sinMascota?: boolean }) {
  if (a.sinMascota) {
    return {
      title: "Cargá a tu perro o gato 🐾",
      body: a.cantidad
        ? "Es 1 minuto y después reservás en un par de toques. Ya te elegimos cuidadores de tu zona."
        : "Es 1 minuto y después te mostramos los cuidadores más cerca tuyo.",
      link: "/owner/pets",
    };
  }
  const link = a.ciudad ? `/search?city=${encodeURIComponent(a.ciudad)}` : "/search";
  if (!a.cantidad) {
    return {
      title: "Encontrá quién cuide a tu mascota",
      body: "Elegí tu barrio en Explorar y te mostramos los cuidadores más cerca tuyo.",
      link,
    };
  }
  return a.numero === 0
    ? { title: `${a.cantidad} cuidadores cerca tuyo 🐾`, body: "Te elegimos cuidadores con perfil completo en tu zona. Escribiles sin compromiso.", link }
    : { title: "¿Ya encontraste cuidador?", body: "Te dejamos otros cuidadores de tu zona. Un primer paseo corto es la mejor forma de conocerse.", link };
}

/** Sitter cards for the owner email (photo, name, cheapest service, Verificado / distance, profile link). */
function tarjetasHtml(sugeridos: Sugerido[], url: string) {
  return sugeridos
    .map((s) => {
      const foto = s.foto
        ? `<img src="${esc(s.foto)}" width="56" height="56" alt="" style="border-radius:50%;object-fit:cover;display:block" />`
        : `<div style="width:56px;height:56px;border-radius:50%;background:#e5e7eb"></div>`;
      const extra = [s.verificado ? "✔ Verificado" : "", s.distanciaKm ? `a ${s.distanciaKm} km` : ""].filter(Boolean).join(" · ");
      return `<table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e5e7eb;border-radius:12px;margin:0 0 10px"><tr>
<td style="padding:12px;width:56px">${foto}</td>
<td style="padding:12px 4px;font-size:15px;color:#111827"><strong>${esc(s.nombre)}</strong><br/><span style="color:#374151;font-size:14px">${esc(s.servicio)}</span>${extra ? `<br/><span style="color:#00A676;font-size:13px">${esc(extra)}</span>` : ""}</td>
<td style="padding:12px;text-align:right"><a href="${url}/sitter/${s.id}" style="color:#00A676;font-weight:600;font-size:14px;text-decoration:none">Ver perfil →</a></td>
</tr></table>`;
    })
    .join("");
}

/** Experiment "mascota primero": owner without a pet, CTA to add it, then the sitters (if any). */
function armarMascotaPrimero(a: {
  nombre: string; numero: number; sugeridos: Sugerido[]; hola: string; zona: string; buscar: string;
  footerNote: string; cierre: string; url: string;
}) {
  const lines = [
    "Para encontrar quién cuide a tu mascota, el primer paso es cargarla en PawPal: nombre, tipo y tamaño. Es 1 minuto.",
    "Así los cuidadores saben a quién van a cuidar, te mostramos solo los que aceptan a tu perro o gato, y después reservás en un par de toques.",
    ...(a.sugeridos.length
      ? [`Mientras tanto, estos son algunos cuidadores${a.zona} con perfil completo:`, tarjetasHtml(a.sugeridos, a.url)]
      : []),
    a.cierre,
  ];
  return {
    subject: a.numero === 0
      ? `${a.nombre ? `${a.nombre}, cargá` : "Cargá"} a tu perro o gato y encontrá cuidador`
      : "¿Ya cargaste a tu perro o gato?",
    html: template({
      preheader: "Es 1 minuto y después reservás en un par de toques.",
      title: "Cargá a tu perro o gato",
      greeting: a.hola,
      lines,
      ctaLabel: "Cargar a mi perro o gato",
      ctaUrl: `${a.url}/owner/pets`,
      footerNote: a.footerNote,
    }),
  };
}

/** Owner email (pure, for tests and previews). */
export function armarSugerencia(a: { nombre: string; ciudad?: string; mascota: string; numero: number; sugeridos: Sugerido[]; sinMascota?: boolean }) {
  const url = appUrl();
  const hola = a.nombre ? `Hola, ${esc(a.nombre)}` : "Hola";
  const tuMascota = a.mascota ? esc(a.mascota) : "tu mascota";
  const zona = a.ciudad ? ` de ${esc(a.ciudad)}` : "";
  const buscar = `${url}/search${a.ciudad ? `?city=${encodeURIComponent(a.ciudad)}` : ""}`;
  const footerNote = `¿Dudas? Respondé este mail o escribinos a ${SOPORTE}. ${PIE_BAJA}`;
  const cierre = "PawPal no cobra comisión: el precio y el pago los acordás directo con el cuidador.";

  if (a.sinMascota) return armarMascotaPrimero({ ...a, hola, zona, buscar, footerNote, cierre, url });
  if (!a.sugeridos.length) {
    return {
      subject: a.numero === 0 ? `Encontrá quién cuide a ${a.mascota || "tu mascota"}` : "¿Seguís buscando cuidador?",
      html: template({
        preheader: "Elegí tu barrio y te mostramos los cuidadores más cerca tuyo.",
        title: "Cuidadores cerca tuyo",
        greeting: hola,
        lines: [
          `Te registraste en PawPal y todavía no encontraste quién cuide a ${tuMascota}.`,
          "Entrá a Explorar, elegí tu barrio o activá tu ubicación, y te mostramos los cuidadores más cerca tuyo, con sus precios y reseñas.",
          "Antes de reservar podés escribirles por el chat, sin compromiso.",
          cierre,
        ],
        ctaLabel: "Ver cuidadores",
        ctaUrl: buscar,
        footerNote,
      }),
    };
  }

  const tarjetas = tarjetasHtml(a.sugeridos, url);

  const intro = a.numero === 0
    ? `Para que no tengas que buscar, elegimos ${a.sugeridos.length} cuidadores${zona} con perfil completo que pueden cuidar a ${tuMascota}:`
    : `¿Ya encontraste quién cuide a ${tuMascota}? Te dejamos otros cuidadores${zona}:`;
  return {
    subject: a.numero === 0
      ? `${a.nombre ? `${a.nombre}, estos` : "Estos"} cuidadores están cerca tuyo`
      : `¿Ya encontraste cuidador para ${a.mascota || "tu mascota"}?`,
    html: template({
      preheader: a.numero === 0 ? "Te elegimos cuidadores de tu zona con perfil completo." : "Otros cuidadores de tu zona.",
      title: a.numero === 0 ? "Cuidadores cerca tuyo" : "Otros cuidadores de tu zona",
      greeting: hola,
      lines: [
        intro,
        tarjetas,
        a.numero === 0
          ? "Podés escribirles por el chat antes de reservar, sin compromiso. Un primer paseo corto es la mejor forma de conocerse."
          : "Un primer paseo corto es la mejor forma de conocerse. Escribiles por el chat y coordiná sin compromiso.",
        cierre,
      ],
      ctaLabel: "Ver más cuidadores",
      ctaUrl: buscar,
      footerNote,
    }),
  };
}

const sugeridoV = v.object({
  id: v.string(), nombre: v.string(), foto: v.optional(v.string()), servicio: v.string(),
  verificado: v.boolean(), distanciaKm: v.optional(v.number()),
});

export const enviarSugerencia = internalAction({
  args: {
    to: v.string(), nombre: v.string(), ciudad: v.optional(v.string()), mascota: v.string(), numero: v.number(),
    sugeridos: v.array(sugeridoV), sinMascota: v.optional(v.boolean()),
  },
  handler: async (_ctx, args) => {
    const { subject, html } = armarSugerencia(args);
    await callResend(args.to, subject, html, SOPORTE);
  },
});

// ══════════════════════════════════════════════════════════════════════════════
// 2. Chats with no reply: nudge whoever has to answer
// ══════════════════════════════════════════════════════════════════════════════
export const CHAT = {
  tipo: "chat_sin_respuesta",
  /** Nudge when the last message has been unanswered this long... */
  espera: 3 * HORA,
  /** ...and not if it's older than this (stale chat). */
  ventana: 3 * DIA,
} as const;

/** Only between 09:00 and 22:00 Buenos Aires (UTC-3), so nobody gets a mail at 4 am. */
export function esHorarioDeAviso(ahora: number) {
  const h = (new Date(ahora).getUTCHours() + 21) % 24;
  return h >= 9 && h < 22;
}

export const chatsSinRespuesta = internalMutation({
  args: { dryRun: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const ahora = Date.now();
    const resumen = { dryRun: !!args.dryRun, avisados: 0, aCuidadores: 0, aDuenos: 0 };
    if (!args.dryRun && (ahora < INICIO || !esHorarioDeAviso(ahora))) return resumen;
    const convs = await ctx.db
      .query("conversations")
      .withIndex("by_lastMessageAt", (q) => q.gte("lastMessageAt", ahora - CHAT.ventana).lte("lastMessageAt", ahora - CHAT.espera))
      .collect();
    for (const c of convs) {
      if (resumen.avisados >= TOPE_CHATS) break;
      if (!c.lastMessageSenderId || !c.lastMessageAt) continue;
      const remitenteEs1 = c.lastMessageSenderId === c.participant1Id;
      const quienRespondeId = remitenteEs1 ? c.participant2Id : c.participant1Id;
      const noLeidos = remitenteEs1 ? c.unreadCount2 : c.unreadCount1;
      const archivado = remitenteEs1 ? c.isArchived2 : c.isArchived1;
      if (archivado) continue;
      const [quienResponde, remitente]: any[] = await Promise.all([ctx.db.get(quienRespondeId), ctx.db.get(c.lastMessageSenderId)]);
      if (!esDestinatario(quienResponde) || !remitente || remitente.isActive === false) continue;
      // Blocked either way: never nudge
      const bloqueo = await ctx.db
        .query("blockedUsers")
        .withIndex("by_pair", (q) => q.eq("blockerId", quienRespondeId).eq("blockedId", c.lastMessageSenderId!))
        .first();
      if (bloqueo) continue;
      const link = `/messages/${c._id}`;
      const previas = await ctx.db.query("notifications").withIndex("by_userId", (q) => q.eq("userId", quienRespondeId)).collect();
      // One nudge per unanswered message
      if (deBaja(previas)) continue;
      if (previas.some((n) => n.type === CHAT.tipo && n.link === link && n._creationTime > c.lastMessageAt!)) continue;
      const leDueno = getUserRoles(remitente).includes("owner") && getUserRoles(quienResponde).includes("sitter");
      resumen.avisados++;
      if (leDueno) resumen.aCuidadores++; else resumen.aDuenos++;
      if (args.dryRun) continue;

      const de = primerNombre(remitente) || "Alguien";
      const preview = String(c.lastMessageText ?? "").slice(0, 140);
      const horas = Math.max(3, Math.floor((ahora - c.lastMessageAt) / HORA));
      const aviso = textoChat({ de, leDueno });
      await marcar(ctx, quienRespondeId, CHAT.tipo, aviso.title, preview || aviso.body, link);
      await programarPush(ctx, { userId: quienRespondeId, title: aviso.title, body: preview || aviso.body, link, grupo: `chat-${c._id}` });
      await ctx.scheduler.runAfter(0, internal.primeraReserva.enviarAvisoChat, {
        to: quienResponde.email, nombre: primerNombre(quienResponde), de, preview, horas, leDueno, link, noLeidos,
      });
    }
    return resumen;
  },
});

export function textoChat(a: { de: string; leDueno: boolean }) {
  return {
    title: `${a.de} te escribió y espera tu respuesta`,
    body: a.leDueno ? "Respondele por el chat: los dueños suelen elegir al primero que contesta." : "Respondele por el chat de PawPal.",
  };
}

export function armarAvisoChat(a: { nombre: string; de: string; preview: string; horas: number; leDueno: boolean; link: string; noLeidos: number }) {
  const url = appUrl();
  const hola = a.nombre ? `Hola, ${esc(a.nombre)}` : "Hola";
  const cita = a.preview
    ? `<div style="border-left:3px solid #00C48C;padding:8px 12px;margin:4px 0;color:#111827;background:#f3f4f6;border-radius:4px">“${esc(a.preview)}”</div>`
    : "";
  const lines = [
    `Hace ${a.horas} horas ${esc(a.de)} te escribió por PawPal y todavía no le respondiste${a.noLeidos > 0 ? " (el mensaje sigue sin leer)" : ""}.`,
    ...(cita ? [cita] : []),
    a.leDueno
      ? "Los dueños suelen elegir al primer cuidador que les contesta. Con dos líneas alcanza para arrancar la charla."
      : "Respondele cuando puedas para seguir coordinando.",
  ];
  return {
    subject: `${a.de} te escribió en PawPal`,
    html: template({
      // Seguridad A1 (16/11): the preview is what another user wrote; escaped like the rest of the mail.
      preheader: esc(a.preview || `${a.de} espera tu respuesta.`),
      title: "Tenés un mensaje sin responder",
      greeting: hola,
      lines,
      ctaLabel: "Responder",
      ctaUrl: `${url}${a.link}`,
      footerNote: `¿Dudas? Escribinos a ${SOPORTE}. ${PIE_BAJA}`,
    }),
  };
}

export const enviarAvisoChat = internalAction({
  args: { to: v.string(), nombre: v.string(), de: v.string(), preview: v.string(), horas: v.number(), leDueno: v.boolean(), link: v.string(), noLeidos: v.number() },
  handler: async (ctx, args) => {
    const { subject, html } = armarAvisoChat(args);
    await callResendConCupo(ctx, "aviso_chat", args.to, subject, html, SOPORTE);
  },
});

// ══════════════════════════════════════════════════════════════════════════════
// 3. Sleeping sitters: what is missing to show in Explorar
// ══════════════════════════════════════════════════════════════════════════════
export const DORMIDOS = {
  tipos: ["reactivar_cuidador_1", "reactivar_cuidador_2", "reactivar_cuidador_3"],
  /** Day after signup for each send (if still not visible). */
  dias: [2, 9, 23],
} as const;

/** Which send (0, 1, 2) is due, or null (pure). Each one at least 5 days after the previous. */
export function reactivacionQueToca(alta: number, previas: { type: string; _creationTime: number }[], ahora: number) {
  const hechas = DORMIDOS.tipos.map((t) => previas.find((n) => n.type === t));
  const numero = hechas.findIndex((n) => !n);
  if (numero === -1) return null;
  if (ahora - alta < DORMIDOS.dias[numero] * DIA) return null;
  const anterior = numero > 0 ? hechas[numero - 1]! : null;
  if (anterior && ahora - anterior._creationTime < 5 * DIA) return null;
  return numero;
}

export const cuidadoresDormidos = internalMutation({
  args: { dryRun: v.optional(v.boolean()), tope: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const ahora = Date.now();
    const tope = args.tope ?? TOPE_CUIDADORES;
    const resumen = { dryRun: !!args.dryRun, enviados: 0, elegibles: 0, quedanParaManana: 0, deBaja: 0, mails: 0, cupoMails: 0, faltantes: {} as Record<string, number> };
    if (ahora < INICIO_CUIDADORES && !args.dryRun) return resumen;
    resumen.cupoMails = cupoLibre(await mailsHoy(ctx, ahora), "dormidos");
    const users = await ctx.db.query("users").collect();
    // Real owners per city, for "N dueños de tu ciudad ya se registraron"
    const duenosPorCiudad = new Map<string, number>();
    for (const u of users as any[]) {
      if (u.city && esDestinatario(u) && getUserRoles(u).includes("owner")) duenosPorCiudad.set(u.city, (duenosPorCiudad.get(u.city) ?? 0) + 1);
    }
    for (const user of [...users].sort((a, b) => a._creationTime - b._creationTime) as any[]) {
      if (!esDestinatario(user) || !getUserRoles(user).includes("sitter")) continue;
      const profile = await ctx.db.query("sitterProfiles").withIndex("by_userId", (q) => q.eq("userId", user._id)).first();
      const services = await ctx.db.query("sitterServices").withIndex("by_sitterId", (q) => q.eq("sitterId", user._id)).collect();
      const gaps = visibilityGaps(user, profile, services).filter((g) => g.key !== "inactive");
      // Vacation is a choice, not a forgotten step
      if (!gaps.length || gaps.some((g) => g.key === "vacation")) continue;
      const previas = await ctx.db.query("notifications").withIndex("by_userId", (q) => q.eq("userId", user._id)).collect();
      if (deBaja(previas)) { resumen.deBaja++; continue; }
      const numero = reactivacionQueToca(user._creationTime, previas, ahora);
      if (numero === null) continue;
      resumen.elegibles++;
      const conMail = llevaMail(numero);
      if (resumen.enviados >= tope || (conMail && resumen.mails >= resumen.cupoMails)) { resumen.quedanParaManana++; continue; }
      resumen.enviados++;
      if (conMail) resumen.mails++;
      for (const g of gaps) resumen.faltantes[g.key] = (resumen.faltantes[g.key] ?? 0) + 1;
      if (args.dryRun) continue;

      const aviso = textoDormido({ numero, faltan: gaps.length, ciudad: user.city });
      const link = gaps[0].link;
      await marcar(ctx, user._id, DORMIDOS.tipos[numero], aviso.title, aviso.body, link);
      await programarPush(ctx, { userId: user._id, title: aviso.title, body: aviso.body, link, grupo: "reactivar-cuidador" });
      if (conMail) await ctx.scheduler.runAfter(0, internal.primeraReserva.enviarReactivacion, {
        to: user.email,
        nombre: primerNombre(user),
        ciudad: user.city ?? undefined,
        numero,
        faltan: gaps.map((g) => g.label),
        link,
        duenosEnCiudad: user.city ? duenosPorCiudad.get(user.city) ?? 0 : 0,
      });
    }
    return resumen;
  },
});

export function textoDormido(a: { numero: number; faltan: number; ciudad?: string }) {
  const paso = a.faltan === 1 ? "Te falta 1 paso" : `Te faltan ${a.faltan} pasos`;
  const titulos = [
    `${paso} para aparecer en PawPal`,
    a.ciudad ? `Los dueños de ${a.ciudad} todavía no te ven` : "Los dueños todavía no te ven",
    "¿Seguís con ganas de cuidar mascotas?",
  ];
  return { title: titulos[a.numero], body: "Completá tu perfil y empezá a aparecer en Explorar. Son un par de minutos." };
}

export function armarReactivacion(a: { nombre: string; ciudad?: string; numero: number; faltan: string[]; link: string; duenosEnCiudad: number }) {
  const url = appUrl();
  const hola = a.nombre ? `Hola, ${esc(a.nombre)}` : "Hola";
  const deCiudad = a.ciudad ? ` de ${esc(a.ciudad)}` : "";
  const lista = a.faltan.map((f) => `• ${esc(f)}`).join("<br/>");
  const demanda = a.duenosEnCiudad >= 5
    ? `Ya hay ${a.duenosEnCiudad} dueños${deCiudad} registrados en PawPal buscando quién cuide a su mascota.`
    : "";
  const intros = [
    `Tu perfil de cuidador todavía no aparece en Explorar, así que los dueños${deCiudad} no te pueden encontrar.`,
    `Hace unos días te contamos lo que te faltaba y tu perfil sigue sin aparecer en Explorar.`,
    `Tu perfil sigue sin aparecer en Explorar. Si todavía querés cuidar mascotas con PawPal, te falta poco.`,
  ];
  const subjects = [
    `${a.nombre ? `${a.nombre}, te` : "Te"} falta poco para aparecer en PawPal`,
    a.ciudad ? `Los dueños de ${a.ciudad} todavía no te ven` : "Los dueños todavía no te ven",
    "¿Seguís con ganas de cuidar mascotas?",
  ];
  const lines = [
    intros[a.numero],
    `Para aparecer te falta:<br/>${lista}`,
    ...(demanda ? [demanda] : []),
    "Se completa en un par de minutos desde la app o desde pawpal.lat. PawPal no te cobra comisión.",
    ...(a.numero === 2 ? ["Si ya no te interesa, ignorá este mail y no te volvemos a escribir por esto."] : []),
  ];
  return {
    subject: subjects[a.numero],
    html: template({
      preheader: a.faltan.length === 1 ? "Te falta 1 paso para aparecer en Explorar." : `Te faltan ${a.faltan.length} pasos para aparecer en Explorar.`,
      title: "Completá tu perfil",
      greeting: hola,
      lines,
      ctaLabel: "Completar mi perfil",
      ctaUrl: `${url}${a.link}`,
      footerNote: `¿Te trabaste en algún paso? Respondé este mail o escribinos a ${SOPORTE}. ${PIE_BAJA}`,
    }),
  };
}

export const enviarReactivacion = internalAction({
  args: {
    to: v.string(), nombre: v.string(), ciudad: v.optional(v.string()), numero: v.number(),
    faltan: v.array(v.string()), link: v.string(), duenosEnCiudad: v.number(),
  },
  handler: async (_ctx, args) => {
    const { subject, html } = armarReactivacion(args);
    await callResend(args.to, subject, html, SOPORTE);
  },
});
