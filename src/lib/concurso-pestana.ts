// Archivo chico a propósito: lo importan las barras de la app, que van en el primer pedazo que baja.
/**
 * Pestaña "Concurso" en la barra de la app (PM 19/12: "una pestaña de concurso de mascotas en que la gente puede votar"):
 * se ve desde que abre la votación (21/12 00:00 en Buenos Aires) hasta el día de los ganadores (3/2 inclusive).
 */
export const PESTANA_CONCURSO = { desde: Date.UTC(2026, 11, 21, 3, 0, 0), hasta: Date.UTC(2027, 1, 4, 3, 0, 0) } as const;
export const concursoEnLaBarra = (t: number = Date.now()) => t >= PESTANA_CONCURSO.desde && t < PESTANA_CONCURSO.hasta;
