import { useQuery } from "convex/react";
import { api } from "@convex/api";
import { Id } from "@convex/dataModel";
import { Star, ChevronDown, ChevronUp, AlertTriangle } from "lucide-react";
import { useState } from "react";
import { ALERT_TAG_IDS, getTagColor, getTagLabel } from "@/lib/dog-tags-config";
import { cn } from "@/lib/utils";

const TAG_BG: Record<string, string> = {
  emerald: "bg-emerald-50 text-emerald-700",
  blue: "bg-blue-50 text-blue-700",
  amber: "bg-amber-50 text-amber-700",
  red: "bg-red-50 text-red-700",
};

function formatRelativeDate(ts: number): string {
  const diff = Date.now() - ts;
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  if (days === 0) return "Hoy";
  if (days === 1) return "Ayer";
  if (days < 30) return `Hace ${days} dias`;
  const months = Math.floor(days / 30);
  return months === 1 ? "Hace 1 mes" : `Hace ${months} meses`;
}

export function PetRatingsSummary({ petId }: { petId: Id<"pets"> }) {
  const data = useQuery(api.petRatings.getPetRatings, { petId });
  const [showComments, setShowComments] = useState(false);

  if (data === undefined) return null; // loading
  if (data === null) return null; // no access
  if (data.totalRatings === 0) {
    return <p className="text-xs text-pp-muted italic">Sin calificaciones previas</p>;
  }

  const sortedTags = Object.entries(data.tagCounts)
    .sort(([, a], [, b]) => b - a);

  const comments = data.ratings
    .filter((r) => r.comment)
    .sort((a, b) => b.createdAt - a.createdAt);

  const hasAlerts = sortedTags.some(([tag]) => ALERT_TAG_IDS.has(tag));

  return (
    <div className="space-y-2">
      {/* Average + count */}
      <div className="flex items-center gap-2">
        <div className="flex">
          {[1, 2, 3, 4, 5].map((star) => (
            <Star
              key={star}
              className={cn(
                "w-3.5 h-3.5",
                data.averageRating >= star
                  ? "text-amber-400 fill-amber-400"
                  : data.averageRating >= star - 0.5
                    ? "text-amber-400 fill-amber-200"
                    : "text-gray-300"
              )}
            />
          ))}
        </div>
        <span className="text-xs font-semibold text-pp-text">{data.averageRating.toFixed(1)}</span>
        <span className="text-xs text-pp-muted">
          {data.totalRatings} calificaci{data.totalRatings === 1 ? "ón" : "ones"} de cuidadores
        </span>
        {hasAlerts && <AlertTriangle className="w-3.5 h-3.5 text-red-500" />}
      </div>

      {/* Tag chips */}
      {sortedTags.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {sortedTags.map(([tag, count]) => {
            const color = getTagColor(tag);
            const isAlert = ALERT_TAG_IDS.has(tag);
            return (
              <span
                key={tag}
                className={cn(
                  "px-2 py-0.5 rounded-full text-[10px] font-medium",
                  TAG_BG[color] || "bg-gray-50 text-gray-600",
                  isAlert && "ring-1 ring-red-300"
                )}
              >
                {getTagLabel(tag)}{count > 1 ? ` x${count}` : ""}
              </span>
            );
          })}
        </div>
      )}

      {/* Collapsible comments */}
      {comments.length > 0 && (
        <div>
          <button
            onClick={() => setShowComments(!showComments)}
            className="flex items-center gap-1 text-xs text-pp-muted hover:text-pp-text transition-colors"
          >
            {showComments ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            {comments.length} comentario{comments.length > 1 ? "s" : ""}
          </button>
          {showComments && (
            <div className="mt-2 space-y-2">
              {comments.map((r, i) => (
                <div key={i} className="text-xs bg-pp-bg rounded-lg p-2.5">
                  <p className="text-pp-text italic">"{r.comment}"</p>
                  <p className="text-pp-muted mt-1">Un cuidador — {formatRelativeDate(r.createdAt)}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
