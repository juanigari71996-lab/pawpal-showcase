import type { ReactNode } from "react";
import { Calendar, CalendarPlus, Clock, MessageCircle, Search, Star } from "lucide-react";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { HoldToConfirm } from "@/components/ui/hold-to-confirm";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Link } from "react-router";
import { useFormatPriceIn } from "@/lib/currency-context";
import { primerNombre } from "@/lib/pendiente";

interface Booking {
  id: string;
  sitter: {
    name: string;
    /** Calificación real del cuidador; sin reseñas no se muestran estrellas */
    rating?: number;
    image?: string;
  };
  service: string;
  date: string;
  time: string;
  status: "upcoming" | "completed" | "cancelled" | "pending" | "accepted" | "in_progress" | "declined" | "payout_pending" | "paid_out" | "needs_confirmation";
  price: number;
  /** Currency the booking was priced in (ARS or UYU) */
  currency?: string;
  pet: string;
  hasReview?: boolean;
  paymentMethod?: string;
  paymentStatus?: string;
  completedAt?: number;
  /** Para "Reservar de nuevo con <nombre>" (23/11, ítem 10, WOOF-2) */
  sitterId?: string;
  serviceId?: string;
  petIds?: string[];
  /** Rechazada: adónde buscar otro cuidador (23/11, ítem 3, DUENO-4) */
  buscarOtro?: string;
}

interface BookingCardProps {
  booking: Booking;
  onAction?: (id: string, action: string) => void;
  /** Abajo de los datos: el pago directo (Pagar / comprobante) */
  pago?: ReactNode;
}

/** Mismo cuidador, mismo servicio y mismas mascotas; la fecha la elige de nuevo */
function reservarDeNuevo(b: Booking) {
  const q = new URLSearchParams();
  if (b.serviceId) q.set("servicio", b.serviceId);
  if (b.petIds?.length) q.set("mascotas", b.petIds.join(","));
  const qs = q.toString();
  return `/book/${b.sitterId}${qs ? `?${qs}` : ""}`;
}

/** Servicios que se hicieron: se pueden calificar (hallazgo #38: antes solo "completed", que no se muestra acá). */
const DONE_STATUSES: string[] = ["completed", "payout_pending", "paid_out"];

export function BookingCard({ booking, onAction, pago }: BookingCardProps) {
  const formatPrice = useFormatPriceIn(booking.currency);
  const getStatusBadge = (status: string) => {
    switch (status) {
      case "upcoming":
      case "accepted":
        return <Badge className="bg-pp-mint text-pp-green border-0 font-semibold">Aceptada</Badge>;
      case "completed":
      case "payout_pending":
      case "paid_out":
        return <Badge className="bg-pp-bg text-pp-muted border-0 font-semibold">Completada</Badge>;
      case "needs_confirmation":
        return <Badge className="bg-amber-50 text-amber-600 border-0 font-semibold">Por confirmar</Badge>;
      case "cancelled":
        return <Badge className="bg-rose-50 text-rose-600 border-0 font-semibold">Cancelada</Badge>;
      case "declined":
        return <Badge className="bg-rose-50 text-rose-600 border-0 font-semibold">Rechazada</Badge>;
      case "pending":
        return <Badge className="bg-amber-50 text-amber-600 border-0 font-semibold">Pendiente</Badge>;
      case "in_progress":
        return <Badge className="bg-blue-50 text-blue-600 border-0 font-semibold">En progreso</Badge>;
      default:
        return <Badge>Reserva</Badge>;
    }
  };

  return (
    <Card className="overflow-hidden rounded-2xl border border-pp-border shadow-sm hover:shadow-md transition-shadow">
      <CardContent className="p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <Avatar className="h-11 w-11 border-2 border-pp-border shrink-0">
              <AvatarImage src={booking.sitter.image} />
              <AvatarFallback className="bg-pp-mint text-pp-green font-bold">
                {booking.sitter.name.charAt(0)}
              </AvatarFallback>
            </Avatar>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="font-bold text-pp-text">{booking.sitter.name}</h4>
                {!!booking.sitter.rating && booking.sitter.rating > 0 && (
                  <div className="flex items-center gap-0.5 text-xs text-amber-500">
                    <Star className="h-4 w-4 fill-current" />
                    <span>{booking.sitter.rating}</span>
                  </div>
                )}
              </div>
              <p className="text-sm text-pp-muted">{booking.service} · {booking.pet}</p>
            </div>
          </div>
          <div className="flex items-center justify-between sm:flex-col sm:items-end gap-2">
            {getStatusBadge(booking.status)}
            <p className="font-bold text-pp-green text-base">{formatPrice(booking.price)}</p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-4 rounded-xl bg-pp-bg border border-pp-border px-4 py-3 text-sm text-pp-muted">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-pp-green shrink-0" />
            <span>{booking.date}</span>
          </div>
          {booking.time && (
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-pp-green shrink-0" />
              <span>{booking.time}</span>
            </div>
          )}
        </div>
        {pago && <div className="mt-4">{pago}</div>}
        {booking.status === "declined" && booking.buscarOtro && (
          <div className="mt-4 flex flex-col gap-3 rounded-xl border border-rose-100 bg-rose-50/60 p-3.5" data-qa="rechazada">
            <p className="text-sm leading-relaxed text-pp-text">
              {primerNombre(booking.sitter.name) || "El cuidador"} no puede esa fecha. Hay otros cuidadores cerca tuyo.
            </p>
            <Button className="h-11 w-full rounded-full bg-pp-green font-bold text-white hover:bg-pp-dark" asChild>
              <Link to={booking.buscarOtro}>
                <Search className="h-4 w-4" />
                Buscar otro cuidador
              </Link>
            </Button>
          </div>
        )}
        {DONE_STATUSES.includes(booking.status) && booking.sitterId && (
          <Button
            variant="outline"
            className="mt-4 h-11 w-full rounded-full border-pp-green font-bold text-pp-green hover:bg-pp-mint"
            asChild
          >
            <Link to={reservarDeNuevo(booking)} data-qa="reservar-de-nuevo">
              <CalendarPlus className="h-4 w-4" />
              Reservar de nuevo con {primerNombre(booking.sitter.name) || "este cuidador"}
            </Link>
          </Button>
        )}
      </CardContent>

      <CardFooter className="flex items-center justify-between border-t border-pp-border bg-pp-bg/60 px-5 py-3">
        <Button
          variant="ghost"
          size="sm"
          className="gap-2 text-pp-muted hover:text-pp-green hover:bg-pp-mint rounded-full text-xs font-semibold"
          asChild
        >
          <Link to="/messages">
            <MessageCircle className="h-4 w-4" />
            Mensaje
          </Link>
        </Button>
        <div className="flex gap-2">
          {DONE_STATUSES.includes(booking.status) && !booking.hasReview && (
            <Button
              size="sm"
              className="bg-pp-green hover:bg-pp-dark text-white rounded-full text-xs font-semibold h-8 px-4"
              onClick={() => onAction?.(booking.id, "review")}
            >
              Calificar
            </Button>
          )}
          {DONE_STATUSES.includes(booking.status) && booking.hasReview && (
            <Badge className="bg-pp-mint text-pp-green border-0 font-semibold text-xs">
              Ya calificado
            </Badge>
          )}
          {booking.paymentMethod === "mercadopago" && booking.paymentStatus === "failed" && (
            <Button
              size="sm"
              className="bg-[#009EE3] hover:bg-[#007bbf] text-white rounded-full text-xs font-semibold h-8 px-4"
              onClick={() => onAction?.(booking.id, "retry_payment")}
            >
              Reintentar pago
            </Button>
          )}
          {booking.status === "completed" && booking.completedAt && (Date.now() - booking.completedAt > 48 * 60 * 60 * 1000) && (
            <Button
              size="sm"
              className="bg-pp-green hover:bg-pp-dark text-white rounded-full text-xs font-semibold h-8 px-4"
              onClick={() => onAction?.(booking.id, "confirm")}
            >
              Confirmar servicio
            </Button>
          )}
          {(booking.status === "upcoming" || booking.status === "pending" || booking.status === "accepted") && (
            <HoldToConfirm
              size="sm"
              variant="outline"
              className="rounded-full text-rose-500 border-rose-200 hover:bg-rose-50 hover:border-rose-300 text-xs font-semibold h-8 px-4"
              onConfirm={() => onAction?.(booking.id, "cancel")}
            >
              Cancelar
            </HoldToConfirm>
          )}
        </div>
      </CardFooter>
    </Card>
  );
}
