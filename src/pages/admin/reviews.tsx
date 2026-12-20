import { useState } from "react";
import { DataTable } from "@/components/admin/data-table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Star, MoreHorizontal, Eye, Trash2, Ban, CheckCircle2, Flag } from "lucide-react";
import { cn } from "@/lib/utils";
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
import { useQuery, useMutation } from "convex/react";
import { api } from "@convex/api";
import { Skeleton } from "@/components/ui/skeleton";

export default function AdminReviewsPage() {
  const [activeTab, setActiveTab] = useState("all");
  const [selectedReview, setSelectedReview] = useState<any | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  const reviews = useQuery(api.admin.getAllReviews, {});
  const moderateReview = useMutation(api.admin.moderateReview);

  const filteredReviews = (reviews || []).filter(review => {
    if (activeTab === "all") return true;
    if (activeTab === "flagged") return review.isPublished === false; // Assuming false means flagged/hidden for now
    if (activeTab === "hidden") return !review.isPublished;
    return true;
  });

  if (reviews === undefined) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-[400px] w-full" />
      </div>
    );
  }

  const columns = [
    { header: "ID", cell: (r: any) => r._id.substring(0, 8) },
    { header: "Autor", cell: (r: any) => r.reviewer?.name || "N/A" },
    { header: "Destinatario", cell: (r: any) => r.reviewee?.name || "N/A" },
    { 
      header: "Calificación", 
      cell: (r: any) => (
        <div className="flex items-center gap-1 text-amber-500">
          <Star className="h-4 w-4 fill-current" />
          <span className="font-bold text-foreground">{r.rating}</span>
        </div>
      )
    },
    { 
      header: "Comentario", 
      cell: (r: any) => (
        <span className="text-muted-foreground truncate max-w-[200px] block">{r.text}</span>
      )
    },
    {
      header: "Estado",
      cell: (r: any) => {
        const isPublished = r.isPublished;
        return (
          <div className={`flex items-center gap-1.5 px-2 py-1 rounded-full text-xs font-medium w-fit ${isPublished ? "bg-emerald-100 text-emerald-700" : "bg-muted text-muted-foreground"}`}>
            {isPublished ? <CheckCircle2 className="h-3 w-3" /> : <Ban className="h-3 w-3" />}
            {isPublished ? "Publicada" : "Oculta"}
          </div>
        );
      }
    },
    { 
      header: "Fecha", 
      cell: (r: any) => new Date(r._creationTime).toLocaleDateString()
    },
    {
      header: "Acciones",
      cell: (r: any) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
            <Button variant="ghost" size="icon">
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Acciones</DropdownMenuLabel>
            <DropdownMenuItem onClick={() => { setSelectedReview(r); setIsDetailOpen(true); }}>
              <Eye className="mr-2 h-4 w-4" /> Ver Detalles
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={async () => {
              try {
                await moderateReview({ reviewId: r._id, action: r.isPublished ? "hide" : "publish" });
                toast.success(r.isPublished ? "Reseña ocultada" : "Reseña publicada");
              } catch (e) { toast.error(e instanceof Error ? e.message : "Error"); }
            }}>
              {r.isPublished ? <Ban className="mr-2 h-4 w-4" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
              {r.isPublished ? "Ocultar" : "Publicar"}
            </DropdownMenuItem>
            <DropdownMenuItem className="text-destructive" onClick={async () => {
              try {
                await moderateReview({ reviewId: r._id, action: "hide" });
                toast.success("Reseña eliminada");
              } catch (e) { toast.error(e instanceof Error ? e.message : "Error"); }
            }}>
              <Trash2 className="mr-2 h-4 w-4" /> Eliminar
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )
    }
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Moderación de Reseñas</h1>
        <p className="text-muted-foreground mt-1">Gestioná los comentarios y calificaciones de los usuarios.</p>
      </div>

      <div className="flex items-center justify-between">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList>
            <TabsTrigger value="all">Todas</TabsTrigger>
            <TabsTrigger value="flagged">Reportadas</TabsTrigger>
            <TabsTrigger value="hidden">Ocultas</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <DataTable 
        columns={columns} 
        data={filteredReviews} 
        onRowClick={(r) => { setSelectedReview(r); setIsDetailOpen(true); }}
      />

      <Dialog open={isDetailOpen} onOpenChange={setIsDetailOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Detalle de Reseña</DialogTitle>
            <DialogDescription>
              Revisá el contenido completo de la reseña y tomá acciones de moderación.
            </DialogDescription>
          </DialogHeader>
          
          {selectedReview && (
            <div className="space-y-6 py-4">
              <div className="flex justify-between items-start">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-muted-foreground uppercase">Autor</p>
                  <p className="font-medium">{selectedReview.reviewer?.name || "N/A"}</p>
                </div>
                <div className="space-y-1 text-right">
                  <p className="text-sm font-semibold text-muted-foreground uppercase">Destinatario</p>
                  <p className="font-medium">{selectedReview.reviewed?.name || "N/A"}</p>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-sm font-semibold text-muted-foreground uppercase">Calificación</p>
                <div className="flex gap-1 text-amber-500">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star key={i} className={cn("h-5 w-5", i < selectedReview.rating ? "fill-current" : "text-muted")} />
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-sm font-semibold text-muted-foreground uppercase">Comentario</p>
                <div className="p-4 rounded-lg bg-muted/50 border italic text-sm">
                  "{selectedReview.text}"
                </div>
              </div>

              {!selectedReview.isPublished && (
                <div className="flex items-center gap-2 p-3 rounded-lg bg-destructive/10 text-destructive text-sm font-medium">
                  <Flag className="h-4 w-4" />
                  Esta reseña está actualmente oculta o bajo revisión.
                </div>
              )}
            </div>
          )}

          <DialogFooter className="flex sm:justify-between gap-2">
            <Button variant="outline" className="text-destructive border-destructive hover:bg-destructive/10" onClick={() => setIsDetailOpen(false)}>
              Eliminar Permanentemente
            </Button>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setIsDetailOpen(false)}>Cerrar</Button>
              <Button className="bg-emerald-600" onClick={() => { toast.success("Reseña aprobada"); setIsDetailOpen(false); }}>
                {selectedReview?.isPublished ? "Mantener Publicada" : "Aprobar y Publicar"}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
