/** #10 (1.0.12): what the notifications notice shows for a push permission state. Pure, for tests. */
export type EstadoAviso = "nada" | "apagadas";

/**
 * - "apagadas": the phone has them off and won't ask again (the notice says where to turn them on).
 * - "nada": allowed, the phone can still ask (the own sheet from pedir-notificaciones.tsx asks again: after
 *   2 days, up to 3 times; showing both at once confused people), or hidden with "Ahora no".
 * `yaPreguntamos` stays in the signature so callers and tests don't change; it no longer matters.
 */
export function estadoAviso(receive: string | undefined, _yaPreguntamos: boolean, ocultoHasta: number, ahora: number): EstadoAviso {
  if (ocultoHasta > ahora) return "nada";
  if (receive === "denied") return "apagadas";
  return "nada";
}
