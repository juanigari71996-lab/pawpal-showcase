// Índice de Explorar (filas G y M de la versión del 23/11, hallazgos #68 y #74).
//
// Antes, cada vez que alguien abría Explorar o Buscar, sitters:getSittersByLocation leía TODOS los perfiles de cuidador,
// sus usuarios, todos los servicios y todas las insignias, y recién ahí filtraba y ordenaba. Con 250 usuarios anda; con
// unos 2.500 cuidadores pasa los límites de Convex por consulta (16 MiB y 32.000 documentos) y falla en cualquier plan,
// y mucho antes se come el cupo de lectura del plan.
//
// Ahora hay una tabla chica, `explorar`, con una fila por cuidador que HOY aparece en Explorar y solo lo necesario para
// filtrar y ordenar (ciudad, grupo, puntaje, celda del mapa, qué mascotas y servicios acepta). La consulta lee de esa
// tabla solo lo que va a mostrar (con ubicación: las celdas más cercanas, agrandando de a poco; sin ubicación: por
// puntaje) y recién ahí lee el usuario, el perfil y los servicios de esos 12 o 20 cuidadores.
//
// La fila se rehace (refrescarExplorar) cuando cambia algo que la afecta: perfil, servicios, foto, ubicación, DNI,
// cuenta suspendida, insignia "Destacado", puntaje. Además: al abrir la app el cuidador (insignias:sincronizar) y una
// vez por día toda la tabla (reconstruir), que de paso cambia el desempate para que los cuidadores con el mismo puntaje
// roten de lugar cada día (#74). Si una fila quedó vieja, la consulta lo nota al leer los datos de verdad y la saltea.
//
// Mismo orden que antes: "Destacado" primero, después DNI aprobado (RANKING_VERIFICADOS), después el resto; dentro de
// cada grupo, por distancia (los que no tienen ubicación al final) o por puntaje. Lo único nuevo es el desempate.

import { internalMutation, internalQuery, mutation } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { getUserRoles, publicUser, resolveUser, stripSitterSecrets } from "./_helpers/auth";
import { acceptsDogSize } from "./_helpers/bookingRules";
import { insigniaExplorar } from "./insignias";
import { RANKING_VERIFICADOS, isSeedUser, visibilityGaps } from "./sitters";

/** Celdas de 0,01° (~1,1 km norte-sur, ~0,9 km este-oeste en Buenos Aires): el mismo redondeo que la ubicación pública. */
const POR_GRADO = 100;
/** Fila de los cuidadores sin ubicación (van al final de su grupo, como antes). */
export const SIN_UBICACION = -1_000_000;
/** Una ciudad (y grupo) con hasta tantos cuidadores se lee entera y se ordena en memoria: es barato y exacto.
 *  (EXPLORAR_CIUDAD_CHICA solo la cambian las pruebas, para probar el camino de ciudad grande con pocos datos.) */
const ciudadChica = () => Number(process.env.EXPLORAR_CIUDAD_CHICA ?? 300);
/** Tope de rangos de índice por consulta (Convex corta en 4.096); deja lugar para leer los datos de la página. */
const TOPE_RANGOS = 2500;
const LOTE_RECONSTRUIR = 100;

const OLD_TO_NEW: Record<string, string> = {
  walking: "paseo", visit: "visita", home_visit: "visita",
  home_care: "guarderia", daycare: "guarderia", overnight: "guarderia",
  boarding: "guarderia", training: "entrenamiento",
};
export const canonico = (t: string) => OLD_TO_NEW[t] ?? t;

type Clave = {
  city: string;
  grupo: number;
  rating: number;
  fila: number;
  col: number;
  lat?: number;
  lng?: number;
  perros: boolean;
  gatos: boolean;
  otros: boolean;
  chicos: boolean;
  medianos: boolean;
  grandes: boolean;
  tipos: string[];
};

export type FiltrosExplorar = {
  city?: string;
  petType?: "dog" | "cat" | "other";
  petSize?: "small" | "medium" | "large";
  serviceType?: string;
  minRating?: number;
};

// ── Datos de un cuidador ─────────────────────────────────────────────────────

async function leerCuidador(ctx: any, userId: Id<"users">) {
  const user = await ctx.db.get(userId);
  if (!user) return null;
  // Igual que antes: si hubiera dos perfiles del mismo usuario, vale el último
  const perfiles = await ctx.db.query("sitterProfiles").withIndex("by_userId", (q: any) => q.eq("userId", userId)).collect();
  const profile = perfiles.length ? perfiles[perfiles.length - 1] : null;
  const services = profile
    ? await ctx.db.query("sitterServices").withIndex("by_sitterId", (q: any) => q.eq("sitterId", userId)).collect()
    : [];
  const asignadas = profile
    ? await ctx.db.query("sitterBadges").withIndex("by_sitterId", (q: any) => q.eq("sitterId", userId)).collect()
    : [];
  const badges = (await Promise.all(asignadas.map((a: any) => ctx.db.get(a.badgeId)))).filter(Boolean);
  return { user, profile, services, badges };
}

/** La fila de Explorar de un cuidador, o null si hoy no aparece. Misma regla que la consulta vieja. */
function claveDe(d: NonNullable<Awaited<ReturnType<typeof leerCuidador>>>): Clave | null {
  const { user, profile, services, badges } = d;
  if (!getUserRoles(user).includes("sitter")) return null;
  if (!user.isActive) return null;
  if (isSeedUser(user)) return null;
  if (!profile) return null;
  if (visibilityGaps(user, profile, services).length > 0) return null;
  const habilitados = services.filter((s: any) => s.isEnabled);
  if (habilitados.length === 0) return null;
  if (!user.city) return null;

  const pub = publicUser(user) as any;
  const lat = typeof pub.latitude === "number" ? pub.latitude : undefined;
  const lng = typeof pub.longitude === "number" ? pub.longitude : undefined;
  const conUbicacion = lat !== undefined && lng !== undefined;
  const destacado = badges.some((b: any) => b.name === "Destacado");
  const verificado = (user as any).verificationStatus === "approved";
  return {
    city: user.city,
    grupo: destacado ? 0 : RANKING_VERIFICADOS && verificado ? 1 : 2,
    rating: typeof profile.rating === "number" ? profile.rating : 0,
    fila: conUbicacion ? Math.round(lat! * POR_GRADO) : SIN_UBICACION,
    col: conUbicacion ? Math.round(lng! * POR_GRADO) : 0,
    ...(conUbicacion ? { lat, lng } : {}),
    perros: !!profile.acceptsDogs,
    gatos: !!profile.acceptsCats,
    // Perfiles viejos guardaron "otras mascotas" en acceptsOther (hallazgo #47)
    otros: ((profile as any).acceptsOtherPets ?? (profile as any).acceptsOther) === true,
    chicos: acceptsDogSize(profile, "small"),
    medianos: acceptsDogSize(profile, "medium"),
    grandes: acceptsDogSize(profile, "large"),
    tipos: [...new Set<string>(habilitados.map((s: any) => canonico(String(s.type))))].sort(),
  };
}

/** Los mismos filtros de la consulta vieja, sobre la fila. */
export function pasaFiltros(c: Pick<Clave, "perros" | "gatos" | "otros" | "chicos" | "medianos" | "grandes" | "rating" | "tipos">, f: FiltrosExplorar) {
  if (f.petType === "dog" && !c.perros) return false;
  if (f.petType === "cat" && !c.gatos) return false;
  if (f.petType === "other" && !c.otros) return false;
  if (f.petType === "dog" && f.petSize) {
    const ok = f.petSize === "small" ? c.chicos : f.petSize === "medium" ? c.medianos : f.petSize === "large" ? c.grandes : true;
    if (!ok) return false;
  }
  if (f.minRating && c.rating < f.minRating) return false;
  if (f.serviceType && !c.tipos.includes(canonico(f.serviceType))) return false;
  return true;
}

/** Fecha de hoy en Buenos Aires (AAAA-MM-DD): el desempate cambia una vez por día. */
function hoyArt(ahora = Date.now()) {
  return new Date(ahora - 3 * 3600 * 1000).toISOString().slice(0, 10);
}
function desempateDe(userId: string, fecha: string) {
  let h = 2166136261;
  const s = `${userId}|${fecha}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

const CAMPOS: (keyof Clave)[] = ["city", "grupo", "rating", "fila", "col", "lat", "lng", "perros", "gatos", "otros", "chicos", "medianos", "grandes", "tipos"];
function igual(fila: any, c: Clave) {
  return CAMPOS.every((k) => JSON.stringify(fila[k] ?? null) === JSON.stringify((c as any)[k] ?? null));
}

/**
 * Rehace la fila de Explorar de un cuidador (o la borra si hoy no aparece). Escribe solo si algo cambió, así las
 * pantallas de Explorar abiertas no se recalculan de gusto. Llamarla después de cualquier cambio que la afecte.
 */
export async function refrescarExplorar(ctx: any, userId: Id<"users">, opciones: { fecha?: string } = {}) {
  const filas = await ctx.db.query("explorar").withIndex("by_userId", (q: any) => q.eq("userId", userId)).collect();
  const d = await leerCuidador(ctx, userId);
  const c = d ? claveDe(d) : null;
  const [fila, ...repetidas] = filas;
  for (const r of repetidas) await ctx.db.delete(r._id);
  if (!c) {
    if (fila) await ctx.db.delete(fila._id);
    return null;
  }
  const ahora = Date.now();
  if (!fila) {
    await ctx.db.insert("explorar", { userId, ...c, desempate: desempateDe(userId, opciones.fecha ?? hoyArt(ahora)), actualizadoEn: ahora });
    return c;
  }
  const desempate = opciones.fecha ? desempateDe(userId, opciones.fecha) : fila.desempate;
  if (!igual(fila, c) || desempate !== fila.desempate) {
    await ctx.db.patch(fila._id, { ...c, lat: c.lat, lng: c.lng, desempate, actualizadoEn: ahora });
  } else if (opciones.fecha) {
    // La reconstrucción marca la fila como vista (para encontrar después las que ya no tienen perfil)
    await ctx.db.patch(fila._id, { actualizadoEn: ahora });
  }
  return c;
}

/** El cuidador abre la app: su fila queda al día (por si algún cambio no pasó por un lugar que la rehace). */
export const refrescarMia = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await resolveUser(ctx);
    if (!user || !getUserRoles(user).includes("sitter")) return null;
    await refrescarExplorar(ctx, user._id);
    return null;
  },
});

// ── Reconstrucción diaria (y la primera vez, después del deploy) ─────────────

/** Cuántos hay por ciudad: [destacados, verificados, resto]. Lista y no objeto: Convex no acepta tildes en los nombres de
 * campo ("Córdoba"), así que la ciudad va como valor. */
type Conteos = Array<{ city: string; n: number[] }>;
const conteoDe = (conteos: unknown, city: string, grupo: number): number | undefined =>
  Array.isArray(conteos) ? (conteos as Conteos).find((c) => c.city === city)?.n[grupo] : undefined;

/**
 * Recorre todos los perfiles de cuidador de a 100 y rehace cada fila con el desempate del día. Después recorre la tabla
 * `explorar` para borrar las que no se tocaron (perfil borrado) y contar cuántos hay por ciudad y grupo. Al terminar
 * marca el índice como listo: hasta ese momento la consulta sigue usando la lectura completa de antes.
 * Correr a mano la primera vez: `npx convex run explorar:reconstruir '{}' --prod` (se encadena sola).
 */
export const reconstruir = internalMutation({
  args: {
    fase: v.optional(v.union(v.literal("perfiles"), v.literal("limpiar"))),
    cursor: v.optional(v.union(v.string(), v.null())),
    inicio: v.optional(v.number()),
    fecha: v.optional(v.string()),
    conteos: v.optional(v.any()),
  },
  handler: async (ctx, args) => {
    const fase = args.fase ?? "perfiles";
    const inicio = args.inicio ?? Date.now();
    const fecha = args.fecha ?? hoyArt(inicio);
    if (fase === "perfiles") {
      const r = await ctx.db.query("sitterProfiles").paginate({ cursor: args.cursor ?? null, numItems: LOTE_RECONSTRUIR });
      const vistos = new Set<string>();
      for (const p of r.page) {
        if (vistos.has(p.userId)) continue;
        vistos.add(p.userId);
        await refrescarExplorar(ctx, p.userId, { fecha });
      }
      if (r.isDone) {
        await ctx.scheduler.runAfter(0, internal.explorar.reconstruir, { fase: "limpiar", cursor: null, inicio, fecha, conteos: [] });
      } else {
        await ctx.scheduler.runAfter(0, internal.explorar.reconstruir, { fase: "perfiles", cursor: r.continueCursor, inicio, fecha });
      }
      return { fase, procesados: r.page.length, listo: false };
    }
    // fase "limpiar": filas que no se tocaron en la pasada de perfiles = ya no tienen perfil
    const conteos: Conteos = Array.isArray(args.conteos) ? args.conteos : [];
    const porCiudad = new Map(conteos.map((c) => [c.city, c.n]));
    const r = await ctx.db.query("explorar").paginate({ cursor: args.cursor ?? null, numItems: LOTE_RECONSTRUIR * 2 });
    for (const fila of r.page) {
      if (fila.actualizadoEn < inicio) {
        const c = await refrescarExplorar(ctx, fila.userId, { fecha });
        if (!c) continue;
      }
      let k = porCiudad.get(fila.city);
      if (!k) {
        k = [0, 0, 0];
        porCiudad.set(fila.city, k);
        conteos.push({ city: fila.city, n: k });
      }
      k[fila.grupo] = (k[fila.grupo] ?? 0) + 1;
    }
    if (!r.isDone) {
      await ctx.scheduler.runAfter(0, internal.explorar.reconstruir, { fase: "limpiar", cursor: r.continueCursor, inicio, fecha, conteos });
      return { fase, procesados: r.page.length, listo: false };
    }
    const estado = await ctx.db.query("explorarEstado").first();
    const datos = { listo: true, conteos, reconstruidoEn: Date.now(), fecha };
    if (estado) await ctx.db.patch(estado._id, datos);
    else await ctx.db.insert("explorarEstado", datos);
    return { fase, procesados: r.page.length, listo: true };
  },
});

/** Para el script de deploy y para revisar a mano: `npx convex run explorar:estado --prod` (solo lee). */
export const estado = internalQuery({
  args: {},
  handler: async (ctx) => {
    const e = await ctx.db.query("explorarEstado").first();
    if (!e) return { listo: false, cuidadores: 0, ciudades: 0 };
    const conteos: Conteos = Array.isArray(e.conteos) ? e.conteos : [];
    const cuidadores = conteos.reduce((s, c) => s + c.n.reduce((a, b) => a + (b ?? 0), 0), 0);
    return { listo: e.listo, fecha: e.fecha ?? null, reconstruidoEn: new Date(e.reconstruidoEn).toISOString(), cuidadores, ciudades: conteos.length };
  },
});

// ── La búsqueda ──────────────────────────────────────────────────────────────

export type ArgsBusqueda = FiltrosExplorar & {
  userLat?: number;
  userLng?: number;
  maxDistanceKm?: number;
  ciudadesSinUbicacion?: string[];
  limit?: number;
  skip?: number;
};

const haversineKm = (lat1: number, lng1: number, lat2: number, lng2: number) => {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};
/** Igual que antes: la distancia que se muestra va redondeada a 100 m. */
const redondeo = (km: number) => Math.round(km * 10) / 10;

/** null = el índice todavía no se armó (recién deployado): usar la lectura completa de antes. */
export async function buscarConIndice(ctx: any, args: ArgsBusqueda) {
  const estado = await ctx.db.query("explorarEstado").first();
  if (!estado?.listo) return null;
  const limit = args.limit ?? 20;
  const skip = args.skip ?? 0;
  // Uno más de los que se muestran (para saber si hay más) y unos pocos de reserva por si alguna fila quedó vieja
  const quiero = skip + limit + 1 + 4;
  const conUbicacion = args.userLat != null && args.userLng != null;
  const rangos = { usados: 0 };

  const candidatos: any[] = [];
  for (const grupo of [0, 1, 2]) {
    const faltan = quiero - candidatos.length;
    if (faltan <= 0) break;
    const conteo = args.city ? conteoDe(estado.conteos, args.city, grupo) : undefined;
    const lista = conUbicacion
      ? await grupoPorDistancia(ctx, args, grupo, faltan, conteo, rangos)
      : await grupoPorPuntaje(ctx, args, grupo, faltan);
    candidatos.push(...lista);
  }

  // Datos de verdad solo de los que se muestran; si una fila quedó vieja, se saltea
  const sitters: any[] = [];
  let i = skip;
  for (; i < candidatos.length && sitters.length < limit; i++) {
    const tarjeta = await tarjetaDe(ctx, candidatos[i], args);
    if (tarjeta) sitters.push(tarjeta);
  }
  const hasMore = i < candidatos.length;
  return { sitters, hasMore, total: skip + sitters.length + (hasMore ? candidatos.length - i : 0) };
}

async function grupoPorPuntaje(ctx: any, args: ArgsBusqueda, grupo: number, faltan: number) {
  const salida: any[] = [];
  const q = args.city
    ? ctx.db.query("explorar").withIndex("by_city_grupo_rating", (q: any) => q.eq("city", args.city).eq("grupo", grupo))
    : ctx.db.query("explorar").withIndex("by_grupo_rating", (q: any) => q.eq("grupo", grupo));
  for await (const fila of q.order("desc")) {
    if (!pasaFiltros(fila, args)) continue;
    salida.push({ fila, distancia: null });
    if (salida.length >= faltan) break;
  }
  return salida;
}

const porDistancia = (a: any, b: any) =>
  (a.distancia ?? 999) - (b.distancia ?? 999) || b.fila.desempate - a.fila.desempate;

async function grupoPorDistancia(ctx: any, args: ArgsBusqueda, grupo: number, faltan: number, conteo: number | undefined, rangos: { usados: number }) {
  const lat = args.userLat!;
  const lng = args.userLng!;
  const maxDist = args.maxDistanceKm ?? 50;
  const conDistancia = (fila: any) => {
    const exacta = fila.fila === SIN_UBICACION ? null : haversineKm(lat, lng, fila.lat, fila.lng);
    return { fila, exacta, distancia: exacta === null ? null : redondeo(exacta) };
  };
  const dentro = (c: any) => c.distancia === null || c.distancia <= maxDist;

  // Ciudad chica (o sin ciudad conocida y pocas filas): se lee entera y se ordena, exacto como antes
  const chica = ciudadChica();
  if (args.city && (conteo === undefined || conteo <= chica)) {
    const todas = await ctx.db
      .query("explorar")
      .withIndex("by_city_grupo_rating", (q: any) => q.eq("city", args.city).eq("grupo", grupo))
      .take(chica + 1);
    rangos.usados++;
    if (todas.length <= chica) {
      return todas.filter((f: any) => pasaFiltros(f, args)).map(conDistancia).filter(dentro).sort(porDistancia).slice(0, faltan);
    }
  }

  // Ciudad grande: celdas alrededor de la persona, agrandando el cuadrado (1, 3, 7, 15... celdas para cada lado).
  // La ubicación pública de cada cuidador está redondeada a 0,01° (publicUser): cae justo en el centro de su celda. Así,
  // lo que está fuera del cuadrado queda por lo menos a la distancia de la persona hasta el centro de la primera celda
  // de afuera, medida desde el punto (que puede estar en el borde de su celda: la app manda las coordenadas
  // redondeadas a 0,005°). Lo encontrado más cerca que eso ya está en su lugar definitivo. Una prueba vigila que las
  // filas sigan en el centro de su celda: si publicUser cambia el redondeo, hay que cambiar esta cuenta.
  const i0 = Math.round(lat * POR_GRADO);
  const j0 = Math.round(lng * POR_GRADO);
  const fLat = lat * POR_GRADO;
  const fLng = lng * POR_GRADO;
  const KM_GRADO = 111.19;
  const borde = (K: number) => {
    const celdasLat = Math.min(fLat - (i0 - K - 1), i0 + K + 1 - fLat);
    const celdasLng = Math.min(fLng - (j0 - K - 1), j0 + K + 1 - fLng);
    // el grado de longitud se achica hacia el polo: el coseno más chico dentro del cuadrado
    const cosMin = Math.cos(((Math.min(89, Math.abs(lat) + (K + 1) / POR_GRADO)) * Math.PI) / 180);
    // 0,995: margen para la diferencia entre esta cuenta plana y la distancia sobre la esfera
    return Math.min((celdasLat * KM_GRADO) / POR_GRADO, (celdasLng * KM_GRADO * cosMin) / POR_GRADO) * 0.995;
  };
  const leer = async (fila: number, desde: number, hasta: number) => {
    rangos.usados++;
    const q = args.city
      ? ctx.db.query("explorar").withIndex("by_city_grupo_celda", (q: any) =>
          q.eq("city", args.city).eq("grupo", grupo).eq("fila", fila).gte("col", desde).lte("col", hasta))
      : ctx.db.query("explorar").withIndex("by_grupo_celda", (q: any) =>
          q.eq("grupo", grupo).eq("fila", fila).gte("col", desde).lte("col", hasta));
    return await q.collect();
  };
  const encontrados: any[] = [];
  const agregar = (filas: any[]) => {
    for (const f of filas) if (pasaFiltros(f, args)) {
      const c = conDistancia(f);
      if (dentro(c)) encontrados.push(c);
    }
  };
  let previo = -1;
  let K = 0;
  for (;;) {
    if (previo < 0) agregar(await leer(i0, j0, j0));
    else {
      for (let f = i0 - K; f < i0 - previo; f++) agregar(await leer(f, j0 - K, j0 + K));
      for (let f = i0 + previo + 1; f <= i0 + K; f++) agregar(await leer(f, j0 - K, j0 + K));
      for (let f = i0 - previo; f <= i0 + previo; f++) {
        agregar(await leer(f, j0 - K, j0 - previo - 1));
        agregar(await leer(f, j0 + previo + 1, j0 + K));
      }
    }
    // 0,15 km de margen: con la distancia redondeada a 100 m, lo no leído nunca empata con lo que ya se dio por firme
    const seguro = borde(K) - 0.15;
    const firmes = encontrados.filter((c) => c.exacta !== null && c.exacta <= seguro).length;
    if (firmes >= faltan || seguro >= maxDist + 0.1) break;
    const siguiente = 2 * K + 1;
    const costo = 2 * (siguiente - K) + 2 * (2 * K + 1);
    if (rangos.usados + costo > TOPE_RANGOS) break;
    previo = K;
    K = siguiente;
  }
  // Con "firmes >= faltan", los primeros `faltan` ya están en su lugar: lo no leído queda al menos 100 m más lejos
  // después de redondear (el margen de 0,15 km de arriba). Si se cortó por el tope de rangos (ciudad enorme y vacía
  // alrededor), se muestra lo encontrado: el orden de los más lejanos puede no ser exacto.
  encontrados.sort(porDistancia);
  const lista = encontrados;
  if (lista.length >= faltan) return lista.slice(0, faltan);

  // Los que no tienen ubicación van al final del grupo, como antes (orden de alta)
  if (!args.city && args.ciudadesSinUbicacion) {
    // Búsqueda por radio sin ciudad (10/12): solo los de las ciudades que están dentro del radio, la más cercana primero
    for (const ciudad of args.ciudadesSinUbicacion.slice(0, 40)) {
      if (lista.length >= faltan || rangos.usados >= TOPE_RANGOS) break;
      rangos.usados++;
      const sinCiudad = await ctx.db
        .query("explorar")
        .withIndex("by_city_grupo_celda", (q: any) => q.eq("city", ciudad).eq("grupo", grupo).eq("fila", SIN_UBICACION))
        .take(faltan - lista.length + 20);
      for (const f of sinCiudad) if (pasaFiltros(f, args) && lista.length < faltan) lista.push({ fila: f, exacta: null, distancia: null });
    }
    return lista;
  }
  rangos.usados++;
  const sin = await (args.city
    ? ctx.db.query("explorar").withIndex("by_city_grupo_celda", (q: any) => q.eq("city", args.city).eq("grupo", grupo).eq("fila", SIN_UBICACION))
    : ctx.db.query("explorar").withIndex("by_grupo_celda", (q: any) => q.eq("grupo", grupo).eq("fila", SIN_UBICACION))
  ).take(faltan - lista.length + 20);
  for (const f of sin) if (pasaFiltros(f, args) && lista.length < faltan) lista.push({ fila: f, exacta: null, distancia: null });
  return lista;
}

/** La tarjeta como la devolvía la consulta vieja, con los datos de verdad (no los de la fila). */
async function tarjetaDe(ctx: any, cand: any, args: ArgsBusqueda) {
  const d = await leerCuidador(ctx, cand.fila.userId);
  if (!d) return null;
  const c = claveDe(d);
  if (!c) return null;
  if (args.city && c.city !== args.city) return null;
  if (!pasaFiltros(c, args)) return null;
  const { user, profile, services, badges } = d;
  let distance: number | null = null;
  const pub = publicUser(user) as any;
  if (args.userLat != null && args.userLng != null && pub.latitude != null && pub.longitude != null) {
    distance = redondeo(haversineKm(args.userLat, args.userLng, pub.latitude, pub.longitude));
    if (distance > (args.maxDistanceKm ?? 50)) return null;
  }
  return {
    user: pub,
    // Badge "Verificado" en la tarjeta de Explorar: sale del DNI aprobado (users.verificationStatus)
    profile: { ...stripSitterSecrets(profile), isVerified: (user as any).verificationStatus === "approved" },
    services: services.filter((s: any) => s.isEnabled),
    badges: badges.map((b: any) => ({ name: b.name, emoji: b.emoji, color: b.color })),
    insignia: insigniaExplorar(user),
    distance,
  };
}
