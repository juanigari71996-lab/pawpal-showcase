import { useState } from "react";
import { SitterDashboardLayout } from "@/components/sitter/dashboard-layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import {
  TrendingUp,
  Wallet,
  ArrowUpRight,
  Download,
  Calendar,
  Info
} from "lucide-react";
import { EarningsChart } from "@/components/sitter/earnings-chart";
import { Badge } from "@/components/ui/badge";
import { useQuery } from "convex/react";
import { api } from "@convex/api";
import { useAuthenticatedUser } from "@/lib/mock-user";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { useFormatPriceIn } from "@/lib/currency-context";
import { currencyForCity } from "@/lib/cities";
import { DatosCobroCard } from "@/components/pago/datos-cobro-card";

export default function SitterEarningsPage() {
  const { userId, user, isLoading: userLoading } = useAuthenticatedUser();
  const bookings = useQuery(
    api.bookings.getBookingsBySitter,
    userId ? { sitterId: userId } : "skip"
  );
  const mpStatus = useQuery(
    api.mpMarketplace.getSitterMpStatus,
    userId ? { sitterId: userId } : "skip"
  );
  const mpFeePercent = useQuery(api.mpMarketplace.getMarketplaceFeePercent) ?? 0;
  const mpAuthUrl = useQuery(api.mpMarketplace.getMpAuthUrl);
  const formatPrice = useFormatPriceIn(currencyForCity((user as any)?.city));
  // Arriba de los return: estaba después y la pantalla se rompía ("Rendered more hooks than during the previous
  // render") cada vez que terminaban de cargar las reservas, o sea siempre al abrir Ganancias (#57).
  const [period, setPeriod] = useState<"week" | "month" | "year">("month");

  if (userLoading || bookings === undefined) {
    return (
      <SitterDashboardLayout>
        <div className="space-y-6">
          <Skeleton className="h-10 w-48" />
          <div className="grid gap-6 md:grid-cols-3">
            <Skeleton className="h-32" />
            <Skeleton className="h-32" />
            <Skeleton className="h-32" />
          </div>
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <Skeleton className="h-64" />
            </div>
            <Skeleton className="h-64" />
          </div>
        </div>
      </SitterDashboardLayout>
    );
  }

  if (!userId) {
    return (
      <SitterDashboardLayout>
        <div className="text-center py-12">
          <p className="text-pp-muted">Por favor inicia sesión para ver tus ganancias.</p>
        </div>
      </SitterDashboardLayout>
    );
  }

  const allCompleted = bookings.filter(b => b.status === "completed" || b.status === "paid_out" || b.status === "payout_pending");

  const completedBookings = (() => {
    const now = new Date();
    const cutoff = new Date();
    if (period === "week") {
      cutoff.setDate(now.getDate() - 7);
    } else if (period === "month") {
      cutoff.setMonth(now.getMonth() - 1);
    } else {
      cutoff.setFullYear(now.getFullYear() - 1);
    }
    const cutoffTs = cutoff.getTime();
    return allCompleted.filter(b => {
      const ts = (b as any).completedAt ?? b.createdAt ?? 0;
      return ts >= cutoffTs;
    });
  })();

  const weeklyData = (() => {
    const days = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
    const today = new Date();
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today);
      d.setDate(today.getDate() - (6 - i));
      const dayLabel = days[d.getDay()];
      const dayStart = new Date(d).setHours(0, 0, 0, 0);
      const dayEnd = new Date(d).setHours(23, 59, 59, 999);
      const amount = completedBookings
        .filter((b) => {
          const ts = (b as any).completedAt ?? b.createdAt;
          return ts && ts >= dayStart && ts <= dayEnd;
        })
        .reduce((acc, b) => acc + (b.totalPrice - b.platformFee), 0);
      return { day: dayLabel, amount };
    });
  })();

  const grossEarnings = completedBookings.reduce((acc, b) => acc + b.totalPrice, 0);
  const totalPlatformFee = completedBookings.reduce((acc, b) => acc + b.platformFee, 0);
  const netEarnings = grossEarnings - totalPlatformFee;

  const recentTransactions = completedBookings
    .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
    .slice(0, 5)
    .map(b => ({
      id: b._id,
      date: new Date(b.createdAt ?? Date.now()).toLocaleDateString("es-AR", { day: "2-digit", month: "short", year: "numeric" }),
      service: b.service?.name || "Servicio",
      amount: (b.totalPrice - b.platformFee),
      status: "Pagado"
    }));


  return (
    <SitterDashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-pp-text">Mis Ganancias</h1>
            <p className="text-pp-muted">Lo que sumaste con tus servicios completados.</p>
            {mpStatus?.mpConnected ? (
              mpFeePercent > 0 ? (
                <p className="text-xs text-emerald-600 bg-emerald-50 border border-emerald-100 rounded-lg px-3 py-1.5 mt-2 inline-block">
                  Recibís el {100 - mpFeePercent}% del pago directamente en tu MercadoPago. PawPal cobra {mpFeePercent}% de comisión.
                </p>
              ) : (
                <p className="text-xs text-emerald-600 bg-emerald-50 border border-emerald-100 rounded-lg px-3 py-1.5 mt-2 inline-block">
                  Recibís el 100% del pago directamente en tu MercadoPago. PawPal no cobra comisión por ahora.
                </p>
              )
            ) : (
              <div className="bg-amber-50 border border-amber-100 rounded-lg px-3 py-1.5 mt-2 inline-block">
                <p className="text-xs text-amber-700">
                  Te pagan directo a vos: por la app con tu alias o link de Mercado Pago (con comprobante), en efectivo o como acuerden.
                </p>
                <p className="text-[10px] text-amber-600/60 mt-1">
                  PawPal no cobra comisión ni gestiona pagos.
                </p>
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Select value={period} onValueChange={(v) => setPeriod(v as "week" | "month" | "year")}>
              <SelectTrigger className="w-full sm:w-[180px] rounded-full border-pp-border">
                <Calendar className="w-4 h-4 mr-2" />
                <SelectValue placeholder="Periodo" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="week">Esta semana</SelectItem>
                <SelectItem value="month">Este mes</SelectItem>
                <SelectItem value="year">Este año</SelectItem>
              </SelectContent>
            </Select>
            {/* Export button hidden until feature is implemented */}
          </div>
        </div>

        <DatosCobroCard />

        <div className="grid gap-6 md:grid-cols-3">
          <Card className="bg-pp-green text-white border-none">
            <CardHeader className="pb-2">
              <CardTitle className="text-white/80 text-sm font-medium flex items-center gap-2">
                <Wallet className="w-4 h-4" /> {mpStatus?.mpConnected ? "Total facturado" : "Total de tus servicios"}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{formatPrice(netEarnings)}</div>
              <p className="text-white/70 text-xs mt-1">
                {mpStatus?.mpConnected
                  ? "Pagos recibidos en tu Mercado Pago"
                  : mpFeePercent > 0
                    ? "Neto después de comisiones"
                    : "Total acumulado"}
              </p>
              {mpStatus?.mpConnected || !mpAuthUrl ? null : (
                <Button
                  className="w-full mt-4 bg-white/20 text-white hover:bg-white/30 border-none font-bold gap-2"
                  disabled={!mpAuthUrl}
                  onClick={() => { if (mpAuthUrl) window.location.href = mpAuthUrl; }}
                >
                  <Wallet className="w-4 h-4" />
                  {mpStatus === null || mpStatus === undefined ? "Cargando..." : "Conectar Mercado Pago"}
                </Button>
              )}

              {mpStatus?.mpConnected ? (
                <div className="bg-emerald-500/10 border border-emerald-300/20 rounded-lg p-3 mt-4">
                  <div className="flex items-start gap-2">
                    <Info className="h-4 w-4 text-emerald-200 mt-0.5 shrink-0" />
                    <div>
                      <p className="font-medium text-emerald-100 text-xs">Pagos automáticos activos</p>
                      <p className="text-[10px] text-emerald-200/80 leading-tight">
                        Los pagos se acreditan directamente en tu Mercado Pago al completarse cada servicio.
                      </p>
                    </div>
                  </div>
                </div>
              ) : mpAuthUrl ? (
                <div className="bg-amber-50/10 border border-amber-200/20 rounded-lg p-3 mt-4">
                  <div className="flex items-start gap-2">
                    <Info className="h-4 w-4 text-amber-200 mt-0.5 shrink-0" />
                    <div>
                      <p className="font-medium text-amber-100 text-xs">Configurá Mercado Pago</p>
                      <p className="text-[10px] text-amber-200/80 leading-tight">
                        Conectá tu cuenta para que los pagos por reservas se acrediten automáticamente en tu MP. Sin conexión, vas a tener que coordinar el cobro directamente con cada dueño.
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="bg-white/10 border border-white/20 rounded-lg p-3 mt-4">
                  <div className="flex items-start gap-2">
                    <Info className="h-4 w-4 text-white/80 mt-0.5 shrink-0" />
                    <div>
                      <p className="font-medium text-white text-xs">Cómo cobrás</p>
                      <p className="text-[10px] text-white/80 leading-tight">
                        Te pagan directo a vos. Con tu alias o link cargado, el dueño te manda el comprobante por la app.
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-pp-muted text-sm font-medium">Ingresos brutos</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{formatPrice(grossEarnings)}</div>
              <div className="flex items-center gap-1 text-xs text-pp-green mt-1">
                <TrendingUp className="w-3 h-3" /> Total de reservas completadas
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-pp-muted text-sm font-medium">Comisión PawPal</CardTitle>
            </CardHeader>
            <CardContent>
              {mpFeePercent > 0 ? (
                <>
                  <div className="text-2xl font-bold text-red-500">-{formatPrice(totalPlatformFee)}</div>
                  <p className="text-xs text-pp-muted mt-1">Comisión por uso de la plataforma</p>
                </>
              ) : (
                <>
                  <div className="text-2xl font-bold text-pp-muted">{formatPrice(0)}</div>
                  <p className="text-xs text-pp-muted mt-1">PawPal no cobra comisión</p>
                </>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <EarningsChart data={weeklyData} />
          </div>
          
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Transacciones recientes</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {recentTransactions.length > 0 ? (
                  recentTransactions.map((tx) => (
                    <div key={tx.id} className="flex items-center justify-between py-2 border-b last:border-0">
                      <div>
                        <p className="font-medium text-sm">{tx.service}</p>
                        <p className="text-xs text-pp-muted">{tx.date}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-sm">{formatPrice(tx.amount)}</p>
                        <Badge 
                          variant="secondary" 
                          className={tx.status === "Pagado" ? "bg-pp-mint text-pp-green" : "bg-amber-100 text-amber-700"}
                        >
                          {tx.status}
                        </Badge>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-pp-muted text-center py-8">No hay transacciones registradas.</p>
                )}
                <Button variant="ghost" className="w-full text-xs text-pp-green">
                  Ver todo el historial <ArrowUpRight className="w-3 h-3 ml-1" />
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </SitterDashboardLayout>
  );
}

