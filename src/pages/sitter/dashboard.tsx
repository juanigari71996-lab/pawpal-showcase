import { useEffect } from "react";
import { SitterDashboardLayout } from "@/components/sitter/dashboard-layout";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  Clock, Calendar, Star, ChevronRight,
  MessageCircle, TrendingUp, CheckCircle2, AlertTriangle, Bell,
} from "lucide-react";
import { useSearchParams } from "react-router";
import { useFormatPriceIn } from "@/lib/currency-context";
import { currencyForCity } from "@/lib/cities";
import { BookingRequestCard } from "@/components/sitter/booking-request-card";
import { VacacionesControl } from "@/components/sitter/vacaciones-control";
import { EstadoExplorar, MientrasLlega, useEstadoPanel } from "@/components/sitter/panel-estado";
import { useQuery, useMutation } from "convex/react";
import { api } from "@convex/api";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { Link } from "react-router";
import { cn } from "@/lib/utils";
import { useAuthenticatedUser } from "@/lib/mock-user";
import { Id } from "@convex/dataModel";
import { bookingDateLabel, bookingTimeLabel, respondByLabel } from "@/lib/booking-dates";
import { BarraProgreso, useSincronizarInsignias } from "@/components/shared/insignias";

export default function SitterDashboardPage() {
  const { userId, user: authUser, isLoading: userLoading } = useAuthenticatedUser();
  const sitterId = userId;

  const sitterData = useQuery(api.sitters.getSitterProfile, sitterId ? { userId: sitterId } : "skip");
  const bookings = useQuery(api.bookings.getBookingsBySitter, sitterId ? { sitterId } : "skip");
  const mpStatus = useQuery(api.mpMarketplace.getSitterMpStatus, sitterId ? { sitterId } : "skip");
  const mpAuthUrl = useQuery(api.mpMarketplace.getMpAuthUrl);
  // ¿Aparece en Explorar? Misma regla que el índice de Explorar (ítem 17); también lo que usa "Mientras llega…"
  const estado = useEstadoPanel();
  const mpFeePercent = useQuery(api.mpMarketplace.getMarketplaceFeePercent) ?? 0;
  const updateProfile = useMutation(api.sitters.updateSitterProfile);
  const updateStatus = useMutation(api.bookings.updateBookingStatus);
  const formatPrice = useFormatPriceIn(currencyForCity((authUser as any)?.city));
  useSincronizarInsignias(!!sitterId);

  // Handle MP OAuth return toasts
  const [searchParams, setSearchParams] = useSearchParams();
  useEffect(() => {
    if (searchParams.get("mp_connected") === "true") {
      toast.success("MercadoPago conectado");
      searchParams.delete("mp_connected");
      setSearchParams(searchParams, { replace: true });
    }
    if (searchParams.get("mp_error") === "true") {
      toast.error("Error al conectar Mercado Pago. Probá de nuevo.");
      searchParams.delete("mp_error");
      setSearchParams(searchParams, { replace: true });
    }
  }, []);

  if (userLoading || sitterData === undefined || bookings === undefined || !sitterId) {
    return (
      <SitterDashboardLayout>
        <div className="space-y-6">
          <Skeleton className="h-16 w-full rounded-2xl" />
          <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
            {Array(4).fill(0).map((_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}
          </div>
          <Skeleton className="h-64 rounded-2xl" />
        </div>
      </SitterDashboardLayout>
    );
  }

  if (!sitterData) return <div className="p-8 text-center text-pp-muted">No se encontró el perfil del cuidador</div>;

  const { user, profile, reviews } = sitterData;
  const pendingRequests = bookings.filter(b => b.status === "pending");
  const upcomingBookings = bookings.filter(b => b.status === "accepted" || b.status === "in_progress");
  const completedBookings = bookings.filter(b => b.status === "completed" || b.status === "paid_out" || b.status === "payout_pending");
  const totalEarnings = completedBookings.reduce((acc, b) => acc + ((b.totalPrice ?? 0) - (b.platformFee ?? 0)), 0);
  // Todavía nunca le pidieron nada: en vez de ceros, qué hacer mientras tanto (CUIDADOR-8)
  const sinReservas = bookings.length === 0;

  const handleToggleAvailability = async (checked: boolean) => {
    try { await updateProfile({ userId: sitterId!, isAvailable: checked }); toast.success(checked ? "Disponible" : "No disponible"); }
    catch { toast.error("Error al actualizar"); }
  };

  const handleAccept = async (bookingId: string) => {
    try { await updateStatus({ bookingId: bookingId as Id<"bookings">, status: "accepted" }); toast.success("Reserva aceptada"); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Error"); }
  };
  const handleDecline = async (bookingId: string) => {
    try { await updateStatus({ bookingId: bookingId as Id<"bookings">, status: "declined" }); toast.success("Reserva rechazada"); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Error"); }
  };

  return (
    <SitterDashboardLayout>
      <div className="space-y-6">
        {/* Ítem 14 (CUIDADOR-16): la solicitud nueva arriba de todo, no abajo de la primera pantalla */}
        {pendingRequests.length > 0 && (
          <Link
            to="/sitter/bookings"
            className="flex min-h-14 items-center gap-3 rounded-2xl bg-pp-green p-4 text-white shadow-sm hover:bg-pp-dark"
            data-solicitudes-nuevas={pendingRequests.length}
          >
            <span className="shrink-0 rounded-xl bg-white/15 p-2"><Bell className="h-5 w-5" aria-hidden /></span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold">
                {pendingRequests.length === 1 ? "Tenés 1 solicitud nueva" : `Tenés ${pendingRequests.length} solicitudes nuevas`}
              </span>
              <span className="block text-sm text-white/80">{pendingRequests.length === 1 ? "Aceptala o rechazala antes de que venza." : "Respondelas antes de que venzan."}</span>
            </span>
            <span className="flex shrink-0 items-center gap-1 text-sm font-bold">Ver <ChevronRight className="h-4 w-4" aria-hidden /></span>
          </Link>
        )}

        {/* Welcome + status */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl text-pp-text tracking-tight" style={{ fontFamily: "'Instrument Serif', serif" }}>
              Hola, {user.name.split(" ")[0]}
            </h1>
            <p className="text-pp-muted text-sm mt-1">Resumen de tu actividad</p>
          </div>
          <div className="flex flex-col gap-2 bg-white p-3 rounded-2xl border border-pp-border/60 md:min-w-[280px]">
            {/* Toda la fila es el área de toque (44 px), no solo el interruptor de 32×18 (PANTALLAS-13) */}
            <Label htmlFor="status" className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-xl px-1 text-sm font-semibold">
              <span>{profile.isAvailable && !profile.isOnVacation ? "Disponible" : "No disponible"}</span>
              <Switch id="status" checked={profile.isAvailable && !profile.isOnVacation} onCheckedChange={handleToggleAvailability} disabled={!!profile.isOnVacation} />
            </Label>
            {/* Vacaciones con fechas y confirmación (ítem 15): ya no es un interruptor que cancela de un toque */}
            <VacacionesControl perfil={profile as any} />
            {profile.isAvailable && !profile.isOnVacation && (sitterData.availability ?? []).length === 0 && (
              <Link to="/sitter/availability" className="flex min-h-11 items-center border-t border-pp-border/40 pt-2 text-xs font-medium text-pp-green">
                Cargá tus horarios para que puedan reservarte
              </Link>
            )}
          </div>
        </div>

        {estado && <EstadoExplorar estado={estado} userId={sitterId} nombre={user.name} conBarrio={!sinReservas} />}

        <BarraProgreso modo="cuidador" />

        {/* MercadoPago connection banner */}
        {mpStatus && !mpStatus.mpConnected && mpAuthUrl && (
          <div className="flex items-center gap-3 p-4 rounded-2xl bg-amber-50 border border-amber-200">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-amber-900">Conectá tu cuenta de Mercado Pago</p>
              <p className="text-xs text-amber-700 mt-0.5">
                {mpFeePercent > 0
                  ? `Recibí el ${100 - mpFeePercent}% de cada reserva directamente en tu MercadoPago.`
                  : "Recibí el 100% del pago directamente en tu MercadoPago. Sin comisión por ahora."}
              </p>
            </div>
            <Button
              size="sm"
              className="bg-[#009EE3] hover:bg-[#0080C0] text-white rounded-xl font-bold shrink-0"
              onClick={() => window.location.href = mpAuthUrl}
            >
              Conectar MP
            </Button>
          </div>
        )}
        {mpStatus?.mpConnected && (
          <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span className="text-sm font-semibold text-emerald-700">MercadoPago conectado</span>
            <span className="text-xs text-emerald-600/60 ml-auto">
              {mpFeePercent > 0 ? `Comisión ${mpFeePercent}%` : "Sin comisión"}
            </span>
          </div>
        )}

        {sinReservas && estado && <MientrasLlega estado={estado} userId={sitterId} nombre={user.name} />}

        {!sinReservas && (<>
        {/* Earnings hero card */}
        <div className="rounded-2xl overflow-hidden" style={{ background: "linear-gradient(135deg, #004D3D 0%, #006B54 50%, #008566 100%)" }}>
          <div className="p-5 sm:p-6">
            <p className="text-sm text-white/60 mb-1">Ganancias totales</p>
            <p className="text-3xl sm:text-4xl font-black text-white" style={{ fontFamily: "'Instrument Serif', serif" }}>
              {formatPrice(totalEarnings)}
            </p>
            <p className="text-xs text-white/50 mt-1 flex items-center gap-1">
              <TrendingUp className="w-3 h-3" /> Suma de tus servicios completados
            </p>
          </div>
        </div>

        {/* Stats row */}
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-white rounded-2xl border border-pp-border/60 p-4 text-center">
            <div className="flex items-center justify-center gap-1.5 mb-1">
              <Clock className="w-4 h-4 text-amber-500" />
              <span className="text-2xl font-black text-pp-text">{pendingRequests.length}</span>
            </div>
            <p className="text-xs text-pp-muted font-medium">Pendientes</p>
          </div>
          <div className="bg-white rounded-2xl border border-pp-border/60 p-4 text-center">
            <div className="flex items-center justify-center gap-1.5 mb-1">
              <Calendar className="w-4 h-4 text-blue-500" />
              <span className="text-2xl font-black text-pp-text">{upcomingBookings.length}</span>
            </div>
            <p className="text-xs text-pp-muted font-medium">Próximas</p>
          </div>
          <div className="bg-white rounded-2xl border border-pp-border/60 p-4 text-center">
            <div className="flex items-center justify-center gap-1.5 mb-1">
              <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
              <span className="text-2xl font-black text-pp-text">{profile.rating.toFixed(1)}</span>
            </div>
            <p className="text-xs text-pp-muted font-medium">{profile.reviewCount} reseñas</p>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-6">
            {/* Pending requests */}
            <section>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-bold text-pp-text" style={{ fontFamily: "'Instrument Serif', serif" }}>Solicitudes pendientes</h2>
                <Button variant="ghost" size="sm" className="text-pp-green rounded-xl text-sm font-semibold" asChild>
                  <Link to="/sitter/bookings">Ver todas <ChevronRight className="w-3.5 h-3.5 ml-1" /></Link>
                </Button>
              </div>
              {pendingRequests.length > 0 ? (
                <div className="grid gap-3 md:grid-cols-2">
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
                        respondBy: respondByLabel(req),
                      }}
                      onAccept={handleAccept}
                      onDecline={handleDecline}
                    />
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-pp-border bg-white py-10 text-center">
                  <Clock className="w-8 h-8 text-pp-muted/20 mb-3" />
                  <p className="text-pp-muted text-sm">Sin solicitudes pendientes</p>
                </div>
              )}
            </section>

          </div>

          {/* Sidebar */}
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-pp-border/60 p-4">
              <h3 className="text-sm font-bold text-pp-text mb-3" style={{ fontFamily: "'Instrument Serif', serif" }}>Agenda de hoy</h3>
              {upcomingBookings.length > 0 ? (
                <div className="space-y-2">
                  {upcomingBookings.slice(0, 3).map((item) => (
                    <div key={item._id} className="flex gap-3 p-3 rounded-xl bg-pp-bg border border-pp-border/40">
                      <div className="flex flex-col items-center justify-center shrink-0">
                        <span className="text-xs font-bold text-pp-green">{item.startTime ?? "—"}</span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className="font-semibold text-sm text-pp-text truncate">{item.service?.name} - {item.pets[0]?.name}</h4>
                        <p className="text-xs text-pp-muted">{item.owner?.name}</p>
                        <span className="inline-block mt-1 text-[10px] font-bold bg-pp-mint text-pp-green px-2 py-0.5 rounded-full">
                          {item.status === "accepted" ? "Confirmada" : "En progreso"}
                        </span>
                      </div>
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-pp-green shrink-0" asChild>
                        <Link to="/messages"><MessageCircle className="w-4 h-4" /></Link>
                      </Button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-pp-muted text-center py-4">Sin actividades hoy.</p>
              )}
              <Button variant="outline" className="w-full text-xs mt-3 rounded-xl border-pp-border/60" asChild>
                <Link to="/sitter/bookings">Ver calendario</Link>
              </Button>
            </div>

            <div className="bg-white rounded-2xl border border-pp-border/60 p-4">
              <h3 className="text-sm font-bold text-pp-text mb-3" style={{ fontFamily: "'Instrument Serif', serif" }}>Reseñas recientes</h3>
              {reviews && reviews.length > 0 ? (
                <div className="space-y-3">
                  {reviews.slice(0, 2).map((review: any) => (
                    <div key={review._id} className="border-b border-pp-border/40 last:border-0 pb-3 last:pb-0">
                      <div className="flex items-center gap-0.5 mb-1">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star key={i} className={cn("w-3 h-3", i < review.rating ? "fill-amber-400 text-amber-400" : "text-gray-200")} />
                        ))}
                      </div>
                      <p className="text-xs text-pp-muted italic line-clamp-2">"{review.text}"</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-pp-muted text-center py-4">Aún no recibiste reseñas.</p>
              )}
            </div>
          </div>
        </div>
        </>)}
      </div>
    </SitterDashboardLayout>
  );
}
