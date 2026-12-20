import { useEffect, useRef } from "react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { api } from "@convex/api";
import { BARRIOS, barrioCercano } from "@/lib/barrios";
import { useUbicacion, type Ubicacion } from "@/lib/ubicacion";

/**
 * Saves the owner's barrio on the account (Growth 12/11/2026): the barrio picked in the location sheet or in
 * Explorar used to stay only on the phone, so about half the owners had no zone and the daily "cuidadores de tu
 * zona" couldn't name anyone.
 * - Only the barrio: the barrio's center point, never the exact GPS position (outside every barrio: rounded to ~1 km).
 * - Only owners: a sitter's position is where they offer their services (Mi perfil); browsing from somewhere else
 *   must not move them on the map.
 * - When the account has no zone yet, or the barrio was picked on this phone after the account's last change.
 */
export function coordsDeBarrio(u: Pick<Ubicacion, "lat" | "lng" | "city" | "label">): { lat: number; lng: number } {
  const elegido = u.label ? BARRIOS.find((b) => b.name === u.label && b.city === u.city) : undefined;
  const b = elegido ?? barrioCercano(u.lat, u.lng);
  if (b) return { lat: b.lat, lng: b.lng };
  return { lat: Math.round(u.lat * 100) / 100, lng: Math.round(u.lng * 100) / 100 };
}

export function hayQueGuardar(user: any, u: Ubicacion | null): boolean {
  if (!user || !u) return false;
  const roles: string[] = Array.from(new Set([...(user.roles ?? []), user.role].filter(Boolean)));
  if (roles.includes("sitter")) return false;
  if (user.latitude == null || user.longitude == null) return true;
  return typeof user.locationUpdatedAt === "number" ? u.ts > user.locationUpdatedAt : false;
}

export function UbicacionEnCuenta() {
  const { isAuthenticated } = useConvexAuth();
  const user = useQuery(api.authFunctions.getCurrentUser, isAuthenticated ? {} : "skip");
  const guardar = useMutation(api.users.updateUserLocation);
  const ubicacion = useUbicacion();
  const mandado = useRef<string | null>(null);

  useEffect(() => {
    if (!hayQueGuardar(user, ubicacion) || !ubicacion || !user) return;
    const clave = `${user._id}:${ubicacion.ts}`;
    if (mandado.current === clave) return;
    mandado.current = clave;
    const { lat, lng } = coordsDeBarrio(ubicacion);
    guardar({ latitude: lat, longitude: lng, source: ubicacion.source === "gps" ? "geolocation" : "manual" }).catch(() => {
      mandado.current = null;
    });
  }, [user, ubicacion, guardar]);

  return null;
}
