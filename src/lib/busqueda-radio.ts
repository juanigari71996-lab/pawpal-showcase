// Explorar por radio (PM 02/12/2026): se busca alrededor de la ubicación de la persona o del centro de su ciudad,
// 10 km de entrada. Sin resultados: "No hay cuidadores en un radio de 10 km" con "Ampliar a 25 km" (después 50 km) y
// "Buscar en otra ciudad". Sirve en cualquier lugar de Argentina y Uruguay, no solo en las 17 ciudades de antes.
import { buscarLocalidad, ciudadesEnRadio } from "./localidades";
import type { Ubicacion } from "@/lib/ubicacion";

export const RADIOS = [10, 25, 50] as const;
export const RADIO_INICIAL = 10;

/** El radio siguiente para "Ampliar a N km", o null si ya está en el más grande. */
export function siguienteRadio(radio: number): number | null {
  return RADIOS.find((r) => r > radio) ?? null;
}

export interface PuntoBusqueda {
  lat: number;
  lng: number;
  /** La ciudad (como se guarda en users.city) */
  city: string;
  /** Para mostrar: el barrio o la ciudad */
  texto: string;
  /** "ubicacion": GPS o barrio/ciudad elegidos en este teléfono; "cuenta": el centro de la ciudad de la cuenta */
  origen: "ubicacion" | "cuenta";
}

const sinProvincia = (nombre: string) => (nombre.includes(", ") ? nombre.slice(0, nombre.indexOf(", ")) : nombre);

/** Desde dónde se busca: la ubicación guardada en este teléfono o, si no hay, el centro de la ciudad de la cuenta. */
export function puntoDeBusqueda(ubicacion: Ubicacion | null, ciudadCuenta?: string | null): PuntoBusqueda | null {
  if (ubicacion) {
    return { lat: ubicacion.lat, lng: ubicacion.lng, city: ubicacion.city, texto: sinProvincia(ubicacion.label ?? ubicacion.city), origen: "ubicacion" };
  }
  const l = buscarLocalidad(ciudadCuenta);
  if (l) return { lat: l.lat, lng: l.lng, city: l.nombre, texto: sinProvincia(l.nombre), origen: "cuenta" };
  return null;
}

/**
 * Los argumentos de sitters.getSittersByLocation para buscar por radio. Sin `city`: entran los cuidadores de cualquier
 * ciudad que estén dentro del radio. Los que no marcaron su punto en el mapa entran si su ciudad está dentro del radio
 * (van al final, como antes).
 */
export function argsRadio(p: Pick<PuntoBusqueda, "lat" | "lng" | "city">, radioKm: number) {
  return {
    // Ubicación redondeada a ~500 m: los vecinos comparten la misma búsqueda y Convex la sirve de memoria (#68)
    userLat: Math.round(p.lat * 200) / 200,
    userLng: Math.round(p.lng * 200) / 200,
    maxDistanceKm: radioKm,
    ciudadesSinUbicacion: ciudadesEnRadio(p.lat, p.lng, radioKm, p.city),
  };
}
