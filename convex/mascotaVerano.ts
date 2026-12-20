import { internalAction, internalMutation, internalQuery, mutation, query, type MutationCtx } from "./_generated/server";
import { v, ConvexError } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { resolveUser, isAdmin } from "./_helpers/auth";
import { programarPush } from "./_helpers/push";

// Concurso para dueños "La mascota del verano" (campaña dueños AR + UY, doc ScLFLjiRLieXxPWfZoz2V5, frente 2; PM 10/12:
// "Lo del concurso, ok", con un premio barato). Del 21/12 al 31/1 (hora de Buenos Aires) el dueño anota a su mascota con
// foto, con su ciudad (cualquiera de Argentina o Uruguay, no solo las 17 de Explorar), y comparte su página pawpal.lat/m/<id>.
// Votar pide cuenta: un voto por cuenta y por mascota, nunca a la propia. Ganan las más votadas de cada país; los ganadores
// se anuncian el 3/2. No hay código ni premio por traer gente (los referidos se descartaron): se gana por votos.
// Avisos solo por campanita + push: los mails están al tope del cupo diario.

const HORA = 60 * 60 * 1000;
const DIA = 24 * HORA;
/** 21/12/2026 00:00 en Buenos Aires. */
export const INICIO = Date.UTC(2026, 11, 21, 3, 0, 0);
/** 31/1/2027 23:59:59 en Buenos Aires. */
export const FIN = Date.UTC(2027, 1, 1, 3, 0, 0) - 1;
export const GANADORES = "3/2/2027";
/** Largo del ranking público de cada país. */
export const TOP = 20;
export const PAISES = ["AR", "UY"] as const;
export type Pais = (typeof PAISES)[number];
const paisV = v.union(v.literal("AR"), v.literal("UY"));

export const abierto = (t: number) => t >= INICIO && t <= FIN;

/** Ciudad tal como la escribe el dueño: sin espacios de más, hasta 60 letras. null si no sirve. */
export function limpiarCiudad(s: string): string | null {
  const c = String(s ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
  if (c.length < 2 || !/\p{L}/u.test(c)) return null;
  return c;
}

/** Orden del ranking: más votos; a igual votos, quien llegó primero a ese número; después, quien se anotó antes. */
export function ordenar<T extends { votos: number; ultimoVotoEn?: number; anotadaEn: number }>(filas: T[]): T[] {
  return [...filas].sort(
    (a, b) =>
      b.votos - a.votos ||
      (a.ultimoVotoEn ?? Infinity) - (b.ultimoVotoEn ?? Infinity) ||
      a.anotadaEn - b.anotadaEn
  );
}

/** Solo para elegir el texto de un aviso: la mascota tiene una foto subida a PawPal (no valida el archivo). */
const tieneFoto = (pet: any) => !!pet?.photoStorageId;

/**
 * Seguridad H12 (14/12): en el concurso solo valen fotos subidas a PawPal. Un id que no es de un archivo, un archivo
 * que no existe o una URL de afuera no cuentan: así una sola cuenta no puede tirar abajo el ranking ni /admin/concurso,
 * y nadie le deja a quien mira una foto alojada en un servidor propio.
 */
async function archivoDe(ctx: any, pet: any): Promise<any | null> {
  if (typeof pet?.photoStorageId !== "string") return null;
  try {
    const id = ctx.db.system.normalizeId("_storage", pet.photoStorageId);
    return id ? await ctx.db.system.get(id) : null;
  } catch {
    return null;
  }
}

async function fotoDe(ctx: any, pet: any): Promise<string | null> {
  try {
    const archivo = await archivoDe(ctx, pet);
    return archivo ? ((await ctx.storage.getUrl(archivo._id)) ?? null) : null;
  } catch {
    return null;
  }
}

/**
 * Seguridad H11 (14/12): el alta con contraseña no comprueba el correo, así que con un script se pueden inventar
 * cuentas para votar. Google y Apple sí lo comprueban. Los votos de cuentas sin comprobar suman hasta TOPE_SIN_COMPROBAR
 * por mascota y por día (de Buenos Aires); los que pasan quedan "en revisión" y suman solo si Admin los aprueba.
 */
export const TOPE_SIN_COMPROBAR = 30;
export const cuentaComprobada = (u: any) => u?.isEmailVerified === true || u?.authProvider === "google" || u?.authProvider === "both";
/** 00:00 de Buenos Aires (UTC-3, sin horario de verano) del día de `t`. */
export const inicioDelDia = (t: number) => Math.floor((t - 3 * HORA) / DIA) * DIA + 3 * HORA;
/** Un voto suma si no está anulado ni en revisión. */
const suma = (x: any) => !x?.anulado && !x?.revision;

function errorFueraDePlazo(ahora: number, accion: "anotar" | "votar") {
  if (ahora < INICIO) return new ConvexError(accion === "votar" ? "La votación empieza el 21/12." : "El concurso empieza el 21/12.");
  return new ConvexError(accion === "votar" ? "La votación cerró el 31/1." : "El concurso cerró el 31/1.");
}

const plazo = () => ({ abierto: abierto(Date.now()), inicio: INICIO, fin: FIN, ganadores: GANADORES });

// ─────────────────────────── Dueño ───────────────────────────

/** Para el dueño logueado: el plazo y cada mascota suya, con foto o sin foto, con su inscripción si la tiene. */
export const miEstado = query({
  args: {},
  handler: async (ctx) => {
    const u: any = await resolveUser(ctx);
    if (!u) return { ...plazo(), logueado: false, ciudadCuenta: null, mascotas: [] };
    const pets = (await ctx.db.query("pets").withIndex("by_ownerId", (q) => q.eq("ownerId", u._id)).collect()).filter(
      (p: any) => p.isActive
    );
    const insc = await ctx.db.query("veranoMascotas").withIndex("by_ownerId", (q) => q.eq("ownerId", u._id)).collect();
    const mascotas = [];
    for (const p of pets as any[]) {
      const i: any = insc.find((x: any) => x.petId === p._id);
      mascotas.push({
        petId: p._id,
        nombre: p.name,
        tipo: p.type,
        foto: await fotoDe(ctx, p),
        inscripcion:
          i && i.estado !== "retirada"
            ? { id: i._id, estado: i.estado, votos: i.votos, puesto: i.puesto ?? null, ciudad: i.ciudad, pais: i.pais }
            : null,
      });
    }
    return { ...plazo(), logueado: true, ciudadCuenta: u.city ?? null, mascotas };
  },
});

/** Anota (o vuelve a anotar) una mascota propia con foto. Devuelve el id de su página. */
export const anotar = mutation({
  args: { petId: v.id("pets"), pais: paisV, ciudad: v.string() },
  handler: async (ctx, args) => {
    const u: any = await resolveUser(ctx);
    if (!u) throw new ConvexError("Entrá a tu cuenta para anotar a tu mascota.");
    const ahora = Date.now();
    if (!abierto(ahora)) throw errorFueraDePlazo(ahora, "anotar");
    const pet: any = await ctx.db.get(args.petId);
    if (!pet || pet.ownerId !== u._id || !pet.isActive) throw new ConvexError("Esa mascota no está en tu cuenta.");
    if (!(await archivoDe(ctx, pet))) throw new ConvexError(`Subí una foto de ${pet.name} para participar.`);
    const ciudad = limpiarCiudad(args.ciudad);
    if (!ciudad) throw new ConvexError(`Escribí la ciudad donde vive ${pet.name}.`);
    const previa: any = await ctx.db.query("veranoMascotas").withIndex("by_petId", (q) => q.eq("petId", args.petId)).first();
    if (previa) {
      if (previa.estado === "anulada") {
        throw new ConvexError("Esta mascota no puede participar. Si creés que es un error, escribinos a soporte@pawpal.lat.");
      }
      await ctx.db.patch(previa._id, { estado: "activa", pais: args.pais, ciudad });
      return previa._id;
    }
    return await ctx.db.insert("veranoMascotas", {
      petId: args.petId,
      ownerId: u._id,
      pais: args.pais,
      ciudad,
      votos: 0,
      estado: "activa",
      anotadaEn: ahora,
    });
  },
});

/** El dueño saca a su mascota del concurso: la página deja de verse. Los votos quedan guardados por si la vuelve a anotar. */
export const retirar = mutation({
  args: { id: v.id("veranoMascotas") },
  handler: async (ctx, args) => {
    const u: any = await resolveUser(ctx);
    const m: any = await ctx.db.get(args.id);
    if (!u || !m || m.ownerId !== u._id) throw new ConvexError("Esa inscripción no es tuya.");
    if (m.estado === "activa") await ctx.db.patch(args.id, { estado: "retirada", puesto: undefined });
    return null;
  },
});

// ─────────────────────────── Página pública y votos ───────────────────────────

/** La página pública de una mascota anotada. Sin datos del dueño: solo nombre, foto, ciudad y votos. */
export const pagina = query({
  args: { id: v.string() },
  handler: async (ctx, args) => {
    const id = ctx.db.normalizeId("veranoMascotas", args.id);
    if (!id) return null;
    const m: any = await ctx.db.get(id);
    if (!m || m.estado !== "activa") return null;
    const pet: any = await ctx.db.get(m.petId);
    if (!pet || !pet.isActive) return null;
    const foto = await fotoDe(ctx, pet);
    if (!foto) return null;
    const u: any = await resolveUser(ctx);
    const voto = u
      ? await ctx.db.query("veranoVotos").withIndex("by_mascota_votante", (q) => q.eq("mascotaId", id).eq("votanteId", u._id)).first()
      : null;
    return {
      ...plazo(),
      id,
      nombre: pet.name as string,
      tipo: pet.type as string,
      foto,
      ciudad: m.ciudad as string,
      pais: m.pais as Pais,
      votos: m.votos as number,
      puesto: (m.puesto ?? null) as number | null,
      logueado: !!u,
      esMia: !!u && u._id === m.ownerId,
      yaVoto: !!voto,
      /** Su voto quedó en revisión (pasó el tope del día de votos de cuentas sin comprobar): todavía no suma. */
      votoEnRevision: !!voto && !voto.anulado && !!voto.revision,
    };
  },
});

/**
 * Un voto por cuenta y por mascota, dentro del plazo, nunca a la propia. Votar dos veces no suma ni da error.
 * Votos de cuentas sin comprobar (H11): suman hasta TOPE_SIN_COMPROBAR por mascota por día; desde ahí quedan en revisión
 * y la respuesta trae `enRevision: true` (el campo solo aparece en ese caso, así las apps viejas no cambian).
 */
export const votar = mutation({
  args: { id: v.string() },
  handler: async (ctx, args) => {
    const u: any = await resolveUser(ctx);
    if (!u || u.isActive === false) throw new ConvexError("Creá tu cuenta o entrá para votar.");
    const ahora = Date.now();
    if (!abierto(ahora)) throw errorFueraDePlazo(ahora, "votar");
    const id = ctx.db.normalizeId("veranoMascotas", args.id);
    const m: any = id ? await ctx.db.get(id) : null;
    if (!id || !m || m.estado !== "activa") throw new ConvexError("Esta mascota ya no participa.");
    if (m.ownerId === u._id) throw new ConvexError("No podés votar a tu propia mascota, pero sí compartir su página.");
    const previo = await ctx.db
      .query("veranoVotos")
      .withIndex("by_mascota_votante", (q) => q.eq("mascotaId", id).eq("votanteId", u._id))
      .first();
    if (previo) {
      return { votos: m.votos as number, yaVotaste: true, ...(!previo.anulado && previo.revision ? { enRevision: true } : {}) };
    }
    const sinComprobar = !cuentaComprobada(u);
    let revision = false;
    if (sinComprobar) {
      const hoy = await ctx.db
        .query("veranoVotos")
        .withIndex("by_mascota_en", (q) => q.eq("mascotaId", id).gte("en", inicioDelDia(ahora)))
        .collect();
      revision = hoy.filter((x: any) => x.sinComprobar && suma(x)).length >= TOPE_SIN_COMPROBAR;
    }
    await ctx.db.insert("veranoVotos", {
      mascotaId: id,
      votanteId: u._id,
      en: ahora,
      ...(sinComprobar ? { sinComprobar: true } : {}),
      ...(revision ? { revision: true } : {}),
    });
    if (revision) return { votos: m.votos as number, yaVotaste: false, enRevision: true };
    await ctx.db.patch(id, { votos: m.votos + 1, ultimoVotoEn: ahora });
    return { votos: (m.votos + 1) as number, yaVotaste: false };
  },
});

/** Ranking público de un país: las 20 más votadas (en vivo; el puesto de cada página se recalcula cada hora). */
export const ranking = query({
  args: { pais: paisV },
  handler: async (ctx, args) => {
    const candidatas = await ctx.db
      .query("veranoMascotas")
      .withIndex("by_pais_estado_votos", (q) => q.eq("pais", args.pais).eq("estado", "activa"))
      .order("desc")
      .take(TOP * 2);
    const filas = [];
    for (const m of ordenar(candidatas as any[])) {
      if (filas.length >= TOP) break;
      const pet: any = await ctx.db.get(m.petId);
      if (!pet || !pet.isActive) continue;
      const foto = await fotoDe(ctx, pet);
      if (!foto) continue;
      filas.push({ id: m._id, nombre: pet.name as string, tipo: pet.type as string, foto, ciudad: m.ciudad as string, votos: m.votos as number, puesto: filas.length + 1 });
    }
    return { ...plazo(), pais: args.pais, filas };
  },
});

/** Cada hora (cron): el puesto de cada mascota en su país. Corre del día anterior al inicio a 3 días después del cierre. */
export const recalcular = internalMutation({
  args: { siempre: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const ahora = Date.now();
    if (!args.siempre && (ahora < INICIO - DIA || ahora > FIN + 3 * DIA)) return { fueraDePlazo: true };
    const r: Record<string, number> = {};
    for (const pais of PAISES) {
      const activas = await ctx.db
        .query("veranoMascotas")
        .withIndex("by_pais_estado_votos", (q) => q.eq("pais", pais).eq("estado", "activa"))
        .collect();
      const validas: any[] = [];
      for (const m of activas as any[]) {
        const pet: any = await ctx.db.get(m.petId);
        if (pet && pet.isActive && (await archivoDe(ctx, pet))) validas.push(m);
        else if (m.puesto !== undefined) await ctx.db.patch(m._id, { puesto: undefined });
      }
      const orden = ordenar(validas);
      for (let i = 0; i < orden.length; i++) {
        if (orden[i].puesto !== i + 1) await ctx.db.patch(orden[i]._id, { puesto: i + 1 });
      }
      r[pais] = validas.length;
    }
    return r;
  },
});

// ─────────────────────────── Admin ───────────────────────────

async function requerirAdmin(ctx: any) {
  const user: any = await resolveUser(ctx);
  if (!user || !isAdmin(user)) throw new ConvexError("Solo administradores");
  return user;
}

/** Admin: todas las inscripciones, con el dueño (para contactar a los ganadores) y los votos de las últimas 24 h. */
export const adminLista = query({
  args: {},
  handler: async (ctx) => {
    await requerirAdmin(ctx);
    const ahora = Date.now();
    const todas = await ctx.db.query("veranoMascotas").collect();
    const out = [];
    for (const m of ordenar(todas as any[])) {
      const pet: any = await ctx.db.get(m.petId);
      const dueno: any = await ctx.db.get(m.ownerId);
      const votos = await ctx.db.query("veranoVotos").withIndex("by_mascota_votante", (q) => q.eq("mascotaId", m._id)).collect();
      out.push({
        id: m._id,
        nombre: pet?.name ?? "(borrada)",
        foto: pet ? await fotoDe(ctx, pet) : null,
        pais: m.pais,
        ciudad: m.ciudad,
        estado: m.estado,
        votos: m.votos,
        puesto: m.puesto ?? null,
        anotadaEn: m.anotadaEn,
        votos24h: votos.filter((x: any) => suma(x) && ahora - x.en < DIA).length,
        anulados: votos.filter((x: any) => x.anulado).length,
        // H11: cuántos de los votos que suman son de cuentas sin comprobar, y cuántos esperan revisión
        sinComprobar: votos.filter((x: any) => x.sinComprobar && suma(x)).length,
        enRevision: votos.filter((x: any) => !x.anulado && x.revision).length,
        nota: m.nota ?? null,
        dueno: dueno ? { id: dueno._id, nombre: dueno.name ?? "", email: dueno.email ?? "" } : null,
      });
    }
    return { ...plazo(), filas: out };
  },
});

/** Admin: quién votó a una mascota, para revisar si hay cuentas falsas (mail, alta, Google o Apple, sin comprobar, en revisión). */
export const adminVotos = query({
  args: { id: v.id("veranoMascotas") },
  handler: async (ctx, args) => {
    await requerirAdmin(ctx);
    const votos = await ctx.db.query("veranoVotos").withIndex("by_mascota_votante", (q) => q.eq("mascotaId", args.id)).collect();
    const out = [];
    for (const x of votos as any[]) {
      const u: any = await ctx.db.get(x.votanteId);
      const cuentas = u
        ? await ctx.db.query("authAccounts").withIndex("userIdAndProvider", (q: any) => q.eq("userId", u._id)).collect()
        : [];
      out.push({
        votoId: x._id,
        en: x.en,
        anulado: !!x.anulado,
        enRevision: !x.anulado && !!x.revision,
        sinComprobar: !!x.sinComprobar,
        email: u?.email ?? "",
        nombre: u?.name ?? "",
        cuentaCreada: u?.createdAt ?? u?._creationTime ?? null,
        google: cuentas.some((c: any) => c.provider === "google"),
        apple: cuentas.some((c: any) => c.provider === "apple"),
      });
    }
    return out.sort((a, b) => a.en - b.en);
  },
});

/**
 * Cambia el estado de un voto y ajusta el contador de la mascota: "anular" (no suma nunca), "aprobar" (suma: también sirve
 * para devolver uno anulado o aprobar uno en revisión). Devuelve si cambió algo.
 */
async function cambiarVoto(ctx: MutationCtx, x: any, accion: "anular" | "aprobar"): Promise<boolean> {
  const antes = suma(x);
  if (accion === "anular" && x.anulado) return false;
  if (accion === "aprobar" && antes) return false;
  await ctx.db.patch(x._id, { anulado: accion === "anular", revision: undefined });
  const delta = (accion === "aprobar" ? 1 : 0) - (antes ? 1 : 0);
  const m: any = delta ? await ctx.db.get(x.mascotaId) : null;
  if (m) {
    await ctx.db.patch(m._id, {
      votos: Math.max(0, m.votos + delta),
      ...(delta > 0 ? { ultimoVotoEn: Math.max(m.ultimoVotoEn ?? 0, Date.now()) } : {}),
    });
  }
  return true;
}

/** Admin: anula (o devuelve / aprueba) un voto. Ajusta el contador de la mascota. */
export const adminAnularVoto = mutation({
  args: { votoId: v.id("veranoVotos"), anular: v.boolean() },
  handler: async (ctx, args) => {
    await requerirAdmin(ctx);
    const x: any = await ctx.db.get(args.votoId);
    if (x) await cambiarVoto(ctx, x, args.anular ? "anular" : "aprobar");
    return null;
  },
});

/**
 * Admin (H11), de a muchos votos de una mascota: aprobar los que están en revisión, anular los que están en revisión,
 * o anular todos los de cuentas sin comprobar (sumen o no). Devuelve cuántos cambió.
 */
export const adminVotosEnLote = mutation({
  args: {
    id: v.id("veranoMascotas"),
    accion: v.union(v.literal("aprobarRevision"), v.literal("anularRevision"), v.literal("anularSinComprobar")),
  },
  handler: async (ctx, args) => {
    await requerirAdmin(ctx);
    const votos = (await ctx.db.query("veranoVotos").withIndex("by_mascota_votante", (q) => q.eq("mascotaId", args.id)).collect()) as any[];
    let cambiados = 0;
    for (const x of votos) {
      if (x.anulado) continue;
      if (args.accion === "anularSinComprobar" ? !x.sinComprobar : !x.revision) continue;
      // Se relee: cambiarVoto ajusta el contador con el valor actual de la mascota
      const fresco: any = await ctx.db.get(x._id);
      if (fresco && (await cambiarVoto(ctx, fresco, args.accion === "aprobarRevision" ? "aprobar" : "anular"))) cambiados++;
    }
    return { cambiados };
  },
});

/** Admin: saca a una mascota del concurso por fraude (o la devuelve), con una nota. */
export const adminAnularMascota = mutation({
  args: { id: v.id("veranoMascotas"), anular: v.boolean(), nota: v.optional(v.string()) },
  handler: async (ctx, args) => {
    await requerirAdmin(ctx);
    const m: any = await ctx.db.get(args.id);
    if (!m) return null;
    await ctx.db.patch(args.id, {
      estado: args.anular ? "anulada" : "activa",
      nota: args.nota?.trim() || m.nota,
      ...(args.anular ? { puesto: undefined } : {}),
    });
    return null;
  },
});

/**
 * Seguridad H16 (14/12): al eliminar la cuenta (users.deleteMyAccount) sus votos se anulan (y dejan de sumar) y sus
 * mascotas salen del concurso. Así, quien borra la cuenta y se vuelve a registrar con el mismo correo no vota dos veces.
 */
export async function limpiarCuentaDelConcurso(ctx: MutationCtx, uid: Id<"users">) {
  const votos = (await ctx.db.query("veranoVotos").withIndex("by_votante", (q) => q.eq("votanteId", uid)).collect()) as any[];
  let anulados = 0;
  for (const x of votos) if (await cambiarVoto(ctx, x, "anular")) anulados++;
  const insc = (await ctx.db.query("veranoMascotas").withIndex("by_ownerId", (q) => q.eq("ownerId", uid)).collect()) as any[];
  let retiradas = 0;
  for (const m of insc) {
    if (m.estado !== "activa") continue;
    await ctx.db.patch(m._id, { estado: "retirada", puesto: undefined });
    retiradas++;
  }
  return { anulados, retiradas };
}

/** Interna, para el script de estado de la PC: cuántas inscripciones y votos hay, y el top 5 de cada país. */
export const resumen = internalQuery({
  args: {},
  handler: async (ctx) => {
    const todas = (await ctx.db.query("veranoMascotas").collect()) as any[];
    const votos = (await ctx.db.query("veranoVotos").collect()) as any[];
    const top: Record<string, any[]> = {};
    for (const pais of PAISES) {
      const filas = ordenar(todas.filter((m) => m.pais === pais && m.estado === "activa")).slice(0, 5);
      top[pais] = [];
      for (const m of filas) top[pais].push({ nombre: ((await ctx.db.get(m.petId)) as any)?.name ?? "?", ciudad: m.ciudad, votos: m.votos });
    }
    return {
      ...plazo(),
      inscripciones: todas.filter((m) => m.estado === "activa").length,
      retiradas: todas.filter((m) => m.estado === "retirada").length,
      anuladas: todas.filter((m) => m.estado === "anulada").length,
      votos: votos.filter((x) => suma(x)).length,
      votosAnulados: votos.filter((x) => x.anulado).length,
      votosEnRevision: votos.filter((x) => !x.anulado && x.revision).length,
      votosSinComprobar: votos.filter((x) => x.sinComprobar && suma(x)).length,
      votantes: new Set(votos.map((x) => String(x.votanteId))).size,
      top,
    };
  },
});

// ─────────────────────────── Avisos (campanita + push, sin mail) ───────────────────────────

export const TIPO_AVISO = "mascota_verano";
/** Premio: hilo de la campaña 10/12 (un ganador por país, bolsa de alimento con envío). Marketing puede ajustar los textos. */
export const AVISOS = {
  lanzamiento: {
    conFoto: (nombre: string) => ({
      titulo: `Anotá a ${nombre} en La mascota del verano`,
      texto: `Empezó el concurso de PawPal para dueños: anotá a ${nombre}, compartí su página y juntá votos hasta el 31/1. La más votada de cada país se gana una bolsa grande de alimento.`,
    }),
    sinFoto: {
      titulo: "Empezó La mascota del verano",
      texto: "Cargá a tu mascota con una foto, anotala en el concurso y compartí su página para juntar votos hasta el 31/1. La más votada de cada país se gana una bolsa grande de alimento.",
    },
  },
  recordatorio: {
    anotada: (nombre: string, votos: number) => ({
      titulo: `${nombre} lleva ${votos} ${votos === 1 ? "voto" : "votos"}`,
      texto: `Quedan pocos días de La mascota del verano. Compartí la página de ${nombre} para sumar votos antes del 31/1.`,
    }),
    noAnotada: {
      titulo: "Todavía estás a tiempo",
      texto: "La mascota del verano cierra el 31/1. Anotá a tu mascota con una foto y compartí su página para juntar votos.",
    },
  },
} as const;
/** El link abre Mis mascotas, que existe en todas las versiones de la app; ahí está el botón para anotarse. */
export const LINK_AVISO = "/owner/pets?concurso=1";
const HORA_UTC = 15; // 12:00 en Buenos Aires
export const FECHAS_AVISO = {
  lanzamiento: Date.UTC(2026, 11, 21, HORA_UTC, 0, 0),
  recordatorio: Date.UTC(2027, 0, 27, HORA_UTC, 0, 0),
} as const;
type Ronda = keyof typeof FECHAS_AVISO;

const esDueno = (u: any) => u?.role === "owner" || (Array.isArray(u?.roles) && u.roles.includes("owner"));

/** Una página de dueños por llamada: campanita + push, una sola vez por persona y por ronda. */
export const avisarPagina = internalMutation({
  args: { ronda: v.union(v.literal("lanzamiento"), v.literal("recordatorio")), cursor: v.union(v.string(), v.null()), dryRun: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const r = { avisados: 0, conPush: 0, yaAvisados: 0 };
    const tipo = `${TIPO_AVISO}_${args.ronda}`;
    const res = await ctx.db.query("users").paginate({ numItems: 100, cursor: args.cursor });
    for (const u of res.page as any[]) {
      if (!esDueno(u) || u.isActive === false || u.deletedAt) continue;
      const previas = await ctx.db.query("notifications").withIndex("by_userId", (q) => q.eq("userId", u._id)).collect();
      if (previas.some((n: any) => n.type === tipo)) {
        r.yaAvisados++;
        continue;
      }
      const pets = (await ctx.db.query("pets").withIndex("by_ownerId", (q) => q.eq("ownerId", u._id)).collect()).filter((p: any) => p.isActive);
      const insc = (await ctx.db.query("veranoMascotas").withIndex("by_ownerId", (q) => q.eq("ownerId", u._id)).collect()).filter(
        (m: any) => m.estado === "activa"
      );
      let a: { titulo: string; texto: string };
      if (args.ronda === "lanzamiento") {
        const conFoto = pets.find(tieneFoto);
        a = conFoto ? AVISOS.lanzamiento.conFoto(conFoto.name) : AVISOS.lanzamiento.sinFoto;
      } else {
        const mejor: any = ordenar(insc as any[])[0];
        const pet: any = mejor ? pets.find((p: any) => p._id === mejor.petId) : null;
        a = mejor && pet ? AVISOS.recordatorio.anotada(pet.name, mejor.votos) : AVISOS.recordatorio.noAnotada;
      }
      const token = await ctx.db.query("pushTokens").withIndex("by_userId", (q) => q.eq("userId", u._id)).first();
      if (token) r.conPush++;
      r.avisados++;
      if (args.dryRun) continue;
      await ctx.db.insert("notifications", {
        userId: u._id, title: a.titulo, body: a.texto, type: tipo, link: LINK_AVISO, isRead: false, updatedAt: Date.now(),
      });
      await programarPush(ctx, { userId: u._id, title: a.titulo, body: a.texto, link: LINK_AVISO, grupo: TIPO_AVISO });
    }
    return { ...r, cursor: res.continueCursor, fin: res.isDone };
  },
});

/** Manda una ronda entera, página por página. Fuera del concurso no hace nada (por si se corre tarde). */
export const avisar = internalAction({
  args: { ronda: v.union(v.literal("lanzamiento"), v.literal("recordatorio")), dryRun: v.optional(v.boolean()) },
  handler: async (ctx, args): Promise<any> => {
    if (!abierto(Date.now())) return { fueraDePlazo: true };
    const total = { avisados: 0, conPush: 0, yaAvisados: 0 };
    let cursor: string | null = null;
    for (;;) {
      const r: any = await ctx.runMutation(internal.mascotaVerano.avisarPagina, { ronda: args.ronda, cursor, dryRun: args.dryRun });
      total.avisados += r.avisados;
      total.conPush += r.conPush;
      total.yaAvisados += r.yaAvisados;
      if (r.fin) break;
      cursor = r.cursor;
    }
    return { ronda: args.ronda, dryRun: !!args.dryRun, ...total };
  },
});

/** Lo corre el script de subida una vez: programa el lanzamiento (21/12 12:00 BA) y el recordatorio (27/1 12:00 BA). */
export const programarAvisos = internalMutation({
  args: {},
  handler: async (ctx: MutationCtx) => {
    const ahora = Date.now();
    const out: Record<string, string> = {};
    for (const ronda of Object.keys(FECHAS_AVISO) as Ronda[]) {
      const cuando = FECHAS_AVISO[ronda];
      if (cuando < ahora - HORA) {
        out[ronda] = "ya pasó";
        continue;
      }
      await ctx.scheduler.runAt(Math.max(cuando, ahora), internal.mascotaVerano.avisar, { ronda });
      out[ronda] = new Date(Math.max(cuando, ahora)).toISOString();
    }
    return out;
  },
});
