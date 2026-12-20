import { StatsCard } from "@/components/admin/stats-card";
import { ChartPlaceholder } from "@/components/admin/chart-placeholder";
import { 
  Users, 
  Calendar, 
  Star, 
  DollarSign,
  Clock,
  MapPin,
  TrendingUp
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { useQuery } from "convex/react";
import { api } from "@convex/api";
import { Skeleton } from "@/components/ui/skeleton";

export default function AdminDashboardPage() {
  const stats = useQuery(api.admin.getStats, {});
  const users = useQuery(api.admin.getAllUsers, { limit: 5 });
  const bookings = useQuery(api.admin.getAllBookings, { limit: 5 });
  const topCities = useQuery(api.admin.getTopCities, {});

  if (stats === undefined || users === undefined || bookings === undefined || topCities === undefined) {
    return (
      <div className="space-y-8">
        <div>
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-4 w-96 mt-2" />
        </div>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <Skeleton className="h-[350px]" />
          <Skeleton className="h-[350px]" />
        </div>
      </div>
    );
  }

  const recentActivity = [
    ...users.map((u) => ({
      id: u._id,
      type: "user",
      text: `Nuevo ${(u as any).roles?.includes("sitter") ? "cuidador" : "dueño"} registrado: ${u.name}`,
      time: new Date(u._creationTime).toLocaleString(),
      icon: Users,
      color: "text-blue-500",
      bg: "bg-blue-50",
      createdAt: u._creationTime,
    })),
    ...bookings.map((b) => ({
      id: b._id,
      type: "booking",
      text: `Nueva reserva: ${b.service?.name || "Servicio"} para ${b.owner?.name || "Usuario"}`,
      time: new Date(b._creationTime).toLocaleString(),
      icon: Calendar,
      color: "text-emerald-500",
      bg: "bg-emerald-50",
      createdAt: b._creationTime,
    })),
  ]
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 5);


  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">¡Bienvenido de nuevo, Admin!</h1>
        <p className="text-muted-foreground mt-1">Acá tenés un resumen de lo que está pasando en PawPal hoy.</p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatsCard
          title="Usuarios Totales" 
          value={stats.totalUsers} 
          icon={Users} 
          trend={{ value: 12, isPositive: true }}
        />
        <StatsCard 
          title="Reservas Activas" 
          value={stats.activeBookings} 
          icon={Calendar} 
          trend={{ value: 5, isPositive: true }}
          iconClassName="bg-amber-50 text-amber-600"
        />
        <StatsCard
          title="Ingresos Totales"
          value={`$ ${stats.totalRevenue.toLocaleString("es-AR")}`}
          icon={DollarSign}
          trend={{ value: 8, isPositive: true }}
          iconClassName="bg-blue-50 text-blue-600"
        />
        <StatsCard 
          title="Calificación Promedio" 
          value={stats.averageRating} 
          icon={Star} 
          trend={{ value: 2, isPositive: true }}
          iconClassName="bg-purple-50 text-purple-600"
        />
      </div>

      {/* Charts Section */}
      <div className="grid gap-6 lg:grid-cols-2">
        <ChartPlaceholder 
          title="Reservas por Día" 
          description="Volumen de reservas en los últimos 30 días"
        />
        <ChartPlaceholder 
          title="Ingresos por Ciudad" 
          description="Distribución de ingresos en las principales ciudades"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Recent Activity */}
        <Card className="lg:col-span-1">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-lg font-semibold">Actividad Reciente</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="space-y-6">
              {recentActivity.map((activity) => (
                <div key={activity.id} className="flex gap-4">
                  <div className={cn("mt-1 p-2 rounded-full shrink-0", activity.bg)}>
                    <activity.icon className={cn("h-4 w-4", activity.color)} />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-medium leading-none">{activity.text}</p>
                    <p className="text-xs text-muted-foreground">{activity.time}</p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Top Cities */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-lg font-semibold">Top Ciudades por Ingresos</CardTitle>
            </div>
            <TrendingUp className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="relative w-full overflow-auto">
              <table className="w-full text-sm min-w-[600px]">
                <thead>
                  <tr className="border-b text-muted-foreground">
                    <th className="h-10 px-2 text-left font-medium">Ciudad</th>
                    <th className="h-10 px-2 text-right font-medium">Reservas</th>
                    <th className="h-10 px-2 text-right font-medium">Ingresos</th>
                  </tr>
                </thead>
                <tbody>
                  {topCities.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="p-4 text-center text-muted-foreground text-sm">
                        No hay reservas completadas aún.
                      </td>
                    </tr>
                  ) : (
                    topCities.map((city, i) => (
                      <tr key={i} className="border-b last:border-0 hover:bg-muted/50 transition-colors">
                        <td className="p-2 align-middle font-medium flex items-center gap-2">
                          <MapPin className="h-3 w-3 text-emerald-600" />
                          {city.city}
                        </td>
                        <td className="p-2 align-middle text-right">{city.bookings}</td>
                        <td className="p-2 align-middle text-right font-bold text-emerald-600">
                          ${city.revenue.toLocaleString()}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

