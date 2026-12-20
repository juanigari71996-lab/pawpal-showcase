// Toda Argentina y Uruguay (10/12/2026, PM: "debería funcionar para todo"). Antes la app tenía 17 ciudades fijas y
// el GPS solo andaba a 50 km de CABA y 30 km de Montevideo. Ahora: País > Provincia/Departamento > Ciudad con ~1.350
// localidades (src/lib/localidades-datos.ts) y la ubicación del teléfono sirve en los dos países.
//
// La ciudad se sigue guardando como texto en users.city (el nombre, único en toda la lista). Las 17 de antes conservan
// el nombre exacto, así nadie tiene que volver a elegir. "Tucumán" (como se guardaba antes) = San Miguel de Tucumán.
import { REGIONES, type FilaCiudad } from "./localidades-datos";

export type Pais = "Argentina" | "Uruguay";
export const PAISES: Pais[] = ["Argentina", "Uruguay"];

export interface Localidad {
  nombre: string;
  region: string;
  pais: Pais;
  lat: number;
  lng: number;
}

/** Nombres que se guardaron antes con otra forma. */
const ALIAS: Record<string, string> = { "Tucumán": "San Miguel de Tucumán" };

let indice: Map<string, Localidad> | null = null;
let todas: Localidad[] | null = null;
function cargar() {
  if (indice && todas) return { indice, todas };
  todas = [];
  indice = new Map();
  for (const r of REGIONES) {
    for (const [nombre, lat, lng] of r.ciudades as FilaCiudad[]) {
      const l: Localidad = { nombre, region: r.region, pais: r.pais, lat, lng };
      todas.push(l);
      indice.set(nombre, l);
    }
  }
  return { indice, todas };
}

/** Todas las localidades (Argentina primero). */
export function todasLasLocalidades(): Localidad[] {
  return cargar().todas;
}

/** La localidad de un nombre guardado (también los nombres viejos), o null si no está en la lista. */
export function buscarLocalidad(ciudad: string | null | undefined): Localidad | null {
  if (!ciudad) return null;
  const { indice } = cargar();
  return indice.get(ciudad) ?? indice.get(ALIAS[ciudad] ?? "") ?? null;
}

/** Los nombres con los que puede estar guardada una ciudad (el actual y los viejos). */
export function nombresGuardados(ciudad: string): string[] {
  const l = buscarLocalidad(ciudad);
  if (!l) return [ciudad];
  const viejos = Object.entries(ALIAS).filter(([, nuevo]) => nuevo === l.nombre).map(([viejo]) => viejo);
  return [l.nombre, ...viejos];
}

export function regionesDe(pais: Pais): string[] {
  return REGIONES.filter((r) => r.pais === pais).map((r) => r.region);
}

export function ciudadesDe(pais: Pais, region: string): string[] {
  const r = REGIONES.find((x) => x.pais === pais && x.region === region);
  return r ? r.ciudades.map((c) => c[0]) : [];
}

/** País de una ciudad guardada (null si no está en la lista). */
export function paisDe(ciudad: string | null | undefined): Pais | null {
  return buscarLocalidad(ciudad)?.pais ?? null;
}

/** "Rosario · Santa Fe": para listas y buscadores. */
export function etiquetaLocalidad(l: Localidad): string {
  const corto = l.nombre.includes(", ") ? l.nombre.slice(0, l.nombre.indexOf(", ")) : l.nombre;
  return l.pais === "Uruguay" ? `${corto} · ${l.region}, Uruguay` : `${corto} · ${l.region}`;
}

export function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

/** Buscador: primero las que empiezan con lo escrito, después las que lo contienen. */
export function buscarLocalidades(q: string, max = 30): Localidad[] {
  const nq = normalizar(q);
  if (!nq) return [];
  const empiezan: Localidad[] = [];
  const contienen: Localidad[] = [];
  for (const l of todasLasLocalidades()) {
    const n = normalizar(l.nombre);
    if (n.startsWith(nq)) empiezan.push(l);
    else if (n.includes(nq) || normalizar(l.region).startsWith(nq)) contienen.push(l);
  }
  const orden = (a: Localidad, b: Localidad) => a.nombre.localeCompare(b.nombre, "es");
  return [...empiezan.sort(orden), ...contienen.sort(orden)].slice(0, max);
}

export function distanciaKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** Las localidades a menos de `radioKm` de un punto, de la más cercana a la más lejana. */
export function localidadesCerca(lat: number, lng: number, radioKm: number): Array<Localidad & { km: number }> {
  const salida: Array<Localidad & { km: number }> = [];
  // Filtro rápido por caja antes de la cuenta exacta
  const dLat = radioKm / 111;
  const dLng = radioKm / (111 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
  for (const l of todasLasLocalidades()) {
    if (Math.abs(l.lat - lat) > dLat || Math.abs(l.lng - lng) > dLng) continue;
    const km = distanciaKm(lat, lng, l.lat, l.lng);
    if (km <= radioKm) salida.push({ ...l, km });
  }
  return salida.sort((a, b) => a.km - b.km);
}

/** Más lejos que esto de cualquier localidad de la lista = fuera de Argentina y Uruguay. */
const MAX_KM_LOCALIDAD = 80;

/**
 * La ciudad de un punto (GPS). Alrededor de CABA (50 km) y de Montevideo (30 km) sigue siendo "Buenos Aires" y
 * "Montevideo", como antes, porque ahí la zona se elige por barrio. En el resto de los dos países, la localidad más
 * cercana. null = el punto está fuera de Argentina y Uruguay.
 */
export function ciudadDePunto(lat: number, lng: number): string | null {
  // (al este de -58,0 y al norte de -34,6 ya es la costa uruguaya, Colonia: no es Buenos Aires)
  const costaUruguaya = lng > -58.0 && lat > -34.6;
  if (!costaUruguaya && distanciaKm(lat, lng, -34.6037, -58.3816) <= 50) return "Buenos Aires";
  if (distanciaKm(lat, lng, -34.9011, -56.1645) <= 30) return "Montevideo";
  // Fuera de la caja de los dos países: ni se busca
  if (lat > -21 || lat < -56 || lng < -74 || lng > -53) return null;
  let mejor: Localidad | null = null;
  let mejorKm = Infinity;
  for (const l of todasLasLocalidades()) {
    if (Math.abs(l.lat - lat) > 1 || Math.abs(l.lng - lng) > 1.3) continue;
    const km = distanciaKm(lat, lng, l.lat, l.lng);
    if (km < mejorKm) {
      mejorKm = km;
      mejor = l;
    }
  }
  return mejor && mejorKm <= MAX_KM_LOCALIDAD ? mejor.nombre : null;
}

/**
 * Ciudades cuyos cuidadores sin punto en el mapa entran en una búsqueda por radio (Explorar los pone al final).
 * Las de adentro del radio, la más cercana primero, con sus nombres viejos; hasta `max` para no leer de más.
 */
export function ciudadesEnRadio(lat: number, lng: number, radioKm: number, extra?: string | null, max = 30): string[] {
  const nombres = new Set<string>();
  if (extra) for (const n of nombresGuardados(extra)) nombres.add(n);
  for (const l of localidadesCerca(lat, lng, radioKm)) {
    if (nombres.size >= max) break;
    for (const n of nombresGuardados(l.nombre)) nombres.add(n);
  }
  return [...nombres].slice(0, max);
}
