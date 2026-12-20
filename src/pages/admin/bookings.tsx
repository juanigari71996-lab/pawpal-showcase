import { useState } from "react";
import { DataTable } from "@/components/admin/data-table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { 
  Search, 
  Calendar,
  MoreHorizontal, 
  Eye, 
  XCircle,
  CheckCircle2,
  Clock,
  AlertCircle,
  MapPin,
  DollarSign
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { useQuery } from "convex/react";
import { api } from "@convex/api";
import { Skeleton } from "@/components/ui/skeleton";

export default function AdminBookingsPage() {
  const [searchTerm, setSearchTerm] = useState("");
  const [activeTab, setActiveTab] = useState("all");
  const [selectedBooking, setSelectedBooking] = useState<any | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  const statusFilter = activeTab === "all" ? undefined : activeTab;

  const bookings = useQuery(api.admin.getAllBookings, { 
    status: statusFilter as any 
  });

  const filteredBookings = (bookings || []).filter(booking => {
    const matchesSearch = booking._id.toLowerCase().includes(searchTerm.toLowerCase()) || 
                         booking.owner?.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         booking.sitter?.name?.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesSearch;
  });

  if (bookings === undefined) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-4 w-96" />
        <div className="flex gap-4">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-72" />
        </div>
        <Skeleton className="h-[400px] w-full" />
      </div>
    );
  }

  const columns = [
    { header: "ID", cell: (booking: any) => booking._id.substring(0, 8) },
    { header: "Dueño", cell: (booking: any) => booking.owner?.name || "N/A" },
    { header: "Cuidador", cell: (booking: any) => booking.sitter?.name || "N/A" },
    { header: "Servicio", cell: (booking: any) => booking.service?.name || "N/A" },
    { 
      header: "Fecha/Hora", 
      cell: (booking: any) => (
        <div className="flex flex-col text-xs">
          <span className="font-medium">{booking.startDate ?? booking.date ?? "—"}</span>
          <span className="text-muted-foreground">{booking.startTime} - {booking.endTime}</span>
        </div>
      )
    },
    {
      header: "Estado",
      cell: (booking: any) => {
        const statusMap: Record<string, any> = {
          pending: { label: "Pendiente", className: "bg-amber-100 text-amber-700", icon: Clock },
          accepted: { label: "Aceptada", className: "bg-blue-100 text-blue-700", icon: Calendar },
          completed: { label: "Completada", className: "bg-emerald-100 text-emerald-700", icon: CheckCircle2 },
          cancelled: { label: "Cancelada", className: "bg-destructive/10 text-destructive", icon: XCircle },
          in_progress: { label: "En curso", className: "bg-purple-100 text-purple-700", icon: AlertCircle },
          declined: { label: "Rechazada", className: "bg-destructive/10 text-destructive", icon: XCircle },
        };
        const config = statusMap[booking.status] || { label: booking.status, className: "bg-pp-bg text-pp-muted", icon: Clock };
        return (
          <div className={`flex items-center gap-1.5 px-2 py-1 rounded-full text-xs font-medium w-fit ${config.className}`}>
            <config.icon className="h-3 w-3" />
            {config.label}
          </div>
        );
      }
    },
    { 
      header: "Monto", 
      cell: (booking: any) => (
        <span className="font-mono font-medium">$ {(booking.totalPrice ?? 0).toLocaleString("es-AR")}</span>
      )
    },
    {
      header: "Acciones",
      cell: (booking: any) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
            <Button variant="ghost" size="icon">
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Acciones</DropdownMenuLabel>
            <DropdownMenuItem onClick={() => { setSelectedBooking(booking); setIsDetailOpen(true); }}>
              <Eye className="mr-2 h-4 w-4" /> Ver Detalles
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-destructive" onClick={() => toast.info("Próximamente")}>
              <XCircle className="mr-2 h-4 w-4" /> Cancelar Reserva
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )
    }
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Gestión de Reservas</h1>
          <p className="text-muted-foreground mt-1">Supervisa y administra todas las reservas de la plataforma.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => toast.info("Reporte no disponible")}>
            Descargar Reporte
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-4 md:flex-row md:items-center justify-between">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full md:w-auto">
          <TabsList>
            <TabsTrigger value="all">Todas</TabsTrigger>
            <TabsTrigger value="pending">Pendientes</TabsTrigger>
            <TabsTrigger value="in_progress">En curso</TabsTrigger>
            <TabsTrigger value="completed">Completadas</TabsTrigger>
            <TabsTrigger value="cancelled">Canceladas</TabsTrigger>
          </TabsList>
        </Tabs>
        
        <div className="relative w-full md:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input 
            placeholder="Buscar por ID, dueño o cuidador..." 
            className="pl-9"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      <DataTable 
        columns={columns} 
        data={filteredBookings} 
        onRowClick={(booking) => { setSelectedBooking(booking); setIsDetailOpen(true); }}
        pagination={{
          currentPage: 1,
          totalPages: 1,
          onPageChange: () => {}
        }}
      />

      <Dialog open={isDetailOpen} onOpenChange={setIsDetailOpen}>
        <DialogContent className="sm:max-w-[600px]">
          <DialogHeader>
            <DialogTitle>Detalle de Reserva {selectedBooking?._id.substring(0, 8)}</DialogTitle>
            <DialogDescription>
              Información detallada sobre el servicio y estado del pago.
            </DialogDescription>
          </DialogHeader>
          
          {selectedBooking && (
            <div className="grid gap-6 py-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-8">
                <div className="space-y-4">
                  <div>
                    <h4 className="text-sm font-semibold text-muted-foreground uppercase mb-1">Dueño</h4>
                    <p className="font-medium">{selectedBooking.owner?.name || "N/A"}</p>
                    <p className="text-xs text-muted-foreground">{selectedBooking.owner?.email}</p>
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-muted-foreground uppercase mb-1">Cuidador</h4>
                    <p className="font-medium">{selectedBooking.sitter?.name || "N/A"}</p>
                    <p className="text-xs text-muted-foreground">{selectedBooking.sitter?.email}</p>
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-muted-foreground uppercase mb-1">Servicio</h4>
                    <Badge variant="secondary" className="bg-emerald-50 text-emerald-700 border-emerald-100">
                      {selectedBooking.service?.name || "N/A"}
                    </Badge>
                  </div>
                </div>
                <div className="space-y-4">
                  <div>
                    <h4 className="text-sm font-semibold text-muted-foreground uppercase mb-1">Fecha y Hora</h4>
                    <p className="font-medium flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-emerald-600" />
                      {new Date(selectedBooking.date).toLocaleDateString()} a las {selectedBooking.startTime}
                    </p>
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-muted-foreground uppercase mb-1">Ubicación</h4>
                    <p className="font-medium flex items-center gap-2">
                      <MapPin className="h-4 w-4 text-emerald-600" />
                      {selectedBooking.sitterProfile?.city || "No especificada"}
                    </p>
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-muted-foreground uppercase mb-1">Monto Total</h4>
                    <p className="text-lg font-bold flex items-center gap-1">
                      <DollarSign className="h-5 w-5 text-emerald-600" />
                      {(selectedBooking.totalPrice).toLocaleString("es-AR")}
                    </p>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-lg bg-muted/50 border space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-sm font-medium">Estado del Pago</span>
                  <Badge className={selectedBooking.status === "completed" ? "bg-emerald-500" : "bg-amber-500"}>
                    {selectedBooking.status === "completed" ? "Pagado" : "Pendiente"}
                  </Badge>
                </div>
                <div className="flex justify-between items-center text-xs text-muted-foreground">
                  <span>Plataforma Fee</span>
                  <span>${(selectedBooking.platformFee).toLocaleString("es-AR")}</span>
                </div>
              </div>

              <div className="space-y-2 text-center py-4 border rounded-lg border-dashed">
                <p className="text-sm text-muted-foreground">No hay mensajes recientes en esta reserva.</p>
                <Button variant="link" size="sm" onClick={() => toast.info("Chat no disponible")}>Ver hilo de mensajes</Button>
              </div>
            </div>
          )}

          <DialogFooter className="flex sm:justify-between gap-2">
            <Button variant="outline" className="text-destructive border-destructive hover:bg-destructive/10" onClick={() => toast.info("Próximamente")}>
              Cancelar y Reembolsar
            </Button>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setIsDetailOpen(false)}>Cerrar</Button>
              <Button className="bg-emerald-600" onClick={() => toast.info("Próximamente")}>Contactar Soporte</Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
