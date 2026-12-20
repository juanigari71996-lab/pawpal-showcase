import { Link } from "react-router";
import { CalendarPlus } from "lucide-react";
import { primerNombre } from "@/lib/pendiente";

type Otro = { _id: string; name?: string; role?: string; esCuidador?: boolean; tienda?: unknown };
type Reserva = { status: string; sitterId?: string; serviceId?: string } | null;

/** Mientras hay una reserva en curso no hace falta otra: ya la muestra la franja de arriba */
const EN_CURSO = ["pending", "accepted", "in_progress"];
const TERMINADA = ["completed", "needs_confirmation", "payout_pending", "paid_out"];

/**
 * "Reservar" dentro del chat (23/11, ítem 4, DUENO-5): el dueño charló con el cuidador y antes tenía que volver a
 * buscarlo para reservar. Solo en modo dueño, cuando del otro lado hay un cuidador y no hay una reserva en curso.
 */
export function ReservarEnChat({ otro, reserva, modo }: { otro: Otro; reserva: Reserva; modo?: string }) {
  // En modo cuidador o en la charla con una tienda no va
  if (modo === "sitter" || otro.tienda) return null;
  const esCuidador = otro.esCuidador ?? otro.role === "sitter";
  // Con reserva, el cuidador es el de la reserva: si soy yo el cuidador, no va
  if (reserva?.sitterId ? reserva.sitterId !== otro._id : !esCuidador) return null;
  if (reserva && EN_CURSO.includes(reserva.status)) return null;

  const nombre = primerNombre(otro.name);
  const deNuevo = !!reserva && TERMINADA.includes(reserva.status);
  const params = new URLSearchParams();
  if (deNuevo && reserva?.serviceId) params.set("servicio", reserva.serviceId);
  const destino = `/book/${otro._id}${params.toString() ? `?${params}` : ""}`;

  return (
    <div
      className="flex items-center justify-between gap-3 border-b border-pp-border/60 bg-white px-4 py-2"
      data-qa="reservar-en-chat"
    >
      <p className="min-w-0 text-[13px] leading-snug text-pp-muted">
        {deNuevo ? `¿Otra vez con ${nombre}?` : "¿Ya lo charlaron?"}
      </p>
      <Link
        to={destino}
        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-pp-green px-4 text-[13px] font-bold text-white active:scale-[0.98]"
      >
        <CalendarPlus className="h-4 w-4" aria-hidden="true" />
        {deNuevo ? "Reservar de nuevo" : `Reservar con ${nombre}`}
      </Link>
    </div>
  );
}
