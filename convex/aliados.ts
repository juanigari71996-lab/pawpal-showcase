import { query, mutation, internalMutation, internalQuery, internalAction } from "./_generated/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { resolveUser, isAdmin } from "./_helpers/auth";
import { callResend } from "./_helpers/email";
import { accountUrl, graphBase, igToken, mandarDm, perfilIg } from "./_helpers/instagram";

/**
 * Aliados PawPal: veterinarias, pet shops, peluquerías y guarderías (PM 07/11/2026; ampliado el 07/11 22:45 UTC).
 * - Rotan por hora en los lugares de AdBanner que no tienen banner pago (src/lib/aliados-orden.ts) y salen en /aliados
 *   (web y app), con banner 3:1, nombre, rubro · barrio, dirección y botones a Instagram, WhatsApp y Maps.
 * - Alta automática: cuando el bot de IG les manda la bienvenida ("Ya quedan sumados como aliados") en un chat de
 *   outreach de aliado, se crea la fila activa con el logo que mandaron y lo que Haiku saca de la charla. Growth la
 *   revisa en el admin (/admin/aliados).
 * - Después de la bienvenida: si mandan una imagen, es el banner; Haiku lee si aceptan que los publicitemos. Con banner
 *   y "sí" sale solo el aviso con el link a su lugar (+ la historia, si se cargó). Con "no" se apagan solos.
 *   A las 48 h sin banner, Growth recibe un mail (y si ya dijeron que sí, sale el aviso con el logo).
 * - Si un aliado activo nos menciona en una historia, se repostea sola como historia nuestra; si Meta no deja, mail a Growth.
 * Los textos son los aprobados por PM el 07/11 22:51 UTC (growth/bot-outreach-faq.md, "Mandan logo y dirección").
 */

/** Fin del 31/12/2026 en Buenos Aires (UTC-3). */
export const ACTIVO_HASTA_DEFAULT = Date.UTC(2027, 0, 1, 3, 0, 0) - 1;
export const RUBROS = ["veterinaria", "pet shop", "peluquería", "guardería", "otro"] as const;
const HORA = 60 * 60 * 1000;
const ESPERA_BANNER = 48 * HORA;
const MODEL = "claude-haiku-5-5";
/** Nombre de un alta del bot sin nombre: queda apagada hasta que Growth la complete en el admin. */
export const NOMBRE_FALTA = "Sin nombre (completar)";
const FOUNDER = "founder@pawpal.lat";

// ─── Textos aprobados ─────────────────────────────────────────────────────────

/** Bienvenida (texto A) + pedido de banner. Van en un solo DM (son dos párrafos; menos de 1000 caracteres). */
export const TEXTO_BIENVENIDA =
  "¡Muchas gracias! Ya quedan sumados como aliados de PawPal. Los vamos a mostrar en el espacio de aliados de la web y la app y en nuestras redes, y les avisamos antes de pasar a dejarles el kit (un afiche para el frente del local, y tarjetas y volantes para sus clientes). ¿Nos confirman que están de acuerdo con que los publicitemos y con poner el afiche y las tarjetas? Saludos, Equipo PawPal";
export const TEXTO_BANNER =
  "Una cosa más para que quede bien en la app: ¿nos pueden pasar una imagen horizontal de 1200 × 400 px (tipo banner) con su logo y lo que quieran destacar? Si no tienen una a mano, avísennos y la armamos nosotros con su logo. ¡Gracias! Equipo PawPal";
export const TEXTO_A = `${TEXTO_BIENVENIDA}\n\n${TEXTO_BANNER}`;
/** Mandan el banner pero todavía no dijeron que sí (APROBADO por PM el 07/11 23:29 UTC). Una sola vez por aliado. */
export const TEXTO_GRACIAS_BANNER =
  "¡Gracias por el banner! Solo nos falta que nos confirmen si están de acuerdo con que los publicitemos y con poner el afiche y las tarjetas, y ya los mostramos. Equipo PawPal";
/** Aviso cuando ya están publicados (texto B). */
export const textoAviso = (slug: string) =>
  `¡Ya están en PawPal! Miren cómo quedaron: pawpal.lat/aliados#${slug}. Les dejamos también una historia para que compartan que son aliados de PawPal. Si la suben y nos etiquetan (@pawpal.lat), la reposteamos. ¡Gracias! Equipo PawPal`;
export const ALIADO_CONFIRMADO = /quedan sumados como aliados/i;

// ─── Utilidades ──────────────────────────────────────────────────────────────

/** Minúsculas, sin tildes ni signos, para comparar textos escritos a mano ("Caballito," = "caballito"). */
export function normalizar(s: unknown): string {
  return String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function slugDe(nombre: string): string {
  return normalizar(nombre).replace(/ /g, "-").slice(0, 60).replace(/-+$/, "") || "aliado";
}

function linkSeguro(url: string, campo: string): string {
  const u = url.trim();
  if (!/^https:\/\/[^\s<>"']+$/i.test(u)) throw new Error(`${campo}: tiene que ser un link https://`);
  return u;
}

/** "@dongato", "dongato" o "https://instagram.com/dongato/" → "dongato". */
export function usuarioIg(s: unknown): string | undefined {
  const t = String(s ?? "").trim();
  if (!t) return undefined;
  const m = t.match(/instagram\.com\/([A-Za-z0-9._]{1,30})/i) ?? t.match(/^@?([A-Za-z0-9._]{1,30})$/);
  if (!m) throw new Error("instagram: tiene que ser el usuario (@local) o el link a su perfil");
  return m[1].toLowerCase();
}

/** Número con código de país, solo dígitos (8 a 15). */
export function numeroWhatsapp(s: unknown): string | undefined {
  const t = String(s ?? "").trim();
  if (!t) return undefined;
  const d = t.replace(/^https:\/\/wa\.me\//i, "").replace(/\D/g, "");
  if (d.length < 8 || d.length > 15) throw new Error("whatsapp: tiene que ser un número con código de país");
  return d;
}

export function mapsDe(a: { direccion?: string; barrio?: string; ciudad?: string }): string | null {
  const partes = [a.direccion, a.barrio, a.ciudad ?? "Buenos Aires"].map((x) => String(x ?? "").trim()).filter(Boolean);
  if (!String(a.direccion ?? "").trim()) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(partes.join(", "))}`;
}

async function urlDe(ctx: any, id?: Id<"_storage">): Promise<string | null> {
  if (!id) return null;
  return (await ctx.storage.getUrl(id)) ?? null;
}

async function conImagen(ctx: any, a: any): Promise<string | null> {
  return (await urlDe(ctx, a.imagenId)) ?? a.imagenUrl ?? null;
}

async function slugLibre(ctx: any, base: string, propio?: Id<"aliados">): Promise<string> {
  let slug = base;
  for (let n = 2; n < 100; n++) {
    const otro = await ctx.db.query("aliados").withIndex("by_slug", (q: any) => q.eq("slug", slug)).first();
    if (!otro || otro._id === propio) return slug;
    slug = `${base}-${n}`;
  }
  return `${base}-${Date.now()}`;
}

/** Lo que ve cualquiera (la app y la web): nada de datos internos (chat, consentimiento, fechas, kit). */
async function publico(ctx: any, a: any) {
  return {
    _id: a._id as Id<"aliados">,
    slug: a.slug as string,
    nombre: a.nombre as string,
    rubro: a.rubro as string,
    barrio: a.barrio as string,
    direccion: a.direccion as string,
    ciudad: (a.ciudad ?? "Buenos Aires") as string,
    link: a.link as string,
    instagram: a.instagram ? `https://www.instagram.com/${a.instagram}/` : null,
    whatsapp: a.whatsapp ? `https://wa.me/${a.whatsapp}` : null,
    maps: mapsDe(a),
    imagen: await conImagen(ctx, a),
  };
}

// ─── Lo que ve la app ────────────────────────────────────────────────────────

/**
 * Aliados activos y no vencidos, en orden de alta (el más viejo primero). La app rota sobre esta lista por hora
 * (src/lib/aliados-orden.ts) y /aliados la muestra entera.
 */
export const mostrar = query({
  args: {},
  handler: async (ctx) => {
    const ahora = Date.now();
    const activos = await ctx.db.query("aliados").withIndex("by_isActive", (q) => q.eq("isActive", true)).collect();
    const vigentes = activos
      .filter((a) => a.activoHasta > ahora)
      .sort((a, b) => a.creadoEn - b.creadoEn || (a._id < b._id ? -1 : 1));
    return await Promise.all(vigentes.map((a) => publico(ctx, a)));
  },
});

// ─── Carga y edición (admin y PC) ────────────────────────────────────────────

const camposAliado = {
  nombre: v.string(),
  rubro: v.string(),
  barrio: v.string(),
  direccion: v.string(),
  ciudad: v.optional(v.string()),
  link: v.optional(v.string()),
  instagram: v.optional(v.string()),
  whatsapp: v.optional(v.string()),
  imagenId: v.optional(v.id("_storage")),
  imagenUrl: v.optional(v.string()),
  historiaId: v.optional(v.id("_storage")),
  activoHasta: v.optional(v.number()),
  isActive: v.optional(v.boolean()),
};

async function guardarAliado(ctx: any, args: any, origenAlta: "admin" | "pc") {
  const nombre = String(args.nombre ?? "").trim();
  const barrio = String(args.barrio ?? "").trim();
  if (!nombre) throw new Error("Falta el nombre del aliado");
  if (!barrio) throw new Error("Falta el barrio del aliado");
  const ahora = Date.now();
  const instagram = usuarioIg(args.instagram);
  const whatsapp = numeroWhatsapp(args.whatsapp);
  const direccion = String(args.direccion ?? "").trim();
  const ciudad = (args.ciudad ?? "Buenos Aires").trim() || "Buenos Aires";
  const link = args.link
    ? linkSeguro(args.link, "link")
    : instagram
      ? `https://www.instagram.com/${instagram}/`
      : whatsapp
        ? `https://wa.me/${whatsapp}`
        : mapsDe({ direccion, barrio, ciudad });
  if (!link) throw new Error("Falta un link: Instagram, WhatsApp o la dirección");
  const datos: any = {
    nombre,
    rubro: String(args.rubro ?? "").trim().toLowerCase() || "otro",
    barrio,
    direccion,
    ciudad,
    link,
    instagram,
    whatsapp,
    actualizadoEn: ahora,
    revisado: true,
  };
  if (args.activoHasta !== undefined) datos.activoHasta = args.activoHasta;
  if (args.isActive !== undefined) datos.isActive = args.isActive;
  if (args.imagenId !== undefined) datos.imagenId = args.imagenId;
  if (args.imagenUrl !== undefined) datos.imagenUrl = args.imagenUrl ? linkSeguro(args.imagenUrl, "imagenUrl") : undefined;
  if (args.historiaId !== undefined) datos.historiaId = args.historiaId;

  let actual: any = null;
  if (args.id) {
    actual = await ctx.db.get(args.id);
    if (!actual) throw new Error("Ese aliado no existe");
  } else {
    // Mismo nombre y barrio = el mismo aliado: se actualiza en vez de duplicarlo
    const todos = await ctx.db.query("aliados").collect();
    actual = todos.find(
      (a: any) => normalizar(a.nombre) === normalizar(nombre) && normalizar(a.barrio) === normalizar(barrio)
    );
  }
  if (actual) {
    if (normalizar(actual.nombre) !== normalizar(nombre)) datos.slug = await slugLibre(ctx, slugDe(nombre), actual._id);
    await ctx.db.patch(actual._id, datos);
    return actual._id as Id<"aliados">;
  }
  return (await ctx.db.insert("aliados", {
    ...datos,
    slug: await slugLibre(ctx, slugDe(nombre)),
    activoHasta: datos.activoHasta ?? ACTIVO_HASTA_DEFAULT,
    isActive: datos.isActive ?? true,
    origenAlta,
    creadoEn: ahora,
  })) as Id<"aliados">;
}

async function soloAdmin(ctx: any) {
  const user = await resolveUser(ctx);
  if (!isAdmin(user)) throw new Error("Solo administradores");
}

/** Alta o edición desde el admin (con `id` edita; sin `id`, mismo nombre y barrio actualiza). Queda "revisado". */
export const guardar = mutation({
  args: { id: v.optional(v.id("aliados")), ...camposAliado },
  handler: async (ctx, args) => {
    await soloAdmin(ctx);
    return await guardarAliado(ctx, args, "admin");
  },
});

/** Marcas rápidas del admin: revisado, kit entregado, prendido/apagado y la respuesta (aceptó o no). */
export const marcar = mutation({
  args: {
    id: v.id("aliados"),
    revisado: v.optional(v.boolean()),
    kitEntregado: v.optional(v.boolean()),
    isActive: v.optional(v.boolean()),
    /** #79: Growth corrige a mano la respuesta (el bot pudo leer mal un "no"). No prende ni apaga nada. */
    consentimiento: v.optional(v.union(v.literal("pendiente"), v.literal("si"), v.literal("no"))),
  },
  handler: async (ctx, args) => {
    await soloAdmin(ctx);
    const a = await ctx.db.get(args.id);
    if (!a) throw new Error("Ese aliado no existe");
    const ahora = Date.now();
    const patch: any = { actualizadoEn: ahora };
    if (args.revisado !== undefined) patch.revisado = args.revisado;
    if (args.consentimiento !== undefined) patch.consentimiento = args.consentimiento;
    if (args.isActive !== undefined) patch.isActive = args.isActive;
    if (args.kitEntregado !== undefined) {
      patch.kitEntregado = args.kitEntregado;
      patch.kitEntregadoEn = args.kitEntregado ? ahora : undefined;
    }
    await ctx.db.patch(args.id, patch);
  },
});

/** Manda ya el aviso con el link (por ejemplo, si llegó el banner por otro lado). Lo puede repetir. */
export const mandarAvisoAhora = mutation({
  args: { id: v.id("aliados") },
  handler: async (ctx, args) => {
    await soloAdmin(ctx);
    if (!(await ctx.db.get(args.id))) throw new Error("Ese aliado no existe");
    await ctx.scheduler.runAfter(0, internal.aliados.enviarAviso, { id: args.id, forzado: true });
  },
});

/** URL firmada para subir una imagen (banner o historia). Devuelve un storageId. */
export const urlParaSubirImagen = mutation({
  args: {},
  handler: async (ctx) => {
    await soloAdmin(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});

async function resumenDe(ctx: any) {
  const todos = await ctx.db.query("aliados").collect();
  const ahora = Date.now();
  const n = (f: (a: any) => boolean) => todos.filter(f).length;
  return {
    total: todos.length,
    publicados: n((a) => a.isActive && a.activoHasta > ahora),
    apagados: n((a) => !a.isActive),
    conImagen: n((a) => Boolean(a.imagenId || a.imagenUrl)),
    conBanner: n((a) => Boolean(a.bannerRecibido)),
    sinRevisar: n((a) => !a.revisado),
    aceptaron: n((a) => a.consentimiento === "si"),
    noAceptaron: n((a) => a.consentimiento === "no"),
    sinRespuesta: n((a) => a.consentimiento === "pendiente"),
    avisoEnviado: n((a) => Boolean(a.avisoEnviadoEn)),
    kitEntregado: n((a) => Boolean(a.kitEntregado)),
    altaAutomatica: n((a) => a.origenAlta === "bot"),
  };
}

/** Todos, también los vencidos o apagados, con su estado (admin). */
export const listarAdmin = query({
  args: {},
  handler: async (ctx) => {
    await soloAdmin(ctx);
    const todos = await ctx.db.query("aliados").collect();
    todos.sort((a, b) => b.creadoEn - a.creadoEn);
    const lista = await Promise.all(
      todos.map(async (a) => ({
        ...a,
        imagen: await conImagen(ctx, a),
        historia: await urlDe(ctx, a.historiaId),
        maps: mapsDe(a),
      }))
    );
    return { resumen: await resumenDe(ctx), lista };
  },
});

/** Solo lectura, para el reporte diario de Growth y del PM: `npx convex run aliados:resumen --prod`. */
export const resumen = internalQuery({
  args: {},
  handler: async (ctx) => {
    const r = await resumenDe(ctx);
    const todos = await ctx.db.query("aliados").collect();
    return {
      ...r,
      lista: todos
        .sort((a, b) => a.creadoEn - b.creadoEn)
        .map((a) => ({
          nombre: a.nombre,
          barrio: a.barrio,
          alta: new Date(a.creadoEn - 3 * HORA).toISOString().slice(0, 16).replace("T", " "),
          publicado: a.isActive && a.activoHasta > Date.now(),
          banner: Boolean(a.bannerRecibido),
          imagen: Boolean(a.imagenId || a.imagenUrl),
          consentimiento: a.consentimiento ?? "-",
          aviso: Boolean(a.avisoEnviadoEn),
          kit: Boolean(a.kitEntregado),
          revisado: Boolean(a.revisado),
        })),
    };
  },
});

/** Lo mismo que `guardar`, para correr desde la PC: `convex run aliados:cargar '{...}' --prod`. */
export const cargar = internalMutation({
  args: { id: v.optional(v.id("aliados")), ...camposAliado },
  handler: async (ctx, args) => guardarAliado(ctx, args, "pc"),
});

/** URL para subir una imagen desde la PC (curl -X POST --data-binary @banner.jpg). */
export const urlSubidaInterna = internalMutation({
  args: {},
  handler: async (ctx) => await ctx.storage.generateUploadUrl(),
});

// ─── Bot de Instagram: alta automática ───────────────────────────────────────

export const porIgsid = internalQuery({
  args: { igsid: v.string() },
  handler: async (ctx, args) => ctx.db.query("aliados").withIndex("by_igsid", (q) => q.eq("igsid", args.igsid)).first(),
});

export const guardarAdjunto = internalMutation({
  args: { igsid: v.string(), tipo: v.string(), storageId: v.id("_storage"), recibidoEn: v.number() },
  handler: async (ctx, args) => {
    await ctx.db.insert("igAdjuntos", args);
  },
});

export const ultimaImagen = internalQuery({
  args: { igsid: v.string() },
  handler: async (ctx, args) =>
    ctx.db
      .query("igAdjuntos")
      .withIndex("by_igsid", (q) => q.eq("igsid", args.igsid))
      .order("desc")
      .first(),
});

/** Las últimas `n` imágenes que mandó por el chat (la más nueva primero). */
export const ultimasImagenes = internalQuery({
  args: { igsid: v.string(), n: v.number() },
  handler: async (ctx, args) =>
    ctx.db
      .query("igAdjuntos")
      .withIndex("by_igsid", (q) => q.eq("igsid", args.igsid))
      .order("desc")
      .take(Math.max(1, Math.min(args.n, 10))),
});

/** El banner lo puso Growth: un link, o una imagen subida en el admin que no es ninguna de las que mandaron por el chat. */
async function bannerDeGrowth(db: any, a: any): Promise<boolean> {
  if (a.imagenUrl) return true;
  if (!a.imagenId) return false;
  if (!a.igsid) return true;
  const delChat = await db
    .query("igAdjuntos")
    .withIndex("by_igsid", (q: any) => q.eq("igsid", a.igsid))
    .filter((q: any) => q.eq(q.field("storageId"), a.imagenId))
    .first();
  return !delChat;
}

/**
 * Ya publicado o en manos de Growth (#71): salió el aviso o Growth lo tiene que mandar a mano, el alta fue a mano
 * (admin o PC), o el banner lo puso Growth. Ahí el bot no cambia el banner ni manda el aviso solo: el 18/11 a Estación
 * Mascota (aviso mandado a mano el 16/11, sin `avisoEnviadoEn`) una foto le pisó el banner y le salió el aviso otra vez.
 */
async function estaPublicado(db: any, a: any): Promise<boolean> {
  if (a.avisoEnviadoEn || a.avisoMailEn) return true;
  if (a.origenAlta !== "bot") return true;
  return await bannerDeGrowth(db, a);
}

export const yaPublicado = internalQuery({
  args: { id: v.id("aliados") },
  handler: async (ctx, args) => {
    const a = await ctx.db.get(args.id);
    return a ? await estaPublicado(ctx.db, a) : false;
  },
});

/**
 * Baja al storage las imágenes que mandó un aliado (las URLs del CDN de Instagram vencen).
 * Devuelve cuántas guardó. Lo llama igOutreach.handle en los chats de aliados.
 */
export const guardarImagenes = internalAction({
  args: {
    igsid: v.string(),
    adjuntos: v.array(v.object({ tipo: v.string(), url: v.string() })),
    recibidoEn: v.number(),
  },
  handler: async (ctx, args): Promise<number> => {
    let n = 0;
    for (const adj of args.adjuntos) {
      if (adj.tipo !== "image" || !/^https:\/\//i.test(adj.url)) continue;
      try {
        const res = await fetch(adj.url);
        const tipo = res.headers.get("content-type") ?? "";
        if (!res.ok || !tipo.startsWith("image/")) continue;
        const storageId = await ctx.storage.store(await res.blob());
        await ctx.runMutation(internal.aliados.guardarAdjunto, { igsid: args.igsid, tipo: "image", storageId, recibidoEn: args.recibidoEn });
        n++;
      } catch (err) {
        console.error("[aliados] no pude bajar la imagen de IG:", (err as Error).message);
      }
    }
    return n;
  },
});

/** Pide a Haiku un JSON con este schema. null si no hay clave o falla. */
async function pedirJson(system: string, user: string, schema: Record<string, unknown>): Promise<any | null> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return null;
  for (let intento = 0; intento < 2; intento++) {
    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
        body: JSON.stringify({
          model: MODEL,
          max_tokens: 2048,
          output_config: { effort: "low", format: { type: "json_schema", schema } },
          system,
          messages: [{ role: "user", content: user }],
        }),
      });
      if (!res.ok) {
        if (res.status === 429 || res.status >= 500) continue;
        return null;
      }
      const json: any = await res.json();
      const out: string = json.content?.find((c: any) => c.type === "text")?.text ?? "";
      const i = out.indexOf("{");
      if (i < 0) continue;
      return JSON.parse(out.slice(i, out.lastIndexOf("}") + 1));
    } catch {
      // un reintento
    }
  }
  return null;
}

const EXTRAER_PROMPT = `Sacás los datos de un local de mascotas (veterinaria, pet shop, peluquería o guardería) de una charla de Instagram con PawPal y de su perfil. Solo usás lo que está escrito: si un dato no está, va vacío. No inventes.
- nombre: el nombre del local como lo escriben ellos o su perfil (sin "@").
- rubro: uno de "veterinaria", "pet shop", "peluquería", "guardería", "otro".
- direccion: calle y número del local, como la escribieron.
- barrio: el barrio (por ejemplo "Caballito", "Palermo", "Pocitos"); si no lo dicen pero la dirección lo deja claro, ponelo; si no, vacío.
- ciudad: "Buenos Aires" o "Montevideo" (u otra si la dicen); si no se sabe, "Buenos Aires".
- whatsapp: un número de WhatsApp o celular del local si lo pasaron, con código de país (Argentina 549..., Uruguay 598...), solo dígitos; si no, vacío.`;

const EXTRAER_SCHEMA = {
  type: "object",
  properties: {
    nombre: { type: "string" },
    rubro: { type: "string", enum: [...RUBROS] },
    direccion: { type: "string" },
    barrio: { type: "string" },
    ciudad: { type: "string" },
    whatsapp: { type: "string" },
  },
  required: ["nombre", "rubro", "direccion", "barrio", "ciudad", "whatsapp"],
  additionalProperties: false,
};

export const crearDesdeBot = internalMutation({
  args: {
    igsid: v.string(),
    nombre: v.string(),
    rubro: v.string(),
    barrio: v.string(),
    direccion: v.string(),
    ciudad: v.string(),
    instagram: v.optional(v.string()),
    whatsapp: v.optional(v.string()),
    imagenId: v.optional(v.id("_storage")),
    /** false = queda apagado (no sale en la app ni en /aliados) hasta que Growth lo complete en el admin. */
    activo: v.optional(v.boolean()),
  },
  handler: async (ctx, args): Promise<Id<"aliados"> | null> => {
    const ya = await ctx.db.query("aliados").withIndex("by_igsid", (q) => q.eq("igsid", args.igsid)).first();
    if (ya) return null;
    const ahora = Date.now();
    let instagram: string | undefined;
    let whatsapp: string | undefined;
    try { instagram = usuarioIg(args.instagram); } catch { instagram = undefined; }
    try { whatsapp = numeroWhatsapp(args.whatsapp); } catch { whatsapp = undefined; }
    const rubro = (RUBROS as readonly string[]).includes(args.rubro) ? args.rubro : "otro";
    const link =
      (instagram && `https://www.instagram.com/${instagram}/`) ||
      (whatsapp && `https://wa.me/${whatsapp}`) ||
      mapsDe(args) ||
      "https://www.instagram.com/pawpal.lat/";
    return await ctx.db.insert("aliados", {
      nombre: args.nombre,
      slug: await slugLibre(ctx, slugDe(args.nombre)),
      rubro,
      barrio: args.barrio,
      direccion: args.direccion,
      ciudad: args.ciudad || "Buenos Aires",
      link,
      instagram,
      whatsapp,
      imagenId: args.imagenId,
      activoHasta: ACTIVO_HASTA_DEFAULT,
      isActive: args.activo ?? true,
      origenAlta: "bot",
      igsid: args.igsid,
      revisado: false,
      consentimiento: "pendiente",
      bannerRecibido: false,
      creadoEn: ahora,
      actualizadoEn: ahora,
    });
  },
});

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Mail interno a Growth (founder@). El asunto siempre empieza con "[Outreach IG]". */
async function avisarGrowth(asunto: string, html: string) {
  const to = process.env.GROWTH_ESCALATION_EMAIL || process.env.SUPPORT_ESCALATION_EMAIL || FOUNDER;
  await callResend(to, `[Outreach IG] ${asunto}`, html);
}

/**
 * El bot les mandó la bienvenida: se crea el aliado, activo y "sin revisar", con el logo que mandaron
 * y los datos que Haiku saca de la charla. Si ya existe (por su chat), no hace nada.
 * Sin nombre (Haiku no lo encuentra, Instagram no devuelve el perfil y no hay @usuario guardado) queda apagado y
 * se le avisa a Growth: el 12/11 salió publicado uno como "Aliado nuevo".
 */
export const altaDesdeBot = internalAction({
  args: { igsid: v.string() },
  handler: async (ctx, args) => {
    if (await ctx.runQuery(internal.aliados.porIgsid, { igsid: args.igsid })) return;
    const perfil = await perfilIg(ctx, args.igsid);
    const chat: { direction: string; text: string; username?: string }[] = await ctx.runQuery(internal.igOutreach.chat, { igsid: args.igsid });
    // Si Instagram no devolvió el perfil, el @usuario que quedó guardado con sus mensajes (si hay).
    const usuario = (perfil.username || chat.find((m) => m.username)?.username || "").trim().replace(/^@/, "");
    const charla = chat
      .map((m) => `${m.direction === "in" ? "Local" : "PawPal"}: ${m.text}`)
      .join("\n")
      .slice(-6000);
    const d = await pedirJson(
      EXTRAER_PROMPT,
      `Perfil de Instagram: usuario "${usuario}", nombre "${perfil.name}".\n\nCharla:\n${charla}`,
      EXTRAER_SCHEMA
    );
    const nombre = String(d?.nombre ?? "").trim() || perfil.name.trim() || (usuario ? `@${usuario}` : "");
    // Sin nombre no se publica: una ficha "Aliado nuevo" parece rota. Queda apagado hasta que Growth lo complete.
    const publicar = nombre !== "";
    const img = await ctx.runQuery(internal.aliados.ultimaImagen, { igsid: args.igsid });
    const id = await ctx.runMutation(internal.aliados.crearDesdeBot, {
      igsid: args.igsid,
      nombre: nombre || NOMBRE_FALTA,
      rubro: String(d?.rubro ?? "otro"),
      barrio: String(d?.barrio ?? "").trim(),
      direccion: String(d?.direccion ?? "").trim(),
      ciudad: String(d?.ciudad ?? "").trim() || "Buenos Aires",
      instagram: usuario || undefined,
      whatsapp: String(d?.whatsapp ?? "").trim() || undefined,
      imagenId: img?.storageId,
      activo: publicar,
    });
    if (!id) return;
    const who = usuario ? `@${usuario}` : nombre || `IGSID ${args.igsid}`;
    if (!publicar) {
      await avisarGrowth(
        `Aliado sin publicar: falta el nombre (${who})`,
        `<p>El bot le mandó la bienvenida a un local, pero no encontré su nombre: no está en la charla e Instagram no me devolvió su perfil. Para que no salga una ficha sin nombre, lo dejé <b>apagado</b> (no sale en la app ni en pawpal.lat/aliados).</p>
<p>En <a href="https://www.pawpal.lat/admin/aliados">pawpal.lat/admin/aliados</a> buscá "${esc(NOMBRE_FALTA)}": completá el nombre (y el barrio), prendelo y marcalo "Revisado". Si ya mandaron el banner y dijeron que sí, mandales el aviso con el botón del admin.</p>
<ul>
<li>Instagram: ${esc(usuario ? "@" + usuario : "(no lo sé; su IGSID es " + args.igsid + ")")}</li>
<li>Rubro: ${esc(String(d?.rubro ?? "otro"))}</li>
<li>Dirección: ${esc(String(d?.direccion ?? "") || "(no la encontré en la charla)")}</li>
<li>Barrio: ${esc(String(d?.barrio ?? "") || "(no lo encontré)")}</li>
<li>Imagen: ${img ? "el logo que mandaron por IG" : "NINGUNA (no llegó una imagen por el chat): subila en el admin"}</li>
</ul>`
      );
      return;
    }
    await avisarGrowth(
      `Aliado publicado solo: ${who}`,
      `<p>El bot le mandó la bienvenida a <b>${esc(who)}</b> y ya está publicado en la app y en pawpal.lat/aliados. Revisá los datos en <a href="https://www.pawpal.lat/admin/aliados">pawpal.lat/admin/aliados</a> y marcalo "Revisado".</p>
<ul>
<li>Nombre: ${esc(nombre)}</li>
<li>Rubro: ${esc(String(d?.rubro ?? "otro"))}</li>
<li>Dirección: ${esc(String(d?.direccion ?? "") || "(no la encontré en la charla)")}</li>
<li>Barrio: ${esc(String(d?.barrio ?? "") || "(no lo encontré)")}</li>
<li>Imagen: ${img ? "el logo que mandaron por IG" : "NINGUNA (no llegó una imagen por el chat): subila en el admin"}</li>
</ul>
<p>Cuando manden el banner y digan que sí, les sale solo el aviso con el link. Si en 48 h no llega el banner, te aviso.</p>`
    );
  },
});

const CONSENTIMIENTO_PROMPT = `Le preguntamos a un local de mascotas (por Instagram), en el mismo mensaje, dos cosas: (1) si está de acuerdo con que PawPal los publicite y con poner nuestro afiche y tarjetas, y (2) si nos pasan una imagen horizontal de 1200 × 400 px (tipo banner) con su logo, o que nos avisen si no tienen y la armamos nosotros. Clasificá su respuesta SOLO sobre la pregunta (1):
- "si": acepta que los publicitemos (sí, dale, de acuerdo, perfecto, obvio, ok, cuenten con nosotros, nos sumamos, etc.), aunque diga que no tiene la imagen.
- "no": se niega a que los publicitemos, o pide que no los publiquemos o que los saquemos.
- "otro": no contesta la pregunta (1). Un "no" sobre la imagen, el banner, el logo, las medidas o el formato ("no tenemos con esas medidas", "no tenemos banner", "no tengo el logo") es "otro", no "no". También si pregunta otra cosa, solo agradece o manda una imagen.`;

/**
 * #79 (Growth 20/11): el DM de bienvenida pregunta a la vez si aceptan y si tienen la imagen de 1200 × 400. El 19/11
 * Karenin Veterinaria contestó "No tenemos con esas medidas" (sobre la imagen) y el bot lo tomó como un "no" a
 * publicitarlos: la apagó y mandó "Aliado no aceptó". Si el "no" viene en un mensaje que habla de la imagen, es dudoso:
 * no se apaga ni cambia la respuesta, y Growth recibe un mail para decidir en Admin > Aliados.
 */
const HABLA_DE_LA_IMAGEN = /banner|medida|tama[nñ]o|logo|imagen|foto|dise[nñ]o|formato|1200|400|\bpx\b|p[ií]xel|resoluci/i;

const CONSENTIMIENTO_SCHEMA = {
  type: "object",
  properties: { respuesta: { type: "string", enum: ["si", "no", "otro"] } },
  required: ["respuesta"],
  additionalProperties: false,
};

export const actualizarDesdeBot = internalMutation({
  args: {
    id: v.id("aliados"),
    imagenId: v.optional(v.id("_storage")),
    consentimiento: v.optional(v.union(v.literal("si"), v.literal("no"))),
  },
  handler: async (ctx, args) => {
    const patch: any = { actualizadoEn: Date.now() };
    if (args.imagenId) {
      patch.imagenId = args.imagenId;
      patch.bannerRecibido = true;
    }
    if (args.consentimiento) patch.consentimiento = args.consentimiento;
    if (args.consentimiento === "no") patch.isActive = false;
    await ctx.db.patch(args.id, patch);
  },
});

/**
 * Un mensaje nuevo en el chat de alguien que ya es aliado (después de la bienvenida). Toma el banner, lee el
 * consentimiento y decide si sale el aviso. `manejado` = el bot no tiene que contestar con el FAQ.
 * Ya publicado o en manos de Growth (`estaPublicado`), una imagen nueva NO reemplaza el banner y el aviso no sale solo
 * (#71, avisos de Growth del 18/11): la imagen queda guardada y Growth recibe un mail con el link (uno por tanda: si
 * mandan varias seguidas, solo el primero), para cambiarlo en Admin > Aliados si hace falta. Si mandaron solo la
 * imagen, el bot no contesta (el FAQ la tomaba como el logo). Si en ese estado dicen que sí, Growth recibe un mail.
 */
export const despuesDelAlta = internalAction({
  args: {
    igsid: v.string(),
    text: v.string(),
    imagenes: v.number(),
    soloHistoria: v.boolean(),
  },
  handler: async (ctx, args): Promise<{ esAliado: boolean; manejado: boolean }> => {
    const a = await ctx.runQuery(internal.aliados.porIgsid, { igsid: args.igsid });
    if (!a) return { esAliado: false, manejado: false };
    // Nos mencionó en una historia: se repostea aparte, el bot no contesta.
    if (args.soloHistoria) return { esAliado: true, manejado: true };
    let consentimiento = a.consentimiento;
    let banner = Boolean(a.bannerRecibido);
    let imagenId: Id<"_storage"> | undefined;
    const publicado: boolean = await ctx.runQuery(internal.aliados.yaPublicado, { id: a._id });
    const soloImagen = /^\[Mandó sin texto/.test(args.text.trim());
    if (args.imagenes > 0 && !publicado) {
      imagenId = (await ctx.runQuery(internal.aliados.ultimaImagen, { igsid: args.igsid }))?.storageId;
      if (imagenId) banner = true;
    }
    let nuevo: "si" | "no" | undefined;
    let noDudoso = false;
    if (consentimiento === "pendiente" && !soloImagen) {
      const r = await pedirJson(CONSENTIMIENTO_PROMPT, `Su respuesta:\n${args.text}`, CONSENTIMIENTO_SCHEMA);
      if (r?.respuesta === "no" && HABLA_DE_LA_IMAGEN.test(args.text)) noDudoso = true;
      else if (r?.respuesta === "si" || r?.respuesta === "no") nuevo = consentimiento = r.respuesta;
    }
    if (imagenId || nuevo) await ctx.runMutation(internal.aliados.actualizarDesdeBot, { id: a._id, imagenId, consentimiento: nuevo });
    if (nuevo === "no") {
      const p = await perfilIg(ctx, args.igsid);
      await avisarGrowth(
        `Aliado no aceptó: ${p.username ? "@" + p.username : a.nombre}`,
        `<p><b>${esc(a.nombre)}</b> contestó que no a la pregunta de si aceptan que los publicitemos. Ya lo apagué: no sale más en la app ni en /aliados.</p>
<p><b>Su mensaje:</b><br>${esc(args.text)}</p>
<p>El bot le contesta con el FAQ. Si hace falta, seguí la charla a mano desde @pawpal.lat. Si fue un malentendido, en Admin &gt; Aliados cambiá su respuesta y tocá «Publicar».</p>`
      );
      return { esAliado: true, manejado: false };
    }
    if (noDudoso) {
      const p = await perfilIg(ctx, args.igsid);
      await avisarGrowth(
        `Revisá si no aceptó: ${p.username ? "@" + p.username : a.nombre}`,
        `<p><b>${esc(a.nombre)}</b> contestó algo que el bot entendió como un "no", pero el mensaje habla de la imagen (medidas, logo o banner), así que <b>no lo apagué ni cambié su respuesta</b>: puede ser un "no tenemos la imagen".</p>
<p><b>Su mensaje:</b><br>${esc(args.text)}</p>
<p>Si de verdad no quieren que los publicitemos, en Admin &gt; Aliados marcá «No aceptó» y tocá «Apagar». El bot le contesta con el FAQ.</p>`
      );
    }
    const quien = a.instagram ? `@${a.instagram}` : a.nombre;
    const recientes: { storageId: Id<"_storage">; recibidoEn: number }[] =
      publicado && args.imagenes > 0 ? await ctx.runQuery(internal.aliados.ultimasImagenes, { igsid: args.igsid, n: args.imagenes + 1 }) : [];
    const fotos = recientes.slice(0, args.imagenes);
    const anterior = recientes[args.imagenes];
    // Varias imágenes seguidas (llegan como mensajes separados): un solo mail por tanda de 10 minutos.
    const mismaTanda = Boolean(anterior && fotos.length && anterior.recibidoEn > fotos[fotos.length - 1].recibidoEn - 10 * 60_000);
    if (publicado && args.imagenes > 0 && !mismaTanda) {
      const links: string[] = [];
      for (const f of fotos) {
        const url = await ctx.storage.getUrl(f.storageId);
        if (url) links.push(url);
      }
      await avisarGrowth(
        `Aliado ya publicado mandó ${args.imagenes === 1 ? "una imagen" : `${args.imagenes} imágenes`}: ${quien}`,
        `<p><b>${esc(a.nombre)}</b> ya está publicado y mandó ${args.imagenes === 1 ? "una imagen" : `${args.imagenes} imágenes`} por Instagram. <b>No cambié su banner</b>: sigue el que está publicado.</p>
<p>${links.map((u, i) => `<a href="${esc(u)}">Imagen ${i + 1}</a>`).join(" · ") || "(no pude armar el link de la imagen)"}</p>
<p>Si es un banner nuevo y lo quieren usar, bajalo y subilo en Admin &gt; Aliados (pawpal.lat/admin/aliados). Si siguen mandando imágenes en los próximos minutos, no te llega otro mail: miralas en el chat de @pawpal.lat.</p>
${soloImagen ? "<p>Mandaron solo la imagen: el bot no les contestó. Si hace falta, respondé a mano desde @pawpal.lat.</p>" : `<p><b>Su mensaje:</b><br>${esc(args.text)}</p><p>El bot le contesta el texto con el FAQ.</p>`}`
      );
    }
    if (publicado && nuevo === "si" && !a.avisoEnviadoEn && !a.avisoMailEn) {
      await avisarGrowth(
        `Aliado dijo que sí: ${quien}`,
        `<p><b>${esc(a.nombre)}</b> dijo que sí a que los publicitemos. Como el alta o el banner los hiciste a mano, el aviso con el link no sale solo: si todavía no se lo mandaste, tocá «Mandar aviso» en Admin &gt; Aliados.</p>
<p><b>Su mensaje:</b><br>${esc(args.text)}</p>`
      );
    }
    if (a.isActive && consentimiento === "si" && banner && !publicado) {
      await ctx.scheduler.runAfter(0, internal.aliados.enviarAviso, { id: a._id, forzado: false });
      return { esAliado: true, manejado: true };
    }
    // Mandaron el banner y todavía no dijeron que sí: el agradecimiento aprobado, una sola vez (si mandan dos imágenes
    // juntas, la reserva es atómica y sale uno solo). Si Instagram no deja, sigue el FAQ como antes.
    if (a.isActive && imagenId && consentimiento === "pendiente" && (await ctx.runMutation(internal.aliados.reservarGraciasBanner, { id: a._id }))) {
      const error = await mandarDm(ctx, args.igsid, { text: TEXTO_GRACIAS_BANNER });
      if (!error) {
        await ctx.runMutation(internal.igBot.logMessage, { igsid: args.igsid, text: TEXTO_GRACIAS_BANNER, direction: "out", autoReplied: true });
        return { esAliado: true, manejado: true };
      }
      await ctx.runMutation(internal.aliados.reservarGraciasBanner, { id: a._id, liberar: true });
    }
    // Ya publicado y mandaron solo una imagen: no hay nada que contestar (lo ve Growth por el mail de arriba).
    if (publicado && args.imagenes > 0 && soloImagen) return { esAliado: true, manejado: true };
    return { esAliado: true, manejado: false };
  },
});

/** Reserva (o libera, si no salió) el agradecimiento del banner. Devuelve true si esta vez le toca mandarlo. */
export const reservarGraciasBanner = internalMutation({
  args: { id: v.id("aliados"), liberar: v.optional(v.boolean()) },
  handler: async (ctx, args): Promise<boolean> => {
    const a = await ctx.db.get(args.id);
    if (!a) return false;
    if (args.liberar) {
      await ctx.db.patch(args.id, { graciasBannerEn: undefined });
      return false;
    }
    if (a.graciasBannerEn) return false;
    await ctx.db.patch(args.id, { graciasBannerEn: Date.now() });
    return true;
  },
});

export const marcarAviso = internalMutation({
  args: { id: v.id("aliados"), enviado: v.boolean() },
  handler: async (ctx, args) => {
    const ahora = Date.now();
    await ctx.db.patch(args.id, args.enviado ? { avisoEnviadoEn: ahora } : { avisoMailEn: ahora });
  },
});

export const leer = internalQuery({
  args: { id: v.id("aliados") },
  handler: async (ctx, args) => {
    const a = await ctx.db.get(args.id);
    return a ? { ...a, historia: await urlDe(ctx, a.historiaId) } : null;
  },
});

/** Manda el aviso "¡Ya están en PawPal!" con el link (y la historia, si se cargó). Si no sale, mail a Growth. */
export const enviarAviso = internalAction({
  args: { id: v.id("aliados"), forzado: v.boolean() },
  handler: async (ctx, args) => {
    const a = await ctx.runQuery(internal.aliados.leer, { id: args.id });
    if (!a || (a.avisoEnviadoEn && !args.forzado)) return;
    const texto = textoAviso(a.slug);
    let error = a.igsid ? await mandarDm(ctx, a.igsid, { text: texto }) : "lo cargaron a mano: no tengo su chat de Instagram";
    if (!error && a.igsid) {
      await ctx.runMutation(internal.igBot.logMessage, { igsid: a.igsid, text: texto, direction: "out", autoReplied: true });
      if (a.historia) {
        const e2 = await mandarDm(ctx, a.igsid, { imagenUrl: a.historia });
        // El eco de Instagram de una imagen llega como este texto: así no parece que contestó una persona.
        if (!e2) await ctx.runMutation(internal.igBot.logMessage, { igsid: a.igsid, text: "[Mandó sin texto: image]", direction: "out", autoReplied: true });
        else error = `salió el texto, pero no la historia (${e2})`;
      }
    }
    await ctx.runMutation(internal.aliados.marcarAviso, { id: a._id, enviado: !error || error.startsWith("salió el texto") });
    if (error) {
      await avisarGrowth(
        `Mandá a mano el aviso a ${a.nombre}`,
        `<p>No pude mandarle solo el aviso a <b>${esc(a.nombre)}</b>: ${esc(error)}. Si pasaron más de 24 h desde su último mensaje, Instagram no deja que lo mande el bot.</p>
<p><b>Texto:</b><br>${esc(texto)}</p>
${a.historia ? `<p><b>Historia para adjuntar:</b> <a href="${esc(a.historia)}">bajala acá</a></p>` : "<p>No hay historia cargada en el admin: mandala vos.</p>"}`
      );
    } else if (!a.historia) {
      await avisarGrowth(
        `Salió el aviso a ${a.nombre}: falta la historia`,
        `<p>Le salió solo el aviso con el link a <b>${esc(a.nombre)}</b>, pero no había historia cargada en el admin. Mandásela vos desde @pawpal.lat.</p>`
      );
    }
  },
});

/** Cada hora: aliados de alta automática que pasaron 48 h sin banner. Growth recibe un mail (una vez). */
export const revisarPendientes = internalMutation({
  args: {},
  handler: async (ctx) => {
    const ahora = Date.now();
    const activos = await ctx.db.query("aliados").withIndex("by_isActive", (q) => q.eq("isActive", true)).collect();
    for (const a of activos) {
      if (a.origenAlta !== "bot" || a.bannerRecibido || a.avisoEnviadoEn || a.aviso48En) continue;
      if (a.creadoEn > ahora - ESPERA_BANNER) continue;
      if (await estaPublicado(ctx.db, a)) continue; // #71: Growth ya le puso el banner o le mandó el aviso
      await ctx.db.patch(a._id, { aviso48En: ahora });
      if (a.consentimiento === "si") await ctx.scheduler.runAfter(0, internal.aliados.enviarAviso, { id: a._id, forzado: false });
      await ctx.scheduler.runAfter(0, internal.aliados.mailSinBanner, { id: a._id });
    }
  },
});

export const mailSinBanner = internalAction({
  args: { id: v.id("aliados") },
  handler: async (ctx, args) => {
    const a = await ctx.runQuery(internal.aliados.leer, { id: args.id });
    if (!a) return;
    await avisarGrowth(
      `48 h sin banner: ${a.nombre}`,
      `<p><b>${esc(a.nombre)}</b> no mandó el banner 1200 × 400 en 48 h. Queda publicado con ${a.imagenId || a.imagenUrl ? "el logo que mandaron" : "el ícono genérico (no hay imagen: subila en el admin)"}.</p>
<p>${a.consentimiento === "si" ? "Ya habían dicho que sí: intenté mandarles el aviso con el link (si no sale, te llega otro mail)." : "Todavía no contestaron si aceptan que los publicitemos: el aviso con el link sale cuando digan que sí, o lo mandás desde el admin."}</p>`
    );
  },
});

// ─── Historias de aliados: repost automático ─────────────────────────────────

export const historiaYaVista = internalQuery({
  args: { urlOriginal: v.string() },
  handler: async (ctx, args) =>
    Boolean(await ctx.db.query("historiasAliados").withIndex("by_urlOriginal", (q) => q.eq("urlOriginal", args.urlOriginal)).first()),
});

export const registrarHistoria = internalMutation({
  args: {
    aliadoId: v.id("aliados"),
    igsid: v.string(),
    urlOriginal: v.string(),
    storageId: v.optional(v.id("_storage")),
    estado: v.union(v.literal("publicada"), v.literal("error")),
    error: v.optional(v.string()),
    mediaId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("historiasAliados", { ...args, en: Date.now() });
  },
});

async function graphPost(url: string, params: Record<string, string>): Promise<any> {
  const res = await fetch(url, { method: "POST", body: new URLSearchParams(params) });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok || json?.error) throw new Error(`Instagram ${res.status}: ${JSON.stringify(json?.error ?? json).slice(0, 300)}`);
  return json;
}

/**
 * Un aliado activo nos mencionó en una historia: la publicamos como historia nuestra (Content Publishing API,
 * media_type STORIES). Necesita el permiso de publicar en el token; si Meta no deja, mail a Growth para repostearla a mano.
 */
export const repostearHistoria = internalAction({
  args: { igsid: v.string(), url: v.string() },
  handler: async (ctx, args) => {
    const a = await ctx.runQuery(internal.aliados.porIgsid, { igsid: args.igsid });
    if (!a || !a.isActive) return;
    if (await ctx.runQuery(internal.aliados.historiaYaVista, { urlOriginal: args.url })) return;
    let storageId: Id<"_storage"> | undefined;
    let publica = "";
    try {
      const res = await fetch(args.url);
      if (!res.ok) throw new Error(`no pude bajar la historia (${res.status})`);
      const tipo = res.headers.get("content-type") ?? "";
      storageId = await ctx.storage.store(await res.blob());
      publica = (await ctx.storage.getUrl(storageId)) ?? "";
      const token = await igToken(ctx);
      if (!token) throw new Error("falta IG_ACCESS_TOKEN");
      const esVideo = tipo.startsWith("video/");
      const cont = await graphPost(`${accountUrl()}/media`, {
        media_type: "STORIES",
        [esVideo ? "video_url" : "image_url"]: publica,
        access_token: token,
      });
      if (esVideo) {
        for (let i = 0; i < 24; i++) {
          await new Promise((r) => setTimeout(r, 5000));
          const st: any = await (await fetch(`${graphBase()}/${cont.id}?fields=status_code&access_token=${encodeURIComponent(token)}`)).json();
          if (st?.status_code === "FINISHED") break;
          if (st?.status_code === "ERROR" || st?.status_code === "EXPIRED") throw new Error(`Instagram no procesó el video (${st.status_code})`);
        }
      }
      const pub = await graphPost(`${accountUrl()}/media_publish`, { creation_id: String(cont.id), access_token: token });
      await ctx.runMutation(internal.aliados.registrarHistoria, {
        aliadoId: a._id, igsid: args.igsid, urlOriginal: args.url, storageId, estado: "publicada", mediaId: String(pub.id ?? ""),
      });
    } catch (err) {
      const error = (err as Error).message;
      await ctx.runMutation(internal.aliados.registrarHistoria, {
        aliadoId: a._id, igsid: args.igsid, urlOriginal: args.url, storageId, estado: "error", error,
      });
      const p = await perfilIg(ctx, args.igsid);
      await avisarGrowth(
        `Historia de aliado: ${p.username ? "@" + p.username : a.nombre}`,
        `<p><b>${esc(a.nombre)}</b> nos mencionó en una historia y no se pudo repostear sola (${esc(error)}). Reposteala a mano desde @pawpal.lat (en la app de Instagram: la mención en los mensajes → "Agregar a tu historia").</p>
${publica ? `<p><a href="${esc(publica)}">Copia de la historia</a></p>` : ""}`
      );
    }
  },
});
