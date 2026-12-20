/**
 * Desde qué día el cuidador puede iniciar y completar un servicio (#37).
 * Lo usan la pantalla del cuidador y el servidor (convex/bookings.ts), así la regla es una sola.
 * Todas las fechas son "AAAA-MM-DD" en hora de Buenos Aires / Montevideo (UTC-3).
 */

type BookingDays = { startDate?: string; endDate?: string; date?: string }

/** Fecha de hoy en Buenos Aires / Montevideo (UTC-3), como "AAAA-MM-DD". */
export function todayLocal(now = Date.now()): string {
  return new Date(now - 3 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

/** Día desde el que se puede iniciar: el día del servicio, o el de entrada si son varios días. */
export function startDayOf(b: BookingDays): string | null {
  return b.startDate ?? b.date ?? null
}

/** Día desde el que se puede completar: el de salida si son varios días, si no el mismo día. */
export function completeDayOf(b: BookingDays): string | null {
  return b.endDate ?? startDayOf(b)
}

/** Reservas viejas sin fecha no se traban. */
export function canStartNow(b: BookingDays, now = Date.now()): boolean {
  const day = startDayOf(b)
  return !day || todayLocal(now) >= day
}

export function canCompleteNow(b: BookingDays, now = Date.now()): boolean {
  const day = completeDayOf(b)
  return !day || todayLocal(now) >= day
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** "2026-11-05" → "5 de noviembre" */
export function dayLabel(day: string): string {
  const [, m, d] = day.split('-').map(Number)
  return `${d} de ${MESES[m - 1]}`
}

/** "2026-11-05" → "5 nov" (para botones) */
export function shortDayLabel(day: string): string {
  const [, m, d] = day.split('-').map(Number)
  return `${d} ${MESES[m - 1].slice(0, 3)}`
}
