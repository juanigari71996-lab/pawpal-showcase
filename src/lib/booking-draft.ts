/**
 * Borrador de reserva guardado en el dispositivo.
 *
 * Permite armar la reserva (servicio, fecha, horario) sin cuenta: al tocar "Continuar"
 * se guarda acá, la persona entra o crea su cuenta, y al volver a /book/<cuidador>
 * la reserva sigue donde la dejó. La reserva se crea con las mismas mutaciones de siempre,
 * recién cuando hay sesión. Nada de esto llega al servidor.
 */
import { format } from "date-fns";

const KEY = "pp_reserva_borrador";
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

export type BookingDraft = {
  sitterId: string;
  serviceId?: string;
  startDate?: string; // yyyy-MM-dd
  endDate?: string; // yyyy-MM-dd
  startTime?: string | null;
  /** true cuando la persona tocó "Continuar" sin cuenta y la mandamos a entrar */
  awaitingLogin?: boolean;
  savedAt: number;
};

export function saveBookingDraft(d: Omit<BookingDraft, "savedAt">) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...d, savedAt: Date.now() }));
  } catch {
    // Modo privado o almacenamiento bloqueado: la reserva se vuelve a armar a mano
  }
}

export function loadBookingDraft(): BookingDraft | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as BookingDraft;
    if (!d?.sitterId || !d.savedAt || Date.now() - d.savedAt > MAX_AGE_MS) {
      localStorage.removeItem(KEY);
      return null;
    }
    return d;
  } catch {
    return null;
  }
}

export function clearBookingDraft() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // nada
  }
}

/** Ruta a la que hay que volver después de entrar o crear la cuenta, si quedó una reserva a medias. */
export function pendingBookingPath(): string | null {
  const d = loadBookingDraft();
  return d?.awaitingLogin ? `/book/${d.sitterId}` : null;
}

export const toDay = (d?: Date) => (d ? format(d, "yyyy-MM-dd") : undefined);
export const fromDay = (s?: string) => (s ? new Date(`${s}T00:00:00`) : undefined);
