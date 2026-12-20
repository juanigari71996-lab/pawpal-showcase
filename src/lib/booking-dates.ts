import { format, differenceInCalendarDays } from 'date-fns'
import { es } from 'date-fns/locale'

const parse = (d: string) => new Date(d + 'T12:00:00')

/** Cuándo es una reserva, en texto corto: "jue 20 nov" o "20 nov → 23 nov · 3 noches". */
export function bookingDateLabel(b: { startDate?: string; endDate?: string; date?: string }): string {
  const start = b.startDate ?? b.date
  if (!start) return '—'
  const end = b.endDate
  if (end && end !== start) {
    const nights = Math.max(1, differenceInCalendarDays(parse(end), parse(start)))
    return `${format(parse(start), 'd MMM', { locale: es })} → ${format(parse(end), 'd MMM', { locale: es })} · ${nights} noche${nights !== 1 ? 's' : ''}`
  }
  return format(parse(start), "EEE d 'de' MMM", { locale: es })
}

/** Horario de una reserva: "10:00 a 11:00", "10:00" o "" si es por día o por noche. */
export function bookingTimeLabel(b: { startTime?: string; endTime?: string }): string {
  if (!b.startTime) return ''
  return b.endTime ? `${b.startTime} a ${b.endTime}` : b.startTime
}

/** Hasta cuándo puede responder el cuidador: vence cuando llega la fecha de inicio. */
export function respondByLabel(b: { startDate?: string; date?: string }): string {
  const start = b.startDate ?? b.date
  if (!start) return ''
  return `Respondé antes del ${format(parse(start), "d 'de' MMM", { locale: es })}`
}
