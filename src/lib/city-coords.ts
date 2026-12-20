export type LatLng = [number, number];

import { buscarLocalidad } from "./localidades";

// Centro aproximado de cada ciudad: sale de la lista de localidades de Argentina y Uruguay (src/lib/localidades.ts).
const BUENOS_AIRES: LatLng = [-34.6037, -58.3816];

/** Returns city center coords, or Buenos Aires as fallback. */
export function getCityCoords(city: string): LatLng {
  const l = buscarLocalidad(city);
  return l ? [l.lat, l.lng] : BUENOS_AIRES;
}

/**
 * Deterministically scatter a point within ~2 km of the city center.
 * Uses the sitter's ID string as a seed so the offset is stable across renders.
 */
export function scatterCoords(base: LatLng, seed: string, radiusKm = 2): LatLng {
  // Simple deterministic hash from string
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (Math.imul(31, h) + seed.charCodeAt(i)) | 0;
  }
  const h2 = (Math.imul(17, h) + 0x9e3779b9) | 0;

  // Map to [-1, 1] range
  const dx = ((h & 0xffff) / 0xffff) * 2 - 1;
  const dy = (((h2 & 0xffff) / 0xffff) * 2 - 1);

  // 1 degree lat ≈ 111 km, 1 degree lng ≈ 111 * cos(lat) km
  const latOffset = (dx * radiusKm) / 111;
  const lngOffset = (dy * radiusKm) / (111 * Math.cos((base[0] * Math.PI) / 180));

  return [base[0] + latOffset, base[1] + lngOffset];
}
