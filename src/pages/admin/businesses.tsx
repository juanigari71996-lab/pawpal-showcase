import { useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@convex/api";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { CheckCircle2, XCircle, ChevronDown, ChevronUp, Clock, Store } from "lucide-react";
import { AdminTiendas } from "@/components/admin/admin-tiendas";
import { TIPOS_NEGOCIO } from "@/lib/tienda";

type FilterStatus = "all" | "pending" | "approved" | "rejected";

const STATUS_LABELS: Record<string, string> = {
  pending: "Pendiente",
  approved: "Aprobado",
  rejected: "Rechazado",
};

const STATUS_COLORS: Record<string, string> = {
  pending: "bg-amber-100 text-amber-700 border-amber-200",
  approved: "bg-pp-mint text-pp-green border-pp-green/20",
  rejected: "bg-rose-50 text-rose-600 border-rose-200",
};

const BUSINESS_TYPE_LABELS: Record<string, string> = { ...TIPOS_NEGOCIO, other: "Otro" };

export default function AdminBusinesses() {
  const applications = useQuery(api.businesses.getAllBusinessApplications);
  const approveApp = useMutation(api.businesses.approveBusinessApplication);
  const rejectApp = useMutation(api.businesses.rejectBusinessApplication);

  const [filter, setFilter] = useState<FilterStatus>("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState("");
  const [processingId, setProcessingId] = useState<string | null>(null);

  const filtered = applications?.filter((a) => {
    if (filter === "all") return true;
    return a.status === filter;
  });

  const handleApprove = async (id: string) => {
    setProcessingId(id);
    try {
      await approveApp({ applicationId: id as any });
      toast.success("Negocio aprobado y verificado");
    } catch (err: any) {
      toast.error(err.message ?? "Error al aprobar");
    } finally {
      setProcessingId(null);
    }
  };

  const openRejectDialog = (id: string) => {
    setRejectingId(id);
    setRejectNote("");
    setRejectDialogOpen(true);
  };

  const handleReject = async () => {
    if (!rejectingId || !rejectNote.trim()) return;
    setProcessingId(rejectingId);
    try {
      await rejectApp({ applicationId: rejectingId as any, adminNote: rejectNote });
      toast.success("Solicitud rechazada");
      setRejectDialogOpen(false);
    } catch (err: any) {
      toast.error(err.message ?? "Error al rechazar");
    } finally {
      setProcessingId(null);
    }
  };

  const pendingCount = applications?.filter((a) => a.status === "pending").length ?? 0;

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Store className="h-6 w-6 text-emerald-600" />
        <h1 className="text-2xl font-bold text-pp-text">Negocios</h1>
        {pendingCount > 0 && (
          <span className="bg-amber-500 text-white text-xs font-bold px-2 py-0.5 rounded-full">
            {pendingCount} pendiente{pendingCount !== 1 ? "s" : ""}
          </span>
        )}
      </div>

      {/* Filter tabs */}
      <div className="flex gap-2 flex-wrap">
        {(["all", "pending", "approved", "rejected"] as FilterStatus[]).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-4 py-1.5 rounded-full text-sm font-semibold border transition-colors ${
              filter === f
                ? "bg-emerald-600 text-white border-emerald-600"
                : "bg-white text-pp-muted border-pp-border hover:border-emerald-400"
            }`}
          >
            {f === "all" ? "Todos" : STATUS_LABELS[f]}
            {f === "pending" && pendingCount > 0 && (
              <span className="ml-1.5 bg-amber-500 text-white text-xs rounded-full px-1.5 py-px">
                {pendingCount}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Applications list */}
      {!filtered ? (
        <div className="text-center py-16 text-pp-muted">Cargando…</div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 text-pp-muted">No hay solicitudes.</div>
      ) : (
        <div className="space-y-3">
          {filtered.map((app) => {
            const isExpanded = expandedId === app._id;
            const typeLabel = BUSINESS_TYPE_LABELS[app.businessType] ?? app.businessType;
            const submittedDate = new Date(app.submittedAt).toLocaleDateString("es-AR", {
              day: "numeric",
              month: "short",
              year: "numeric",
            });

            return (
              <div
                key={app._id}
                className="bg-white rounded-2xl border border-pp-border overflow-hidden"
              >
                {/* Row */}
                <div
                  className="flex items-center gap-4 p-4 cursor-pointer hover:bg-pp-bg transition-colors"
                  onClick={() => setExpandedId(isExpanded ? null : app._id)}
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-pp-text truncate">{app.businessName}</span>
                      <span
                        className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${STATUS_COLORS[app.status]}`}
                      >
                        {STATUS_LABELS[app.status]}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 mt-1 text-xs text-pp-muted">
                      <span>{typeLabel}</span>
                      <span>·</span>
                      <span>{app.contactEmail}</span>
                      <span>·</span>
                      <span className="flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {submittedDate}
                      </span>
                    </div>
                  </div>
                  <div className="shrink-0">
                    {isExpanded ? (
                      <ChevronUp className="h-4 w-4 text-pp-muted" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-pp-muted" />
                    )}
                  </div>
                </div>

                {/* Expanded details */}
                {isExpanded && (
                  <div className="border-t border-pp-border p-4 space-y-4 bg-pp-bg">
                    <div className="grid grid-cols-2 gap-3 text-sm">
                      <Detail label="Nombre" value={app.businessName} />
                      <Detail label="Tipo" value={typeLabel} />
                      <Detail label="Email" value={app.contactEmail} />
                      <Detail label="Teléfono" value={app.contactPhone} />
                      {app.website && <Detail label="Sitio web" value={app.website} />}
                    </div>
                    <div>
                      <p className="text-xs font-medium text-pp-muted uppercase tracking-wide mb-1">
                        Descripción
                      </p>
                      <p className="text-sm text-pp-text leading-relaxed">{app.description}</p>
                    </div>

                    {app.adminNote && (
                      <div className="bg-amber-50 border border-amber-200 rounded-xl p-3">
                        <p className="text-xs font-bold text-amber-700 mb-1">Nota admin</p>
                        <p className="text-sm text-amber-800">{app.adminNote}</p>
                      </div>
                    )}

                    {app.status === "pending" && (
                      <div className="flex gap-3 pt-2">
                        <Button
                          onClick={() => handleApprove(app._id)}
                          disabled={processingId === app._id}
                          className="gap-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Aprobar
                        </Button>
                        <Button
                          onClick={() => openRejectDialog(app._id)}
                          disabled={processingId === app._id}
                          variant="outline"
                          className="gap-2 rounded-full text-rose-600 border-rose-200 hover:bg-rose-50 hover:border-rose-400 font-bold"
                        >
                          <XCircle className="h-4 w-4" />
                          Rechazar
                        </Button>
                      </div>
                    )}

                    {app.status !== "pending" && app.reviewedAt && (
                      <p className="text-xs text-pp-muted">
                        Revisado el{" "}
                        {new Date(app.reviewedAt).toLocaleDateString("es-AR")}
                        {app.reviewedBy && ` por ${app.reviewedBy}`}
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Reject dialog */}
      <Dialog open={rejectDialogOpen} onOpenChange={setRejectDialogOpen}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Rechazar solicitud</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <p className="text-sm text-pp-muted">
              Indicá el motivo del rechazo. El solicitante recibirá este mensaje por email.
            </p>
            <Textarea
              value={rejectNote}
              onChange={(e) => setRejectNote(e.target.value)}
              placeholder="Ej: La descripción no cumple con los requisitos mínimos…"
              rows={4}
              className="rounded-xl"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectDialogOpen(false)} className="rounded-full">
              Cancelar
            </Button>
            <Button
              onClick={handleReject}
              disabled={!rejectNote.trim() || !!processingId}
              className="rounded-full bg-rose-600 hover:bg-rose-700 text-white font-bold gap-2"
            >
              <XCircle className="h-4 w-4" />
              Rechazar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Tienda fase 1 (23/11) */}
      <AdminTiendas />
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-medium text-pp-muted uppercase tracking-wide">{label}</p>
      <p className="text-sm text-pp-text font-medium truncate">{value}</p>
    </div>
  );
}
