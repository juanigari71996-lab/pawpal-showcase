import { useState } from "react";
import { DataTable } from "@/components/admin/data-table";
import { StatsCard } from "@/components/admin/stats-card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { 
  DollarSign, 
  TrendingUp, 
  Clock, 
  CheckCircle2, 
  AlertCircle,
  ArrowDownToLine,
  MoreHorizontal,
  Info
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useQuery } from "convex/react";
import { api } from "@convex/api";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { ComingSoonBadge } from "@/components/ui/coming-soon-badge";
import { useCurrency } from "@/lib/currency-context";

export default function AdminPaymentsPage() {
  const [activeTab, setActiveTab] = useState("transactions");
  const { formatPrice } = useCurrency();
  const stats = useQuery(api.admin.getStats, {});
  const bookings = useQuery(api.admin.getAllBookings, {});

  if (stats === undefined || bookings === undefined) {
    return (
      <div className="space-y-8">
        <Skeleton className="h-10 w-64" />
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
        <Skeleton className="h-[400px] w-full" />
      </div>
    );
  }

  const transactionColumns = [
    { header: "ID Reserva", cell: (b: any) => b._id.substring(0, 8) },
    { header: "Dueño", cell: (b: any) => b.owner?.name || "N/A" },
    { 
      header: "Monto Total", 
      cell: (b: any) => <span className="font-medium">{formatPrice(b.totalPrice)}</span>
    },
    { 
      header: "Comisión", 
      cell: (b: any) => <span className="text-emerald-600 font-medium">{formatPrice(b.platformFee)}</span>
    },
    { 
      header: "Pago Cuidador", 
      cell: (b: any) => <span className="font-medium">{formatPrice(b.totalPrice - b.platformFee)}</span>
    },
    {
      header: "Estado",
      cell: (b: any) => {
        const statusMap: Record<string, any> = {
          completed: { label: "Pagado", className: "bg-emerald-100 text-emerald-700", icon: CheckCircle2 },
          pending: { label: "Pendiente", className: "bg-amber-100 text-amber-700", icon: Clock },
          cancelled: { label: "Reembolsado", className: "bg-blue-100 text-blue-700", icon: AlertCircle },
        };
        const config = statusMap[b.status] || { label: b.status, className: "bg-pp-bg text-pp-muted", icon: Clock };
        return (
          <div className={`flex items-center gap-1.5 px-2 py-1 rounded-full text-xs font-medium w-fit ${config.className}`}>
            <config.icon className="h-3 w-3" />
            {config.label}
          </div>
        );
      }
    },
    { 
      header: "Fecha", 
      cell: (b: any) => new Date(b._creationTime).toLocaleDateString()
    },
  ];

  const payoutColumns = [
    { header: "Cuidador", cell: (b: any) => b.sitter?.name || "N/A" },
    { 
      header: "Monto", 
      cell: (b: any) => <span className="font-bold">{formatPrice(b.totalPrice - b.platformFee)}</span>
    },
    {
      header: "Estado",
      cell: (b: any) => {
        const statusMap: Record<string, any> = {
          completed: { label: "Completado", className: "bg-emerald-100 text-emerald-700", icon: CheckCircle2 },
          in_progress: { label: "En proceso", className: "bg-blue-100 text-blue-700", icon: Clock },
          pending: { label: "Solicitado", className: "bg-amber-100 text-amber-700", icon: AlertCircle },
        };
        const config = statusMap[b.status] || { label: b.status, className: "bg-pp-bg text-pp-muted", icon: Clock };
        return (
          <div className={`flex items-center gap-1.5 px-2 py-1 rounded-full text-xs font-medium w-fit ${config.className}`}>
            <config.icon className="h-3 w-3" />
            {config.label}
          </div>
        );
      }
    },
    { header: "Fecha", cell: (b: any) => new Date(b._creationTime).toLocaleDateString() },
    {
      header: "Acciones",
      cell: (b: any) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon">
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Acciones</DropdownMenuLabel>
              <DropdownMenuItem disabled className="flex items-center justify-between gap-2">
                Procesar Pago
                <ComingSoonBadge />
              </DropdownMenuItem>
              <DropdownMenuItem className="text-destructive" disabled={b.status === "completed"} onClick={() => toast.info("Próximamente")}>Rechazar</DropdownMenuItem>
            </DropdownMenuContent>

        </DropdownMenu>
      )
    }
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Pagos y Finanzas</h1>
          <p className="text-muted-foreground mt-1">Control de transacciones, comisiones y retiros de cuidadores.</p>
        </div>
        <Button className="bg-emerald-600 hover:bg-emerald-700 gap-2" onClick={() => toast.info("Reporte no disponible")}>
          <ArrowDownToLine className="h-4 w-4" />
          Descargar Reporte Financiero
        </Button>
      </div>

      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <div className="flex items-start gap-3">
          <Info className="h-5 w-5 text-blue-600 mt-0.5" />
          <div>
            <p className="font-medium text-blue-800">Sistema de pagos en desarrollo</p>
            <p className="text-sm text-blue-700">
              Los pagos se procesan manualmente por ahora. 
              La integración con procesadores de pago estará disponible próximamente.
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <StatsCard 
          title="Valor Total Reservas" 
          value={formatPrice(stats.totalBookingValue)} 
          icon={DollarSign} 
          trend={{ value: 12, isPositive: true }} 
        />
        <StatsCard 
          title="Comisiones Plataforma" 
          value={formatPrice(stats.totalRevenue)} 
          icon={TrendingUp} 
          trend={{ value: 15, isPositive: true }} 
          iconClassName="bg-blue-50 text-blue-600" 
        />
        <StatsCard 
          title="Reservas Pendientes" 
          value={stats.pendingBookings} 
          icon={Clock} 
          iconClassName="bg-amber-50 text-amber-600" 
        />
        <StatsCard 
          title="Reservas Completadas" 
          value={stats.completedBookings} 
          icon={CheckCircle2} 
          iconClassName="bg-emerald-50 text-emerald-600" 
        />
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList>
          <TabsTrigger value="transactions">Transacciones</TabsTrigger>
          <TabsTrigger value="payouts">Retiros</TabsTrigger>
        </TabsList>
        
        <TabsContent value="transactions" className="space-y-4">
          <DataTable columns={transactionColumns} data={bookings} />
        </TabsContent>
        
        <TabsContent value="payouts" className="space-y-4">
          <DataTable columns={payoutColumns} data={bookings.filter(b => b.status === "completed" || b.status === "pending")} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
