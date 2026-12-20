/**
 * Reglas del pago directo que usan pagoDirecto.ts y bookings.ts (revisión extra del 10/11).
 *
 * M2: el bloque "Pagale a X" (dueño) y "Ya me pagó" (cuidador) solo aparece en reservas creadas desde que salió
 * el pago directo. Las de antes se pagaron por fuera (casi todas en efectivo) y no tienen que aparecer como
 * pendientes de pago. Una reserva vieja que ya tiene un pago informado se sigue mostrando.
 * Tampoco aparece en reservas con Mercado Pago integrado: esas tienen su propio cobro.
 */
export const PAGO_DIRECTO_DESDE = Date.UTC(2026, 10, 16, 3, 0, 0); // lunes 16/11/2026 00:00 en Buenos Aires

/** Se puede adelantar con la variable PAGO_DIRECTO_DESDE (milisegundos) en un Convex de prueba. */
export function pagoDirectoDesde(): number {
  const raw = process.env.PAGO_DIRECTO_DESDE;
  const n = raw ? Number(raw) : NaN;
  return Number.isFinite(n) ? n : PAGO_DIRECTO_DESDE;
}

export function usaPagoDirecto(b: { _creationTime: number; paymentMethod?: string | null; pagoEstado?: string | null }): boolean {
  if (b.paymentMethod === "mercadopago") return false;
  if (b.pagoEstado) return true;
  return b._creationTime >= pagoDirectoDesde();
}

/** H2: aviso que se suma cuando se cancela una reserva que ya tenía un pago informado. */
export const AVISO_DEVOLUCION = "Esta reserva tenía un pago informado: coordinen la devolución por el chat.";

/** L4: tipos de archivo que se aceptan como comprobante. */
export const TIPOS_COMPROBANTE = ["image/jpeg", "image/jpg", "image/png", "image/webp", "image/heic", "image/heif", "application/pdf"];

/**
 * Fila D (PM "ok a todo" 13/11; versión 23/11): el dueño reseña solo un servicio pagado, como en Woof!.
 * Cuenta el comprobante subido o que el cuidador marcó "Recibido" (así el efectivo también cuenta).
 * Solo para reservas con pago directo: las de antes del 16/11 (se pagaron por fuera) y las de Mercado Pago integrado
 * siguen como estaban. La reseña del cuidador sobre el dueño no pide pago.
 */
export function faltaPagoParaResena(b: {
  _creationTime: number;
  paymentMethod?: string | null;
  pagoEstado?: string | null;
  comprobanteId?: unknown;
}): boolean {
  if (!usaPagoDirecto(b)) return false;
  return !b.comprobanteId && b.pagoEstado !== "recibido";
}

export const AVISO_RESENA_SIN_PAGO =
  "Vas a poder calificar cuando adjuntes el comprobante de pago en Mis reservas, o cuando el cuidador marque que recibió el pago.";
