/** Location helpers: native plugin in the app, browser Geolocation API on the web. No API keys needed. */
import { Capacitor, registerPlugin } from "@capacitor/core";
import { ciudadDePunto } from "./localidades";

export interface Coords {
  lat: number;
  lng: number;
}

type PermisoUbicacion = "granted" | "denied" | "prompt" | "unsupported";

/**
 * Native location plugin (@capacitor/geolocation) when the app was built with it.
 * Without it (web, or an app build that doesn't include it) everything falls back to the
 * browser API. On iOS the plugin avoids the second "localhost wants your location" prompt
 * that the WebView shows on top of the system one.
 */
let cachedPlugin: any | null | undefined;
function nativePlugin(): any | null {
  if (cachedPlugin !== undefined) return cachedPlugin;
  cachedPlugin = null;
  try {
    if (Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("Geolocation")) {
      cachedPlugin = registerPlugin<any>("Geolocation");
    }
  } catch {
    // Older build without the plugin: use the browser API
  }
  return cachedPlugin;
}

function browserLocation(): Promise<Coords | null> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) {
      resolve(null);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 300000 }
    );
  });
}

/** Request user's current location (shows the system permission prompt if needed). Returns null on denial/timeout/unsupported. */
export async function requestUserLocation(): Promise<Coords | null> {
  const plugin = nativePlugin();
  if (!plugin) return browserLocation();
  try {
    let perm = await plugin.checkPermissions();
    if (perm.location !== "granted" && perm.coarseLocation !== "granted") {
      perm = await plugin.requestPermissions({ permissions: ["location", "coarseLocation"] });
    }
    if (perm.location !== "granted" && perm.coarseLocation !== "granted") return null;
    const pos = await plugin.getCurrentPosition({ enableHighAccuracy: true, timeout: 10000, maximumAge: 300000 });
    return { lat: pos.coords.latitude, lng: pos.coords.longitude };
  } catch {
    // Location services off, timeout, or plugin error: try the browser API once
    return browserLocation();
  }
}

/** Haversine distance between two points in km. */
export function getDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

/**
 * Detect city from coordinates: any locality of Argentina or Uruguay (src/lib/localidades.ts). Around CABA (50 km) and
 * Montevideo (30 km) it stays "Buenos Aires" / "Montevideo", as before. Returns null outside both countries.
 */
export function detectCityFromCoords(lat: number, lng: number): string | null {
  return ciudadDePunto(lat, lng);
}

/** Check location permission state without prompting. */
export async function checkGeolocationPermission(): Promise<PermisoUbicacion> {
  const plugin = nativePlugin();
  if (plugin) {
    try {
      const perm = await plugin.checkPermissions();
      if (perm.location === "granted" || perm.coarseLocation === "granted") return "granted";
      if (perm.location === "denied") return "denied";
      return "prompt";
    } catch {
      return "prompt";
    }
  }
  if (!navigator.geolocation) return "unsupported";
  try {
    if (navigator.permissions) {
      const result = await navigator.permissions.query({ name: "geolocation" });
      return result.state as "granted" | "denied" | "prompt";
    }
  } catch {
    // permissions API not available
  }
  return "prompt";
}
