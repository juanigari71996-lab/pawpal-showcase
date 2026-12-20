import { useEffect, useState } from "react";

// Rotación de aliados por tiempo (PM 07/11/2026: "darle 1 hora a cada uno"). La lista viene en orden de alta
// (convex/aliados.ts, `mostrar`). Cada hora el primer lugar de una pantalla pasa al aliado siguiente, y el lugar 2, 3...
// de la misma pantalla muestra el que sigue. Se cuentan las horas desde el inicio (no la hora del día), así el reparto
// queda parejo aunque la cantidad de aliados no divida 24: en N horas seguidas, cada uno está una hora primero.

export const HORA_MS = 60 * 60 * 1000;

/** El aliado que va en el lugar `slot` (0, 1, 2...) de una pantalla, en la hora de `ahora`. */
export function aliadoEnLugar<T>(lista: readonly T[], slot: number, ahora: number): T | null {
  const n = lista.length;
  if (n === 0) return null;
  const base = Math.floor(ahora / HORA_MS);
  return lista[(((base + slot) % n) + n) % n];
}

/** Hora actual (inicio de la hora, en ms); cambia sola cuando empieza la hora siguiente. */
export function useHoraActual(): number {
  const [hora, setHora] = useState(() => Math.floor(Date.now() / HORA_MS) * HORA_MS);
  useEffect(() => {
    const falta = hora + HORA_MS - Date.now();
    const t = setTimeout(() => setHora(Math.floor(Date.now() / HORA_MS) * HORA_MS), Math.max(1000, falta + 500));
    return () => clearTimeout(t);
  }, [hora]);
  return hora;
}
