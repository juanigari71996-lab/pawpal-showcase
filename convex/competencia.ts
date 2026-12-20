import { internalAction, internalMutation, internalQuery, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { v, ConvexError } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { resolveUser, isAdmin } from "./_helpers/auth";
import { programarPush } from "./_helpers/push";
import { callResendConCupo } from "./_helpers/email";
import { template } from "./emails";
import { PIE_BAJA, SOPORTE, deBaja } from "./primeraReserva";

// Competencia "Premium gratis 2 meses" (Finanzas, decisión de PM 24/11/2026; spec en
// empresa/finanzas/monetizacion/competencia-premium.md). Del 26/11 al 6/12 los cuidadores y los negocios suman puntos;
// los 20 cuidadores y los 10 negocios con más puntos ganan Destacado o Negocio Premium gratis del 7/12 al 6/2.
// Concurso navideño (PM 2/12, tarjeta "Sí, hasta el 24/12"): se suma hasta el 24/12, los ganadores se avisan el 25/12 y
// el premio va del 25/12 al 25/2/2027. El DNI aprobado deja de ser requisito y suma 10 puntos ("que el DNI sume puntos, que
// no sea requisito excluyente"). Cada participante recibe sus puntos y su puesto el 3/12 y los lunes 7, 14 y 21/12.
//
// Tanda 1 (web y servidor):
//  - quién trajo a cada dueño: la web anota el perfil de cuidador o de negocio con el que se abrió (link compartido)
//    y, cuando esa persona crea su cuenta, `guardarTraidoPor` lo guarda en `users.traidoPor` (como `origen`);
//  - el puntaje (`calcular`, puro, y `puntajeDe`), el ranking guardado cada hora (`recalcular`, tabla competenciaRanking),
//    el ranking en Admin con carga a mano de historias de IG y fotos del afiche (`ranking`, `cargarPuntos`, `borrarPuntos`);
//  - el aviso (campanita + push a todos; mail a los cuidadores con servicio, de a 20 por día dentro del cupo "otros").
// Reglas acordadas con Finanzas (24/11): un dueño cuenta solo si cargó una mascota (contra cuentas falsas); historias y
// afiche los carga Growth a mano; si en un barrio ganan más de 3, rotan. PM 24/11: las historias suman una por día
// (sin tope total) y, como casi todos se registran desde la app, un dueño también cuenta para el primer cuidador o
// negocio al que le escribe o le reserva en sus primeros 7 días (si no llegó por un link).

const HORA = 60 * 60 * 1000;
const DIA = 24 * HORA;
/** 26/11/2026 00:00 en Buenos Aires. */
export const INICIO = Date.UTC(2026, 10, 26, 3, 0, 0);
/** 24/12/2026 23:59:59 en Buenos Aires (el 25/12 00:00 ya no cuenta). Hasta el 2/12 era el 6/12 (concurso navideño). */
export const FIN = Date.UTC(2026, 11, 25, 3, 0, 0) - 1;
export const PREMIO_HASTA = "25/2/2027";
export const TOP = { cuidador: 20, negocio: 10 } as const;
export const PUNTOS = {
  dueno: 10,
  resena: 5,
  historia: 5,
  perfilCompleto: 5,
  /** DNI aprobado (cuidadores, PM 2/12): ya no es requisito, suma. */
  dni: 10,
  producto: 2,
  productosMaxPuntos: 10,
  afiche: 5,
} as const;
/** Margen para relojes de celular adelantados y ventana de la visita, igual que origen.ts. */
const MARGEN_RELOJ = 2 * HORA;
const VENTANA_ALTA = 30 * DIA;
const BIO_MIN = 30;
/**
 * Las insignias se cargaron a todas las cuentas el 16/11 (insignias:cargarTodas): la fecha de "Perfil completo" anterior
 * a este corte es la de esa carga, no la real. Todo lo de antes cuenta como la misma fecha (y desempata la cuenta más antigua).
 */
export const CORTE_INSIGNIAS = Date.UTC(2026, 10, 17, 3, 0, 0);

export type Tipo = "cuidador" | "negocio";
const tipoV = v.union(v.literal("cuidador"), v.literal("negocio"));
const motivoV = v.union(v.literal("historia_ig"), v.literal("afiche"), v.literal("ajuste"));

export const dentroDelPlazo = (t: number) => t >= INICIO && t <= FIN;
/** Día en Buenos Aires (AAAA-MM-DD). */
export const diaBA = (ms: number) => new Date(ms - 3 * HORA).toISOString().slice(0, 10);
export const PRIMER_DIA = "2026-11-26";
export const ULTIMO_DIA = "2026-12-24";

// ─────────────────────────── Quién trajo a cada dueño ───────────────────────────

/** Ruta de llegada → a quién atribuir el alta (puro; lo usa también la web). Solo el perfil público, no los paneles. */
export function traidoPorDeRuta(ruta: string): { tipo: Tipo; id: string } | null {
  const r = String(ruta ?? "").split("?")[0].split("#")[0].replace(/\/+$/, "");
  const c = /^\/sitter\/([a-z0-9]{10,64})$/i.exec(r);
  if (c && !["dashboard", "bookings", "availability", "services", "earnings", "profile"].includes(c[1].toLowerCase())) {
    return { tipo: "cuidador", id: c[1] };
  }
  const n = /^\/business\/([a-z0-9]{10,64})$/i.exec(r);
  if (n && !["dashboard", "bookings", "profile", "publicaciones", "productos"].includes(n[1].toLowerCase())) {
    return { tipo: "negocio", id: n[1] };
  }
  return null;
}

/**
 * Guarda en la cuenta de quien está logueado de qué perfil llegó (link de un cuidador o de un negocio).
 * Solo si la cuenta se creó después de la visita (2 h de margen) y dentro de 30 días, nunca sobre uno mismo,
 * y una sola vez. Devuelve qué pasó para que la web no lo vuelva a mandar.
 */
export const guardarTraidoPor = mutation({
  args: { tipo: tipoV, id: v.string(), visitaEn: v.number() },
  handler: async (ctx, args) => {
    const user: any = await resolveUser(ctx);
    if (!user) return "sin_sesion" as const;
    if (user.traidoPor) return "ya_tenia" as const;
    const ahora = Date.now();
    if (!Number.isFinite(args.visitaEn) || args.visitaEn > ahora + DIA) return "fecha_invalida" as const;
    const creada = user._creationTime as number;
    if (creada < args.visitaEn - MARGEN_RELOJ) return "cuenta_anterior" as const;
    if (creada > args.visitaEn + VENTANA_ALTA) return "visita_vieja" as const;
    if (args.tipo === "cuidador") {
      const id = ctx.db.normalizeId("users", args.id);
      if (!id) return "no_existe" as const;
      if (id === user._id) return "uno_mismo" as const;
      const perfil = await ctx.db.query("sitterProfiles").withIndex("by_userId", (q: any) => q.eq("userId", id)).first();
      if (!perfil) return "no_existe" as const;
    } else {
      const id = ctx.db.normalizeId("businesses", args.id);
      if (!id) return "no_existe" as const;
      const negocio: any = await ctx.db.get(id);
      if (!negocio) return "no_existe" as const;
      if (negocio.userId === user._id) return "uno_mismo" as const;
    }
    await ctx.db.patch(user._id, {
      traidoPor: { tipo: args.tipo, id: args.id, visitaEn: args.visitaEn, guardadoEn: ahora, via: "link" },
    } as any);
    return "guardado" as const;
  },
});

// ─────────────────────────── Puntaje ───────────────────────────

export type Desglose = {
  duenos: number;
  resenas: number;
  historias: number;
  perfilCompleto: boolean;
  /** Cuidadores: DNI aprobado que cuenta (10 puntos). */
  dni?: boolean;
  productos: number;
  afiche: boolean;
  ajuste: number;
};

export type Datos = {
  tipo: Tipo;
  /** Requisitos que faltan para entrar (vacío = participa). */
  faltan: string[];
  /** Momento de cada dueño traído que cuenta (alta con mascota). */
  duenos: number[];
  resenas: number[];
  productos: number[];
  perfilCompleto: boolean;
  manuales: { motivo: "historia_ig" | "afiche" | "ajuste"; puntos: number; en: number; dia?: string }[];
  /** Cuidadores con perfil completo: cuándo lo completó (insignia "Perfil completo", nunca antes de CORTE_INSIGNIAS). */
  perfilEn?: number | null;
  /** Alta de la cuenta (cuidador) o del negocio: último desempate. */
  altaEn?: number;
  /** Cuidadores con el DNI aprobado: cuándo se aprobó (sin fecha, el inicio). Cuenta si se aprobó hasta el cierre. */
  dniEn?: number | null;
};

/** Desempate (decisión de PM 1/12): con los mismos puntos y la misma fecha, quien completó antes su perfil y después la cuenta más antigua. */
export type Desempate = { perfilEn?: number; altaEn: number };

/**
 * Puntos y momento en que llegó a ese puntaje (para desempatar: gana quien llegó primero). Puro, para las pruebas.
 * Cuidadores: 10 por dueño traído (con mascota), 5 por reseña, 5 por historia (una por día, sin tope total; PM 24/11), 5 por perfil completo,
 * 10 por el DNI aprobado (PM 2/12; si se aprobó antes del inicio, cuenta desde el inicio).
 * Negocios: 10 por dueño traído, 2 por producto (hasta 10 puntos), 5 por historia (una por día), 5 por la foto del afiche.
 */
export function calcular(d: Datos): { puntos: number; llegoEn: number; desglose: Desglose; desempate: Desempate } {
  const eventos: { en: number; puntos: number }[] = [];
  for (const en of d.duenos) eventos.push({ en, puntos: PUNTOS.dueno });
  // Una historia por día (el día de la historia; si no se cargó, el día de la carga)
  const porDia = new Map<string, number>();
  for (const h of d.manuales.filter((m) => m.motivo === "historia_ig").sort((a, b) => a.en - b.en)) {
    const dia = h.dia ?? diaBA(h.en);
    if (!porDia.has(dia)) porDia.set(dia, h.en);
  }
  for (const en of porDia.values()) eventos.push({ en, puntos: PUNTOS.historia });
  let afiche = false;
  let productos = 0;
  let resenas = 0;
  const dni = d.tipo === "cuidador" && typeof d.dniEn === "number" && d.dniEn <= FIN;
  if (dni) eventos.push({ en: Math.max(INICIO, d.dniEn as number), puntos: PUNTOS.dni });
  if (d.tipo === "cuidador") {
    for (const en of d.resenas) eventos.push({ en, puntos: PUNTOS.resena });
    resenas = d.resenas.length;
    // Llegó a esos 5 puntos cuando completó el perfil (si fue antes del inicio, al inicio)
    if (d.perfilCompleto) eventos.push({ en: Math.max(INICIO, d.perfilEn ?? INICIO), puntos: PUNTOS.perfilCompleto });
  } else {
    const prods = [...d.productos].sort((a, b) => a - b).slice(0, PUNTOS.productosMaxPuntos / PUNTOS.producto);
    for (const en of prods) eventos.push({ en, puntos: PUNTOS.producto });
    productos = prods.length;
    const a = d.manuales.filter((m) => m.motivo === "afiche").sort((x, y) => x.en - y.en)[0];
    if (a) {
      eventos.push({ en: a.en, puntos: PUNTOS.afiche });
      afiche = true;
    }
  }
  let ajuste = 0;
  for (const m of d.manuales) {
    if (m.motivo !== "ajuste") continue;
    ajuste += m.puntos;
    eventos.push({ en: m.en, puntos: m.puntos });
  }
  const puntos = Math.max(0, eventos.reduce((s, e) => s + e.puntos, 0));
  const llegoEn = eventos.length ? Math.max(...eventos.map((e) => Math.max(e.en, INICIO))) : INICIO;
  const desempate: Desempate = { altaEn: d.altaEn ?? INICIO };
  if (d.tipo === "cuidador" && d.perfilCompleto && typeof d.perfilEn === "number") desempate.perfilEn = d.perfilEn;
  return {
    puntos,
    llegoEn,
    desempate,
    desglose: {
      duenos: d.duenos.length,
      resenas,
      historias: porDia.size,
      perfilCompleto: d.tipo === "cuidador" && d.perfilCompleto,
      dni,
      productos,
      afiche,
      ajuste,
    },
  };
}

const SIN_DATO = Number.MAX_SAFE_INTEGER;
const perfilDe = (f: { desempate?: { perfilEn?: number } }) => f.desempate?.perfilEn ?? SIN_DATO;
const altaDe = (f: { desempate?: { altaEn?: number } }) => f.desempate?.altaEn ?? SIN_DATO;

/**
 * Orden del ranking: más puntos primero; con los mismos puntos, quien llegó antes a ese puntaje; si siguen empatados,
 * quien completó antes su perfil y después la cuenta más antigua (PM 1/12). El id solo si todo eso es igual.
 */
export function ordenar<T extends { puntos: number; llegoEn: number; participanteId: string; desempate?: { perfilEn?: number; altaEn?: number } }>(
  filas: T[]
): T[] {
  return [...filas].sort(
    (a, b) =>
      b.puntos - a.puntos ||
      a.llegoEn - b.llegoEn ||
      perfilDe(a) - perfilDe(b) ||
      altaDe(a) - altaDe(b) ||
      a.participanteId.localeCompare(b.participanteId)
  );
}

/**
 * Cuándo completó el perfil: la fecha de la insignia "Perfil completo" (pide foto, descripción, zona y servicio; se guarda
 * al abrir el panel o el perfil). Sin insignia (todavía no abrió el panel), la que ya quedó guardada en el ranking o,
 * si no, ahora. Nunca antes de CORTE_INSIGNIAS.
 */
export function perfilEnDe(user: any, guardada: number | null | undefined, ahora: number): number {
  const ins = ((user?.insigniasGanadas ?? []) as { id: string; en: number }[]).find((g) => g?.id === "perfil_completo");
  if (ins && Number.isFinite(ins.en)) return Math.max(ins.en, CORTE_INSIGNIAS);
  if (typeof guardada === "number" && Number.isFinite(guardada)) return Math.max(guardada, CORTE_INSIGNIAS);
  return Math.max(ahora, CORTE_INSIGNIAS);
}

const precioServicio = (s: any) => Number(s?.basePrice ?? s?.price ?? 0);

/** Dueños traídos por ese perfil que cuentan: alta dentro del plazo y con una mascota cargada (hasta el cierre). */
async function duenosTraidos(ctx: QueryCtx, participanteId: string): Promise<number[]> {
  const traidos = await ctx.db.query("users").withIndex("by_traidoPor", (q: any) => q.eq("traidoPor.id", participanteId)).collect();
  const out: number[] = [];
  for (const u of traidos as any[]) {
    if (u.isActive === false || u.deletedAt) continue;
    const alta = u._creationTime as number;
    if (!dentroDelPlazo(alta)) continue;
    const mascotas = (await ctx.db.query("pets").withIndex("by_ownerId", (q: any) => q.eq("ownerId", u._id)).collect())
      .filter((p: any) => p.isActive !== false && p._creationTime <= FIN)
      .sort((a: any, b: any) => a._creationTime - b._creationTime);
    if (!mascotas.length) continue;
    out.push(Math.max(alta, mascotas[0]._creationTime));
  }
  return out;
}

async function manualesDe(ctx: QueryCtx, tipo: Tipo, participanteId: string) {
  const filas = await ctx.db
    .query("competenciaPuntos")
    .withIndex("by_participante", (q: any) => q.eq("tipo", tipo).eq("participanteId", participanteId))
    .collect();
  return filas.map((f: any) => ({ motivo: f.motivo, puntos: f.puntos, en: f.en, dia: f.dia }));
}

/** Lo que hace falta para el puntaje de un cuidador (lee pocas filas: sus servicios, reseñas y dueños traídos). */
export async function datosCuidador(ctx: QueryCtx, user: any): Promise<Datos> {
  const perfil: any = await ctx.db.query("sitterProfiles").withIndex("by_userId", (q: any) => q.eq("userId", user._id)).first();
  const servicios = await ctx.db.query("sitterServices").withIndex("by_sitterId", (q: any) => q.eq("sitterId", user._id)).collect();
  const conPrecio = servicios.some((s: any) => s.isEnabled && precioServicio(s) > 0);
  const faltan: string[] = [];
  if (!perfil) faltan.push("perfil de cuidador");
  if (!user.avatarUrl) faltan.push("foto");
  if (!conPrecio) faltan.push("un servicio con precio");
  // El DNI ya no es requisito (PM 2/12): si está aprobado, suma (calcular)
  const dniEn = user.verificationStatus === "approved" ? (Number.isFinite(user.verificationReviewedAt) ? (user.verificationReviewedAt as number) : INICIO) : null;
  const disponibilidad = (perfil?.availability?.length ?? 0) > 0 ||
    !!(await ctx.db.query("sitterAvailability").withIndex("by_sitterId", (q: any) => q.eq("sitterId", user._id)).first());
  const perfilCompleto = !!user.avatarUrl && (perfil?.bio ?? "").trim().length >= BIO_MIN && !!user.city && conPrecio && disponibilidad;
  const resenas = (await ctx.db.query("reviews").withIndex("by_revieweeId", (q: any) => q.eq("revieweeId", user._id)).collect())
    .filter((r: any) => r.reviewerId !== user._id && !r.isReported && dentroDelPlazo(r._creationTime))
    .map((r: any) => r._creationTime as number);
  let perfilEn: number | null = null;
  if (perfilCompleto) {
    const tieneInsignia = ((user.insigniasGanadas ?? []) as any[]).some((g) => g?.id === "perfil_completo");
    const fila: any = tieneInsignia
      ? null
      : await ctx.db
          .query("competenciaRanking")
          .withIndex("by_participante", (q: any) => q.eq("tipo", "cuidador").eq("participanteId", String(user._id)))
          .first();
    // Sin insignia: lo ya guardado; si la fila de antes ya tenía el perfil completo, a más tardar cuando se calculó
    const guardada = fila?.desempate?.perfilEn ?? (fila?.desglose?.perfilCompleto ? fila.calculadoEn : undefined);
    perfilEn = perfilEnDe(user, guardada, Date.now());
  }
  return {
    tipo: "cuidador",
    faltan,
    duenos: await duenosTraidos(ctx, String(user._id)),
    resenas,
    productos: [],
    perfilCompleto,
    manuales: await manualesDe(ctx, "cuidador", String(user._id)),
    perfilEn,
    altaEn: user._creationTime as number,
    dniEn,
  };
}

/** Lo que hace falta para el puntaje de un negocio. */
export async function datosNegocio(ctx: QueryCtx, negocio: any): Promise<Datos> {
  const faltan: string[] = [];
  if (!negocio.isVerified) faltan.push("negocio aprobado");
  const productos = (await ctx.db.query("businessProducts").withIndex("by_businessId", (q: any) => q.eq("businessId", negocio._id)).collect())
    .filter((p: any) => !p.ocultoPorAdmin && p._creationTime <= FIN)
    .map((p: any) => p._creationTime as number);
  return {
    tipo: "negocio",
    faltan,
    duenos: await duenosTraidos(ctx, String(negocio._id)),
    resenas: [],
    productos,
    perfilCompleto: false,
    manuales: await manualesDe(ctx, "negocio", String(negocio._id)),
    altaEn: negocio._creationTime as number,
  };
}

const CLAVE_CALCULO = "competencia_premium_calculo";
/** Solo se reescribe una fila si cambió algo que se ve (así la cuenta de cada hora casi no escribe). */
const estable = (x: any): any =>
  Array.isArray(x) ? x.map(estable) : x && typeof x === "object" ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, estable(x[k])])) : x ?? null;
const cambio = (vieja: any, nueva: any) =>
  ["nombre", "ciudad", "puntos", "llegoEn", "puesto", "faltan", "desglose", "desempate"].some(
    (k) => JSON.stringify(estable(vieja[k])) !== JSON.stringify(estable(nueva[k]))
  );

async function leerAjuste(ctx: any, key: string) {
  return (await ctx.db.query("settings").collect()).find((s: any) => s.key === key) ?? null;
}
async function guardarAjuste(ctx: MutationCtx, key: string, value: any) {
  const fila: any = await leerAjuste(ctx, key);
  if (fila) await ctx.db.patch(fila._id, { value, updatedAt: Date.now() } as any);
  else await ctx.db.insert("settings", { key, value, updatedAt: Date.now() } as any);
}

/** Días desde el alta en los que el primer contacto cuenta (PM 24/11: casi todos se registran desde la app). */
export const DIAS_CONTACTO = 7;

/**
 * El primer cuidador o negocio al que una cuenta nueva le escribió o le pidió una reserva, en sus primeros
 * DIAS_CONTACTO días (y antes del cierre). Sirve para las altas de la app, que no pasan por el link de la web.
 */
export async function primerContacto(ctx: QueryCtx, u: any): Promise<{ tipo: Tipo; id: string; en: number } | null> {
  const hasta = Math.min((u._creationTime as number) + DIAS_CONTACTO * DIA, FIN);
  const candidatos: { tipo: Tipo; id: string; en: number }[] = [];
  const mensajes = (await ctx.db.query("messages").withIndex("by_senderId", (q: any) => q.eq("senderId", u._id)).collect())
    .filter((m: any) => m._creationTime <= hasta)
    .sort((a: any, b: any) => a._creationTime - b._creationTime);
  const vistas = new Set<string>();
  for (const m of mensajes as any[]) {
    if (!m.conversationId || vistas.has(String(m.conversationId))) continue;
    vistas.add(String(m.conversationId));
    const conv: any = await ctx.db.get(m.conversationId);
    if (!conv) continue;
    const otro = String(conv.participant1Id) === String(u._id) ? conv.participant2Id : conv.participant1Id;
    let destino: { tipo: Tipo; id: string } | null = null;
    if (conv.tiendaId) destino = { tipo: "negocio", id: String(conv.tiendaId) };
    else if (await ctx.db.query("sitterProfiles").withIndex("by_userId", (q: any) => q.eq("userId", otro)).first()) {
      destino = { tipo: "cuidador", id: String(otro) };
    } else {
      const neg: any = await ctx.db.query("businesses").withIndex("by_userId", (q: any) => q.eq("userId", otro)).first();
      if (neg) destino = { tipo: "negocio", id: String(neg._id) };
    }
    if (destino) {
      candidatos.push({ ...destino, en: m._creationTime });
      break;
    }
  }
  const reserva: any = (await ctx.db.query("bookings").withIndex("by_ownerId", (q: any) => q.eq("ownerId", u._id)).collect())
    .filter((b: any) => b._creationTime <= hasta)
    .sort((a: any, b: any) => a._creationTime - b._creationTime)[0];
  if (reserva) candidatos.push({ tipo: "cuidador", id: String(reserva.sitterId), en: reserva._creationTime });
  const reservaNegocio: any = (await ctx.db.query("businessBookings").withIndex("by_ownerId", (q: any) => q.eq("ownerId", u._id)).collect())
    .filter((b: any) => b._creationTime <= hasta)
    .sort((a: any, b: any) => a._creationTime - b._creationTime)[0];
  if (reservaNegocio) candidatos.push({ tipo: "negocio", id: String(reservaNegocio.businessId), en: reservaNegocio._creationTime });
  const validos: { tipo: Tipo; id: string; en: number }[] = [];
  for (const c of candidatos) {
    if (c.id === String(u._id)) continue;
    if (c.tipo === "negocio") {
      const nid = ctx.db.normalizeId("businesses", c.id);
      const neg: any = nid ? await ctx.db.get(nid) : null;
      if (!neg || String(neg.userId) === String(u._id)) continue;
    }
    validos.push(c);
  }
  return validos.sort((a, b) => a.en - b.en)[0] ?? null;
}

/** Cuántas filas procesa cada paso de la cuenta (cada paso es una transacción corta). */
const PAGINA = 100;

/** Las cuentas nuevas todavía en su ventana de contacto (o en el día siguiente): las viejas ya quedaron como estaban. */
const desdeContacto = (ahora: number) => Math.max(INICIO, ahora - (DIAS_CONTACTO + 1) * DIA);

/** Un paso: anota "quién lo trajo" por primer contacto en hasta PAGINA cuentas nuevas que no llegaron por un link. */
export const asignarContactosPagina = internalMutation({
  args: { cursor: v.union(v.string(), v.null()) },
  handler: async (ctx, args) => {
    const ahora = Date.now();
    const res = await ctx.db
      .query("users")
      .withIndex("by_creation_time", (q: any) => q.gte("_creationTime", desdeContacto(ahora)).lte("_creationTime", FIN))
      .paginate({ numItems: PAGINA, cursor: args.cursor });
    let asignadas = 0;
    for (const u of res.page as any[]) {
      if (u.traidoPor || u.isActive === false || u.deletedAt) continue;
      const c = await primerContacto(ctx, u);
      if (!c) continue;
      await ctx.db.patch(u._id, { traidoPor: { tipo: c.tipo, id: c.id, visitaEn: c.en, guardadoEn: ahora, via: "contacto" } } as any);
      asignadas++;
    }
    return { asignadas, cursor: res.continueCursor, fin: res.isDone };
  },
});

/** La fila del ranking de un participante (sin puesto), o null si ya no participa (cuenta dada de baja). */
async function filaDe(ctx: QueryCtx, tipo: Tipo, participanteId: string) {
  if (tipo === "cuidador") {
    const uid = ctx.db.normalizeId("users", participanteId);
    const u: any = uid ? await ctx.db.get(uid) : null;
    if (!u || u.isActive === false || u.deletedAt) return null;
    if (!(await ctx.db.query("sitterProfiles").withIndex("by_userId", (q: any) => q.eq("userId", u._id)).first())) return null;
    const d = await datosCuidador(ctx, u);
    return { tipo, participanteId, nombre: u.name ?? "", ciudad: u.city ?? "", faltan: d.faltan, ...calcular(d) };
  }
  const nid = ctx.db.normalizeId("businesses", participanteId);
  const b: any = nid ? await ctx.db.get(nid) : null;
  if (!b || b.isActive === false || b.deletedAt) return null;
  const d = await datosNegocio(ctx, b);
  return { tipo, participanteId, nombre: b.businessName ?? "", ciudad: b.city ?? "", faltan: d.faltan, ...calcular(d) };
}

/** Guarda la fila (o la borra si ya no participa). Mantiene el puesto: lo pone ponerPuestos. */
async function guardarFila(ctx: MutationCtx, tipo: Tipo, participanteId: string, ahora: number) {
  const f = await filaDe(ctx, tipo, participanteId);
  const vieja: any = await ctx.db
    .query("competenciaRanking")
    .withIndex("by_participante", (q: any) => q.eq("tipo", tipo).eq("participanteId", participanteId))
    .first();
  if (!f) {
    if (vieja) await ctx.db.delete(vieja._id);
    return false;
  }
  const doc: any = {
    tipo, participanteId, nombre: f.nombre, ciudad: f.ciudad, puntos: f.puntos, llegoEn: f.llegoEn, faltan: f.faltan,
    desglose: f.desglose, desempate: f.desempate, calculadoEn: ahora,
  };
  if (!vieja) await ctx.db.insert("competenciaRanking", doc);
  else if (cambio(vieja, { ...doc, puesto: vieja.puesto })) await ctx.db.replace(vieja._id, { ...doc, ...(vieja.puesto ? { puesto: vieja.puesto } : {}) });
  return true;
}

/** Un paso: recalcula las filas de hasta PAGINA cuidadores (perfiles) o negocios. */
export const calcularPagina = internalMutation({
  args: { tipo: tipoV, cursor: v.union(v.string(), v.null()) },
  handler: async (ctx, args) => {
    const ahora = Date.now();
    const res =
      args.tipo === "cuidador"
        ? await ctx.db.query("sitterProfiles").paginate({ numItems: PAGINA, cursor: args.cursor })
        : await ctx.db.query("businesses").paginate({ numItems: PAGINA, cursor: args.cursor });
    let filas = 0;
    for (const doc of res.page as any[]) {
      const id = args.tipo === "cuidador" ? String(doc.userId) : String(doc._id);
      if (await guardarFila(ctx, args.tipo, id, ahora)) filas++;
    }
    return { filas, cursor: res.continueCursor, fin: res.isDone };
  },
});

/** Puesto solo entre los que cumplen los requisitos; borra filas de participantes que ya no están. */
async function ponerPuestos(ctx: MutationCtx, ahora: number) {
  const filas: any[] = [];
  for (const f of (await ctx.db.query("competenciaRanking").collect()) as any[]) {
    const id = f.tipo === "cuidador" ? ctx.db.normalizeId("users", f.participanteId) : ctx.db.normalizeId("businesses", f.participanteId);
    const doc: any = id ? await ctx.db.get(id) : null;
    if (!doc || doc.isActive === false || doc.deletedAt) await ctx.db.delete(f._id);
    else filas.push(f);
  }
  const puestos = new Map<string, number>();
  for (const tipo of ["cuidador", "negocio"] as Tipo[]) {
    ordenar(filas.filter((f) => f.tipo === tipo && f.faltan.length === 0)).forEach((f, i) => puestos.set(String(f._id), i + 1));
  }
  for (const f of filas) {
    const p = puestos.get(String(f._id));
    if ((f.puesto ?? null) !== (p ?? null)) await ctx.db.patch(f._id, { puesto: p, calculadoEn: ahora } as any);
  }
  await guardarAjuste(ctx, CLAVE_CALCULO, ahora);
  return { cuidadores: filas.filter((f) => f.tipo === "cuidador").length, negocios: filas.filter((f) => f.tipo === "negocio").length };
}

export const ponerPuestosAhora = internalMutation({
  args: {},
  handler: (ctx) => ponerPuestos(ctx, Date.now()),
});

/** Después de una carga a mano: recalcula a ese participante y los puestos, al momento. */
async function recalcularUno(ctx: MutationCtx, tipo: Tipo, participanteId: string) {
  const ahora = Date.now();
  await guardarFila(ctx, tipo, participanteId, ahora);
  await ponerPuestos(ctx, ahora);
}

/**
 * La cuenta de cada hora (cron), en pasos cortos: primero "quién lo trajo" por primer contacto, después las filas de
 * cuidadores y negocios, y al final los puestos. Corre desde el día anterior al inicio hasta un día después del cierre.
 */
export const recalcular = internalAction({
  args: { siempre: v.optional(v.boolean()) },
  handler: async (ctx, args): Promise<any> => {
    const ahora = Date.now();
    if (!args.siempre && (ahora < INICIO - DIA || ahora > FIN + DIA)) return { fueraDePlazo: true };
    return await recalcularTodo(ctx);
  },
});

async function recalcularTodo(ctx: any): Promise<any> {
    let porContacto = 0;
    let cursor: string | null = null;
    for (;;) {
      const r: any = await ctx.runMutation(internal.competencia.asignarContactosPagina, { cursor });
      porContacto += r.asignadas;
      if (r.fin) break;
      cursor = r.cursor;
    }
    for (const tipo of ["cuidador", "negocio"] as Tipo[]) {
      cursor = null;
      for (;;) {
        const r: any = await ctx.runMutation(internal.competencia.calcularPagina, { tipo, cursor });
        if (r.fin) break;
        cursor = r.cursor;
      }
    }
    const p: any = await ctx.runMutation(internal.competencia.ponerPuestosAhora, {});
    return { ...p, porContacto };
}

async function requerirAdmin(ctx: any) {
  const user: any = await resolveUser(ctx);
  if (!user || !isAdmin(user)) throw new ConvexError("Solo administradores");
  return user;
}

/** Admin: el ranking guardado, con los puntos cargados a mano. */
export const ranking = query({
  args: { tipo: tipoV },
  handler: async (ctx, args) => {
    await requerirAdmin(ctx);
    const filas = (await ctx.db.query("competenciaRanking").collect()).filter((f: any) => f.tipo === args.tipo);
    const manuales = (await ctx.db.query("competenciaPuntos").collect()).filter((m: any) => m.tipo === args.tipo);
    const orden = [...filas].sort((a: any, b: any) =>
      (a.puesto ?? 1e9) - (b.puesto ?? 1e9) || b.puntos - a.puntos || String(a.nombre).localeCompare(String(b.nombre))
    );
    return {
      inicio: INICIO,
      fin: FIN,
      top: TOP[args.tipo],
      calculadoEn: ((await leerAjuste(ctx, CLAVE_CALCULO)) as any)?.value ?? null,
      filas: orden.map((f: any) => ({
        ...f,
        manuales: manuales
          .filter((m: any) => m.participanteId === f.participanteId)
          .map((m: any) => ({ _id: m._id, motivo: m.motivo, puntos: m.puntos, nota: m.nota ?? null, dia: m.dia ?? null, en: m.en })),
      })),
    };
  },
});

/** Admin: los dueños que trajo un participante (para revisar si parecen cuentas reales). */
export const traidosDe = query({
  args: { participanteId: v.string() },
  handler: async (ctx, args) => {
    await requerirAdmin(ctx);
    const traidos = await ctx.db.query("users").withIndex("by_traidoPor", (q: any) => q.eq("traidoPor.id", args.participanteId)).collect();
    const out = [];
    for (const u of traidos as any[]) {
      const mascotas = (await ctx.db.query("pets").withIndex("by_ownerId", (q: any) => q.eq("ownerId", u._id)).collect()).filter(
        (p: any) => p.isActive !== false
      );
      out.push({
        nombre: u.name ?? "",
        email: u.email ?? "",
        altaEn: u._creationTime,
        mascotas: mascotas.length,
        via: u.traidoPor?.via ?? "link",
        cuenta: dentroDelPlazo(u._creationTime) && mascotas.length > 0 && u.isActive !== false,
      });
    }
    return out.sort((a, b) => a.altaEn - b.altaEn);
  },
});

/** Admin (Growth): historia de IG (una por día), foto del afiche o un ajuste (puede ser negativo, con nota). */
export const cargarPuntos = mutation({
  args: {
    tipo: tipoV, participanteId: v.string(), motivo: motivoV, puntos: v.optional(v.number()), nota: v.optional(v.string()),
    dia: v.optional(v.string()), // historias: AAAA-MM-DD (Buenos Aires); sin dato, hoy
  },
  handler: async (ctx, args) => {
    const admin = await requerirAdmin(ctx);
    const ok = args.tipo === "cuidador" ? ctx.db.normalizeId("users", args.participanteId) : ctx.db.normalizeId("businesses", args.participanteId);
    if (!ok || !(await ctx.db.get(ok))) throw new ConvexError("No encuentro ese participante");
    if (args.motivo === "afiche" && args.tipo !== "negocio") throw new ConvexError("La foto del afiche es solo para negocios");
    const nota = (args.nota ?? "").trim().slice(0, 200) || undefined;
    if ((args.motivo === "historia_ig" || args.motivo === "afiche") && !nota) {
      throw new ConvexError("Poné en la nota el @ de Instagram, así se sabe de quién es");
    }
    let dia: string | undefined;
    if (args.motivo === "historia_ig") {
      dia = (args.dia ?? diaBA(Date.now())).trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || dia < PRIMER_DIA || dia > ULTIMO_DIA) {
        throw new ConvexError("La historia tiene que ser del 26/11 al 24/12");
      }
    }
    let puntos: number;
    if (args.motivo === "historia_ig") puntos = PUNTOS.historia;
    else if (args.motivo === "afiche") puntos = PUNTOS.afiche;
    else {
      puntos = Math.trunc(Number(args.puntos ?? 0));
      if (!puntos || Math.abs(puntos) > 100) throw new ConvexError("El ajuste va de -100 a 100 puntos, sin cero");
      if (!nota) throw new ConvexError("Un ajuste necesita una nota (por qué)");
    }
    const previas = await manualesDe(ctx, args.tipo, args.participanteId);
    const clave = (s?: string | null) => String(s ?? "").toLowerCase().replace(/\s+/g, " ").trim();
    const todas = await ctx.db
      .query("competenciaPuntos")
      .withIndex("by_participante", (q: any) => q.eq("tipo", args.tipo).eq("participanteId", args.participanteId))
      .collect();
    if (args.motivo !== "ajuste" && todas.some((m: any) => m.motivo === args.motivo && clave(m.nota) === clave(nota))) {
      throw new ConvexError("Esa carga ya está (mismo tipo y misma nota)");
    }
    if (dia && previas.some((m) => m.motivo === "historia_ig" && (m.dia ?? diaBA(m.en)) === dia)) {
      throw new ConvexError(`Ya tiene una historia del ${dia.slice(8, 10)}/${dia.slice(5, 7)}: suma una por día`);
    }
    if (args.motivo === "afiche" && previas.some((m) => m.motivo === "afiche")) throw new ConvexError("Ya tiene la foto del afiche cargada");
    await ctx.db.insert("competenciaPuntos", {
      tipo: args.tipo, participanteId: args.participanteId, motivo: args.motivo, puntos, nota, ...(dia ? { dia } : {}), cargadoPor: admin._id, en: Date.now(),
    } as any);
    await recalcularUno(ctx, args.tipo, args.participanteId);
    return { puntos };
  },
});

/**
 * Historia de IG que sumó el bot (convex/concursoIg.ts): mismas reglas que la carga a mano (una por día, del 26/11 al
 * 24/12). Devuelve false si ese día ya tenía una historia. Queda cargada a nombre del propio participante (cuidador) o
 * del dueño del negocio, con la nota "@usuario (bot)".
 */
export async function sumarHistoriaBot(ctx: MutationCtx, tipo: Tipo, participanteId: string, dia: string, nota: string): Promise<boolean> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || dia < PRIMER_DIA || dia > ULTIMO_DIA) return false;
  const previas = await manualesDe(ctx, tipo, participanteId);
  if (previas.some((m) => m.motivo === "historia_ig" && (m.dia ?? diaBA(m.en)) === dia)) return false;
  let cargadoPor: any;
  if (tipo === "cuidador") cargadoPor = ctx.db.normalizeId("users", participanteId);
  else {
    const nid = ctx.db.normalizeId("businesses", participanteId);
    const b: any = nid ? await ctx.db.get(nid) : null;
    cargadoPor = b?.userId;
  }
  if (!cargadoPor) return false;
  await ctx.db.insert("competenciaPuntos", {
    tipo, participanteId, motivo: "historia_ig", puntos: PUNTOS.historia, nota: nota.slice(0, 200), dia, cargadoPor, en: Date.now(),
  } as any);
  await recalcularUno(ctx, tipo, participanteId);
  return true;
}

export const borrarPuntos = mutation({
  args: { id: v.id("competenciaPuntos") },
  handler: async (ctx, args) => {
    await requerirAdmin(ctx);
    const fila: any = await ctx.db.get(args.id);
    if (!fila) return null;
    await ctx.db.delete(args.id);
    await recalcularUno(ctx, fila.tipo, fila.participanteId);
    return null;
  },
});

/** Admin: recalcular ahora (sin esperar la hora). Corre en segundo plano: en un minuto está al día. */
export const recalcularAhora = mutation({
  args: {},
  handler: async (ctx) => {
    await requerirAdmin(ctx);
    await ctx.scheduler.runAfter(0, internal.competencia.recalcular, { siempre: true });
    return { programado: true };
  },
});

/**
 * El puntaje propio (para "Tu puntaje" en el panel, 1.0.15): puntos al momento, requisitos que faltan y el puesto
 * de la última cuenta de la hora. Sin datos de otros.
 */
export const miPuntaje = query({
  args: { tipo: tipoV },
  handler: async (ctx, args) => {
    const user: any = await resolveUser(ctx);
    if (!user) return null;
    let datos: Datos;
    let participanteId: string;
    if (args.tipo === "cuidador") {
      datos = await datosCuidador(ctx, user);
      participanteId = String(user._id);
    } else {
      const negocio: any = await ctx.db.query("businesses").withIndex("by_userId", (q: any) => q.eq("userId", user._id)).first();
      if (!negocio) return null;
      datos = await datosNegocio(ctx, negocio);
      participanteId = String(negocio._id);
    }
    const r = calcular(datos);
    const fila: any = await ctx.db
      .query("competenciaRanking")
      .withIndex("by_participante", (q: any) => q.eq("tipo", args.tipo).eq("participanteId", participanteId))
      .first();
    const ahora = Date.now();
    return {
      estado: ahora < INICIO ? ("antes" as const) : ahora > FIN ? ("cerrada" as const) : ("abierta" as const),
      inicio: INICIO,
      fin: FIN,
      top: TOP[args.tipo],
      puntos: r.puntos,
      desglose: r.desglose,
      faltan: datos.faltan,
      puesto: datos.faltan.length === 0 ? fila?.puesto ?? null : null,
      puestoCalculadoEn: ((await leerAjuste(ctx, CLAVE_CALCULO)) as any)?.value ?? null,
      linkId: participanteId,
    };
  },
});

// ─────────────────────────── Aviso ───────────────────────────

export const TIPO_AVISO = "competencia_premium";
export const AVISO = {
  cuidador: {
    titulo: "Ganá 2 meses de Destacado gratis",
    texto:
      "Los 20 cuidadores con más puntos al 24/12 aparecen arriba en su barrio por 2 meses, sin costo. Sumás cuando tus clientes se registran en PawPal, cargan a su mascota y te escriben o te reservan por la app, con reseñas, con tu DNI aprobado y con una historia por día que mencione a @pawpal.lat. Es gratis de verdad: no te pedimos tarjeta ni te cobramos nada cuando termina.",
    link: "/sitter/dashboard",
  },
  negocio: {
    titulo: "2 meses de Negocio Premium gratis",
    texto:
      "Los 10 negocios con más puntos al 24/12 tienen un banner fijo en su barrio por 2 meses, sin costo. Sumás cuando tus clientes se registran en PawPal, cargan a su mascota y te escriben por la app, cargando productos y con una historia por día que mencione a @pawpal.lat. Es gratis de verdad: no te pedimos tarjeta ni te cobramos nada cuando termina.",
    link: "/business/dashboard",
  },
} as const;
export const MAILS_POR_DIA = 20;
const CLAVE = "competencia_premium_aviso";
const HORA_UTC = 15; // 12:00 en Buenos Aires

/** El aviso sale el jueves 26/11 a las 12:00 de Buenos Aires (no antes de que empiece la competencia). */
export const AVISO_DESDE = Date.UTC(2026, 10, 26, HORA_UTC, 0, 0);

export function proximoMediodia(ahora: number): number {
  const d = new Date(ahora);
  const hoy = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), HORA_UTC, 0, 0);
  return hoy > ahora ? hoy : hoy + DIA;
}

const filaClave = (ctx: any) => leerAjuste(ctx, CLAVE);
const guardarClave = (ctx: MutationCtx, value: any) => guardarAjuste(ctx, CLAVE, value);

/** Campanita + push a cada cuidador con servicio y a cada negocio aprobado, una vez (marca: el tipo de la campanita). */
async function correrAviso(ctx: MutationCtx, dryRun: boolean) {
  const r = { dryRun, cuidadores: 0, negocios: 0, conPush: 0, yaAvisados: 0, colaMail: 0, cerrada: false };
  // Pasado el cierre ya no tiene sentido avisar (por si el envío quedó programado y se corre tarde)
  if (Date.now() > FIN) return { ...r, cerrada: true };
  const cola: { userId: string; conPush: boolean }[] = [];
  const destinatarios: { userId: Id<"users">; tipo: Tipo }[] = [];
  const vistos = new Set<string>();
  const servicios = await ctx.db.query("sitterServices").collect();
  for (const s of servicios as any[]) {
    if (!s.isEnabled || precioServicio(s) <= 0 || vistos.has(String(s.sitterId))) continue;
    vistos.add(String(s.sitterId));
    destinatarios.push({ userId: s.sitterId, tipo: "cuidador" });
  }
  const negocios = await ctx.db.query("businesses").withIndex("by_isVerified", (q: any) => q.eq("isVerified", true)).collect();
  for (const b of negocios as any[]) destinatarios.push({ userId: b.userId, tipo: "negocio" });
  for (const dst of destinatarios) {
    const u: any = await ctx.db.get(dst.userId);
    if (!u || u.isActive === false || u.deletedAt) continue;
    const previas = await ctx.db.query("notifications").withIndex("by_userId", (q: any) => q.eq("userId", dst.userId)).collect();
    if (previas.some((n: any) => n.type === `${TIPO_AVISO}_${dst.tipo}`)) {
      r.yaAvisados++;
      continue;
    }
    const token = await ctx.db.query("pushTokens").withIndex("by_userId", (q: any) => q.eq("userId", dst.userId)).first();
    if (token) r.conPush++;
    if (dst.tipo === "cuidador") r.cuidadores++;
    else r.negocios++;
    if (dst.tipo === "cuidador" && !deBaja(previas) && typeof u.email === "string" && u.email.includes("@")) {
      cola.push({ userId: String(dst.userId), conPush: !!token });
    }
    if (dryRun) continue;
    const a = AVISO[dst.tipo];
    await ctx.db.insert("notifications", {
      userId: dst.userId, title: a.titulo, body: a.texto, type: `${TIPO_AVISO}_${dst.tipo}`, link: a.link, isRead: false, updatedAt: Date.now(),
    } as any);
    await programarPush(ctx, { userId: dst.userId, title: a.titulo, body: a.texto, link: a.link, grupo: TIPO_AVISO });
  }
  // Mail: primero los que no tienen push
  cola.sort((a, b) => Number(a.conPush) - Number(b.conPush));
  r.colaMail = cola.length;
  if (!dryRun) {
    const fila: any = await filaClave(ctx);
    const previa: string[] = fila?.value?.colaMail ?? [];
    const yaMandados = new Set<string>(fila?.value?.mailMandados ?? []);
    const nueva = [...previa, ...cola.map((c) => c.userId).filter((id) => !previa.includes(id) && !yaMandados.has(id))];
    await guardarClave(ctx, { ...(fila?.value ?? {}), colaMail: nueva, corridas: [...(fila?.value?.corridas ?? []), { ...r, at: new Date().toISOString() }] });
    await ctx.scheduler.runAfter(0, internal.competencia.mandarTandaMail, {});
  }
  return r;
}

export const mandarAviso = internalMutation({
  args: { dryRun: v.optional(v.boolean()) },
  handler: (ctx, args) => correrAviso(ctx, !!args.dryRun),
});

export const contarAviso = internalMutation({
  args: {},
  handler: (ctx) => correrAviso(ctx, true),
});

/** Saca hasta 20 mails de la cola, los manda (dentro del cupo "otros") y se vuelve a programar para el día siguiente. */
export const mandarTandaMail = internalMutation({
  args: {},
  handler: async (ctx) => {
    const fila: any = await filaClave(ctx);
    const cola: string[] = fila?.value?.colaMail ?? [];
    const mandados: string[] = fila?.value?.mailMandados ?? [];
    const ahora = Date.now();
    if (ahora > FIN) {
      await guardarClave(ctx, { ...(fila?.value ?? {}), colaMail: [], sinMandarAlCierre: cola.length });
      return { cerrada: true, quedaban: cola.length };
    }
    const tanda = cola.slice(0, MAILS_POR_DIA);
    for (const id of tanda) {
      const uid = ctx.db.normalizeId("users", id);
      const u: any = uid ? await ctx.db.get(uid) : null;
      if (!u || u.isActive === false || u.deletedAt || typeof u.email !== "string") continue;
      await ctx.scheduler.runAfter(0, internal.competencia.mandarMail, { to: u.email, nombre: String(u.name ?? "").split(" ")[0] });
    }
    const resto = cola.slice(tanda.length);
    const value: any = { ...(fila?.value ?? {}), colaMail: resto, mailMandados: [...mandados, ...tanda], ultimaTanda: ahora };
    if (resto.length) {
      value.proximaTanda = proximoMediodia(ahora + HORA);
      await ctx.scheduler.runAt(value.proximaTanda, internal.competencia.mandarTandaMail, {});
    } else delete value.proximaTanda;
    await guardarClave(ctx, value);
    return { mandados: tanda.length, quedan: resto.length };
  },
});

const esc = (s: string) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** El mail a cuidadores (puro, para las pruebas). El nombre lo escribe la gente: va escapado. */
export function armarMail(nombre: string) {
  const appUrl = process.env.APP_URL ?? "https://pawpal.lat";
  const hola = nombre ? `Hola ${esc(nombre)} 👋` : "Hola 👋";
  return {
    subject: "Ganá 2 meses de Destacado gratis en PawPal",
    html: template({
      preheader: "Concurso navideño: los 20 cuidadores con más puntos al 24/12 aparecen arriba en su barrio por 2 meses, sin costo.",
      title: "Ganá 2 meses de Destacado gratis",
      greeting: hola,
      lines: [
        "Es el concurso navideño de PawPal: del 26/11 al 24/12 sumás puntos. Los <strong>20 cuidadores con más puntos</strong> aparecen arriba en Explorar en su barrio del 25/12 al 25/2, sin costo.",
        "Cómo sumás: <strong>10 puntos</strong> por cada dueño nuevo que se registra en PawPal (en la app o en la web), carga a su mascota y te escribe o te pide una reserva a vos primero; <strong>5</strong> por cada reseña; <strong>5</strong> por cada día en que subas una historia de Instagram que mencione a @pawpal.lat (una por día, todos los días que quieras); <strong>5</strong> si tu perfil está completo (foto, descripción, zona, un servicio con precio y días disponibles); y <strong>10</strong> si tu DNI está aprobado (lo subís desde tu perfil).",
        "Para participar necesitás foto y un servicio con precio. Cada lunes te avisamos en la app cuántos puntos tenés y en qué puesto vas.",
        "Mandales a tus clientes el link de tu perfil (botón Compartir de tu panel) y pediles que te escriban o te reserven por PawPal.",
        "<strong>Es gratis de verdad:</strong> no te pedimos tarjeta ni te cobramos nada. El 25/2 el Destacado se termina solo; a mediados de febrero te avisamos y, si querés seguir, decidís vos.",
      ],
      ctaLabel: "Ver las bases",
      ctaUrl: `${appUrl}/competencia`,
      footerNote: `¿Dudas? Respondé este mail o escribinos a ${SOPORTE}. ${PIE_BAJA}`,
    }),
  };
}

export const mandarMail = internalAction({
  args: { to: v.string(), nombre: v.string() },
  handler: async (ctx, args) => {
    const { subject, html } = armarMail(args.nombre);
    await callResendConCupo(ctx, "competencia_premium", args.to, subject, html, SOPORTE);
  },
});

/** Programa el aviso para el 26/11 a las 12:00 de Buenos Aires, o el mediodía siguiente si ya pasó (o `cuando`). Correrlo de nuevo no programa un segundo envío. */
export const programarAviso = internalMutation({
  args: { cuando: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const ahora = Date.now();
    const cuando = Math.max(args.cuando ?? Math.max(proximoMediodia(ahora), AVISO_DESDE), ahora);
    const fila: any = await filaClave(ctx);
    if (fila?.value?.jobId) {
      const job: any = await ctx.db.system.get(fila.value.jobId);
      if (job && ["pending", "inProgress", "success"].includes(job.state?.kind)) {
        return { yaEstaba: true, cuando: new Date(fila.value.cuando).toISOString(), estado: job.state.kind };
      }
    }
    const jobId = await ctx.scheduler.runAt(cuando, internal.competencia.mandarAviso, {});
    await guardarClave(ctx, { ...(fila?.value ?? {}), jobId, cuando });
    return { programado: true, cuando: new Date(cuando).toISOString() };
  },
});

export const estadoAviso = internalQuery({
  args: {},
  handler: async (ctx) => {
    const fila: any = await filaClave(ctx);
    if (!fila) return { programado: false };
    const job: any = fila.value?.jobId ? await ctx.db.system.get(fila.value.jobId) : null;
    return {
      programado: !!fila.value?.jobId,
      cuando: fila.value?.cuando ? new Date(fila.value.cuando).toISOString() : null,
      estado: job?.state?.kind ?? null,
      corridas: fila.value?.corridas ?? [],
      colaMail: (fila.value?.colaMail ?? []).length,
      mailMandados: (fila.value?.mailMandados ?? []).length,
      proximaTanda: fila.value?.proximaTanda ? new Date(fila.value.proximaTanda).toISOString() : null,
    };
  },
});

// ─────────────────────────── Recordatorio (PM 1/12) ───────────────────────────
// Campanita + push, sin mail (el cupo de mails está tomado por la cola del aviso). Dos textos:
//  - a los cuidadores a los que solo les falta el DNI verificado (y no lo tienen en revisión): que lo suban;
//  - a los que ya participan: cómo sumar antes del cierre.
// Una sola vez por cuenta (marca: el tipo de la campanita). Lee el ranking guardado (se recalcula cada hora).

export const RECORDATORIO = {
  dni: {
    tipo: `${TIPO_AVISO}_recordatorio_dni`,
    titulo: "Sumá 10 puntos con tu DNI",
    texto:
      "Estás compitiendo por 2 meses de Destacado gratis. Subí tu DNI desde tu perfil antes del 24/12: cuando lo aprobamos, sumás 10 puntos. No te cobramos nada, ni ahora ni cuando termina.",
    link: "/sitter/profile",
  },
  participa: {
    tipo: `${TIPO_AVISO}_recordatorio_participa`,
    titulo: "Sumá puntos antes del 24/12",
    texto:
      "Estás compitiendo por 2 meses de Destacado gratis. Sumás 10 puntos por cada cliente nuevo que se registra en PawPal, carga a su mascota y te escribe o te reserva a vos primero; 5 por cada reseña; y 5 por cada día que subas una historia que mencione a @pawpal.lat. Mandales el link de tu perfil (botón Compartir de tu panel). No te cobramos nada, ni ahora ni cuando termina.",
    link: "/competencia",
  },
} as const;
const CLAVE_RECORDATORIO = "competencia_premium_recordatorio";

/** Qué recordatorio le toca a una fila del ranking (puro, para las pruebas). */
export function recordatorioPara(fila: { tipo: string; faltan: string[] }, verificationStatus: string | undefined): "dni" | "participa" | "dni_en_revision" | null {
  if (fila.tipo !== "cuidador") return null;
  if (fila.faltan.length === 0) return "participa";
  if (fila.faltan.length === 1 && fila.faltan[0] === "DNI verificado") {
    return verificationStatus === "pending" ? "dni_en_revision" : "dni";
  }
  return null;
}

async function correrRecordatorio(ctx: MutationCtx, dryRun: boolean) {
  const r = { dryRun, dni: 0, participa: 0, dniEnRevision: 0, conPush: 0, yaAvisados: 0, cerrada: false };
  if (Date.now() > FIN) return { ...r, cerrada: true };
  const filas = (await ctx.db.query("competenciaRanking").collect()) as any[];
  for (const f of filas) {
    if (f.tipo !== "cuidador") continue;
    const uid = ctx.db.normalizeId("users", f.participanteId);
    const u: any = uid ? await ctx.db.get(uid) : null;
    if (!uid || !u || u.isActive === false || u.deletedAt) continue;
    const cual = recordatorioPara(f, u.verificationStatus);
    if (!cual) continue;
    if (cual === "dni_en_revision") {
      r.dniEnRevision++;
      continue;
    }
    const t = RECORDATORIO[cual];
    const previas = await ctx.db.query("notifications").withIndex("by_userId", (q: any) => q.eq("userId", uid)).collect();
    if (previas.some((n: any) => n.type === t.tipo)) {
      r.yaAvisados++;
      continue;
    }
    if (await ctx.db.query("pushTokens").withIndex("by_userId", (q: any) => q.eq("userId", uid)).first()) r.conPush++;
    r[cual]++;
    if (dryRun) continue;
    await ctx.db.insert("notifications", {
      userId: uid, title: t.titulo, body: t.texto, type: t.tipo, link: t.link, isRead: false, updatedAt: Date.now(),
    } as any);
    await programarPush(ctx, { userId: uid, title: t.titulo, body: t.texto, link: t.link, grupo: TIPO_AVISO });
  }
  if (!dryRun) {
    const fila: any = await leerAjuste(ctx, CLAVE_RECORDATORIO);
    await guardarAjuste(ctx, CLAVE_RECORDATORIO, { ...(fila?.value ?? {}), corridas: [...(fila?.value?.corridas ?? []), { ...r, at: new Date().toISOString() }] });
  }
  return r;
}

export const mandarRecordatorio = internalMutation({
  args: { dryRun: v.optional(v.boolean()) },
  handler: (ctx, args) => correrRecordatorio(ctx, !!args.dryRun),
});

export const contarRecordatorio = internalMutation({
  args: {},
  handler: (ctx) => correrRecordatorio(ctx, true),
});

/** Programa el recordatorio para el próximo mediodía de Buenos Aires (o `cuando`). Correrlo de nuevo no programa otro. */
export const programarRecordatorio = internalMutation({
  args: { cuando: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const ahora = Date.now();
    const cuando = Math.max(args.cuando ?? proximoMediodia(ahora), ahora);
    const fila: any = await leerAjuste(ctx, CLAVE_RECORDATORIO);
    if (fila?.value?.jobId) {
      const job: any = await ctx.db.system.get(fila.value.jobId);
      if (job && ["pending", "inProgress", "success"].includes(job.state?.kind)) {
        return { yaEstaba: true, cuando: new Date(fila.value.cuando).toISOString(), estado: job.state.kind };
      }
    }
    // Antes, el ranking al día (lee el perfil completo con la fecha nueva)
    await ctx.scheduler.runAfter(0, internal.competencia.recalcular, { siempre: true });
    const jobId = await ctx.scheduler.runAt(cuando, internal.competencia.mandarRecordatorio, {});
    await guardarAjuste(ctx, CLAVE_RECORDATORIO, { ...(fila?.value ?? {}), jobId, cuando });
    return { programado: true, cuando: new Date(cuando).toISOString() };
  },
});

export const estadoRecordatorio = internalQuery({
  args: {},
  handler: async (ctx) => {
    const fila: any = await leerAjuste(ctx, CLAVE_RECORDATORIO);
    if (!fila) return { programado: false };
    const job: any = fila.value?.jobId ? await ctx.db.system.get(fila.value.jobId) : null;
    return {
      programado: !!fila.value?.jobId,
      cuando: fila.value?.cuando ? new Date(fila.value.cuando).toISOString() : null,
      estado: job?.state?.kind ?? null,
      corridas: fila.value?.corridas ?? [],
    };
  },
});

async function sinInsignia(ctx: QueryCtx, filas: any[]) {
  let n = 0;
  for (const f of filas) {
    if (!f.desglose?.perfilCompleto) continue;
    const uid = ctx.db.normalizeId("users", f.participanteId);
    const u: any = uid ? await ctx.db.get(uid) : null;
    if (u && !((u.insigniasGanadas ?? []) as any[]).some((g) => g?.id === "perfil_completo")) n++;
  }
  return n;
}

/**
 * Solo lectura, sin nombres: cuántos participan por puntaje, cuántos empatan y cómo queda el corte (el último puesto
 * que gana y el primero que queda afuera), con la fecha del perfil y del alta. Para Producto y Marketing.
 */
export const resumenRanking = internalQuery({
  args: {},
  handler: async (ctx) => {
    const filas = (await ctx.db.query("competenciaRanking").collect()) as any[];
    const out: any = { calculadoEn: ((await leerAjuste(ctx, CLAVE_CALCULO)) as any)?.value ?? null };
    for (const tipo of ["cuidador", "negocio"] as Tipo[]) {
      const todas = filas.filter((f) => f.tipo === tipo);
      const dentro = ordenar(todas.filter((f) => f.faltan.length === 0));
      const porPuntos: Record<string, number> = {};
      for (const f of dentro) porPuntos[f.puntos] = (porPuntos[f.puntos] ?? 0) + 1;
      const iso = (ms: any) => (typeof ms === "number" && ms < SIN_DATO ? new Date(ms).toISOString() : null);
      const corte = (i: number) =>
        dentro[i]
          ? { puesto: i + 1, puntos: dentro[i].puntos, llegoEn: iso(dentro[i].llegoEn), perfilEn: iso(dentro[i].desempate?.perfilEn), altaEn: iso(dentro[i].desempate?.altaEn) }
          : null;
      out[tipo] = {
        filas: todas.length,
        participan: dentro.length,
        soloFaltaDni: todas.filter((f) => f.faltan.length === 1 && f.faltan[0] === "DNI verificado").length,
        conDni: dentro.filter((f) => f.desglose?.dni).length,
        porPuntos,
        sinDesempate: dentro.filter((f) => !f.desempate).length,
        conPerfilEn: dentro.filter((f) => typeof f.desempate?.perfilEn === "number").length,
        perfilAntesDelCorte: dentro.filter((f) => f.desempate?.perfilEn === CORTE_INSIGNIAS).length,
        perfilSinInsignia: tipo === "cuidador" ? await sinInsignia(ctx, dentro) : 0,
        ultimoQueGana: corte(TOP[tipo] - 1),
        primeroAfuera: corte(TOP[tipo]),
      };
    }
    return out;
  },
});

// ─────────────────────────── Concurso navideño: tus puntos y tu puesto (PM 2/12) ───────────────────────────
// Campanita + push, sin mail (el cupo de mails es chico): a cada participante con puesto, sus puntos y su puesto.
// Sale el jueves 3/12 (con la noticia de que el concurso se estiró) y los lunes 7, 14 y 21/12 a las 12:00 de Buenos Aires.
// Antes de mandar recalcula el ranking. Una vez por ronda y por cuenta (marca: el tipo de la campanita).

export const RONDAS_ESTADO = ["2026-12-03", "2026-12-07", "2026-12-14", "2026-12-21"] as const;
/** El mediodía de Buenos Aires de un día AAAA-MM-DD. */
export const mediodiaDe = (dia: string) => Date.parse(`${dia}T00:00:00Z`) + HORA_UTC * HORA;
export const TIPO_ESTADO = `${TIPO_AVISO}_estado`;
const CLAVE_ESTADO = "competencia_navidad_estado";
const LINK_ESTADO = "/competencia";

const puntosTxt = (n: number) => `${n} ${n === 1 ? "punto" : "puntos"}`;

/**
 * El texto para una fila con puesto (puro, para las pruebas). `corte` = los puntos del último puesto que gana (null si
 * todavía hay lugar para todos). `primera` = la ronda del 3/12, que cuenta que el concurso se estiró.
 */
export function textoEstado(
  f: { tipo: Tipo; puesto: number; puntos: number; desglose?: { dni?: boolean } },
  corte: number | null,
  primera: boolean,
  verificationStatus?: string
): { titulo: string; texto: string } {
  let cuerpo: string;
  if (f.tipo === "negocio") {
    cuerpo = `Tenés ${puntosTxt(f.puntos)}. Los 10 negocios con más puntos al 24/12 tienen un banner fijo en su barrio del 25/12 al 25/2, gratis y sin ningún cobro. Cada producto que cargás suma 2, hasta 10.`;
  } else if (corte === null || f.puesto <= TOP.cuidador) {
    cuerpo = `Tenés ${puntosTxt(f.puntos)}. Si seguís entre los 20 primeros al 24/12, aparecés arriba en tu barrio del 25/12 al 25/2, gratis y sin ningún cobro. Cada historia que mencione a @pawpal.lat suma 5.`;
  } else {
    cuerpo = `Tenés ${puntosTxt(f.puntos)} y el puesto 20 tiene ${puntosTxt(corte)}. Cada historia que mencione a @pawpal.lat suma 5, y cada cliente que se registra, carga a su mascota y te escribe, 10. El premio es gratis, sin ningún cobro.`;
  }
  if (f.tipo === "cuidador" && !f.desglose?.dni) {
    cuerpo +=
      verificationStatus === "pending"
        ? " Cuando aprobemos tu DNI, sumás 10 puntos más."
        : " Si subís tu DNI desde tu perfil y lo aprobamos, sumás 10 puntos más.";
  }
  if (primera) {
    return {
      titulo: "El concurso ahora es navideño: sumás hasta el 24/12",
      texto: `Lo estiramos hasta el 24/12 y lo que sumaste sigue contando. Vas en el puesto ${f.puesto}. ${cuerpo}`,
    };
  }
  return { titulo: `Vas en el puesto ${f.puesto} del concurso navideño`, texto: cuerpo };
}

async function correrEstado(ctx: MutationCtx, ronda: string, dryRun: boolean) {
  const r = { ronda, dryRun, cuidadores: 0, negocios: 0, conPush: 0, yaAvisados: 0, sinPuesto: 0, cerrada: false };
  if (Date.now() > FIN) return { ...r, cerrada: true };
  const primera = ronda === RONDAS_ESTADO[0];
  const filas = (await ctx.db.query("competenciaRanking").collect()) as any[];
  const corte = (tipo: Tipo): number | null => filas.find((f) => f.tipo === tipo && f.puesto === TOP[tipo])?.puntos ?? null;
  const cortes: Record<Tipo, number | null> = { cuidador: corte("cuidador"), negocio: corte("negocio") };
  for (const f of filas) {
    if (typeof f.puesto !== "number") {
      r.sinPuesto++;
      continue;
    }
    let userId: Id<"users"> | null = null;
    if (f.tipo === "cuidador") userId = ctx.db.normalizeId("users", f.participanteId);
    else {
      const nid = ctx.db.normalizeId("businesses", f.participanteId);
      const b: any = nid ? await ctx.db.get(nid) : null;
      if (!b || b.isActive === false || b.deletedAt) continue;
      userId = b.userId;
    }
    const u: any = userId ? await ctx.db.get(userId) : null;
    if (!userId || !u || u.isActive === false || u.deletedAt) continue;
    const tipoNotif = `${TIPO_ESTADO}_${ronda}_${f.tipo}`;
    const previas = await ctx.db.query("notifications").withIndex("by_userId", (q: any) => q.eq("userId", userId)).collect();
    if (previas.some((n: any) => n.type === tipoNotif)) {
      r.yaAvisados++;
      continue;
    }
    if (await ctx.db.query("pushTokens").withIndex("by_userId", (q: any) => q.eq("userId", userId)).first()) r.conPush++;
    if (f.tipo === "cuidador") r.cuidadores++;
    else r.negocios++;
    if (dryRun) continue;
    const t = textoEstado(f, cortes[f.tipo as Tipo], primera, u.verificationStatus);
    await ctx.db.insert("notifications", {
      userId, title: t.titulo, body: t.texto, type: tipoNotif, link: LINK_ESTADO, isRead: false, updatedAt: Date.now(),
    } as any);
    await programarPush(ctx, { userId, title: t.titulo, body: t.texto, link: LINK_ESTADO, grupo: TIPO_AVISO });
  }
  if (!dryRun) {
    const fila: any = await leerAjuste(ctx, CLAVE_ESTADO);
    await guardarAjuste(ctx, CLAVE_ESTADO, { ...(fila?.value ?? {}), corridas: [...(fila?.value?.corridas ?? []), { ...r, at: new Date().toISOString() }] });
  }
  return r;
}

export const enviarEstado = internalMutation({
  args: { ronda: v.string(), dryRun: v.optional(v.boolean()) },
  handler: (ctx, args) => correrEstado(ctx, args.ronda, !!args.dryRun),
});

/** Solo cuenta (no manda nada): cuántos lo recibirían en esa ronda con el ranking guardado. */
export const contarEstado = internalMutation({
  args: { ronda: v.optional(v.string()) },
  handler: (ctx, args) => correrEstado(ctx, args.ronda ?? RONDAS_ESTADO[0], true),
});

/** Lo que corre en cada ronda: ranking al día y después el aviso. */
export const mandarEstado = internalAction({
  args: { ronda: v.string() },
  handler: async (ctx, args): Promise<any> => {
    await recalcularTodo(ctx);
    return await ctx.runMutation(internal.competencia.enviarEstado, { ronda: args.ronda });
  },
});

/**
 * Programa las rondas que faltan. Correrlo de nuevo no duplica. Si la del 3/12 ya pasó sin salir (por ejemplo, la PC
 * estaba apagada), sale al mediodía siguiente, salvo que ya esté cerca la del lunes.
 */
export const programarEstados = internalMutation({
  args: {},
  handler: async (ctx) => {
    const ahora = Date.now();
    const fila: any = await leerAjuste(ctx, CLAVE_ESTADO);
    const jobs: Record<string, any> = { ...(fila?.value?.jobs ?? {}) };
    const cuandos: Record<string, number> = { ...(fila?.value?.cuandos ?? {}) };
    const out: any[] = [];
    for (let i = 0; i < RONDAS_ESTADO.length; i++) {
      const ronda = RONDAS_ESTADO[i];
      const previo: any = jobs[ronda] ? await ctx.db.system.get(jobs[ronda]) : null;
      if (previo && ["pending", "inProgress", "success"].includes(previo.state?.kind)) {
        out.push({ ronda, yaEstaba: true, estado: previo.state.kind });
        continue;
      }
      let cuando = mediodiaDe(ronda);
      if (cuando <= ahora) {
        const siguiente = RONDAS_ESTADO[i + 1] ? mediodiaDe(RONDAS_ESTADO[i + 1]) : FIN;
        cuando = proximoMediodia(ahora);
        if (i !== 0 || cuando > siguiente - 2 * DIA) {
          out.push({ ronda, pasada: true });
          continue;
        }
      }
      jobs[ronda] = await ctx.scheduler.runAt(cuando, internal.competencia.mandarEstado, { ronda });
      cuandos[ronda] = cuando;
      out.push({ ronda, programado: new Date(cuando).toISOString() });
    }
    await guardarAjuste(ctx, CLAVE_ESTADO, { ...(fila?.value ?? {}), jobs, cuandos });
    return out;
  },
});

export const estadoEstados = internalQuery({
  args: {},
  handler: async (ctx) => {
    const fila: any = await leerAjuste(ctx, CLAVE_ESTADO);
    const rondas = [];
    for (const ronda of RONDAS_ESTADO) {
      const id = fila?.value?.jobs?.[ronda];
      const job: any = id ? await ctx.db.system.get(id) : null;
      const cuando = fila?.value?.cuandos?.[ronda];
      rondas.push({ ronda, cuando: cuando ? new Date(cuando).toISOString() : null, estado: job?.state?.kind ?? null });
    }
    return { rondas, corridas: fila?.value?.corridas ?? [] };
  },
});
