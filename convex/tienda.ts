// Tienda fase 1 (versión del 23/11, pedido de PM del 16/11): los negocios verificados (primero pet shops) cargan
// productos con foto y precio, y se ven en su perfil público. PawPal no cobra comisión ni maneja pagos: "Lo quiero" abre
// el chat con el negocio y el pago y la entrega se arreglan directo entre las dos partes. Gratis hasta el 31/12.
// Fase 2 (después): carrito, pedidos, reseñas de productos, búsqueda de productos, zonas de entrega.

import { query, mutation } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { v, ConvexError } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { resolveUser, isAdmin } from "./_helpers/auth";
import { programarPush } from "./_helpers/push";
import { MAX_SERVICIOS, tipoDeServicioNegocio } from "./businesses";

export const CATEGORIAS = ["alimento", "accesorios", "higiene", "juguetes", "salud", "otros"] as const;
export type Categoria = (typeof CATEGORIAS)[number];
export const MAX_PRODUCTOS = 50;
export const MAX_NOMBRE = 80;
export const MAX_DESCRIPCION = 400;
export const MAX_PRECIO = 5_000_000; // pesos
export const MAX_MENSAJE = 1000;
const MAX_FOTO_BYTES = 5 * 1024 * 1024;
const VENTANA_FOTO = 30 * 60 * 1000; // la foto se sube y se guarda en el mismo momento
const MAX_CHARLAS_NUEVAS_DIA = 10; // el mismo límite que convex/messages.ts
const MAX_MENSAJES_MINUTO = 30; // ídem

const categoria = v.union(
  v.literal("alimento"),
  v.literal("accesorios"),
  v.literal("higiene"),
  v.literal("juguetes"),
  v.literal("salud"),
  v.literal("otros")
);

type Ctx = QueryCtx | MutationCtx;

// ─── Ayudas ──────────────────────────────────────────────────────────────────

/** El negocio de quien llama (el primero, como el panel de negocio). Null si no tiene. */
async function negocioDe(ctx: Ctx, userId: Id<"users">) {
  return await ctx.db
    .query("businesses")
    .withIndex("by_userId", (q) => q.eq("userId", userId))
    .first();
}

/** Para cargar o editar productos: sesión + negocio aprobado. */
async function miNegocioAprobado(ctx: MutationCtx) {
  const user = await resolveUser(ctx);
  if (!user) throw new ConvexError("Iniciá sesión para continuar");
  const negocio = await negocioDe(ctx, user._id);
  if (!negocio) throw new ConvexError("Primero registrá tu negocio");
  if (!negocio.isVerified) {
    throw new ConvexError("Tu negocio todavía está en revisión. Vas a poder cargar productos cuando lo aprobemos.");
  }
  return { user, negocio };
}

async function productoPropio(ctx: MutationCtx, productoId: Id<"businessProducts">) {
  const { user, negocio } = await miNegocioAprobado(ctx);
  const producto = await ctx.db.get(productoId);
  if (!producto || producto.businessId !== negocio._id) throw new ConvexError("Ese producto no es de tu tienda");
  return { user, negocio, producto };
}

const visible = (p: Doc<"businessProducts">) => !p.ocultoPorAdmin;

/** Productos que se muestran: primero los que hay, después los agotados; dentro de cada grupo, el más nuevo primero. */
function ordenar<T extends Doc<"businessProducts">>(lista: T[]): T[] {
  return [...lista].sort(
    (a, b) => Number(b.hayStock) - Number(a.hayStock) || b.creadoEn - a.creadoEn || (a._id < b._id ? -1 : 1)
  );
}

async function fotoUrl(ctx: Ctx, fotoId?: Id<"_storage">) {
  if (!fotoId) return null;
  return (await ctx.storage.getUrl(fotoId)) ?? null;
}

/** Recalcula cuántos productos muestra la tienda (lo leen Explorar y la lista de negocios sin abrir los productos). */
async function recontar(ctx: MutationCtx, businessId: Id<"businesses">) {
  const productos = await ctx.db
    .query("businessProducts")
    .withIndex("by_businessId", (q) => q.eq("businessId", businessId))
    .collect();
  const n = productos.filter(visible).length;
  const negocio = await ctx.db.get(businessId);
  if (negocio && (negocio.productosVisibles ?? 0) !== n) {
    await ctx.db.patch(businessId, { productosVisibles: n });
  }
  return n;
}

function textoLimpio(s: string | undefined, max: number, campo: string, min = 0) {
  const t = String(s ?? "").replace(/\s+/g, " ").trim();
  if (t.length < min) throw new ConvexError(`Completá ${campo}`);
  if (t.length > max) throw new ConvexError(`${campo[0].toUpperCase()}${campo.slice(1)}: hasta ${max} letras`);
  return t;
}

function precioLimpio(precio: number) {
  if (!Number.isFinite(precio) || precio <= 0) throw new ConvexError("Poné un precio mayor a cero");
  const p = Math.round(precio);
  if (p > MAX_PRECIO) throw new ConvexError("Revisá el precio: es demasiado alto");
  return p;
}

/** La foto tiene que ser una imagen recién subida (no un archivo viejo de otra persona) y de hasta 5 MB. */
async function fotoValida(ctx: MutationCtx, fotoId: Id<"_storage">) {
  const meta = await ctx.db.system.get(fotoId);
  if (!meta) throw new ConvexError("No encontramos la foto. Probá subirla de nuevo.");
  if (Date.now() - meta._creationTime > VENTANA_FOTO) throw new ConvexError("Subí la foto de nuevo");
  if (meta.contentType && !meta.contentType.startsWith("image/")) throw new ConvexError("La foto tiene que ser una imagen");
  if (meta.size > MAX_FOTO_BYTES) throw new ConvexError("La foto no puede superar los 5 MB");
  const usada = await ctx.db.query("businessProducts").withIndex("by_fotoId", (q) => q.eq("fotoId", fotoId)).first();
  if (usada) throw new ConvexError("Esa foto ya está en otro producto. Subila de nuevo.");
  return fotoId;
}

// ─── Lo que ve el negocio ────────────────────────────────────────────────────

/** "Mis productos": todos los productos del negocio, también los agotados y los que ocultó un admin. */
export const misProductos = query({
  args: {},
  handler: async (ctx) => {
    const user = await resolveUser(ctx);
    if (!user) return null;
    const negocio = await negocioDe(ctx, user._id);
    if (!negocio) return null;
    const productos = await ctx.db
      .query("businessProducts")
      .withIndex("by_businessId", (q) => q.eq("businessId", negocio._id))
      .collect();
    return {
      negocio: {
        _id: negocio._id,
        businessName: negocio.businessName,
        businessType: negocio.businessType,
        isVerified: negocio.isVerified,
      },
      // "Mis publicaciones" (PM 18/11, parte 3): servicios y productos en una sola pantalla
      servicios: negocio.services.map((s, indice) => ({
        indice,
        name: s.name,
        price: s.price,
        duration: s.duration ?? "",
        description: s.description ?? "",
        ...tipoDeServicioNegocio(s, negocio.businessType),
      })),
      maxServicios: MAX_SERVICIOS,
      max: MAX_PRODUCTOS,
      productos: await Promise.all(
        ordenar(productos).map(async (p) => ({
          _id: p._id,
          nombre: p.nombre,
          precio: p.precio,
          categoria: p.categoria,
          descripcion: p.descripcion ?? "",
          hayStock: p.hayStock,
          ocultoPorAdmin: Boolean(p.ocultoPorAdmin),
          fotoUrl: await fotoUrl(ctx, p.fotoId),
        }))
      ),
    };
  },
});

export const crearProducto = mutation({
  args: {
    nombre: v.string(),
    precio: v.number(),
    categoria,
    descripcion: v.optional(v.string()),
    fotoId: v.optional(v.id("_storage")),
    hayStock: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { negocio } = await miNegocioAprobado(ctx);
    const actuales = await ctx.db
      .query("businessProducts")
      .withIndex("by_businessId", (q) => q.eq("businessId", negocio._id))
      .collect();
    if (actuales.length >= MAX_PRODUCTOS) {
      throw new ConvexError(`Tu tienda ya tiene ${MAX_PRODUCTOS} productos, el máximo por ahora. Borrá uno para sumar otro.`);
    }
    const ahora = Date.now();
    const descripcion = textoLimpio(args.descripcion, MAX_DESCRIPCION, "la descripción");
    const id = await ctx.db.insert("businessProducts", {
      businessId: negocio._id,
      nombre: textoLimpio(args.nombre, MAX_NOMBRE, "el nombre del producto", 2),
      precio: precioLimpio(args.precio),
      categoria: args.categoria,
      descripcion: descripcion || undefined,
      fotoId: args.fotoId ? await fotoValida(ctx, args.fotoId) : undefined,
      hayStock: args.hayStock ?? true,
      creadoEn: ahora,
      actualizadoEn: ahora,
    });
    await recontar(ctx, negocio._id);
    return id;
  },
});

export const editarProducto = mutation({
  args: {
    productoId: v.id("businessProducts"),
    nombre: v.optional(v.string()),
    precio: v.optional(v.number()),
    categoria: v.optional(categoria),
    descripcion: v.optional(v.string()),
    fotoId: v.optional(v.id("_storage")),
    quitarFoto: v.optional(v.boolean()),
    hayStock: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { negocio, producto } = await productoPropio(ctx, args.productoId);
    const patch: Partial<Doc<"businessProducts">> = { actualizadoEn: Date.now() };
    if (args.nombre !== undefined) patch.nombre = textoLimpio(args.nombre, MAX_NOMBRE, "el nombre del producto", 2);
    if (args.precio !== undefined) patch.precio = precioLimpio(args.precio);
    if (args.categoria !== undefined) patch.categoria = args.categoria;
    if (args.descripcion !== undefined) {
      patch.descripcion = textoLimpio(args.descripcion, MAX_DESCRIPCION, "la descripción") || undefined;
    }
    if (args.hayStock !== undefined) patch.hayStock = args.hayStock;
    const fotoVieja = producto.fotoId;
    if (args.fotoId && args.fotoId !== fotoVieja) {
      patch.fotoId = await fotoValida(ctx, args.fotoId);
    } else if (args.quitarFoto) {
      patch.fotoId = undefined;
    }
    await ctx.db.patch(producto._id, patch);
    // La foto anterior ya no la usa nadie
    if (fotoVieja && "fotoId" in patch && patch.fotoId !== fotoVieja) {
      await ctx.storage.delete(fotoVieja).catch(() => {});
    }
    await recontar(ctx, negocio._id);
  },
});

export const borrarProducto = mutation({
  args: { productoId: v.id("businessProducts") },
  handler: async (ctx, args) => {
    const { negocio, producto } = await productoPropio(ctx, args.productoId);
    await ctx.db.delete(producto._id);
    if (producto.fotoId) await ctx.storage.delete(producto.fotoId).catch(() => {});
    await recontar(ctx, negocio._id);
  },
});

// ─── Lo que ve cualquiera ────────────────────────────────────────────────────

/** Vitrina del perfil público del negocio. Solo negocios verificados; sin los productos que ocultó un admin. */
export const productosDeNegocio = query({
  args: { businessId: v.id("businesses") },
  handler: async (ctx, args) => {
    const negocio = await ctx.db.get(args.businessId);
    if (!negocio || !negocio.isVerified) return [];
    const productos = await ctx.db
      .query("businessProducts")
      .withIndex("by_businessId", (q) => q.eq("businessId", args.businessId))
      .collect();
    return await Promise.all(
      ordenar(productos.filter(visible)).map(async (p) => ({
        _id: p._id,
        nombre: p.nombre,
        precio: p.precio,
        categoria: p.categoria,
        descripcion: p.descripcion ?? "",
        hayStock: p.hayStock,
        fotoUrl: await fotoUrl(ctx, p.fotoId),
      }))
    );
  },
});

/** Tiendas con productos para la tarjeta de Explorar (lee solo negocios verificados, no productos). */
export const tiendasParaExplorar = query({
  args: { city: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const verificados = await ctx.db
      .query("businesses")
      .withIndex("by_isVerified", (q) => q.eq("isVerified", true))
      .collect();
    const conProductos = verificados.filter((b) => (b.productosVisibles ?? 0) > 0);
    // Primero las de la ciudad elegida; si no hay, todas (hoy son pocas y casi todas de Buenos Aires)
    const enCiudad = args.city ? conProductos.filter((b) => b.city === args.city) : conProductos;
    const lista = (enCiudad.length > 0 ? enCiudad : conProductos)
      .sort((a, b) => (b.productosVisibles ?? 0) - (a.productosVisibles ?? 0) || a.createdAt - b.createdAt)
      .slice(0, 6);
    return {
      total: conProductos.length,
      tiendas: lista.map((b) => ({
        _id: b._id,
        businessName: b.businessName,
        businessType: b.businessType,
        logoUrl: b.logoUrl ?? null,
        city: b.city,
        productos: b.productosVisibles ?? 0,
      })),
    };
  },
});

/** Aliados que tienen tienda con productos: el banner del aliado muestra "Ver tienda". */
export const tiendasDeAliados = query({
  args: {},
  handler: async (ctx) => {
    const activos = await ctx.db.query("aliados").withIndex("by_isActive", (q) => q.eq("isActive", true)).collect();
    const salida: { aliadoId: Id<"aliados">; businessId: Id<"businesses"> }[] = [];
    for (const a of activos) {
      if (!a.businessId) continue;
      const b = await ctx.db.get(a.businessId);
      if (b && b.isVerified && (b.productosVisibles ?? 0) > 0) salida.push({ aliadoId: a._id, businessId: b._id });
    }
    return salida;
  },
});

/**
 * Negocios que son aliados de PawPal (aliado publicado y no vencido, unido al negocio en Admin > Negocios > Tiendas).
 * La app les pone la insignia "Aliado PawPal" en el perfil, en Buscar y en Explorar (PM 18/11). Lee solo los
 * aliados activos (hasta ~25) y devuelve ids; no depende de que tengan productos.
 */
export const negociosAliados = query({
  args: {},
  handler: async (ctx) => {
    const ahora = Date.now();
    const activos = await ctx.db.query("aliados").withIndex("by_isActive", (q) => q.eq("isActive", true)).collect();
    const ids = new Set<Id<"businesses">>();
    for (const a of activos) {
      if (!a.businessId || !(a.activoHasta > ahora)) continue;
      const b = await ctx.db.get(a.businessId);
      if (b && b.isVerified) ids.add(b._id);
    }
    return [...ids];
  },
});

// ─── Tiendas tipo Mercado Libre (PM 18/11, parte 4) ───────────────────────
// /tiendas: buscás un producto en todas las tiendas a la vez (texto, categoría, ciudad) o entrás a una tienda. Lee solo
// los negocios verificados con productos (hoy unos pocos) y los productos de esos negocios (máx. 50 cada uno).

export const MAX_RESULTADOS = 60;
const sinTildesT = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** ¿El producto coincide con todas las palabras buscadas? (nombre, descripción, categoría y nombre de la tienda) */
export function coincide(texto: string, p: { nombre: string; descripcion?: string; categoria: string }, tienda: string) {
  const palabras = sinTildesT(texto).split(/\s+/).filter((w) => w.length > 0);
  if (palabras.length === 0) return true;
  const donde = sinTildesT(`${p.nombre} ${p.descripcion ?? ""} ${p.categoria} ${tienda}`);
  return palabras.every((w) => donde.includes(w));
}

async function tiendasConProductos(ctx: Ctx, city?: string) {
  const verificados = await ctx.db
    .query("businesses")
    .withIndex("by_isVerified", (q) => q.eq("isVerified", true))
    .collect();
  const con = verificados.filter((b) => (b.productosVisibles ?? 0) > 0);
  return city ? con.filter((b) => b.city === city) : con;
}

export const buscarProductos = query({
  args: { texto: v.optional(v.string()), categoria: v.optional(categoria), city: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const texto = (args.texto ?? "").slice(0, 80);
    const tiendas = await tiendasConProductos(ctx, args.city);
    const encontrados: { p: Doc<"businessProducts">; b: Doc<"businesses"> }[] = [];
    for (const b of tiendas) {
      const productos = await ctx.db
        .query("businessProducts")
        .withIndex("by_businessId", (q) => q.eq("businessId", b._id))
        .collect();
      for (const p of productos) {
        if (!visible(p)) continue;
        if (args.categoria && p.categoria !== args.categoria) continue;
        if (!coincide(texto, p, b.businessName)) continue;
        encontrados.push({ p, b });
      }
    }
    // Primero los que hay, después los más nuevos
    encontrados.sort((x, y) => Number(y.p.hayStock) - Number(x.p.hayStock) || y.p.creadoEn - x.p.creadoEn);
    const pagina = encontrados.slice(0, MAX_RESULTADOS);
    return {
      total: encontrados.length,
      productos: await Promise.all(
        pagina.map(async ({ p, b }) => ({
          _id: p._id,
          nombre: p.nombre,
          precio: p.precio,
          categoria: p.categoria,
          descripcion: p.descripcion ?? "",
          hayStock: p.hayStock,
          fotoUrl: await fotoUrl(ctx, p.fotoId),
          tienda: { _id: b._id, businessName: b.businessName, city: b.city },
        }))
      ),
    };
  },
});

/** "Todas las tiendas": cada una con logo, portada, barrio y cuántos productos tiene. */
export const todasLasTiendas = query({
  args: { city: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const tiendas = await tiendasConProductos(ctx, args.city);
    return tiendas
      .sort((a, b) => (b.productosVisibles ?? 0) - (a.productosVisibles ?? 0) || a.createdAt - b.createdAt)
      .map((b) => ({
        _id: b._id,
        businessName: b.businessName,
        businessType: b.businessType,
        logoUrl: b.logoUrl ?? null,
        portada: (b.galleryUrls ?? []).filter(Boolean)[0] ?? null,
        city: b.city,
        address: b.address ?? null,
        productos: b.productosVisibles ?? 0,
      }));
  },
});

// ─── "Lo quiero": abre el chat con el negocio ────────────────────────────────

/**
 * Manda la consulta por un producto al negocio y devuelve la charla para abrirla. Sirve aunque quien compra y el
 * negocio no tengan reserva ni favorito en común (la regla de convex/messages.ts es para cuidadores). Mismos límites
 * que el chat: 10 charlas nuevas por día y 30 mensajes por minuto, y respeta los bloqueos.
 */
export const consultarProducto = mutation({
  args: { productoId: v.id("businessProducts"), mensaje: v.string() },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) throw new ConvexError("Iniciá sesión para escribirle al negocio");
    const producto = await ctx.db.get(args.productoId);
    if (!producto || !visible(producto)) throw new ConvexError("Ese producto ya no está en la tienda");
    const negocio = await ctx.db.get(producto.businessId);
    if (!negocio || !negocio.isVerified) throw new ConvexError("Esa tienda no está disponible");
    if (negocio.userId === user._id) throw new ConvexError("Es un producto de tu propia tienda");
    const dueno = await ctx.db.get(negocio.userId);
    if (!dueno || (dueno as any).deletedAt) throw new ConvexError("Esa tienda no está disponible");

    const mensaje = String(args.mensaje ?? "").trim();
    if (!mensaje) throw new ConvexError("Escribí tu mensaje");
    if (mensaje.length > MAX_MENSAJE) throw new ConvexError(`El mensaje puede tener hasta ${MAX_MENSAJE} letras`);

    const bloqueado = await ctx.db
      .query("blockedUsers")
      .withIndex("by_pair", (q) => q.eq("blockerId", negocio.userId).eq("blockedId", user._id))
      .first();
    if (bloqueado) throw new ConvexError("No podés enviarle mensajes a esta tienda");

    const ahora = Date.now();
    const recientes = await ctx.db
      .query("messages")
      .withIndex("by_senderId", (q) => q.eq("senderId", user._id))
      .filter((q) => q.gt(q.field("_creationTime"), ahora - 60 * 1000))
      .collect();
    if (recientes.length >= MAX_MENSAJES_MINUTO) {
      throw new ConvexError("Estás enviando mensajes demasiado rápido. Esperá un momento.");
    }

    // La charla entre los dos (ids ordenados, como convex/messages.ts)
    const [participant1Id, participant2Id] =
      user._id < negocio.userId ? [user._id, negocio.userId] : [negocio.userId, user._id];
    let charla = await ctx.db
      .query("conversations")
      .withIndex("by_participants", (q) => q.eq("participant1Id", participant1Id).eq("participant2Id", participant2Id))
      .unique();
    if (!charla) {
      const iniciadas = await ctx.db
        .query("conversations")
        .withIndex("by_initiatedBy", (q) => q.eq("initiatedBy", user._id))
        .collect();
      if (iniciadas.filter((c) => c._creationTime >= ahora - 24 * 60 * 60 * 1000).length >= MAX_CHARLAS_NUEVAS_DIA) {
        throw new ConvexError("Alcanzaste el límite de conversaciones nuevas por día. Intentá mañana.");
      }
      const id = await ctx.db.insert("conversations", {
        participant1Id,
        participant2Id,
        initiatedBy: user._id,
        tiendaId: negocio._id,
        unreadCount1: 0,
        unreadCount2: 0,
        isArchived1: false,
        isArchived2: false,
        updatedAt: ahora,
      });
      charla = (await ctx.db.get(id))!;
    }

    const messageId = await ctx.db.insert("messages", {
      conversationId: charla._id,
      senderId: user._id,
      content: mensaje,
      messageType: "text",
      isRead: false,
      isDeleted: false,
      updatedAt: ahora,
    });
    const soy1 = user._id === charla.participant1Id;
    await ctx.db.patch(charla._id, {
      lastMessageId: messageId,
      lastMessageText: mensaje,
      lastMessageAt: ahora,
      lastMessageSenderId: user._id,
      ...(soy1 ? { unreadCount2: charla.unreadCount2 + 1 } : { unreadCount1: charla.unreadCount1 + 1 }),
      // Quien compra la vuelve a ver aunque la hubiera archivado
      ...(soy1 ? { isArchived1: false } : { isArchived2: false }),
      updatedAt: ahora,
    });

    const nombre = user.name?.split(" ")[0] ?? "Alguien";
    const titulo = `Consulta en tu tienda: ${producto.nombre}`;
    const cuerpo = `${nombre}: ${mensaje.length > 60 ? mensaje.slice(0, 60) + "..." : mensaje}`;
    await ctx.db.insert("notifications", {
      userId: negocio.userId,
      title: titulo,
      body: cuerpo,
      type: "new_message",
      link: `/messages/${charla._id}`,
      isRead: false,
      updatedAt: ahora,
    });
    await programarPush(ctx, {
      userId: negocio.userId,
      title: titulo,
      body: cuerpo,
      link: `/messages/${charla._id}`,
      grupo: `chat-${charla._id}`,
    });
    return charla._id;
  },
});

// ─── Admin ───────────────────────────────────────────────────────────────────

async function soloAdmin(ctx: Ctx) {
  const user = await resolveUser(ctx);
  if (!isAdmin(user)) throw new ConvexError("Solo administradores");
  return user;
}

/** Admin > Negocios > Tiendas: cada negocio verificado con sus productos, y los aliados para vincular. */
export const adminTiendas = query({
  args: {},
  handler: async (ctx) => {
    await soloAdmin(ctx);
    const negocios = await ctx.db
      .query("businesses")
      .withIndex("by_isVerified", (q) => q.eq("isVerified", true))
      .collect();
    const aliados = await ctx.db.query("aliados").collect();
    const tiendas = await Promise.all(
      negocios.map(async (b) => {
        const productos = await ctx.db
          .query("businessProducts")
          .withIndex("by_businessId", (q) => q.eq("businessId", b._id))
          .collect();
        return {
          _id: b._id,
          businessName: b.businessName,
          businessType: b.businessType,
          city: b.city,
          aliadoId: aliados.find((a) => a.businessId === b._id)?._id ?? null,
          productos: await Promise.all(
            ordenar(productos).map(async (p) => ({
              _id: p._id,
              nombre: p.nombre,
              precio: p.precio,
              categoria: p.categoria,
              hayStock: p.hayStock,
              ocultoPorAdmin: Boolean(p.ocultoPorAdmin),
              fotoUrl: await fotoUrl(ctx, p.fotoId),
            }))
          ),
        };
      })
    );
    tiendas.sort((a, b) => b.productos.length - a.productos.length || a.businessName.localeCompare(b.businessName));
    return {
      tiendas,
      aliados: aliados
        .sort((a, b) => a.nombre.localeCompare(b.nombre))
        .map((a) => ({ _id: a._id, nombre: a.nombre, barrio: a.barrio, businessId: a.businessId ?? null })),
    };
  },
});

export const ocultarProducto = mutation({
  args: { productoId: v.id("businessProducts"), oculto: v.boolean() },
  handler: async (ctx, args) => {
    await soloAdmin(ctx);
    const p = await ctx.db.get(args.productoId);
    if (!p) throw new ConvexError("Ese producto no existe");
    await ctx.db.patch(p._id, { ocultoPorAdmin: args.oculto || undefined, actualizadoEn: Date.now() });
    await recontar(ctx, p.businessId);
  },
});

/** Une un aliado con su tienda (o la desune con businessId vacío). Un negocio puede estar en un solo aliado. */
export const vincularAliado = mutation({
  args: { businessId: v.id("businesses"), aliadoId: v.optional(v.id("aliados")) },
  handler: async (ctx, args) => {
    await soloAdmin(ctx);
    const negocio = await ctx.db.get(args.businessId);
    if (!negocio) throw new ConvexError("Ese negocio no existe");
    const aliados = await ctx.db.query("aliados").collect();
    for (const a of aliados) {
      if (a.businessId === args.businessId && a._id !== args.aliadoId) await ctx.db.patch(a._id, { businessId: undefined });
    }
    if (args.aliadoId) {
      const a = await ctx.db.get(args.aliadoId);
      if (!a) throw new ConvexError("Ese aliado no existe");
      await ctx.db.patch(a._id, { businessId: args.businessId });
    }
  },
});
