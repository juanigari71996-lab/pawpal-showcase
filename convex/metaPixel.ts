import { v } from "convex/values";
import { query, mutation, internalQuery, internalMutation, internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { resolveUser } from "./_helpers/auth";

/**
 * Pixel de Meta + API de conversiones (campaña de dueños, OK de PM "OK pixel" 10/12/2026).
 *
 * Para qué: que Meta sepa quién se registró, quién cargó su mascota y quién le escribió a un cuidador, así los anuncios
 * se optimizan por "dueño con mascota" y no por clic. El evento sale desde el servidor (API de conversiones) con el mail
 * cifrado (SHA-256) y Meta lo cruza con quien vio el anuncio. Solo cuentas de la web: las de la app del celular (sin
 * _fbp/_fbc, o con la app de iPhone) se marcan "omitido_app" y no se mandan (14/12, para la revisión de Apple 1.0.17).
 *
 * - `config` (pública): el id del Pixel, o null si todavía no está cargado. Sin META_PIXEL_ID no pasa nada en ningún lado.
 * - `guardarNavegador` (con sesión): guarda las cookies _fbp/_fbc y el user agent de la persona. Meta pide el user agent
 *   para eventos "website"; en el celular no hay _fbp pero sí user agent.
 * - `enviar` (cron cada 15 min): manda los eventos nuevos de las últimas 6 h, una vez cada uno (tabla metaEventos).
 *     CompleteRegistration = cuenta nueva · Lead = primera mascota de un dueño · Contact = primera charla que empieza.
 * Variables de Convex: META_PIXEL_ID, META_CAPI_TOKEN y, para probar, META_TEST_EVENT_CODE (pestaña "Probar eventos").
 * Se le manda a Meta: mail e id de cuenta cifrados, _fbp/_fbc, user agent, el evento y su hora. Nunca nombres, ni mensajes,
 * ni datos de la mascota.
 */

const GRAPH_VERSION = "v26.0";
const MIN = 60 * 1000;
const HORA = 60 * MIN;
/** Cuánto para atrás mira cada pasada. Si una pasada falla, la siguiente lo vuelve a intentar. */
const VENTANA = 6 * HORA;
/** Si a las 2 h todavía no hay user agent de esa cuenta (nunca abrió la app o la web con sesión), el evento se omite. */
const ESPERA_UA = 2 * HORA;
const MAX_POR_PASADA = 200;

export type Evento = "CompleteRegistration" | "Lead" | "Contact";

export const config = query({
  args: {},
  handler: async () => {
    const id = (process.env.META_PIXEL_ID ?? "").trim();
    return { pixelId: /^\d{5,20}$/.test(id) ? id : null };
  },
});

const corto = (s: string | undefined | null, max: number) => (s ? String(s).slice(0, max) : undefined);

/** Guarda cookies de Meta y user agent de la persona con sesión. La llama el componente MetaPixel una vez por día. */
export const guardarNavegador = mutation({
  args: { fbp: v.optional(v.string()), fbc: v.optional(v.string()), ua: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) return null;
    const datos = {
      fbp: /^fb\.\d\.\d+\.\d+$/.test(args.fbp ?? "") ? corto(args.fbp, 80) : undefined,
      fbc: /^fb\.\d\.\d+\.[\w-]+$/.test(args.fbc ?? "") ? corto(args.fbc, 400) : undefined,
      ua: corto(args.ua, 400),
    };
    const fila = await ctx.db.query("metaNavegador").withIndex("by_userId", (q) => q.eq("userId", user._id)).first();
    if (fila) {
      await ctx.db.patch(fila._id, {
        fbp: datos.fbp ?? fila.fbp,
        fbc: datos.fbc ?? fila.fbc,
        ua: datos.ua ?? fila.ua,
        actualizadoEn: Date.now(),
      });
    } else {
      await ctx.db.insert("metaNavegador", { userId: user._id, ...datos, actualizadoEn: Date.now() });
    }
    return null;
  },
});

type Pendiente = {
  clave: string;
  evento: Evento;
  userId: string;
  email: string;
  tiempo: number;
  contenido: string;
  fbp?: string;
  fbc?: string;
  ua?: string;
  /** true solo si la cuenta se vio en la web (tiene _fbp/_fbc, que la app nunca manda) y no usa la app de iPhone. */
  web: boolean;
};

/** Eventos de las últimas 6 h que todavía no se mandaron. Lectura chica: solo filas creadas en la ventana. */
export const pendientes = internalQuery({
  args: { desde: v.number() },
  handler: async (ctx, { desde }) => {
    const ya = async (clave: string) =>
      Boolean(await ctx.db.query("metaEventos").withIndex("by_clave", (q) => q.eq("clave", clave)).first());
    const salida: Pendiente[] = [];
    const agregar = async (clave: string, evento: Evento, userId: any, tiempo: number, contenido: string) => {
      if (salida.length >= MAX_POR_PASADA || salida.some((s) => s.clave === clave) || (await ya(clave))) return;
      const u: any = await ctx.db.get(userId);
      if (!u || u.deletedAt || u.isActive === false || !u.email) return;
      if (/@(qa\.)?pawpal\.(test|lat)$/i.test(u.email)) return; // cuentas del equipo y de prueba
      const nav = await ctx.db.query("metaNavegador").withIndex("by_userId", (q) => q.eq("userId", userId)).first();
      // Solo cuentas de la web van a Meta. La app (iPhone y Android) nunca guarda _fbp/_fbc, y quien tiene la app de
      // iPhone instalada queda afuera aunque también use la web: sin rastreo de usuarios de la app (pedido de Apple).
      const tokens = await ctx.db.query("pushTokens").withIndex("by_userId", (q) => q.eq("userId", userId)).take(20);
      const web = Boolean(nav?.fbp || nav?.fbc) && !tokens.some((t: any) => t.platform === "ios");
      salida.push({ clave, evento, userId: String(userId), email: u.email, tiempo, contenido, fbp: nav?.fbp, fbc: nav?.fbc, ua: nav?.ua, web });
    };

    const altas = await ctx.db.query("users").withIndex("by_creation_time", (q) => q.gt("_creationTime", desde)).take(MAX_POR_PASADA);
    for (const u of altas) {
      const roles: string[] = (u as any).roles ?? [(u as any).role];
      await agregar(`registro:${u._id}`, "CompleteRegistration", u._id, u._creationTime, roles.includes("sitter") ? "cuidador" : "dueno");
    }

    const mascotas = await ctx.db.query("pets").withIndex("by_creation_time", (q) => q.gt("_creationTime", desde)).take(MAX_POR_PASADA);
    for (const m of mascotas) {
      // Solo la primera mascota del dueño: si tenía una de antes de la ventana, no es un dueño nuevo con mascota.
      const primera = await ctx.db.query("pets").withIndex("by_ownerId", (q) => q.eq("ownerId", m.ownerId)).first();
      if (primera && primera._creationTime < m._creationTime && primera._creationTime <= desde) continue;
      await agregar(`mascota:${m.ownerId}`, "Lead", m.ownerId, m._creationTime, "mascota");
    }

    const charlas = await ctx.db.query("conversations").withIndex("by_creation_time", (q) => q.gt("_creationTime", desde)).take(MAX_POR_PASADA);
    for (const c of charlas) {
      const quien = (c as any).initiatedBy;
      if (!quien) continue;
      const otro = String(quien) === String(c.participant1Id) ? c.participant2Id : c.participant1Id;
      const otroUser: any = await ctx.db.get(otro);
      const otroRoles: string[] = otroUser?.roles ?? [otroUser?.role];
      // Cuenta el dueño que le escribe a un cuidador (o a un negocio); no el cuidador que le escribe a un cliente.
      if (!otroRoles.includes("sitter") && !otroRoles.includes("business") && !(c as any).tiendaId) continue;
      await agregar(`contacto:${quien}`, "Contact", quien, c._creationTime, (c as any).tiendaId ? "tienda" : "cuidador");
    }
    return salida;
  },
});

export const marcar = internalMutation({
  args: { claves: v.array(v.object({ clave: v.string(), estado: v.string() })) },
  handler: async (ctx, { claves }) => {
    const ahora = Date.now();
    for (const { clave, estado } of claves) {
      const ya = await ctx.db.query("metaEventos").withIndex("by_clave", (q) => q.eq("clave", clave)).first();
      if (!ya) await ctx.db.insert("metaEventos", { clave, estado, enviadoEn: ahora });
    }
  },
});

async function sha256(texto: string): Promise<string> {
  const datos = new TextEncoder().encode(texto.trim().toLowerCase());
  const hash = await crypto.subtle.digest("SHA-256", datos);
  return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Arma el evento como lo pide la API de conversiones (exportada para las pruebas). */
export async function armarEvento(p: Pendiente) {
  return {
    event_name: p.evento,
    event_time: Math.floor(p.tiempo / 1000),
    event_id: p.clave,
    action_source: "website",
    event_source_url: "https://pawpal.lat/",
    user_data: {
      em: [await sha256(p.email)],
      external_id: [await sha256(p.userId)],
      ...(p.fbp ? { fbp: p.fbp } : {}),
      ...(p.fbc ? { fbc: p.fbc } : {}),
      client_user_agent: p.ua,
    },
    custom_data: { content_name: p.contenido },
  };
}

/** Cron cada 15 min. dryRun: arma todo y devuelve el resumen sin mandar ni marcar nada. */
export const enviar = internalAction({
  args: { dryRun: v.optional(v.boolean()) },
  handler: async (ctx, { dryRun }): Promise<any> => {
    const pixel = (process.env.META_PIXEL_ID ?? "").trim();
    const token = (process.env.META_CAPI_TOKEN ?? "").trim();
    if (!pixel || !token) return { estado: "sin_configurar" };
    const ahora = Date.now();
    const lista: Pendiente[] = await ctx.runQuery(internal.metaPixel.pendientes, { desde: ahora - VENTANA });
    // Con user agent ya se sabe de dónde es la cuenta: web va a Meta, app no se manda nunca.
    const listos = lista.filter((p) => p.ua && p.web);
    const deApp = lista.filter((p) => p.ua && !p.web);
    const omitidos = lista.filter((p) => !p.ua && ahora - p.tiempo > ESPERA_UA);
    const resumen = {
      estado: dryRun ? "dryRun" : "ok",
      listos: listos.length,
      deApp: deApp.length,
      omitidos: omitidos.length,
      esperando: lista.length - listos.length - deApp.length - omitidos.length,
      porEvento: listos.reduce((a: Record<string, number>, p) => ({ ...a, [p.evento]: (a[p.evento] ?? 0) + 1 }), {}),
    };
    if (dryRun) return resumen;
    if (omitidos.length) {
      await ctx.runMutation(internal.metaPixel.marcar, { claves: omitidos.map((p) => ({ clave: p.clave, estado: "omitido_sin_ua" })) });
    }
    if (deApp.length) {
      await ctx.runMutation(internal.metaPixel.marcar, { claves: deApp.map((p) => ({ clave: p.clave, estado: "omitido_app" })) });
    }
    for (let i = 0; i < listos.length; i += 50) {
      const tanda = listos.slice(i, i + 50);
      const cuerpo: any = { data: await Promise.all(tanda.map(armarEvento)) };
      const prueba = (process.env.META_TEST_EVENT_CODE ?? "").trim();
      if (prueba) cuerpo.test_event_code = prueba;
      const r = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${pixel}/events?access_token=${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(cuerpo),
      });
      if (!r.ok) {
        const texto = (await r.text()).slice(0, 300);
        console.error(`metaPixel: Meta respondió ${r.status}: ${texto}`);
        return { ...resumen, estado: "error", http: r.status, detalle: texto };
      }
      await ctx.runMutation(internal.metaPixel.marcar, { claves: tanda.map((p) => ({ clave: p.clave, estado: "enviado" })) });
    }
    return resumen;
  },
});

/** Solo lectura, para el script de la PC: cuántos eventos salieron por estado. */
export const estado = internalQuery({
  args: {},
  handler: async (ctx) => {
    const filas = await ctx.db.query("metaEventos").order("desc").take(500);
    const porEstado: Record<string, number> = {};
    for (const f of filas) {
      const tipo = `${f.clave.split(":")[0]}:${f.estado}`;
      porEstado[tipo] = (porEstado[tipo] ?? 0) + 1;
    }
    return {
      configurado: Boolean(process.env.META_PIXEL_ID && process.env.META_CAPI_TOKEN),
      modoPrueba: Boolean(process.env.META_TEST_EVENT_CODE),
      ultimos500: porEstado,
      ultimo: filas[0] ? new Date(filas[0].enviadoEn).toISOString() : null,
    };
  },
});

/** Cron diario: borra cookies y user agent de cuentas borradas o sin uso hace 90 días (lo dice la política de privacidad). */
export const limpiar = internalMutation({
  args: {},
  handler: async (ctx) => {
    const limite = Date.now() - 90 * 24 * HORA;
    let borradas = 0;
    for await (const f of ctx.db.query("metaNavegador")) {
      const u: any = await ctx.db.get(f.userId);
      if (!u || u.deletedAt || f.actualizadoEn < limite) {
        await ctx.db.delete(f._id);
        borradas++;
      }
    }
    return { borradas };
  },
});
