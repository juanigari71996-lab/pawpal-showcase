import { useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@convex/api";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { Id } from "@convex/dataModel";
import { Check, Clock, AlertTriangle, ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";
import { useNavigate } from "react-router";

const REASON_STYLES: Record<string, { label: string; color: string }> = {
  Spam: { label: "Spam", color: "bg-amber-50 text-amber-700" },
  "Acoso o lenguaje ofensivo": { label: "Acoso", color: "bg-red-50 text-red-700" },
  "Contenido inapropiado": { label: "Inapropiado", color: "bg-orange-50 text-orange-700" },
  "Estafa o fraude": { label: "Estafa", color: "bg-rose-50 text-rose-700" },
  Otro: { label: "Otro", color: "bg-pp-bg text-pp-muted" },
};

export default function AdminReportsPage() {
  const reports = useQuery(api.admin.getUserReports);
  const resolveReport = useMutation(api.admin.resolveReport);
  const navigate = useNavigate();
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "resolved">("all");

  if (reports === undefined) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-48" />
        <div className="space-y-3">
          {Array(4).fill(0).map((_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}
        </div>
      </div>
    );
  }

  const filtered = reports.filter((r) => {
    if (statusFilter === "pending") return !r.resolved;
    if (statusFilter === "resolved") return r.resolved;
    return true;
  });

  const pendingCount = reports.filter((r) => !r.resolved).length;

  const handleResolve = async (id: Id<"userReports">) => {
    try {
      await resolveReport({ reportId: id });
      toast.success("Reporte marcado como resuelto");
    } catch {
      toast.error("Error al actualizar");
    }
  };

  const formatDate = (ts: number) => {
    const d = new Date(ts);
    return d.toLocaleDateString("es-AR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-pp-text" style={{ fontFamily: "'Instrument Serif', serif" }}>
          Reportes de usuarios ({reports.length})
        </h1>
        <p className="text-sm text-pp-muted mt-1">Reportes enviados por usuarios sobre otros usuarios</p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        {([
          { v: "all" as const, l: "Todos" },
          { v: "pending" as const, l: "Pendientes" },
          { v: "resolved" as const, l: "Resueltos" },
        ]).map((f) => (
          <button
            key={f.v}
            onClick={() => setStatusFilter(f.v)}
            className={cn(
              "px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors",
              statusFilter === f.v ? "bg-pp-green text-white border-pp-green" : "bg-white text-pp-muted border-pp-border/60 hover:border-pp-green"
            )}
          >
            {f.l}
            {f.v === "pending" && pendingCount > 0 && (
              <span className="ml-1.5 bg-white/20 px-1.5 py-0.5 rounded-full text-[10px]">
                {pendingCount}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Reports list */}
      {filtered.length === 0 ? (
        <div className="text-center py-12 text-pp-muted text-sm">No hay reportes</div>
      ) : (
        <div className="space-y-3">
          {filtered
            .sort((a, b) => b.createdAt - a.createdAt)
            .map((report) => {
              const reasonStyle = REASON_STYLES[report.reason] ?? REASON_STYLES["Otro"];
              return (
                <div
                  key={report._id}
                  className="bg-white rounded-2xl border border-pp-border/40 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={cn("text-[10px] font-bold px-2 py-0.5 rounded-full", reasonStyle.color)}>
                          {reasonStyle.label}
                        </span>
                        <span className={cn(
                          "text-[10px] font-bold px-2 py-0.5 rounded-full",
                          report.resolved ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"
                        )}>
                          {report.resolved ? "Resuelto" : "Pendiente"}
                        </span>
                      </div>
                      <p className="text-sm text-pp-text mt-2">
                        <span className="font-semibold">{report.reporterName}</span>
                        {report.reporterEmail && <span className="text-pp-muted"> ({report.reporterEmail})</span>}
                        {" reporto a "}
                        <span className="font-semibold">{report.reportedName}</span>
                        {report.reportedEmail && <span className="text-pp-muted"> ({report.reportedEmail})</span>}
                      </p>
                      <p className="text-xs text-pp-muted mt-1">Motivo: {report.reason}</p>
                      {report.comment && (
                        <p className="text-xs text-pp-muted mt-1 italic">"{report.comment}"</p>
                      )}
                      <div className="flex items-center gap-1 text-[10px] text-pp-muted mt-2">
                        <Clock className="w-3 h-3" />
                        {formatDate(report.createdAt)}
                        {report.resolvedAt && (
                          <span className="ml-2">Resuelto: {formatDate(report.resolvedAt)}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1 border-t border-pp-border/30">
                    <button
                      onClick={() => navigate(`/admin/users`)}
                      className="flex items-center gap-1.5 text-xs font-semibold text-pp-green hover:underline"
                    >
                      <ExternalLink className="w-3 h-3" />
                      Ver usuario reportado
                    </button>
                    {!report.resolved && (
                      <button
                        onClick={() => handleResolve(report._id)}
                        className="ml-auto flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 rounded-full transition-colors"
                      >
                        <Check className="w-3 h-3" />
                        Marcar resuelto
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
        </div>
      )}
    </div>
  );
}
