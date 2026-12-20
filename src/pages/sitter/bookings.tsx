import { SitterDashboardLayout } from "@/components/sitter/dashboard-layout";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { HoldToConfirm } from "@/components/ui/hold-to-confirm";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Clock, Calendar, MessageCircle, Dog, Cat, Inbox, Moon, Award } from "lucide-react";
import { BookingRequestCard } from "@/components/sitter/booking-request-card";
import { RatePetsDialog } from "@/components/sitter/rate-pets-dialog";
import { PetRatingsSummary } from "@/components/sitter/pet-ratings-summary";
import { useQuery, useMutation } from "convex/react";
import { api } from "@convex/api";
import { useAuthenticatedUser } from "@/lib/mock-user";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { useNavigate } from "react-router";
import { Id } from "@convex/dataModel";
import { useState } from "react";
import { AvisoNotificaciones } from "@/components/shared/aviso-notificaciones";
import { PagoDelDueno } from "@/components/pago/pago-reserva";
import { AvisoFaltanDatosCobro } from "@/components/pago/datos-cobro-card";
import { bookingDateLabel, bookingTimeLabel, respondByLabel } from "@/lib/booking-dates";
import { canStartNow, canCompleteNow, startDayOf, completeDayOf, dayLabel, shortDayLabel } from "@/lib/service-days";

const statusLabels: Record<string, string> = {
  accepted: "aceptada",
  declined: "rechazada",
  in_progress: "en progreso",
  completed: "completada",
  payout_pending: "esperando confirmación",
  paid_out: "cobro liberado",
  cancelled: "cancelada",
  pending: "pendiente",
  needs_confirmation: "esperando confirmación",
  disputed: "en disputa",
};

/** Etiqueta de la tarjeta: con efectivo PawPal no liberó ningún cobro (#42) y una disputa se ve (#51). */
function statusLabel(b: any): string {
  if (b.disputedAt) return "en disputa";
  if (b.status === "paid_out" && b.paymentMethod !== "mercadopago") return "completada";
  return statusLabels[b.status] ?? "reserva";
}

function getStatusBadgeClass(status: string): string {
  switch (status) {
    case "pending":
    case "in_progress":
      return "bg-amber-50 text-amber-700 border-none";
    case "accepted":
      return "bg-pp-mint text-pp-green border-none";
    case "payout_pending":
      return "bg-blue-50 text-blue-700 border-none";
    case "paid_out":
      return "bg-pp-mint text-pp-green border-none";
    case "completed":
    case "declined":
    default:
      return "bg-pp-bg text-pp-muted border-none";
  }
}

export default function SitterBookingsPage() {
  const navigate = useNavigate();
  const { userId, isLoading: userLoading } = useAuthenticatedUser();
  const bookings = useQuery(
    api.bookings.getBookingsBySitter,
    userId ? { sitterId: userId } : "skip"
  );
  const updateStatus = useMutation(api.bookings.updateBookingStatus);
  const ratePet = useMutation(api.petRatings.ratePet);
  // #8: the empty state says what is missing only when the sitter really is not in Explorar
  const visibilidad = useQuery(api.sitters.getMyVisibility, userId ? {} : "skip");
  const [ratingBooking, setRatingBooking] = useState<any>(null);

  if (userLoading || bookings === undefined) {
    return (
      <SitterDashboardLayout>
        <div className="space-y-6">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-10 w-full" />
          <div className="space-y-4">
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        </div>
      </SitterDashboardLayout>
    );
  }

  if (!userId) {
    return (
      <SitterDashboardLayout>
        <div className="text-center py-12">
          <p className="text-pp-muted">Iniciá sesión para ver tus reservas.</p>
        </div>
      </SitterDashboardLayout>
    );
  }

  const pendingRequests = bookings.filter(b => b.status === "pending");
  const upcomingBookings = bookings.filter(b => b.status === "accepted");
  const inProgressBookings = bookings.filter(b => b.status === "in_progress");
  // Completadas también muestra las que esperan la confirmación del dueño o están en disputa (ahí puede llegar el
  // comprobante, revisión 10/11 M3) y las canceladas con un pago informado, para coordinar la devolución (H2)
  const completedBookings = bookings.filter(
    b => b.status === "completed" || b.status === "payout_pending" || b.status === "paid_out" ||
      b.status === "needs_confirmation" || b.status === "disputed" ||
      (b.status === "cancelled" && !!(b as any).pagoEstado)
  );

  const handleUpdateStatus = async (bookingId: Id<"bookings">, status: "accepted" | "declined" | "in_progress" | "completed" | "cancelled") => {
    try {
      await updateStatus({ bookingId, status });
      toast.success(`Reserva ${statusLabels[status]}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error al actualizar la reserva");
    }
  };

  const BookingList = ({ items, emptyMessage, emptyIcon, showStartButton = false, showCompleteButton = false, showCancelButton = false }: {
    items: any[],
    emptyMessage: string,
    emptyIcon?: React.ReactNode,
    showStartButton?: boolean,
    showCompleteButton?: boolean,
    showCancelButton?: boolean,
  }) => (
    <div className="space-y-4">
      {items.length > 0 ? (
        items.map((booking) => (
          <Card key={booking._id} className="rounded-2xl border border-pp-border shadow-sm">
            <CardContent className="p-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="flex items-center gap-4">
                  <Avatar className="h-12 w-12">
                    <AvatarFallback className="bg-pp-mint text-pp-green">
                      {booking.owner?.name?.split(" ").map((n: string) => n[0]).join("")}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-bold">{booking.owner?.name}</h4>
                      <Badge className={getStatusBadgeClass(booking.status)}>
                        {statusLabel(booking)}
                      </Badge>
                    </div>
                    <p className="text-sm text-pp-muted flex items-center gap-1 mt-1">
                      {booking.pets[0]?.type === "dog" ? <Dog className="w-3 h-3" /> : <Cat className="w-3 h-3" />}
                      {booking.pets[0]?.name} • {booking.service?.name}
                    </p>
                    {booking.pets?.map((pet: any) => (
                      <div key={pet._id} className="mt-1.5">
                        <PetRatingsSummary petId={pet._id} />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 md:flex md:items-center gap-4 md:gap-8 text-sm">
                  <div className="space-y-1">
                    <p className="text-pp-muted flex items-center gap-1.5">
                      <Calendar className="w-4 h-4" /> Fecha
                    </p>
                    <p className="font-medium">{bookingDateLabel(booking)}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-pp-muted flex items-center gap-1.5">
                      <Clock className="w-4 h-4" /> Horario
                    </p>
                    <p className="font-medium">{bookingTimeLabel(booking) || "Sin horario"} {booking.service?.duration ? `(${booking.service.duration})` : ""}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="outline" size="sm" aria-label="Mensaje" onClick={() => navigate('/messages')}>
                    <MessageCircle className="w-4 h-4 md:mr-2" /> <span className="hidden md:inline">Mensaje</span>
                  </Button>
                  {showStartButton && (canStartNow(booking) ? (
                    <Button
                      className="bg-pp-green hover:bg-pp-dark text-white rounded-full font-semibold h-9"
                      onClick={() => handleUpdateStatus(booking._id, "in_progress")}
                    >
                      Iniciar
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      disabled
                      title={`Podés iniciarlo desde el ${dayLabel(startDayOf(booking)!)}`}
                      className="rounded-full font-semibold h-9"
                    >
                      Iniciar desde el {shortDayLabel(startDayOf(booking)!)}
                    </Button>
                  ))}
                  {showCompleteButton && (canCompleteNow(booking) ? (
                    <Button
                      className="bg-pp-green hover:bg-pp-dark text-white rounded-full font-semibold h-9"
                      onClick={() => setRatingBooking(booking)}
                    >
                      Marcar como completado
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      disabled
                      title={`Podés completarlo desde el ${dayLabel(completeDayOf(booking)!)}`}
                      className="rounded-full font-semibold h-9"
                    >
                      Completar desde el {shortDayLabel(completeDayOf(booking)!)}
                    </Button>
                  ))}
                  {showCancelButton && (
                    <HoldToConfirm
                      variant="outline"
                      className="rounded-full font-semibold h-9 text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700"
                      onConfirm={() => handleUpdateStatus(booking._id, "cancelled")}
                    >
                      Cancelar
                    </HoldToConfirm>
                  )}
                </div>
              </div>
              <div className="mt-4">
                <PagoDelDueno booking={booking} />
              </div>
            </CardContent>
          </Card>
        ))
      ) : (
        <div className="text-center py-12 border-2 border-dashed border-pp-border rounded-2xl bg-white space-y-2">
          {emptyIcon && <div className="flex justify-center mb-2">{emptyIcon}</div>}
          <p className="text-pp-muted">{emptyMessage}</p>
        </div>
      )}
    </div>
  );

  return (
    <SitterDashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-extrabold text-pp-text">Mis Reservas</h1>
          <p className="text-pp-muted">Gestioná tus solicitudes y servicios activos.</p>
        </div>

        <AvisoNotificaciones para="cuidador" />

        <AvisoFaltanDatosCobro />

        <Tabs defaultValue="solicitudes" className="w-full">
          <TabsList glide className="h-auto w-full sm:w-auto grid grid-cols-2 sm:inline-flex bg-pp-bg border border-pp-border rounded-full p-1 mb-8 gap-1 sm:gap-0">
            <TabsTrigger value="solicitudes" className="rounded-full text-xs sm:text-sm font-semibold data-[state=active]:bg-white data-[state=active]:text-pp-green data-[state=active]:shadow-sm text-pp-muted py-2 h-auto">Solicitudes</TabsTrigger>
            <TabsTrigger value="proximas" className="rounded-full text-xs sm:text-sm font-semibold data-[state=active]:bg-white data-[state=active]:text-pp-green data-[state=active]:shadow-sm text-pp-muted py-2 h-auto">Próximas</TabsTrigger>
            <TabsTrigger value="progreso" className="rounded-full text-xs sm:text-sm font-semibold data-[state=active]:bg-white data-[state=active]:text-pp-green data-[state=active]:shadow-sm text-pp-muted py-2 h-auto">En progreso</TabsTrigger>
            <TabsTrigger value="completadas" className="rounded-full text-xs sm:text-sm font-semibold data-[state=active]:bg-white data-[state=active]:text-pp-green data-[state=active]:shadow-sm text-pp-muted py-2 h-auto">Completadas</TabsTrigger>
          </TabsList>

          <TabsContent value="solicitudes" className="space-y-4">
            {pendingRequests.length > 0 ? (
              <div className="grid gap-4 md:grid-cols-2">
                {pendingRequests.map((req) => (
                  <BookingRequestCard
                    key={req._id}
                    request={{
                      id: req._id,
                      owner: req.owner?.name || "Cliente",
                      pets: (req.pets ?? []).map((p: any) => ({
                        _id: p._id,
                        name: p.name || "Mascota",
                        type: p.type || "Animal",
                        size: p.size,
                      })),
                      service: req.service?.name || "Servicio",
                      date: bookingDateLabel(req),
                      time: bookingTimeLabel(req) || req.service?.duration || "",
                      price: req.totalPrice,
                      currency: req.currency,
                      respondBy: respondByLabel(req)
                    }}
                    onAccept={(id) => handleUpdateStatus(id as Id<"bookings">, "accepted")}
                    onDecline={(id) => handleUpdateStatus(id as Id<"bookings">, "declined")}
                  />
                ))}
              </div>
            ) : (
              <div className="text-center py-12 border-2 border-dashed border-pp-border rounded-2xl bg-white space-y-2">
                <div className="flex justify-center mb-2">
                  <div className="bg-pp-mint rounded-2xl p-3"><Inbox className="h-6 w-6 text-pp-green" /></div>
                </div>
                <p className="text-pp-muted font-medium">Sin solicitudes pendientes.</p>
                {visibilidad && !visibilidad.visible ? (
                  <>
                    <p className="text-pp-muted text-sm px-4">Todavía no aparecés en Explorar, así que los dueños no te pueden encontrar.</p>
                    <Button
                      variant="outline"
                      size="sm"
                      className="rounded-full mt-2 h-auto py-2 whitespace-normal max-w-[90%]"
                      onClick={() => navigate(visibilidad.missing.length === 1 ? visibilidad.missing[0].link : "/sitter/dashboard")}
                    >
                      {visibilidad.missing.length === 1 ? visibilidad.missing[0].label : "Ver qué me falta"}
                    </Button>
                  </>
                ) : (
                  <p className="text-pp-muted text-sm px-4">Cuando un dueño te pida un servicio, lo vas a ver acá.</p>
                )}
              </div>
            )}
          </TabsContent>

          <TabsContent value="proximas">
            <BookingList
              items={upcomingBookings}
              emptyMessage="Sin reservas próximas."
              emptyIcon={<div className="bg-pp-mint rounded-2xl p-3"><Calendar className="h-6 w-6 text-pp-green" /></div>}
              showStartButton={true}
              showCancelButton={true}
            />
          </TabsContent>

          <TabsContent value="progreso">
            <BookingList
              items={inProgressBookings}
              emptyMessage="Todo tranquilo por acá. No hay servicios en progreso."
              emptyIcon={<div className="bg-pp-mint rounded-2xl p-3"><Moon className="h-6 w-6 text-pp-green" /></div>}
              showCompleteButton={true}
              showCancelButton={true}
            />
          </TabsContent>

          <TabsContent value="completadas">
            <BookingList
              items={completedBookings}
              emptyMessage="Aquí aparecerán tus servicios cuando los completes."
              emptyIcon={<div className="bg-pp-mint rounded-2xl p-3"><Award className="h-6 w-6 text-pp-green" /></div>}
            />
          </TabsContent>
        </Tabs>

        {ratingBooking && (
          <RatePetsDialog
            open={!!ratingBooking}
            onOpenChange={(open) => { if (!open) setRatingBooking(null); }}
            pets={(ratingBooking.pets ?? []).map((p: any) => ({
              _id: p._id,
              name: p.name,
              type: p.type,
            }))}
            onSubmit={async (ratings) => {
              await updateStatus({ bookingId: ratingBooking._id, status: "completed" });
              for (const [petId, data] of Object.entries(ratings)) {
                await ratePet({
                  petId: petId as Id<"pets">,
                  bookingId: ratingBooking._id,
                  rating: data.rating,
                  tags: data.tags.length > 0 ? data.tags : undefined,
                  comment: data.comment || undefined,
                });
              }
              toast.success("Reserva completada y mascota calificada");
              setRatingBooking(null);
            }}
            onSkip={async () => {
              await updateStatus({ bookingId: ratingBooking._id, status: "completed" });
              toast.success("Reserva completada");
              setRatingBooking(null);
            }}
          />
        )}
      </div>
    </SitterDashboardLayout>
  );
}

