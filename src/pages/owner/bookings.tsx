import { useEffect, useState } from "react";
import { DashboardLayout } from "@/components/owner/dashboard-layout";
import { BookingCard } from "@/components/owner/booking-card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Calendar, Search, CheckCircle2, AlertTriangle, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "react-router";
import { useQuery, useMutation, useAction } from "convex/react";
import { api } from "@convex/api";
import { useAuthenticatedUser } from "@/lib/mock-user";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { Navigate, useNavigate } from "react-router";
import { Id } from "@convex/dataModel";
import { bookingDateLabel, bookingTimeLabel } from "@/lib/booking-dates";
import { useCurrency } from "@/lib/currency-context";
import { Store, MessageCircle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { tipoMascota } from "@/lib/mascotas";
import { AvisoNotificaciones } from "@/components/shared/aviso-notificaciones";
import { PagarReserva } from "@/components/pago/pago-reserva";
import { OLD_TO_NEW } from "@/lib/services-config";

/** Rechazada hace poco: se queda en Próximas 3 días, con "Buscar otro cuidador" (23/11, ítem 3, DUENO-4) */
const RECHAZADA_VISIBLE_MS = 3 * 24 * 60 * 60 * 1000;
const rechazadaReciente = (b: any) =>
  b.status === "declined" && Date.now() - (b.updatedAt ?? b._creationTime) < RECHAZADA_VISIBLE_MS;
function explorarPara(type?: string) {
  const code = !type ? "" : ["boarding", "daycare", "overnight"].includes(type) ? "guarderia" : (OLD_TO_NEW[type]?.type ?? type);
  return ["paseo", "guarderia", "visita", "entrenamiento"].includes(code) ? `/explorar?servicio=${code}` : "/explorar";
}

export default function OwnerBookingsPage() {
  const navigate = useNavigate();
  const { userId, isLoading: authLoading } = useAuthenticatedUser();
  const bookings = useQuery(
    api.bookings.getBookingsByOwner,
    userId ? { ownerId: userId } : "skip"
  );
  const businessBookings = useQuery(api.businessBookings.getByOwnerId);
  const cancelBooking = useMutation(api.bookings.cancelBooking);
  const cancelBusinessBooking = useMutation(api.businessBookings.cancel);
  const { formatPrice } = useCurrency();
  const confirmCompletion = useMutation(api.bookings.ownerConfirmCompletion);
  const disputeCompletion = useMutation(api.bookings.ownerDisputeCompletion);
  const createMpPreference = useAction(api.payments.createPreference);
  // Entró a Mis reservas: los avisos de "aceptó" / "no puede" ya se vieron (se apaga el punto de la pestaña)
  const marcarVistos = useMutation(api.dueno.avisosReservasVistos);
  useEffect(() => {
    if (userId) marcarVistos({}).catch(() => {});
  }, [userId, marcarVistos]);

  const [disputeBookingId, setDisputeBookingId] = useState<Id<"bookings"> | null>(null);
  const [disputeReason, setDisputeReason] = useState("");
  const [disputeLoading, setDisputeLoading] = useState(false);
  const [cancelBizId, setCancelBizId] = useState<string | null>(null);
  const [cancelBizReason, setCancelBizReason] = useState("");
  const [cancelBizLoading, setCancelBizLoading] = useState(false);
  // Ítem 9 (23/11, DUENO-11): pestaña controlada; al confirmar, la de "Confirmar" desaparece y quedaba ninguna elegida
  const [tab, setTab] = useState<string | null>(null);

  const handleCancel = async (bookingId: Id<"bookings">) => {
    // Un toque no alcanza para cancelar (hallazgo #41): el botón de la tarjeta se mantiene apretado.
    try {
      await cancelBooking({ bookingId });
      toast.success("Reserva cancelada");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error al cancelar");
    }
  };

  const handleConfirm = async (bookingId: Id<"bookings">) => {
    const b = bookings?.find((x) => x._id === bookingId) as any;
    try {
      await confirmCompletion({ bookingId });
      // Con efectivo PawPal no maneja la plata: no hay pago que liberar (hallazgo #42).
      toast.success(b?.paymentMethod === "mercadopago" ? "¡Servicio confirmado! El pago fue liberado al cuidador." : "¡Servicio confirmado! Gracias por avisar.");
      // Ítem 9 (23/11, DUENO-11): es el momento de pedir la reseña. Si falta el pago, esa pantalla deja adjuntar el comprobante.
      setTab("past");
      navigate(`/reviews/write/${bookingId}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error al confirmar");
    }
  };

  const handleDisputeSubmit = async () => {
    if (!disputeBookingId || !disputeReason.trim()) return;
    setDisputeLoading(true);
    try {
      await disputeCompletion({ bookingId: disputeBookingId, reason: disputeReason.trim() });
      toast.success("Disputa enviada. Un administrador revisará el caso.");
      setDisputeBookingId(null);
      setDisputeReason("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error al disputar");
    } finally {
      setDisputeLoading(false);
    }
  };

  const handleRetryPayment = async (bookingId: Id<"bookings">) => {
    try {
      const { initPoint } = await createMpPreference({ bookingId });
      window.location.href = initPoint;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error al reintentar el pago");
    }
  };

  const handleAction = (id: string, action: string) => {
    if (action === "cancel") handleCancel(id as Id<"bookings">);
    else if (action === "review") navigate(`/reviews/write/${id}`);
    else if (action === "retry_payment") handleRetryPayment(id as Id<"bookings">);
    else if (action === "confirm") handleConfirm(id as Id<"bookings">);
  };

  if (authLoading || bookings === undefined || businessBookings === undefined) {
    return (
      <DashboardLayout>
        <div className="space-y-6">
          <Skeleton className="h-12 w-48 rounded-xl" />
          <Skeleton className="h-12 w-full rounded-xl" />
          <div className="space-y-3">
            {Array(3).fill(0).map((_, i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}
          </div>
        </div>
      </DashboardLayout>
    );
  }

  if (!userId) return <Navigate to="/login" />;

  const awaitingConfirmation = bookings.filter((b) => b.status === "completed" || b.status === "needs_confirmation");
  const upcomingBookings = bookings.filter(
    (b) => b.status === "pending" || b.status === "accepted" || b.status === "in_progress" || rechazadaReciente(b)
  );
  const pastBookings = bookings.filter(
    (b) => b.status === "paid_out" || b.status === "payout_pending"
  );
  const cancelledBookings = bookings.filter(
    (b) => b.status === "cancelled" || (b.status === "declined" && !rechazadaReciente(b))
  );

  // Business bookings categorized
  const bizUpcoming = (businessBookings ?? []).filter(
    (b) => b.status === "pending" || b.status === "confirmed"
  );
  const bizPast = (businessBookings ?? []).filter(
    (b) => b.status === "completed"
  );
  const bizCancelled = (businessBookings ?? []).filter(
    (b) => b.status === "rejected" || b.status === "cancelled_by_owner" || b.status === "cancelled_by_business"
  );

  const handleCancelBiz = async () => {
    if (!cancelBizId || !cancelBizReason.trim()) return;
    setCancelBizLoading(true);
    try {
      await cancelBusinessBooking({ bookingId: cancelBizId as Id<"businessBookings">, cancellationReason: cancelBizReason.trim() });
      toast.success("Reserva cancelada");
      setCancelBizId(null);
      setCancelBizReason("");
    } catch (err: any) {
      toast.error(err?.message ?? "Error al cancelar");
    } finally {
      setCancelBizLoading(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl text-pp-text tracking-tight" style={{ fontFamily: "'Instrument Serif', serif" }}>Mis reservas</h1>
            <p className="text-pp-muted text-sm mt-1">Historial y próximas visitas</p>
          </div>
          <Button
            className="bg-pp-green hover:bg-pp-dark text-white rounded-xl px-5 font-bold gap-2 shadow-sm shrink-0"
            asChild
          >
            <Link to="/owner/request-service">
              <Search className="h-4 w-4" />
              Nueva reserva
            </Link>
          </Button>
        </div>

        <AvisoNotificaciones para="dueno" />

        {/* Confirmation banner */}
        {awaitingConfirmation.length > 0 && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
            <p className="text-sm font-semibold text-amber-800 flex items-center gap-2">
              <Clock className="h-4 w-4 shrink-0" />
              Tenés {awaitingConfirmation.length} servicio{awaitingConfirmation.length > 1 ? "s" : ""} esperando tu confirmación
            </p>
            <p className="text-xs text-amber-700 mt-1">
              {(() => {
                // 24 horas si el cuidador lo marcó como terminado; 7 días si se cerró porque pasó la fecha.
                const plazo = awaitingConfirmation.some((b) => b.status === "completed") ? "24 horas" : "7 días";
                return awaitingConfirmation.some((b) => (b as any).paymentMethod === "mercadopago")
                  ? `Si no respondés en ${plazo}, el pago se libera automáticamente al cuidador.`
                  : `Si no respondés en ${plazo}, el servicio se confirma solo.`;
              })()}
            </p>
          </div>
        )}

        <Tabs
          value={tab === "confirmar" && awaitingConfirmation.length === 0 ? "past" : tab ?? (awaitingConfirmation.length > 0 ? "confirmar" : "upcoming")}
          onValueChange={setTab}
          className="w-full"
        >
          <TabsList glide className="h-auto w-full sm:w-auto grid grid-cols-2 sm:inline-flex bg-pp-bg border border-pp-border/60 rounded-xl p-1 gap-1 sm:gap-0">
            {awaitingConfirmation.length > 0 && (
              <TabsTrigger
                value="confirmar"
                data-pill="amber"
                className="rounded-full text-xs sm:text-sm font-semibold data-[state=active]:bg-amber-500 data-[state=active]:text-white data-[state=active]:shadow-sm text-pp-muted py-2 h-auto"
              >
                Confirmar ({awaitingConfirmation.length})
              </TabsTrigger>
            )}
            <TabsTrigger
              value="upcoming"
              className="rounded-lg text-xs sm:text-sm font-semibold data-[state=active]:bg-white data-[state=active]:text-pp-green data-[state=active]:shadow-sm text-pp-muted py-2 h-auto"
            >
              Próximas ({upcomingBookings.length + bizUpcoming.length})
            </TabsTrigger>
            <TabsTrigger
              value="past"
              className="rounded-lg text-xs sm:text-sm font-semibold data-[state=active]:bg-white data-[state=active]:text-pp-green data-[state=active]:shadow-sm text-pp-muted py-2 h-auto"
            >
              Pasadas ({pastBookings.length + bizPast.length})
            </TabsTrigger>
            <TabsTrigger
              value="cancelled"
              className="rounded-lg text-xs sm:text-sm font-semibold data-[state=active]:bg-white data-[state=active]:text-pp-green data-[state=active]:shadow-sm text-pp-muted py-2 h-auto"
            >
              Canceladas ({cancelledBookings.length + bizCancelled.length})
            </TabsTrigger>
          </TabsList>

          {/* Awaiting owner confirmation */}
          <TabsContent value="confirmar" className="mt-6 space-y-3">
            {awaitingConfirmation.map((booking) => {
              const b = booking as any;
              const isDisputed = !!b.disputedAt;
              // Ya confirmó: el cierre corre en segundo plano y puede tardar unos segundos; no se le ofrece confirmar de nuevo
              const isConfirmed = !!b.ownerConfirmedAt;
              const hoursLeft = b.completedAt
                ? Math.max(0, Math.ceil((b.completedAt + 24 * 60 * 60 * 1000 - Date.now()) / (60 * 60 * 1000)))
                : null;

              return (
                <Card key={booking._id} className="rounded-2xl border border-amber-200 shadow-sm">
                  <CardContent className="p-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <Avatar className="h-11 w-11">
                          <AvatarImage src={booking.sitter?.avatarUrl} />
                          <AvatarFallback className="bg-pp-mint text-pp-green font-bold">
                            {booking.sitter?.name?.split(" ").map((n: string) => n[0]).join("") ?? "?"}
                          </AvatarFallback>
                        </Avatar>
                        <div>
                          <p className="font-bold text-pp-text">{booking.sitter?.name ?? "Cuidador"}</p>
                          <p className="text-sm text-pp-muted">{booking.service?.name ?? "Servicio"}</p>
                          {isDisputed ? (
                            <Badge className="mt-1 bg-rose-100 text-rose-700 border-none text-xs">
                              En disputa — revisión admin
                            </Badge>
                          ) : isConfirmed ? (
                            <Badge className="mt-1 bg-pp-mint text-pp-green border-none text-xs">
                              Confirmado. Cerrando la reserva…
                            </Badge>
                          ) : hoursLeft !== null && (
                            <p className="text-xs text-amber-600 mt-0.5 flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              Auto-confirma en {hoursLeft} hs
                            </p>
                          )}
                        </div>
                      </div>

                      {!isDisputed && !isConfirmed && (
                        <div className="flex gap-2 shrink-0">
                          <Button
                            size="sm"
                            variant="outline"
                            className="rounded-full border-rose-300 text-rose-600 hover:bg-rose-50 font-semibold"
                            onClick={() => setDisputeBookingId(booking._id as Id<"bookings">)}
                          >
                            <AlertTriangle className="h-4 w-4 mr-1.5" />
                            Disputar
                          </Button>
                          <Button
                            size="sm"
                            className="rounded-full bg-pp-green hover:bg-pp-dark text-white font-semibold"
                            onClick={() => handleConfirm(booking._id as Id<"bookings">)}
                          >
                            <CheckCircle2 className="h-4 w-4 mr-1.5" />
                            Confirmar servicio
                          </Button>
                        </div>
                      )}
                    </div>
                    <div className="mt-4">
                      <PagarReserva bookingId={booking._id as Id<"bookings">} />
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </TabsContent>

          <TabsContent value="upcoming" className="mt-6 space-y-3">
            {upcomingBookings.map((booking) => (
              <BookingCard
                key={booking._id}
                booking={{
                  id: booking._id,
                  sitter: { name: booking.sitter?.name ?? "Cuidador", image: booking.sitter?.avatarUrl },
                  service: booking.service?.name ?? "Servicio",
                  date: bookingDateLabel(booking as any),
                  time: bookingTimeLabel(booking as any),
                  status: booking.status,
                  price: booking.totalPrice,
                  currency: (booking as any).currency,
                  pet: booking.pets.map((p) => p?.name).join(", ") || "Mascota",
                  paymentMethod: (booking as any).paymentMethod,
                  paymentStatus: (booking as any).paymentStatus,
                  buscarOtro: booking.status === "declined" ? explorarPara(booking.service?.type) : undefined,
                }}
                onAction={handleAction}
                pago={booking.status === "pending" || booking.status === "declined" ? null : <PagarReserva bookingId={booking._id as Id<"bookings">} />}
              />
            ))}
            {bizUpcoming.map((bb) => (
              <BusinessBookingCard
                key={bb._id}
                booking={bb}
                formatPrice={formatPrice}
                onCancel={(id) => setCancelBizId(id)}
              />
            ))}
            {upcomingBookings.length === 0 && bizUpcoming.length === 0 && (
              <EmptyBookingState
                title="Sin reservas por ahora"
                subtitle="Buscá un cuidador o negocio y agendá la primera visita."
                showCTA
              />
            )}
          </TabsContent>

          <TabsContent value="past" className="mt-6 space-y-3">
            {pastBookings.map((booking) => (
              <BookingCard
                key={booking._id}
                booking={{
                  id: booking._id,
                  sitter: { name: booking.sitter?.name ?? "Cuidador", image: booking.sitter?.avatarUrl },
                  service: booking.service?.name ?? "Servicio",
                  date: bookingDateLabel(booking as any),
                  time: bookingTimeLabel(booking as any),
                  status: booking.status,
                  price: booking.totalPrice,
                  currency: (booking as any).currency,
                  pet: booking.pets.map((p) => p?.name).join(", ") || "Mascota",
                  hasReview: booking.hasReview,
                  sitterId: booking.sitterId,
                  serviceId: booking.serviceId,
                  petIds: booking.pets.map((p) => p?._id).filter(Boolean) as string[],
                }}
                onAction={handleAction}
                pago={<PagarReserva bookingId={booking._id as Id<"bookings">} />}
              />
            ))}
            {bizPast.map((bb) => (
              <BusinessBookingCard key={bb._id} booking={bb} formatPrice={formatPrice} />
            ))}
            {pastBookings.length === 0 && bizPast.length === 0 && (
              <EmptyBookingState title="Sin reservas pasadas" subtitle="Acá aparecerán tus reservas completadas." />
            )}
          </TabsContent>

          <TabsContent value="cancelled" className="mt-6 space-y-3">
            {cancelledBookings.map((booking) => (
              <BookingCard
                key={booking._id}
                booking={{
                  id: booking._id,
                  sitter: { name: booking.sitter?.name ?? "Cuidador", image: booking.sitter?.avatarUrl },
                  service: booking.service?.name ?? "Servicio",
                  date: bookingDateLabel(booking as any),
                  time: bookingTimeLabel(booking as any),
                  status: booking.status,
                  price: booking.totalPrice,
                  currency: (booking as any).currency,
                  pet: booking.pets.map((p) => p?.name).join(", ") || "Mascota",
                }}
                onAction={handleAction}
                pago={(booking as any).pagoEstado ? <PagarReserva bookingId={booking._id as Id<"bookings">} /> : null}
              />
            ))}
            {bizCancelled.map((bb) => (
              <BusinessBookingCard key={bb._id} booking={bb} formatPrice={formatPrice} />
            ))}
            {cancelledBookings.length === 0 && bizCancelled.length === 0 && (
              <EmptyBookingState title="Sin reservas canceladas" subtitle="No tenés reservas canceladas — eso es buena señal." />
            )}
          </TabsContent>
        </Tabs>
      </div>

      {/* Business booking cancel dialog */}
      {cancelBizId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 space-y-4">
            <h3 className="text-lg font-medium tracking-tight text-pp-text">Cancelar reserva de negocio</h3>
            <p className="text-sm text-pp-muted">Contanos por qué cancelás esta reserva.</p>
            <textarea
              value={cancelBizReason}
              onChange={(e) => setCancelBizReason(e.target.value)}
              placeholder="Motivo de cancelación..."
              className="w-full min-h-[80px] rounded-xl border border-pp-border p-3 text-sm resize-none"
            />
            <div className="flex gap-2 justify-end">
              <Button variant="outline" className="rounded-full" onClick={() => { setCancelBizId(null); setCancelBizReason(""); }}>
                Volver
              </Button>
              <Button
                className="rounded-full bg-rose-600 hover:bg-rose-700 text-white font-medium"
                onClick={handleCancelBiz}
                disabled={!cancelBizReason.trim() || cancelBizLoading}
              >
                {cancelBizLoading ? "Cancelando..." : "Confirmar cancelación"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Dispute dialog */}
      <Dialog open={!!disputeBookingId} onOpenChange={(o) => { if (!o) { setDisputeBookingId(null); setDisputeReason(""); } }}>
        <DialogContent className="sm:max-w-md rounded-2xl max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-rose-600">
              <AlertTriangle className="h-5 w-5" />
              Disputar servicio
            </DialogTitle>
            <DialogDescription>
              Explicá el motivo de la disputa. Un administrador revisará el caso y te contactará.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            placeholder="Describí el problema con detalle..."
            value={disputeReason}
            onChange={(e) => setDisputeReason(e.target.value)}
            className="min-h-[100px] rounded-xl"
          />
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" className="rounded-full" onClick={() => { setDisputeBookingId(null); setDisputeReason(""); }}>
              Cancelar
            </Button>
            <Button
              className="rounded-full bg-rose-600 hover:bg-rose-700 text-white font-semibold"
              onClick={handleDisputeSubmit}
              disabled={!disputeReason.trim() || disputeLoading}
            >
              {disputeLoading ? "Enviando..." : "Enviar disputa"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}

const BIZ_STATUS_LABELS: Record<string, { label: string; cls: string }> = {
  pending: { label: "Pendiente", cls: "bg-amber-100 text-amber-700" },
  confirmed: { label: "Confirmada", cls: "bg-pp-mint text-pp-green" },
  completed: { label: "Completada", cls: "bg-sky-100 text-sky-700" },
  rejected: { label: "Rechazada", cls: "bg-red-100 text-red-700" },
  cancelled_by_owner: { label: "Cancelada por vos", cls: "bg-red-100 text-red-700" },
  cancelled_by_business: { label: "Cancelada por el negocio", cls: "bg-red-100 text-red-700" },
};

function BusinessBookingCard({
  booking,
  formatPrice,
  onCancel,
}: {
  booking: any;
  formatPrice: (n: number) => string;
  onCancel?: (id: string) => void;
}) {
  const statusInfo = BIZ_STATUS_LABELS[booking.status] ?? { label: booking.status, cls: "bg-pp-bg text-pp-muted" };
  const canCancel = booking.status === "pending" || booking.status === "confirmed";
  const whatsappUrl = booking.businessPhone
    ? `https://wa.me/${booking.businessPhone.replace(/\D/g, "")}?text=${encodeURIComponent(`Hola! Soy ${booking.ownerName ?? "tu cliente"} de PawPal, tengo una reserva de ${booking.serviceName} el ${booking.date}.`)}`
    : null;

  return (
    <Card className="rounded-2xl border border-pp-border">
      <CardContent className="p-5">
        <div className="flex items-start gap-3">
          <div className="h-11 w-11 rounded-xl bg-blue-100 flex items-center justify-center shrink-0">
            <Store className="h-5 w-5 text-blue-600" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="font-medium text-pp-text">{booking.businessName}</p>
              <Badge className={`text-[10px] border-none rounded-full px-2 py-0.5 ${statusInfo.cls}`}>
                {statusInfo.label}
              </Badge>
            </div>
            <p className="text-sm text-pp-muted mt-0.5">{booking.serviceName} — {formatPrice(booking.servicePrice)}</p>
            <p className="text-xs text-pp-muted mt-1">{bookingDateLabel(booking)}{booking.time ? ` a las ${booking.time}` : ""}</p>
            {booking.petName && (
              <p className="text-xs text-pp-muted mt-0.5">Mascota: {booking.petName}{booking.petType ? ` (${tipoMascota(booking.petType)})` : ""}</p>
            )}
            {(booking.rejectionReason || booking.cancellationReason) && (
              <p className="text-xs text-red-600 mt-1">Motivo: {booking.rejectionReason || booking.cancellationReason}</p>
            )}
          </div>
        </div>
        {(canCancel || (booking.status === "confirmed" && whatsappUrl)) && (
          <div className="flex gap-2 mt-3 justify-end">
            {booking.status === "confirmed" && whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-pp-green hover:underline"
              >
                <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
              </a>
            )}
            {canCancel && onCancel && (
              <Button
                size="sm"
                variant="outline"
                className="rounded-full border-rose-300 text-rose-600 hover:bg-rose-50 font-medium text-xs"
                onClick={() => onCancel(booking._id)}
              >
                Cancelar
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function EmptyBookingState({ title, subtitle, showCTA }: { title: string; subtitle?: string; showCTA?: boolean }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-pp-border bg-white py-14 px-8 text-center">
      <div className="bg-pp-mint rounded-2xl p-4 mb-4"><Calendar className="h-7 w-7 text-pp-green" /></div>
      <h3 className="font-bold text-pp-text">{title}</h3>
      {subtitle && <p className="text-sm text-pp-muted mt-1 max-w-xs">{subtitle}</p>}
      {showCTA && (
        <Button className="mt-4 bg-pp-green hover:bg-pp-dark text-white rounded-xl px-6 font-bold shadow-sm" asChild>
          <Link to="/search">Buscar cuidadores</Link>
        </Button>
      )}
    </div>
  );
}
