import { useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@convex/api";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { Id } from "@convex/dataModel";
import { Check, Eye, Flag, Globe, Mail, Clock } from "lucide-react";
import { cn } from "@/lib/utils";

const TYPE_LABELS: Record<string, { label: string; color: string }> = {
  error: { label: "Error", color: "bg-red-50 text-red-700" },
  bug: { label: "Bug", color: "bg-amber-50 text-amber-700" },
  suggestion: { label: "Sugerencia", color: "bg-blue-50 text-blue-700" },
  other: { label: "Otro", color: "bg-pp-bg text-pp-muted" },
};

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  new: { label: "Nuevo", color: "bg-red-50 text-red-700" },
  reviewed: { label: "Revisado", color: "bg-amber-50 text-amber-700" },
  resolved: { label: "Resuelto", color: "bg-emerald-50 text-emerald-700" },
};

export default function AdminFeedbackPage() {
  const feedbacks = useQuery(api.feedback.getAllFeedback);
  const updateStatus = useMutation(api.feedback.updateFeedbackStatus);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");

  if (feedbacks === undefined) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-48" />
        <div className="space-y-3">
          {Array(4).fill(0).map((_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}
        </div>
      </div>
    );
  }

  const filtered = feedbacks.filter((f) => {
    if (statusFilter !== "all" && f.status !== statusFilter) return false;
    if (typeFilter !== "all" && f.type !== typeFilter) return false;
    return true;
  });

  const handleStatus = async (id: Id<"feedbacks">, status: "reviewed" | "resolved") => {
    try {
      await updateStatus({ feedbackId: id, status });
      toast.success(status === "reviewed" ? "Marcado como revisado" : "Marcado como resuelto");
    } catch {
      toast.error("Error al actualizar");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-pp-text" style={{ fontFamily: "'Instrument Serif', serif" }}>
          Feedback ({feedbacks.length})
        </h1>
        <p className="text-sm text-pp-muted mt-1">Comentarios y reportes de usuarios</p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        {[{ v: "all", l: "Todos" }, { v: "new", l: "Nuevos" }, { v: "reviewed", l: "Revisados" }, { v: "resolved", l: "Resueltos" }].map((f) => (
          <button
            key={f.v}
            onClick={() => setStatusFilter(f.v)}
            className={cn(
              "px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors",
              statusFilter === f.v ? "bg-pp-green text-white border-pp-green" : "bg-white text-pp-muted border-pp-border/60 hover:border-pp-green"
            )}
          >
            {f.l}
            {f.v === "new" && feedbacks.filter((x) => x.status === "new").length > 0 && (
              <span className="ml-1.5 bg-white/20 px-1.5 py-0.5 rounded-full text-[10px]">
                {feedbacks.filter((x) => x.status === "new").length}
              </span>
            )}
          </button>
        ))}
        <div className="w-px bg-pp-border/40 mx-1" />
        {[{ v: "all", l: "Todos tipos" }, { v: "error", l: "Errores" }, { v: "bug", l: "Bugs" }, { v: "suggestion", l: "Sugerencias" }].map((f) => (
          <button
            key={f.v}
            onClick={() => setTypeFilter(f.v)}
            className={cn(
              "px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors",
              typeFilter === f.v ? "bg-pp-text text-white border-pp-text" : "bg-white text-pp-muted border-pp-border/60 hover:border-pp-text"
            )}
          >
            {f.l}
          </button>
        ))}
      </div>

      {/* List */}
      {filtered.length === 0 ? (
        <div className="text-center py-16 text-pp-muted">
          <Flag className="w-8 h-8 mx-auto mb-3 opacity-30" />
          <p className="font-semibold">Sin feedback en esta categoria</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((f) => {
            const typeCfg = TYPE_LABELS[f.type] || TYPE_LABELS.other;
            const statusCfg = STATUS_LABELS[f.status] || STATUS_LABELS.new;
            return (
              <div key={f._id} className="bg-white rounded-2xl border border-pp-border/60 p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={cn("text-[11px] font-bold px-2 py-0.5 rounded-full", typeCfg.color)}>{typeCfg.label}</span>
                    <span className={cn("text-[11px] font-bold px-2 py-0.5 rounded-full", statusCfg.color)}>{statusCfg.label}</span>
                  </div>
                  <span className="text-[11px] text-pp-muted flex items-center gap-1 shrink-0">
                    <Clock className="w-3 h-3" />
                    {new Date(f.createdAt).toLocaleDateString()}
                  </span>
                </div>

                <p className="text-sm text-pp-text leading-relaxed">{f.description}</p>

                <div className="flex flex-wrap items-center gap-3 text-xs text-pp-muted">
                  <span className="flex items-center gap-1"><Globe className="w-3 h-3" /> {f.page}</span>
                  {f.email && <span className="flex items-center gap-1"><Mail className="w-3 h-3" /> {f.email}</span>}
                </div>

                {f.status !== "resolved" && (
                  <div className="flex gap-2 pt-1">
                    {f.status === "new" && (
                      <Button size="sm" variant="outline" className="rounded-xl text-xs h-8 border-pp-border/60" onClick={() => handleStatus(f._id, "reviewed")}>
                        <Eye className="w-3 h-3 mr-1.5" /> Revisado
                      </Button>
                    )}
                    <Button size="sm" className="rounded-xl text-xs h-8 bg-pp-green hover:bg-pp-dark" onClick={() => handleStatus(f._id, "resolved")}>
                      <Check className="w-3 h-3 mr-1.5" /> Resolver
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
