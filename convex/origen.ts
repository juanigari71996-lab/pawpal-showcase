import { mutation, internalQuery } from "./_generated/server";
import { v } from "convex/values";
import { resolveUser } from "./_helpers/auth";

/**
 * Origen de visitas y altas por campaña (pedido del PM, 07/11/2026).
 * - `contar`: la landing /bienvenido suma una visita (o un clic a las tiendas) por día y por campaña.
 *   Solo guarda el contador: ni IP, ni navegador, ni usuario. La app manda cada evento una vez por
 *   día y por navegador, así que el número se lee como "navegadores distintos por día".
 * - `guardarEnCuenta`: cuando alguien que llegó por una campaña crea su cuenta en ese mismo navegador,
 *   la app manda el origen guardado (localStorage `pawpal_origen`) y queda en `users.origen`.
 *   Solo cuenta si la cuenta se creó después de la visita (2 h de margen por relojes) y dentro de 30 días.
 * - `resumen`: interna, de solo lectura: visitas, clics y altas por campaña y por día (VER-ORIGENES.vbs).
 * Las altas desde la app de celular no traen origen (la app no comparte el navegador): para esas
 * están los clics a Google Play / App Store y el referrer de Google Play en la consola de Play.
 */

export const EVENTOS = ["visita", "clic_google_play", "clic_app_store", "clic_buscar", "clic_cuidador"] as const;
type Evento = (typeof EVENTOS)[number];

const HORA = 60 * 60 * 1000;
const DIA = 24 * HORA;
/** Margen para relojes de celular adelantados: una cuenta creada hasta 2 h "antes" de la visita igual cuenta. */
const MARGEN_RELOJ = 2 * HORA;
/** Una visita cuenta para un alta hasta 30 días después. */
const VENTANA_ALTA = 30 * DIA;
/** Tope de filas por día: si alguien inventa campañas en masa, lo que pasa del tope va a "(otras)". */
const MAX_FILAS_DIA = 300;

/** Día en Buenos Aires (UTC-3, sin horario de verano) como "AAAA-MM-DD". */
export function diaBA(ms: number): string {
  return new Date(ms - 3 * HORA).toISOString().slice(0, 10);
}

/** Minúsculas, solo letras, números, guion, guion bajo y punto; hasta 60 caracteres. */
export function limpiar(s: unknown, vacio: string): string {
  const t = String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9_.-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return t || vacio;
}

export function origenLimpio(a: { source?: string | null; medium?: string | null; campaign?: string | null }) {
  return {
    source: limpiar(a.source, "(directo)"),
    medium: limpiar(a.medium, "(ninguno)"),
    campaign: limpiar(a.campaign, "(ninguna)"),
  };
}

const campoOrigen = v.optional(v.union(v.string(), v.null()));

/** Suma 1 al contador del día para esa campaña y ese evento. Pública: la llama /bienvenido sin sesión. */
export const contar = mutation({
  args: { source: campoOrigen, medium: campoOrigen, campaign: campoOrigen, evento: v.string() },
  handler: async (ctx, args) => {
    if (!(EVENTOS as readonly string[]).includes(args.evento)) throw new Error("Evento desconocido");
    const ahora = Date.now();
    const dia = diaBA(ahora);
    let o = origenLimpio(args);
    const clave = (x: typeof o) => (q: any) =>
      q.eq("dia", dia).eq("source", x.source).eq("medium", x.medium).eq("campaign", x.campaign).eq("evento", args.evento);
    let fila = await ctx.db.query("visitasCampana").withIndex("by_clave", clave(o)).first();
    if (!fila) {
      const delDia = await ctx.db.query("visitasCampana").withIndex("by_clave", (q: any) => q.eq("dia", dia)).take(MAX_FILAS_DIA + 1);
      if (delDia.length >= MAX_FILAS_DIA) {
        o = { source: "(otras)", medium: "(otras)", campaign: "(otras)" };
        fila = await ctx.db.query("visitasCampana").withIndex("by_clave", clave(o)).first();
      }
    }
    if (fila) {
      await ctx.db.patch(fila._id, { cantidad: fila.cantidad + 1, actualizadoEn: ahora });
    } else {
      await ctx.db.insert("visitasCampana", { dia, ...o, evento: args.evento as Evento, cantidad: 1, actualizadoEn: ahora });
    }
    return null;
  },
});

/**
 * Guarda en la cuenta de quien está logueado el origen de su primera visita por campaña.
 * Devuelve qué pasó, para que la app no lo vuelva a mandar.
 */
export const guardarEnCuenta = mutation({
  args: {
    source: campoOrigen,
    medium: campoOrigen,
    campaign: campoOrigen,
    landing: v.optional(v.string()),
    visitaEn: v.number(),
  },
  handler: async (ctx, args) => {
    const user: any = await resolveUser(ctx);
    if (!user) return "sin_sesion" as const;
    if (user.origen) return "ya_tenia" as const;
    const ahora = Date.now();
    if (!Number.isFinite(args.visitaEn) || args.visitaEn > ahora + DIA) return "fecha_invalida" as const;
    const creada = user._creationTime as number;
    if (creada < args.visitaEn - MARGEN_RELOJ) return "cuenta_anterior" as const;
    if (creada > args.visitaEn + VENTANA_ALTA) return "visita_vieja" as const;
    await ctx.db.patch(user._id, {
      origen: {
        ...origenLimpio(args),
        landing: args.landing ? limpiar(args.landing.replace(/^\/+/, ""), "") || undefined : undefined,
        visitaEn: args.visitaEn,
        guardadoEn: ahora,
      },
    });
    return "guardado" as const;
  },
});

type FilaResumen = {
  dia: string;
  source: string;
  medium: string;
  campaign: string;
  visitas: number;
  clic_google_play: number;
  clic_app_store: number;
  clic_buscar: number;
  clic_cuidador: number;
  altas: number;
  altas_duenos: number;
  altas_cuidadores: number;
};

/**
 * Solo lectura: por día (Buenos Aires) y campaña, visitas a /bienvenido, clics y altas con ese origen.
 * También devuelve las altas totales de cada día (con y sin origen) para comparar.
 * `npx convex run origen:resumen '{"desde":"2026-11-01"}' --prod`
 */
export const resumen = internalQuery({
  args: { desde: v.optional(v.string()), hasta: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const ahora = Date.now();
    const hasta = args.hasta ?? diaBA(ahora);
    const desde = args.desde ?? diaBA(ahora - 13 * DIA);
    const filas = new Map<string, FilaResumen>();
    const fila = (dia: string, { source, medium, campaign }: { source: string; medium: string; campaign: string }) => {
      const k = [dia, source, medium, campaign].join("|");
      let f = filas.get(k);
      if (!f) {
        f = { dia, source, medium, campaign, visitas: 0, clic_google_play: 0, clic_app_store: 0, clic_buscar: 0, clic_cuidador: 0, altas: 0, altas_duenos: 0, altas_cuidadores: 0 };
        filas.set(k, f);
      }
      return f;
    };

    const contadores = await ctx.db
      .query("visitasCampana")
      .withIndex("by_clave", (q: any) => q.gte("dia", desde).lte("dia", hasta))
      .collect();
    for (const c of contadores) {
      const f = fila(c.dia, c);
      if (c.evento === "visita") f.visitas += c.cantidad;
      else if (c.evento in f) (f as any)[c.evento] += c.cantidad;
    }

    // Altas: cuentas creadas en el rango (por día de creación), con su origen si lo tienen
    const desdeMs = Date.parse(`${desde}T03:00:00Z`);
    const hastaMs = Date.parse(`${hasta}T03:00:00Z`) + DIA;
    const cuentas = await ctx.db
      .query("users")
      .withIndex("by_creation_time", (q) => q.gte("_creationTime", desdeMs).lt("_creationTime", hastaMs))
      .collect();
    const altasPorDia: Record<string, { total: number; con_origen: number }> = {};
    for (const u of cuentas as any[]) {
      if (u.deletedAt || String(u.email ?? "").endsWith("@seed.pawpal.com")) continue;
      const dia = diaBA(u._creationTime);
      const d = (altasPorDia[dia] ??= { total: 0, con_origen: 0 });
      d.total++;
      if (!u.origen) continue;
      d.con_origen++;
      const f = fila(dia, u.origen);
      const roles: string[] = u.roles ?? [u.role];
      f.altas++;
      if (roles.includes("owner")) f.altas_duenos++;
      if (roles.includes("sitter")) f.altas_cuidadores++;
    }

    const lista = [...filas.values()].sort(
      (a, b) => b.dia.localeCompare(a.dia) || b.visitas - a.visitas || b.altas - a.altas || a.campaign.localeCompare(b.campaign)
    );
    return { desde, hasta, porCampana: lista, altasPorDia };
  },
});
