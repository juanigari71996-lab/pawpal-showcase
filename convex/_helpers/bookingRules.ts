/**
 * Reglas de reserva compartidas con la app: el modo de reserva, las noches, la duración
 * y la moneda salen de los mismos archivos que usa la pantalla (src/lib), así no se separan.
 */
import { bookingModeForService, nightsToCharge, serviceMinutes, serviceLocationForService, acceptsDogSize } from "../../src/lib/services-config";
import { currencyForCity } from "../../src/lib/cities";
import { todayLocal, startDayOf, completeDayOf, canStartNow, canCompleteNow, dayLabel } from "../../src/lib/service-days";

export { bookingModeForService, nightsToCharge, currencyForCity, serviceLocationForService, acceptsDogSize };
export { todayLocal, startDayOf, completeDayOf, canStartNow, canCompleteNow, dayLabel };

/** "09:30" → 570. Devuelve null si no es una hora válida. */
export function toMinutes(time?: string | null): number | null {
  if (!time) return null;
  const m = time.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

/** 570 → "09:30" */
export function fromMinutes(total: number): string {
  const t = Math.min(total, 23 * 60 + 59);
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

/** Minutos que ocupa un servicio con horario; si la duración no dice, se asume 1 hora. */
export function minutesOf(service?: { duration?: string } | null): number {
  return serviceMinutes(service?.duration) ?? 60;
}

/** "2026-11-10" → "2026-11-11" */
export function nextDay(date: string): string {
  return new Date(new Date(date + "T12:00:00Z").getTime() + 86400000).toISOString().slice(0, 10);
}

