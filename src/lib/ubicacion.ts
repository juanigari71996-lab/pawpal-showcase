import { useSyncExternalStore } from "react";
import { requestUserLocation, detectCityFromCoords } from "@/lib/geolocation";
import { barrioCercano } from "@/lib/barrios";

/**
 * Where the user is looking for sitters, remembered on this device.
 * - source "gps": from the phone's location (permission granted)
 * - source "manual": barrio or city picked by hand (permission denied or skipped)
 * Explorar and the map read it so nearby sitters show up without asking again.
 */
export interface Ubicacion {
  lat: number;
  lng: number;
  /** Any city of Argentina or Uruguay (src/lib/localidades.ts): "Buenos Aires", "Montevideo", "Rosario"... */
  city: string;
  /** Barrio name when known, e.g. "Palermo" */
  label?: string;
  source: "gps" | "manual";
  ts: number;
}

const KEY = "pp_ubicacion";
/** Set once the first-open question was answered (allowed, picked a barrio, or "Ahora no"). */
export const ASKED_KEY = "pp_ubicacion_preguntada";
const EVENT = "pp-ubicacion";

function read(): Ubicacion | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const u = JSON.parse(raw);
    return typeof u?.lat === "number" && typeof u?.lng === "number" && typeof u?.city === "string" ? u : null;
  } catch {
    return null;
  }
}

let cache: Ubicacion | null | undefined;
function snapshot(): Ubicacion | null {
  if (cache === undefined) cache = read();
  return cache;
}

export function getUbicacion(): Ubicacion | null {
  return snapshot();
}

export function setUbicacion(u: Omit<Ubicacion, "ts">) {
  cache = { ...u, ts: Date.now() };
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
    localStorage.setItem(ASKED_KEY, "1");
  } catch {
    // Private mode: it still works for this session
  }
  window.dispatchEvent(new Event(EVENT));
}

export function yaPreguntamos(): boolean {
  try {
    return localStorage.getItem(ASKED_KEY) === "1";
  } catch {
    return true; // without storage we would ask on every open; better not to
  }
}

export function marcarPreguntado() {
  try {
    localStorage.setItem(ASKED_KEY, "1");
  } catch {
    // ignore
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = undefined;
      cb();
    }
  };
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", onStorage);
  };
}

/** Current saved location (re-renders when it changes). */
export function useUbicacion(): Ubicacion | null {
  return useSyncExternalStore(subscribe, snapshot, () => null);
}

/**
 * Asks the phone for its location (system prompt if needed) and saves it.
 * Returns the saved location, or null if denied / unavailable.
 * `outsideCity` is true when the user is outside Argentina and Uruguay.
 */
export async function usarMiUbicacion(): Promise<{ ubicacion: Ubicacion | null; outsideCity: boolean }> {
  const coords = await requestUserLocation();
  if (!coords) return { ubicacion: null, outsideCity: false };
  const city = detectCityFromCoords(coords.lat, coords.lng);
  if (!city) {
    marcarPreguntado();
    return { ubicacion: null, outsideCity: true };
  }
  const barrio = barrioCercano(coords.lat, coords.lng);
  setUbicacion({ lat: coords.lat, lng: coords.lng, city, label: barrio?.city === city ? barrio.name : undefined, source: "gps" });
  return { ubicacion: getUbicacion(), outsideCity: false };
}

/** Short text for chips: "Palermo", or the city. */
export function textoUbicacion(u: Ubicacion | null): string | null {
  if (!u) return null;
  return u.label ?? u.city;
}
