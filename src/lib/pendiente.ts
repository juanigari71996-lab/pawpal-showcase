/**
 * Lo que la persona quiso hacer sin cuenta en el perfil de un cuidador (escribirle o guardarlo en favoritos), guardado en
 * el dispositivo como el borrador de reserva (booking-draft.ts). Se crea la cuenta (o se entra) y /continuar lo termina:
 * abre el chat con ese cuidador con el mensaje ya escrito, o lo guarda en favoritos. Nada de esto llega al servidor
 * hasta que hay sesión. Versión del 23/11, ítem 1 (DUENO-1, WOOF-4).
 */
const KEY = "pp_pendiente";
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

export type Pendiente = {
  /** "votar" y "anotar": La mascota del verano (21/12 al 31/1), votar sin cuenta o anotarse sin cuenta */
  tipo: "escribir" | "favorito" | "votar" | "anotar";
  /** Cuidador (escribir y favorito) */
  sitterId?: string;
  /** Inscripción del concurso (votar) */
  mascotaId?: string;
  /** Nombre del cuidador o de la mascota, para los textos ("y le escribís a Lucía") */
  nombre?: string;
  /** Mensaje que escribió antes de crear la cuenta */
  texto?: string;
  /** Adónde volver después de guardar el favorito */
  volver?: string;
  savedAt: number;
};

export function guardarPendiente(p: Omit<Pendiente, "savedAt">) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...p, savedAt: Date.now() }));
  } catch {
    // Modo privado o almacenamiento bloqueado: después de crear la cuenta se vuelve a buscar al cuidador
  }
}

export function leerPendiente(): Pendiente | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Pendiente;
    const valido =
      p?.tipo === "votar" ? !!p.mascotaId : p?.tipo === "anotar" ? true : !!p?.sitterId;
    if (!valido || !p.savedAt || Date.now() - p.savedAt > MAX_AGE_MS) {
      localStorage.removeItem(KEY);
      return null;
    }
    return p;
  } catch {
    return null;
  }
}

export function borrarPendiente() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // nada
  }
}

/** Ruta a la que hay que ir después de entrar o crear la cuenta, si quedó algo pendiente. */
export function pendientePath(): string | null {
  return leerPendiente() ? "/continuar" : null;
}

/** Primer nombre, para los textos */
export const primerNombre = (nombre?: string) => (nombre ?? "").trim().split(/\s+/)[0] || "";
