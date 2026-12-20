/**
 * Herramientas del chat de una reserva (versión 23/11, filas E y F; PM "ok a todo" 13/11).
 *
 * - Reporte (E): el cuidador, con la reserva en curso o terminada, manda una foto, cuánto duró y "lo importante".
 *   Sale como un mensaje con formato en el chat (con la foto, si mandó una).
 * - Acuerdo de cuidado (F): cualquiera de los dos arma horarios, llaves, emergencias y qué pasa si se cancela.
 *   Sale como mensaje y el otro lo acepta desde el chat. Un acuerdo nuevo reemplaza al anterior sin aceptar.
 *
 * PawPal no interviene en lo que acuerdan: lo guarda en el chat para los dos. Las reservas se buscan entre las dos
 * personas del chat (no hace falta que la charla tenga `bookingId`: si el dueño escribió primero, no lo tiene).
 */
import { query, mutation, type MutationCtx, type QueryCtx } from "./_generated/server";
import { v, ConvexError } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { resolveUser } from "./_helpers/auth";
import { programarPush } from "./_helpers/push";

const DIA_MS = 24 * 60 * 60 * 1000;
const MAX_FOTO = 10 * 1024 * 1024; // 10 MB, como el comprobante
const VENTANA_FOTO = 30 * 60 * 1000; // la foto se tiene que haber subido hace menos de 30 min
const MAX_CAMPO = 300;
const MAX_IMPORTANTE = 600;

/** Con el reporte: reservas en curso o terminadas (o aceptadas cuyo día ya llegó: muchos no tocan "Iniciar"). */
const HECHAS = new Set(["in_progress", "completed", "needs_confirmation", "payout_pending", "paid_out"]);
/** Con el acuerdo: reservas que todavía no pasaron. */
const POR_VENIR = new Set(["pending", "accepted", "in_progress"]);
/** El reporte se ofrece hasta 14 días después del servicio. */
const DIAS_REPORTE = 14;

const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

/** "2026-11-19" de hoy en Buenos Aires / Montevideo (UTC-3, sin horario de verano). */
export function hoyLocal(ahora = Date.now()): string {
  return new Date(ahora - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** "jue 19/11" a partir de "2026-11-19" (sin pasar por la zona horaria del servidor). */
export function fechaCorta(ymd?: string | null): string {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return "";
  const [y, m, d] = ymd.split("-").map(Number);
  const dia = DIAS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${dia} ${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
}

const primerNombre = (u: { name?: string } | null | undefined, def: string) =>
  String(u?.name ?? def).trim().split(/\s+/)[0] || def;

const limpio = (s: string, max: number) => s.replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").trim().slice(0, max);

function sumarDias(ymd: string, n: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) + n * DIA_MS).toISOString().slice(0, 10);
}

/** ¿Este cuidador puede mandar el reporte de esta reserva hoy? */
export function sePuedeReportar(b: Pick<Doc<"bookings">, "status" | "startDate" | "endDate" | "date">, hoy: string): boolean {
  const inicio = b.startDate ?? b.date ?? "";
  const fin = b.endDate ?? inicio;
  const llego = !!inicio && inicio <= hoy;
  if (!(HECHAS.has(b.status) || (b.status === "accepted" && llego))) return false;
  // Hasta 14 días después del último día (sin fecha, como antes: se puede)
  return !fin || fin >= sumarDias(hoy, -DIAS_REPORTE);
}

/** ¿Se puede armar (o aceptar) un acuerdo para esta reserva? Antes o durante el servicio. */
export function sePuedeAcordar(b: Pick<Doc<"bookings">, "status" | "startDate" | "endDate" | "date">, hoy: string): boolean {
  if (!POR_VENIR.has(b.status)) return false;
  const fin = b.endDate ?? b.startDate ?? b.date ?? "";
  return !fin || fin >= hoy;
}

async function reservasEntre(ctx: QueryCtx | MutationCtx, a: Id<"users">, b: Id<"users">) {
  const [deA, deB] = await Promise.all([
    ctx.db.query("bookings").withIndex("by_ownerId", (q) => q.eq("ownerId", a)).collect(),
    ctx.db.query("bookings").withIndex("by_ownerId", (q) => q.eq("ownerId", b)).collect(),
  ]);
  return [...deA.filter((x) => x.sitterId === b), ...deB.filter((x) => x.sitterId === a)];
}

async function servicioDe(ctx: QueryCtx | MutationCtx, b: Doc<"bookings">) {
  const s: any = await ctx.db.get(b.serviceId as any);
  return (s?.name as string | undefined) ?? "Servicio";
}

async function charlaDe(ctx: QueryCtx | MutationCtx, conversationId: Id<"conversations">, userId: Id<"users">) {
  const conv = await ctx.db.get(conversationId);
  if (!conv) return null;
  if (conv.participant1Id !== userId && conv.participant2Id !== userId) return null;
  return conv;
}

/**
 * Qué herramientas mostrar en este chat: el reporte (solo al cuidador) y el acuerdo (a los dos), cada una con su reserva.
 * También el último acuerdo de esa reserva: si está propuesto y es para mí, el chat ofrece "Aceptar".
 */
export const estado = query({
  args: { conversationId: v.id("conversations") },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) return null;
    const conv = await charlaDe(ctx, args.conversationId, user._id);
    if (!conv) return null;
    const otroId = conv.participant1Id === user._id ? conv.participant2Id : conv.participant1Id;
    const hoy = hoyLocal();
    const reservas = (await reservasEntre(ctx, user._id, otroId)).filter((b) => b.status !== "cancelled" && b.status !== "declined");
    const fecha = (b: Doc<"bookings">) => b.startDate ?? b.date ?? "";

    // Reporte: la más reciente que ya empezó, si soy el cuidador
    const paraReporte = reservas
      .filter((b) => b.sitterId === user._id && sePuedeReportar(b, hoy))
      .sort((x, y) => fecha(y).localeCompare(fecha(x)))[0];
    // Acuerdo: la próxima que todavía no pasó
    const paraAcuerdo = reservas
      .filter((b) => sePuedeAcordar(b, hoy))
      .sort((x, y) => fecha(x).localeCompare(fecha(y)))[0];

    let ultimo = null as null | { _id: Id<"acuerdos">; estado: string; soyAutor: boolean; autor: string };
    if (paraAcuerdo) {
      const acuerdos = await ctx.db
        .query("acuerdos")
        .withIndex("by_bookingId", (q) => q.eq("bookingId", paraAcuerdo._id))
        .collect();
      const a = acuerdos.filter((x) => x.estado !== "reemplazado").sort((x, y) => y.creadoAt - x.creadoAt)[0];
      if (a) {
        const autor = a.autorId === user._id ? user : await ctx.db.get(a.autorId);
        ultimo = { _id: a._id, estado: a.estado, soyAutor: a.autorId === user._id, autor: primerNombre(autor, "La otra persona") };
      }
    }

    return {
      reporte: paraReporte
        ? { bookingId: paraReporte._id, servicio: await servicioDe(ctx, paraReporte), fecha: fechaCorta(fecha(paraReporte)) }
        : null,
      acuerdo: paraAcuerdo
        ? {
            bookingId: paraAcuerdo._id,
            servicio: await servicioDe(ctx, paraAcuerdo),
            fecha: fechaCorta(fecha(paraAcuerdo)),
            soyCuidador: paraAcuerdo.sitterId === user._id,
            ultimo,
          }
        : null,
    };
  },
});

/** Deja el mensaje en el chat, como sendMessage: no leídos, aviso en la campanita y push al otro. */
async function mandar(
  ctx: MutationCtx,
  conv: Doc<"conversations">,
  remitente: Doc<"users">,
  paraId: Id<"users">,
  m: { content: string; tipo: "text" | "image"; imageUrl?: string; bookingId: Id<"bookings">; titulo: string; cuerpo: string }
) {
  const bloqueado = await ctx.db
    .query("blockedUsers")
    .withIndex("by_pair", (q) => q.eq("blockerId", paraId).eq("blockedId", remitente._id))
    .first();
  if (bloqueado) throw new ConvexError("No podés enviar mensajes a este usuario");
  // Mismo límite que sendMessage: 30 mensajes por minuto
  const recientes = await ctx.db
    .query("messages")
    .withIndex("by_senderId", (q) => q.eq("senderId", remitente._id))
    .filter((q) => q.gt(q.field("_creationTime"), Date.now() - 60 * 1000))
    .collect();
  if (recientes.length >= 30) throw new ConvexError("Estás enviando mensajes demasiado rápido. Esperá un momento.");

  const now = Date.now();
  const messageId = await ctx.db.insert("messages", {
    conversationId: conv._id,
    senderId: remitente._id,
    content: m.content,
    messageType: m.tipo,
    imageUrl: m.imageUrl,
    bookingId: m.bookingId,
    isRead: false,
    isDeleted: false,
    updatedAt: now,
  });
  const soy1 = remitente._id === conv.participant1Id;
  await ctx.db.patch(conv._id, {
    lastMessageId: messageId,
    lastMessageText: m.content,
    lastMessageAt: now,
    lastMessageSenderId: remitente._id,
    ...(soy1 ? { unreadCount2: conv.unreadCount2 + 1 } : { unreadCount1: conv.unreadCount1 + 1 }),
    // Si alguno lo había archivado, vuelve a aparecer
    isArchived1: false,
    isArchived2: false,
    updatedAt: now,
  });
  await ctx.db.insert("notifications", {
    userId: paraId,
    title: m.titulo,
    body: m.cuerpo,
    type: "new_message",
    link: `/messages/${conv._id}`,
    isRead: false,
    updatedAt: now,
  });
  await programarPush(ctx, { userId: paraId, title: m.titulo, body: m.cuerpo, link: `/messages/${conv._id}`, grupo: `chat-${conv._id}` });
  return messageId;
}

async function reservaDelChat(ctx: MutationCtx, conversationId: Id<"conversations">, bookingId: Id<"bookings">, user: Doc<"users">) {
  const conv = await charlaDe(ctx, conversationId, user._id);
  if (!conv) throw new ConvexError("Conversación no encontrada");
  const b = await ctx.db.get(bookingId);
  if (!b) throw new ConvexError("Reserva no encontrada");
  const partes = [conv.participant1Id, conv.participant2Id];
  if (!partes.includes(b.ownerId) || !partes.includes(b.sitterId)) throw new ConvexError("Esa reserva no es de esta conversación");
  return { conv, b };
}

// ── E: reporte del servicio ─────────────────────────────────────────────────

/**
 * El cuidador manda el reporte. La foto (opcional) se sube antes con files.generateUploadUrl. Una foto de tipo o
 * tamaño inválido se borra y vuelve { ok: false, error } en lugar de tirar un error (que desharía el borrado).
 */
export const enviarReporte = mutation({
  args: {
    conversationId: v.id("conversations"),
    bookingId: v.id("bookings"),
    fotoId: v.optional(v.id("_storage")),
    duracion: v.string(),
    loImportante: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) throw new ConvexError("Iniciá sesión para continuar");
    const { conv, b } = await reservaDelChat(ctx, args.conversationId, args.bookingId, user);
    if (b.sitterId !== user._id) throw new ConvexError("El reporte lo manda el cuidador de la reserva");
    if (!sePuedeReportar(b, hoyLocal())) throw new ConvexError("El reporte se manda cuando el servicio empezó o terminó");

    const duracion = limpio(args.duracion, 40);
    const importante = limpio(args.loImportante, MAX_IMPORTANTE);
    if (!duracion) throw new ConvexError("Contá cuánto duró");
    if (!importante) throw new ConvexError("Contá lo importante del servicio");

    let imageUrl: string | undefined;
    if (args.fotoId) {
      const meta = await ctx.db.system.get(args.fotoId);
      if (!meta) throw new ConvexError("No encontramos la foto. Probá subirla de nuevo.");
      if (Date.now() - meta._creationTime > VENTANA_FOTO) throw new ConvexError("Subí la foto de nuevo");
      const tipo = (meta.contentType ?? "").toLowerCase();
      if (!tipo.startsWith("image/")) {
        await ctx.storage.delete(args.fotoId);
        return { ok: false as const, error: "La foto tiene que ser una imagen (JPG, PNG, WEBP o HEIC)" };
      }
      if (meta.size > MAX_FOTO) {
        await ctx.storage.delete(args.fotoId);
        return { ok: false as const, error: "La foto es muy pesada (máximo 10 MB)" };
      }
      imageUrl = (await ctx.storage.getUrl(args.fotoId)) ?? undefined;
    }

    const servicio = await servicioDe(ctx, b);
    const fecha = fechaCorta(b.startDate ?? b.date);
    const content = [
      `📋 Reporte · ${servicio}${fecha ? ` · ${fecha}` : ""}`,
      `⏱️ Duró: ${duracion}`,
      `⭐ Lo importante: ${importante}`,
    ].join("\n");
    const cuidador = primerNombre(user, "El cuidador");
    await mandar(ctx, conv, user, b.ownerId, {
      content,
      tipo: imageUrl ? "image" : "text",
      imageUrl,
      bookingId: b._id,
      titulo: `${cuidador} te mandó el reporte`,
      cuerpo: `${servicio}${fecha ? ` del ${fecha}` : ""}: ${importante.slice(0, 60)}${importante.length > 60 ? "..." : ""}`,
    });
    return { ok: true as const };
  },
});

// ── F: acuerdo de cuidado ───────────────────────────────────────────────────

export const enviarAcuerdo = mutation({
  args: {
    conversationId: v.id("conversations"),
    bookingId: v.id("bookings"),
    horarios: v.string(),
    llaves: v.string(),
    emergencias: v.string(),
    cancelacion: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) throw new ConvexError("Iniciá sesión para continuar");
    const { conv, b } = await reservaDelChat(ctx, args.conversationId, args.bookingId, user);
    if (!sePuedeAcordar(b, hoyLocal())) throw new ConvexError("El acuerdo se arma antes o durante el servicio");

    const campos = {
      horarios: limpio(args.horarios, MAX_CAMPO),
      llaves: limpio(args.llaves, MAX_CAMPO),
      emergencias: limpio(args.emergencias, MAX_CAMPO),
      cancelacion: limpio(args.cancelacion, MAX_CAMPO),
    };
    if (!campos.horarios && !campos.llaves && !campos.emergencias && !campos.cancelacion) {
      throw new ConvexError("Completá al menos un punto del acuerdo");
    }

    const paraId = b.ownerId === user._id ? b.sitterId : b.ownerId;
    const otro = await ctx.db.get(paraId);
    const servicio = await servicioDe(ctx, b);
    const fecha = fechaCorta(b.startDate ?? b.date);
    const lineas = [`🤝 Acuerdo de cuidado · ${servicio}${fecha ? ` · ${fecha}` : ""}`];
    if (campos.horarios) lineas.push(`🕐 Horarios: ${campos.horarios}`);
    if (campos.llaves) lineas.push(`🔑 Llaves: ${campos.llaves}`);
    if (campos.emergencias) lineas.push(`🚑 Emergencias: ${campos.emergencias}`);
    if (campos.cancelacion) lineas.push(`↩️ Si se cancela: ${campos.cancelacion}`);
    lineas.push(`Falta que ${primerNombre(otro, "la otra persona")} lo acepte desde el chat.`);

    // Uno nuevo reemplaza al que todavía no se aceptó
    const anteriores = await ctx.db
      .query("acuerdos")
      .withIndex("by_bookingId", (q) => q.eq("bookingId", b._id))
      .collect();
    for (const a of anteriores) if (a.estado === "propuesto") await ctx.db.patch(a._id, { estado: "reemplazado" });

    const yo = primerNombre(user, "La otra persona");
    const messageId = await mandar(ctx, conv, user, paraId, {
      content: lineas.join("\n"),
      tipo: "text",
      bookingId: b._id,
      titulo: `${yo} te propone un acuerdo de cuidado`,
      cuerpo: `Para ${servicio.toLowerCase()}${fecha ? ` del ${fecha}` : ""}. Leelo y aceptalo desde el chat.`,
    });
    const acuerdoId = await ctx.db.insert("acuerdos", {
      bookingId: b._id,
      conversationId: conv._id,
      autorId: user._id,
      paraId,
      messageId,
      ...campos,
      estado: "propuesto",
      creadoAt: Date.now(),
    });
    return { acuerdoId };
  },
});

export const aceptarAcuerdo = mutation({
  args: { acuerdoId: v.id("acuerdos") },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) throw new ConvexError("Iniciá sesión para continuar");
    const a = await ctx.db.get(args.acuerdoId);
    if (!a) throw new ConvexError("Acuerdo no encontrado");
    if (a.paraId !== user._id) throw new ConvexError("Este acuerdo lo acepta la otra persona");
    if (a.estado === "aceptado") return { ok: true };
    if (a.estado !== "propuesto") throw new ConvexError("Hay un acuerdo más nuevo en el chat");
    const b = await ctx.db.get(a.bookingId);
    if (!b || !sePuedeAcordar(b, hoyLocal())) throw new ConvexError("Esta reserva ya no está activa");
    const conv = await ctx.db.get(a.conversationId);
    if (!conv) throw new ConvexError("Conversación no encontrada");

    await ctx.db.patch(a._id, { estado: "aceptado", aceptadoAt: Date.now() });
    const yo = primerNombre(user, "La otra persona");
    const fecha = fechaCorta(b.startDate ?? b.date);
    await mandar(ctx, conv, user, a.autorId, {
      content: `✅ ${yo} aceptó el acuerdo de cuidado${fecha ? ` del ${fecha}` : ""}.`,
      tipo: "text",
      bookingId: b._id,
      titulo: `${yo} aceptó el acuerdo`,
      cuerpo: `El acuerdo de cuidado${fecha ? ` del ${fecha}` : ""} quedó aceptado. Lo tienen en el chat.`,
    });
    return { ok: true };
  },
});
