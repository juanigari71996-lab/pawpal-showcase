import { useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@convex/api";
import { useCurrentUser } from "@/hooks/use-current-user";
import { useCurrency } from "@/lib/currency-context";
import { BusinessDashboardLayout } from "@/components/business/dashboard-layout";
import { SinNegocio } from "@/components/business/sin-negocio";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { toast } from "sonner";
import {
  Inbox,
  Calendar,
  Clock,
  User,
  PawPrint,
  StickyNote,
  Check,
  X,
  CheckCircle2,
  XCircle,
  MessageSquare,
  Loader2,
} from "lucide-react";
import type { Id } from "@convex/dataModel";
import { tipoMascota } from "@/lib/mascotas";

type BookingStatus =
  | "pending"
  | "confirmed"
  | "rejected"
  | "cancelled_by_owner"
  | "cancelled_by_business"
  | "completed";

const STATUS_CONFIG: Record<
  BookingStatus,
  { label: string; bg: string; text: string }
> = {
  pending: { label: "Pendiente", bg: "bg-amber-100", text: "text-amber-800" },
  confirmed: {
    label: "Confirmada",
    bg: "bg-emerald-100",
    text: "text-emerald-800",
  },
  completed: {
    label: "Completada",
    bg: "bg-sky-100",
    text: "text-sky-800",
  },
  rejected: {
    label: "Rechazada",
    bg: "bg-red-100",
    text: "text-red-800",
  },
  cancelled_by_owner: {
    label: "Cancelada (dueño)",
    bg: "bg-red-100",
    text: "text-red-800",
  },
  cancelled_by_business: {
    label: "Cancelada (negocio)",
    bg: "bg-red-100",
    text: "text-red-800",
  },
};

export default function BusinessBookings() {
  const { user } = useCurrentUser();
  const { formatPrice } = useCurrency();

  const business = useQuery(
    api.businesses.getBusinessByUserId,
    user ? { userId: user._id } : "skip"
  );

  const bookings = useQuery(
    api.businessBookings.getByBusinessId,
    business ? { businessId: business._id } : "skip"
  );

  const confirmBooking = useMutation(api.businessBookings.confirm);
  const rejectBooking = useMutation(api.businessBookings.reject);
  const completeBooking = useMutation(api.businessBookings.complete);
  const cancelBooking = useMutation(api.businessBookings.cancel);

  // Local state for inline reason inputs
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [reasonText, setReasonText] = useState("");
  const [loadingAction, setLoadingAction] = useState<string | null>(null);

  // Ítem 25 (23/11, PANTALLAS-3): sin negocio la consulta de reservas no corre; no hay que esperarla
  const isLoading = user === undefined || business === undefined || (!!business && bookings === undefined);

  // Filter bookings by tab
  const pending = bookings?.filter((b) => b.status === "pending") ?? [];
  const confirmed = bookings?.filter((b) => b.status === "confirmed") ?? [];
  const completed = bookings?.filter((b) => b.status === "completed") ?? [];
  const closedStatuses: BookingStatus[] = [
    "rejected",
    "cancelled_by_owner",
    "cancelled_by_business",
  ];
  const closed =
    bookings?.filter((b) => closedStatuses.includes(b.status as BookingStatus)) ?? [];

  async function handleConfirm(bookingId: Id<"businessBookings">) {
    setLoadingAction(bookingId);
    try {
      await confirmBooking({ bookingId });
      toast.success("Reserva confirmada");
    } catch (e: any) {
      toast.error(e.message ?? "Error al confirmar");
    } finally {
      setLoadingAction(null);
    }
  }

  async function handleReject(bookingId: Id<"businessBookings">) {
    if (!reasonText.trim()) {
      toast.error("Ingresá un motivo de rechazo");
      return;
    }
    setLoadingAction(bookingId);
    try {
      await rejectBooking({ bookingId, rejectionReason: reasonText.trim() });
      toast.success("Reserva rechazada");
      setRejectingId(null);
      setReasonText("");
    } catch (e: any) {
      toast.error(e.message ?? "Error al rechazar");
    } finally {
      setLoadingAction(null);
    }
  }

  async function handleComplete(bookingId: Id<"businessBookings">) {
    setLoadingAction(bookingId);
    try {
      await completeBooking({ bookingId });
      toast.success("Reserva completada");
    } catch (e: any) {
      toast.error(e.message ?? "Error al completar");
    } finally {
      setLoadingAction(null);
    }
  }

  async function handleCancel(bookingId: Id<"businessBookings">) {
    if (!reasonText.trim()) {
      toast.error("Ingresá un motivo de cancelación");
      return;
    }
    setLoadingAction(bookingId);
    try {
      await cancelBooking({
        bookingId,
        cancellationReason: reasonText.trim(),
      });
      toast.success("Reserva cancelada");
      setCancellingId(null);
      setReasonText("");
    } catch (e: any) {
      toast.error(e.message ?? "Error al cancelar");
    } finally {
      setLoadingAction(null);
    }
  }

  function formatDate(dateStr: string) {
    try {
      const [y, m, d] = dateStr.split("-").map(Number);
      const date = new Date(y, m - 1, d);
      return date.toLocaleDateString("es-AR", {
        weekday: "short",
        day: "numeric",
        month: "short",
      });
    } catch {
      return dateStr;
    }
  }

  function renderBookingCard(booking: NonNullable<typeof bookings>[number]) {
    const status = booking.status as BookingStatus;
    const config = STATUS_CONFIG[status];
    const isRejectOpen = rejectingId === booking._id;
    const isCancelOpen = cancellingId === booking._id;
    const isThisLoading = loadingAction === booking._id;

    return (
      <div
        key={booking._id}
        className="bg-white rounded-3xl border border-pp-border p-5 space-y-4"
      >
        {/* Header: owner info + status badge */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {booking.ownerAvatar ? (
              <img
                src={booking.ownerAvatar}
                alt={booking.ownerName}
                className="h-10 w-10 rounded-full object-cover shrink-0 border border-pp-border"
              />
            ) : (
              <div className="h-10 w-10 rounded-full bg-pp-mint/40 flex items-center justify-center shrink-0">
                <User className="h-5 w-5 text-pp-green" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-sm font-bold text-pp-text truncate">
                {booking.ownerName}
              </p>
              {booking.ownerEmail && (
                <p className="text-xs text-pp-muted truncate">
                  {booking.ownerEmail}
                </p>
              )}
            </div>
          </div>
          <span
            className={`shrink-0 inline-flex items-center text-xs font-bold px-2.5 py-1 rounded-full ${config.bg} ${config.text}`}
          >
            {config.label}
          </span>
        </div>

        {/* Service + price */}
        <div className="flex items-center justify-between gap-2">
          <p className="text-base font-black text-pp-text">{booking.serviceName}</p>
          <p className="text-base font-bold text-pp-green shrink-0">
            {formatPrice(booking.servicePrice)}
          </p>
        </div>

        {/* Date, time, pet info */}
        <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-pp-muted">
          <span className="inline-flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5" />
            {formatDate(booking.date)}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5" />
            {booking.time} hs
          </span>
          {booking.petName && (
            <span className="inline-flex items-center gap-1.5">
              <PawPrint className="h-3.5 w-3.5" />
              {booking.petName}
              {booking.petType ? ` (${tipoMascota(booking.petType)})` : ""}
            </span>
          )}
        </div>

        {/* Owner note */}
        {booking.ownerNote && (
          <div className="bg-pp-bg rounded-2xl px-4 py-3 text-sm text-pp-text">
            <span className="inline-flex items-center gap-1.5 text-pp-muted text-xs font-bold mb-1">
              <StickyNote className="h-3 w-3" />
              Nota del dueño
            </span>
            <p>{booking.ownerNote}</p>
          </div>
        )}

        {/* Rejection / cancellation reason */}
        {(status === "rejected" && booking.rejectionReason) && (
          <div className="bg-red-50 rounded-2xl px-4 py-3 text-sm text-red-800">
            <span className="inline-flex items-center gap-1.5 text-red-600 text-xs font-bold mb-1">
              <XCircle className="h-3 w-3" />
              Motivo de rechazo
            </span>
            <p>{booking.rejectionReason}</p>
          </div>
        )}
        {((status === "cancelled_by_owner" || status === "cancelled_by_business") &&
          booking.cancellationReason) && (
          <div className="bg-red-50 rounded-2xl px-4 py-3 text-sm text-red-800">
            <span className="inline-flex items-center gap-1.5 text-red-600 text-xs font-bold mb-1">
              <XCircle className="h-3 w-3" />
              Motivo de cancelación
            </span>
            <p>{booking.cancellationReason}</p>
          </div>
        )}

        {/* Action buttons for pending */}
        {status === "pending" && (
          <div className="space-y-3">
            {/* Inline reject reason */}
            {isRejectOpen && (
              <div className="space-y-2">
                <textarea
                  className="w-full rounded-2xl border border-pp-border bg-pp-bg px-4 py-3 text-sm text-pp-text placeholder:text-pp-muted focus:outline-none focus:border-pp-green resize-none"
                  rows={2}
                  placeholder="Motivo del rechazo..."
                  value={reasonText}
                  onChange={(e) => setReasonText(e.target.value)}
                />
                <div className="flex gap-2">
                  <button
                    disabled={isThisLoading}
                    onClick={() => handleReject(booking._id)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full bg-red-600 text-white text-sm font-bold px-4 py-2 hover:bg-red-700 transition-colors disabled:opacity-50"
                  >
                    {isThisLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <X className="h-4 w-4" />
                    )}
                    Confirmar rechazo
                  </button>
                  <button
                    onClick={() => {
                      setRejectingId(null);
                      setReasonText("");
                    }}
                    className="rounded-full border border-pp-border text-pp-muted text-sm font-bold px-4 py-2 hover:bg-pp-bg transition-colors"
                  >
                    Volver
                  </button>
                </div>
              </div>
            )}

            {!isRejectOpen && (
              <div className="flex gap-2">
                <button
                  disabled={isThisLoading}
                  onClick={() => handleConfirm(booking._id)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full bg-pp-green text-white text-sm font-bold px-4 py-2.5 hover:bg-pp-greenHover transition-colors disabled:opacity-50"
                >
                  {isThisLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Check className="h-4 w-4" />
                  )}
                  Confirmar
                </button>
                <button
                  onClick={() => {
                    setRejectingId(booking._id);
                    setCancellingId(null);
                    setReasonText("");
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full border border-red-200 text-red-600 text-sm font-bold px-4 py-2.5 hover:bg-red-50 transition-colors"
                >
                  <X className="h-4 w-4" />
                  Rechazar
                </button>
              </div>
            )}
          </div>
        )}

        {/* Action buttons for confirmed */}
        {status === "confirmed" && (
          <div className="space-y-3">
            {/* Inline cancel reason */}
            {isCancelOpen && (
              <div className="space-y-2">
                <textarea
                  className="w-full rounded-2xl border border-pp-border bg-pp-bg px-4 py-3 text-sm text-pp-text placeholder:text-pp-muted focus:outline-none focus:border-pp-green resize-none"
                  rows={2}
                  placeholder="Motivo de la cancelación..."
                  value={reasonText}
                  onChange={(e) => setReasonText(e.target.value)}
                />
                <div className="flex gap-2">
                  <button
                    disabled={isThisLoading}
                    onClick={() => handleCancel(booking._id)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full bg-red-600 text-white text-sm font-bold px-4 py-2 hover:bg-red-700 transition-colors disabled:opacity-50"
                  >
                    {isThisLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <XCircle className="h-4 w-4" />
                    )}
                    Confirmar cancelación
                  </button>
                  <button
                    onClick={() => {
                      setCancellingId(null);
                      setReasonText("");
                    }}
                    className="rounded-full border border-pp-border text-pp-muted text-sm font-bold px-4 py-2 hover:bg-pp-bg transition-colors"
                  >
                    Volver
                  </button>
                </div>
              </div>
            )}

            {!isCancelOpen && (
              <div className="flex gap-2">
                <button
                  disabled={isThisLoading}
                  onClick={() => handleComplete(booking._id)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full bg-pp-green text-white text-sm font-bold px-4 py-2.5 hover:bg-pp-greenHover transition-colors disabled:opacity-50"
                >
                  {isThisLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  Completar
                </button>
                <button
                  onClick={() => {
                    setCancellingId(booking._id);
                    setRejectingId(null);
                    setReasonText("");
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full border border-red-200 text-red-600 text-sm font-bold px-4 py-2.5 hover:bg-red-50 transition-colors"
                >
                  <XCircle className="h-4 w-4" />
                  Cancelar
                </button>
                <a
                  href="/messages"
                  className="inline-flex items-center justify-center rounded-full border border-pp-border text-pp-green px-3 py-2.5 hover:bg-pp-mint/20 transition-colors"
                  title="Enviar mensaje"
                >
                  <MessageSquare className="h-4 w-4" />
                </a>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  function renderEmptyState() {
    return (
      <div className="bg-white rounded-3xl border border-pp-border p-12 flex flex-col items-center justify-center text-center gap-4">
        <div className="bg-pp-mint/30 rounded-full p-5">
          <Inbox className="h-10 w-10 text-pp-green" />
        </div>
        <div>
          <p className="font-black text-pp-text text-lg">Sin reservas todavía</p>
          <p className="text-pp-muted text-sm mt-1">
            Las reservas aparecerán acá cuando los clientes te contacten.
          </p>
        </div>
      </div>
    );
  }

  function renderList(list: typeof bookings) {
    if (!list || list.length === 0) return renderEmptyState();
    return <div className="space-y-4">{list.map(renderBookingCard)}</div>;
  }

  return (
    <BusinessDashboardLayout>
      <div className="p-4 md:p-8 max-w-4xl mx-auto space-y-6">
        <h1 className="text-2xl font-black text-pp-text">Reservas</h1>

        {isLoading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-pp-green" />
          </div>
        ) : !business ? (
          <SinNegocio />
        ) : (
          <Tabs defaultValue="pending">
            <TabsList glide className="w-full overflow-x-auto bg-pp-bg rounded-full border border-pp-border p-1 h-auto">
              <TabsTrigger
                data-pill="green"
                value="pending"
                className="flex-1 rounded-full text-xs sm:text-sm font-bold data-[state=active]:bg-pp-green data-[state=active]:text-white data-[state=active]:shadow-none px-3 py-2"
              >
                Pendientes
                {pending.length > 0 && (
                  <span className="ml-1.5 inline-flex items-center justify-center h-5 min-w-5 rounded-full bg-amber-500 text-white text-[10px] font-bold px-1">
                    {pending.length}
                  </span>
                )}
              </TabsTrigger>
              <TabsTrigger
                data-pill="green"
                value="confirmed"
                className="flex-1 rounded-full text-xs sm:text-sm font-bold data-[state=active]:bg-pp-green data-[state=active]:text-white data-[state=active]:shadow-none px-3 py-2"
              >
                Confirmadas
                {confirmed.length > 0 && (
                  <span className="ml-1.5 inline-flex items-center justify-center h-5 min-w-5 rounded-full bg-emerald-500 text-white text-[10px] font-bold px-1">
                    {confirmed.length}
                  </span>
                )}
              </TabsTrigger>
              <TabsTrigger
                data-pill="green"
                value="completed"
                className="flex-1 rounded-full text-xs sm:text-sm font-bold data-[state=active]:bg-pp-green data-[state=active]:text-white data-[state=active]:shadow-none px-3 py-2"
              >
                Completadas
              </TabsTrigger>
              <TabsTrigger
                data-pill="green"
                value="closed"
                className="flex-1 rounded-full text-xs sm:text-sm font-bold data-[state=active]:bg-pp-green data-[state=active]:text-white data-[state=active]:shadow-none px-3 py-2"
              >
                Canceladas
              </TabsTrigger>
            </TabsList>

            <TabsContent value="pending">{renderList(pending)}</TabsContent>
            <TabsContent value="confirmed">{renderList(confirmed)}</TabsContent>
            <TabsContent value="completed">{renderList(completed)}</TabsContent>
            <TabsContent value="closed">{renderList(closed)}</TabsContent>
          </Tabs>
        )}
      </div>
    </BusinessDashboardLayout>
  );
}
