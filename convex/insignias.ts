/**
 * Insignias y barras de progreso (PM "OK insignias", 16/11/2026).
 *
 * - Las insignias se calculan con datos que ya existen (perfil, servicios, mascotas, chats, reservas, DNI).
 *   No hay tabla nueva: en `users` solo se guardan las ganadas (con la fecha), las ya avisadas y las que
 *   cada uno eligió mostrar (hasta 3).
 * - `sincronizar` la llama la app al abrir el panel, Explorar o Perfil: guarda las nuevas y deja UN aviso
 *   en la campanita (sin mail ni push, para no gastar el cupo de Resend).
 * - Lo público (perfil del cuidador y tarjeta de Explorar) sale de lo guardado, sin recalcular nada.
 * - Las que dependen del momento (Verificado, Responde rápido, 5 estrellas) se pueden perder; el resto queda para siempre.
 */
import { query, mutation, internalMutation } from "./_generated/server";
import { v } from "convex/values";
import { resolveUser, getUserRoles } from "./_helpers/auth";
import { SITTER_BIO_MIN } from "./sitters";
import { refrescarExplorar } from "./explorar";

export type Rol = "cuidador" | "dueno";

export interface Insignia {
  id: string;
  nombre: string;
  emoji: string;
  /** Qué es, en una línea (se ve cuando está ganada). */
  descripcion: string;
  /** Qué falta para ganarla (se ve cuando está bloqueada). */
  como: string;
  para: Rol | "ambos";
  /** Se recalcula siempre: si deja de cumplirse, se pierde. */
  dinamica?: boolean;
  /** Para los hitos: cuántos servicios hacen falta. */
  meta?: number;
}

/** Orden = prioridad para mostrar cuando la persona todavía no eligió. */
export const CATALOGO: Insignia[] = [
  { id: "verificado", nombre: "Verificado", emoji: "🛡️", descripcion: "Identidad verificada con DNI", como: "Subí tu DNI desde tu perfil", para: "cuidador", dinamica: true },
  { id: "cinco_estrellas", nombre: "5 estrellas", emoji: "⭐", descripcion: "4,9 o más con al menos 3 reseñas", como: "Llegá a 4,9 con 3 reseñas o más", para: "cuidador", dinamica: true },
  { id: "responde_rapido", nombre: "Responde rápido", emoji: "⚡", descripcion: "Contesta los chats en menos de 1 hora", como: "Contestá tus chats nuevos en menos de 1 hora", para: "cuidador", dinamica: true },
  { id: "servicios_100", nombre: "100 servicios", emoji: "💯", descripcion: "100 servicios completados", como: "Completá 100 servicios", para: "cuidador", meta: 100 },
  { id: "servicios_50", nombre: "50 servicios", emoji: "🥇", descripcion: "50 servicios completados", como: "Completá 50 servicios", para: "cuidador", meta: 50 },
  { id: "servicios_10", nombre: "10 servicios", emoji: "🥈", descripcion: "10 servicios completados", como: "Completá 10 servicios", para: "cuidador", meta: 10 },
  { id: "primera_reserva", nombre: "Primera reserva", emoji: "🎉", descripcion: "Completó su primer servicio en PawPal", como: "Completá tu primer servicio", para: "cuidador", meta: 1 },
  { id: "perfil_completo", nombre: "Perfil completo", emoji: "🌟", descripcion: "Foto, descripción, zona y servicio", como: "Completá foto, descripción, zona y un servicio", para: "cuidador" },
  { id: "primer_servicio", nombre: "Primer servicio", emoji: "🦮", descripcion: "Publicó su primer servicio con precio", como: "Cargá un servicio con su precio", para: "cuidador" },
  { id: "primera_reserva_dueno", nombre: "Primera reserva", emoji: "🎉", descripcion: "Su primera mascota cuidada con PawPal", como: "Completá tu primera reserva", para: "dueno" },
  { id: "primera_charla", nombre: "Primera charla", emoji: "💬", descripcion: "Le escribió a un cuidador", como: "Escribile a un cuidador", para: "dueno" },
  { id: "primera_mascota", nombre: "Primera mascota", emoji: "🐾", descripcion: "Cargó a su mascota", como: "Cargá a tu mascota", para: "dueno" },
  { id: "fundador", nombre: "Fundador/a", emoji: "🏅", descripcion: "Se sumó a PawPal en 2026", como: "Sumate antes del 31/12/2026", para: "ambos" },
];

/** Orden de las bloqueadas en "Mis insignias": primero lo que se puede ganar hoy. */
const FACILIDAD = [
  "primera_mascota", "primera_charla", "primer_servicio", "perfil_completo", "verificado", "responde_rapido",
  "primera_reserva", "primera_reserva_dueno", "servicios_10", "cinco_estrellas", "servicios_50", "servicios_100", "fundador",
];

const POR_ID = new Map(CATALOGO.map((i) => [i.id, i]));
export const MAX_ELEGIDAS = 3;
/** 31/12/2026 23:59 en Buenos Aires = 01/01/2027 03:00 UTC. */
export const FIN_FUNDADORES = Date.UTC(2027, 0, 1, 3, 0, 0);
const UNA_HORA = 60 * 60 * 1000;
const COMPLETADAS = ["completed", "payout_pending", "paid_out"] as const;

export const esDe = (i: Insignia, rol: Rol) => i.para === rol || i.para === "ambos";

const precio = (s: any) => Number(s?.basePrice ?? s?.price ?? 0);

/** Lo que hace falta para calcular, leído una sola vez. */
async function leerDatos(ctx: any, user: any, roles: Rol[]) {
  const id = user._id;
  const datos: any = { user };
  if (roles.includes("cuidador")) {
    datos.perfil = await ctx.db.query("sitterProfiles").withIndex("by_userId", (q: any) => q.eq("userId", id)).first();
    datos.servicios = await ctx.db.query("sitterServices").withIndex("by_sitterId", (q: any) => q.eq("sitterId", id)).collect();
    let hechos = 0;
    for (const status of COMPLETADAS) {
      const r = await ctx.db
        .query("bookings")
        .withIndex("by_sitterId_and_status", (q: any) => q.eq("sitterId", id).eq("status", status))
        .collect();
      hechos += r.length;
    }
    datos.serviciosHechos = hechos;
    datos.respondeRapido = await respondeRapido(ctx, id);
  }
  if (roles.includes("dueno")) {
    const mascotas = await ctx.db.query("pets").withIndex("by_ownerId", (q: any) => q.eq("ownerId", id)).collect();
    datos.mascotas = mascotas.filter((p: any) => p.isActive !== false);
    const charla = await ctx.db.query("conversations").withIndex("by_initiatedBy", (q: any) => q.eq("initiatedBy", id)).first();
    datos.escribio = !!charla;
    let reservas = 0;
    for (const status of COMPLETADAS) {
      const r = await ctx.db
        .query("bookings")
        .withIndex("by_ownerId_and_status", (q: any) => q.eq("ownerId", id).eq("status", status))
        .first();
      if (r) reservas++;
    }
    datos.reservasDueno = reservas;
  }
  return datos;
}

/**
 * Responde rápido: de los últimos 5 chats que le abrió otra persona (con más de 1 hora o ya contestados),
 * al menos 4 de cada 5 los contestó en menos de 1 hora. Hace falta al menos uno.
 */
async function respondeRapido(ctx: any, sitterId: any): Promise<boolean> {
  const a = await ctx.db.query("conversations").withIndex("by_participant1", (q: any) => q.eq("participant1Id", sitterId)).order("desc").take(20);
  const b = await ctx.db.query("conversations").withIndex("by_participant2", (q: any) => q.eq("participant2Id", sitterId)).order("desc").take(20);
  const ahora = Date.now();
  const abiertas = [...a, ...b]
    .filter((c: any) => c.initiatedBy && c.initiatedBy !== sitterId)
    .sort((x: any, y: any) => y._creationTime - x._creationTime);
  let consideradas = 0;
  let rapidas = 0;
  for (const c of abiertas) {
    if (consideradas >= 5) break;
    const msgs = await ctx.db.query("messages").withIndex("by_conversationId", (q: any) => q.eq("conversationId", c._id)).take(30);
    const primero = msgs.find((m: any) => m.senderId !== sitterId && m.messageType !== "system");
    if (!primero) continue;
    const respuesta = msgs.find((m: any) => m.senderId === sitterId && m._creationTime > primero._creationTime);
    if (!respuesta) {
      // Si todavía no pasó la hora, no cuenta ni a favor ni en contra
      if (ahora - primero._creationTime < UNA_HORA) continue;
      consideradas++;
      continue;
    }
    consideradas++;
    if (respuesta._creationTime - primero._creationTime <= UNA_HORA) rapidas++;
  }
  return consideradas > 0 && rapidas / consideradas >= 0.8;
}

/** Pasos de la barra de progreso. El primero ya viene hecho (la cuenta), así nadie arranca en cero. */
export function pasos(datos: any, rol: Rol): { id: string; label: string; hecho: boolean; link: string }[] {
  const u = datos.user;
  if (rol === "cuidador") {
    const p = datos.perfil;
    const dni = u.verificationStatus === "approved" || u.verificationStatus === "pending";
    return [
      { id: "cuenta", label: "Crear tu cuenta", hecho: true, link: "/sitter/profile" },
      { id: "foto", label: "Subir una foto tuya", hecho: !!u.avatarUrl, link: "/sitter/profile" },
      { id: "bio", label: "Escribir tu descripción", hecho: ((p?.bio ?? "").trim().length >= SITTER_BIO_MIN), link: "/sitter/profile" },
      { id: "zona", label: "Elegir tu zona", hecho: !!u.city, link: "/sitter/profile" },
      { id: "servicio", label: "Cargar un servicio con precio", hecho: (datos.servicios ?? []).some((s: any) => s.isEnabled && precio(s) > 0), link: "/sitter/services" },
      { id: "dni", label: "Subir tu DNI (insignia Verificado)", hecho: dni, link: "/sitter/profile" },
    ];
  }
  const mascotas = datos.mascotas ?? [];
  return [
    { id: "cuenta", label: "Crear tu cuenta", hecho: true, link: "/owner/profile" },
    { id: "mascota", label: "Cargar a tu mascota", hecho: mascotas.length > 0, link: "/owner/pets" },
    { id: "foto_mascota", label: "Subir una foto de tu mascota", hecho: mascotas.some((m: any) => m.photoStorageId || m.photoUrl), link: "/owner/pets" },
    { id: "charla", label: "Escribirle a un cuidador", hecho: !!datos.escribio, link: "/search" },
  ];
}

/** Qué insignias cumple hoy (sin mirar lo guardado). */
export function cumple(datos: any, rol: Rol): Set<string> {
  const u = datos.user;
  const ok = new Set<string>();
  const alta = u.createdAt ?? u._creationTime;
  if (alta && alta < FIN_FUNDADORES) ok.add("fundador");
  if (rol === "cuidador") {
    const p = datos.perfil;
    const servicioConPrecio = (datos.servicios ?? []).some((s: any) => s.isEnabled && precio(s) > 0);
    if (servicioConPrecio) ok.add("primer_servicio");
    const pp = pasos(datos, "cuidador");
    if (["foto", "bio", "zona", "servicio"].every((k) => pp.find((x) => x.id === k)?.hecho)) ok.add("perfil_completo");
    if (u.verificationStatus === "approved") ok.add("verificado");
    if (datos.respondeRapido) ok.add("responde_rapido");
    if (p && Number(p.rating ?? 0) >= 4.9 && Number(p.reviewCount ?? 0) >= 3) ok.add("cinco_estrellas");
    const n = datos.serviciosHechos ?? 0;
    if (n >= 1) ok.add("primera_reserva");
    if (n >= 10) ok.add("servicios_10");
    if (n >= 50) ok.add("servicios_50");
    if (n >= 100) ok.add("servicios_100");
  } else {
    if ((datos.mascotas ?? []).length > 0) ok.add("primera_mascota");
    if (datos.escribio) ok.add("primera_charla");
    if ((datos.reservasDueno ?? 0) > 0) ok.add("primera_reserva_dueno");
  }
  return ok;
}

const rolesDe = (user: any): Rol[] => {
  const r = getUserRoles(user);
  const out: Rol[] = [];
  if (r.includes("sitter")) out.push("cuidador");
  if (r.includes("owner")) out.push("dueno");
  return out;
};

/** Ganadas guardadas + las que cumple hoy; las dinámicas que ya no cumple se van. */
function unir(guardadas: { id: string; en: number }[], hoy: Set<string>, rolesCalculados: Rol[]) {
  const ahora = Date.now();
  const out: { id: string; en: number }[] = [];
  const vistas = new Set<string>();
  for (const g of guardadas) {
    const ins = POR_ID.get(g.id);
    if (!ins) continue;
    // Una dinámica de un rol que sí calculamos y que hoy no cumple, se pierde
    const calculada = rolesCalculados.some((r) => esDe(ins, r));
    if (ins.dinamica && calculada && !hoy.has(g.id)) continue;
    out.push(g);
    vistas.add(g.id);
  }
  for (const id of hoy) if (!vistas.has(id)) out.push({ id, en: ahora });
  return out;
}

const mismoConjunto = (a: { id: string }[], b: { id: string }[]) =>
  a.length === b.length && a.every((x) => b.some((y) => y.id === x.id));

/**
 * De arranque: las gana todo cuidador que aparece en Explorar y al dueño no le dicen nada ("Primer servicio" se lee como
 * "ya hizo un servicio"). Se ven solo en Mis insignias, nunca en público (23/11, DUENO-18).
 */
export const SOLO_PARA_VOS = ["perfil_completo", "primer_servicio"];

/** Las que se ven en público: las elegidas (si eligió) o las primeras 3 por prioridad. rol null = de los dos roles (chat). */
export function visibles(user: any, rol: Rol | null, max = MAX_ELEGIDAS) {
  const ganadas: string[] = ((user?.insigniasGanadas ?? []) as { id: string }[]).map((g) => g.id).filter((id) => !SOLO_PARA_VOS.includes(id));
  const elegidas: string[] | undefined = user?.insigniasElegidas;
  const ids = elegidas ? elegidas.filter((id) => ganadas.includes(id)) : CATALOGO.map((i) => i.id).filter((id) => ganadas.includes(id));
  return ids
    .map((id) => POR_ID.get(id))
    .filter((i): i is Insignia => !!i && (rol === null || esDe(i, rol)))
    .slice(0, max)
    .map((i) => ({ id: i.id, nombre: i.nombre, emoji: i.emoji, descripcion: i.descripcion }));
}

/**
 * Para la tarjeta de Explorar: una sola, de las que eligió (o por prioridad). Sin "Verificado" (la tarjeta ya tiene
 * su sello) ni las que tienen todos los que aparecen en Explorar (perfil completo y primer servicio).
 */
const NO_EN_EXPLORAR = ["verificado", "perfil_completo", "primer_servicio"];
export function insigniaExplorar(user: any) {
  return visibles(user, "cuidador", 99).find((i) => !NO_EN_EXPLORAR.includes(i.id)) ?? null;
}

// ── Para la app ──────────────────────────────────────────────

/** Mis insignias (todas, ganadas y bloqueadas) + la barra de progreso del modo en que estoy. */
export const mias = query({
  args: { modo: v.union(v.literal("cuidador"), v.literal("dueno")) },
  handler: async (ctx, { modo }) => {
    const user = await resolveUser(ctx);
    if (!user) return null;
    const roles = rolesDe(user);
    if (!roles.includes(modo)) return null;
    const datos = await leerDatos(ctx, user, [modo]);
    const hoy = cumple(datos, modo);
    const ganadas = unir((user as any).insigniasGanadas ?? [], hoy, [modo]);
    const ganadasIds = new Set(ganadas.map((g) => g.id));
    const elegidas: string[] | undefined = (user as any).insigniasElegidas;
    const p = pasos(datos, modo);
    return {
      insignias: CATALOGO.filter((i) => esDe(i, modo))
        .map((i) => ({
          id: i.id,
          nombre: i.nombre,
          emoji: i.emoji,
          descripcion: i.descripcion,
          como: i.como,
          ganada: ganadasIds.has(i.id),
          ganadaEn: ganadas.find((g) => g.id === i.id)?.en ?? null,
          progreso: i.meta && i.meta > 1 ? { actual: Math.min(datos.serviciosHechos ?? 0, i.meta), meta: i.meta } : null,
          // No se puede mostrar en público (23/11, DUENO-18)
          soloParaVos: SOLO_PARA_VOS.includes(i.id),
        }))
        // Ganadas primero (por prioridad); las que faltan, de la más fácil a la más difícil
        .sort((a, b) => Number(b.ganada) - Number(a.ganada) || (a.ganada ? 0 : FACILIDAD.indexOf(a.id) - FACILIDAD.indexOf(b.id))),
      // undefined = nunca eligió: se muestran solas las primeras 3
      elegidas: elegidas ? elegidas.filter((id) => !SOLO_PARA_VOS.includes(id)) : null,
      visibles: visibles({ ...(user as any), insigniasGanadas: ganadas }, modo).map((i) => i.id),
      pasos: p,
      hechos: p.filter((x) => x.hecho).length,
      total: p.length,
    };
  },
});

/** Guarda las ganadas y deja un aviso en la campanita por las nuevas. Devuelve las nuevas (para el cartelito). */
export const sincronizar = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await resolveUser(ctx);
    if (!user) return { nuevas: [] };
    const roles = rolesDe(user);
    if (roles.length === 0) return { nuevas: [] };
    const datos = await leerDatos(ctx, user, roles);
    const hoy = new Set<string>();
    for (const r of roles) for (const id of cumple(datos, r)) hoy.add(id);
    const antes: { id: string; en: number }[] = (user as any).insigniasGanadas ?? [];
    const ganadas = unir(antes, hoy, roles);
    const avisadas: string[] = (user as any).insigniasAvisadas ?? [];
    const nuevas = ganadas.filter((g) => !avisadas.includes(g.id)).map((g) => POR_ID.get(g.id)!).filter(Boolean);

    const patch: Record<string, unknown> = {};
    if (!mismoConjunto(antes, ganadas)) patch.insigniasGanadas = ganadas;
    if (nuevas.length > 0) patch.insigniasAvisadas = [...avisadas, ...nuevas.map((n) => n.id)];
    if (Object.keys(patch).length > 0) await ctx.db.patch(user._id, patch as any);
    // El cuidador abre la app: su fila de Explorar queda al día (23/11, #68). Escribe solo si algo cambió.
    if (roles.includes("cuidador")) await refrescarExplorar(ctx, user._id);

    if (nuevas.length > 0) {
      const title = nuevas.length === 1 ? `Ganaste una insignia: ${nuevas[0].emoji} ${nuevas[0].nombre}` : `Ganaste ${nuevas.length} insignias`;
      const body =
        nuevas.length === 1
          ? `${nuevas[0].descripcion}. Elegí cuáles mostrar en tu perfil.`
          : `${nuevas.map((n) => `${n.emoji} ${n.nombre}`).join(", ")}. Elegí cuáles mostrar en tu perfil.`;
      await ctx.db.insert("notifications", {
        userId: user._id,
        title,
        body,
        type: "insignia",
        link: "/perfil#insignias",
        isRead: false,
        updatedAt: Date.now(),
      });
    }
    return { nuevas: nuevas.map((n) => ({ id: n.id, nombre: n.nombre, emoji: n.emoji })) };
  },
});

/** Elegir hasta 3 para mostrar. Lista vacía = no mostrar ninguna. */
export const elegir = mutation({
  args: { ids: v.array(v.string()) },
  handler: async (ctx, { ids }) => {
    const user = await resolveUser(ctx);
    if (!user) throw new Error("No autenticado");
    const ganadas = new Set(((user as any).insigniasGanadas ?? []).map((g: any) => g.id));
    if (ids.some((id) => SOLO_PARA_VOS.includes(id))) {
      return { ok: false, error: "Esa insignia es solo para vos: los dueños no la ven en tu perfil." };
    }
    const limpias = [...new Set(ids)].filter((id) => POR_ID.has(id) && ganadas.has(id));
    if (limpias.length > MAX_ELEGIDAS) return { ok: false, error: `Podés mostrar hasta ${MAX_ELEGIDAS}` };
    await ctx.db.patch(user._id, { insigniasElegidas: limpias } as any);
    return { ok: true };
  },
});

/**
 * Carga inicial: guarda las ganadas de todos (sin avisar). Cuando cada uno abre la app, `sincronizar` le avisa
 * una sola vez por todas juntas. Se corre a mano después del deploy:
 *   npx convex run insignias:cargarTodas '{}' --prod   (de a 50; repetir con el cursor que devuelve)
 */
export const cargarTodas = internalMutation({
  args: { cursor: v.optional(v.union(v.string(), v.null())) },
  handler: async (ctx, { cursor }) => {
    const page = await ctx.db.query("users").paginate({ numItems: 50, cursor: cursor ?? null });
    let cambiados = 0;
    for (const user of page.page) {
      if ((user as any).deletedAt || !user.isActive) continue;
      const roles = rolesDe(user);
      if (roles.length === 0) continue;
      const datos = await leerDatos(ctx, user, roles);
      const hoy = new Set<string>();
      for (const r of roles) for (const id of cumple(datos, r)) hoy.add(id);
      const antes: { id: string; en: number }[] = (user as any).insigniasGanadas ?? [];
      const ganadas = unir(antes, hoy, roles);
      if (!mismoConjunto(antes, ganadas)) {
        await ctx.db.patch(user._id, { insigniasGanadas: ganadas } as any);
        cambiados++;
      }
    }
    return { cambiados, siguiente: page.isDone ? null : page.continueCursor };
  },
});
