import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export interface SitterStats {
  rating: number;
  reviewCount: number;
  completedBookings?: number;
  cancellationCount?: number;
}

interface SpecialBadge {
  id: string;
  label: string;
  emoji: string;
  className: string;
  title: string;
}

export function computeSpecialBadges(stats: SitterStats): SpecialBadge[] {
  const badges: SpecialBadge[] = [];

  if (stats.rating >= 4.9 && stats.reviewCount >= 5) {
    badges.push({
      id: "buenardog",
      label: "Buenardog",
      emoji: "🐕",
      className: "bg-pp-mint text-pp-green border-emerald-200",
      title: "Calificación 4.9+ con muchas reseñas — excelente",
    });
  }

  const completed = stats.completedBookings ?? 0;

  if (completed >= 50) {
    badges.push({
      id: "veteran",
      label: "Veterano/a",
      emoji: "🎖️",
      className: "bg-slate-100 text-slate-600 border-slate-200",
      title: "Más de 50 servicios completados",
    });
  }

  if (completed < 5 && stats.rating === 5.0 && stats.reviewCount >= 1) {
    badges.push({
      id: "newtalent",
      label: "Nuevo Talento",
      emoji: "⭐",
      className: "bg-violet-100 text-violet-700 border-violet-200",
      title: "Puntuación perfecta en sus primeros servicios",
    });
  }

  if (completed >= 10 && (stats.cancellationCount ?? 0) === 0) {
    badges.push({
      id: "superhost",
      label: "Superanfitrión",
      emoji: "🏠",
      className: "bg-blue-100 text-blue-700 border-blue-200",
      title: "Nunca canceló un servicio",
    });
  }

  return badges;
}

interface SitterSpecialBadgesProps {
  stats: SitterStats;
  maxBadges?: number;
  size?: "sm" | "md";
  className?: string;
}

export function SitterSpecialBadges({
  stats,
  maxBadges = 2,
  size = "sm",
  className,
}: SitterSpecialBadgesProps) {
  const badges = computeSpecialBadges(stats).slice(0, maxBadges);

  if (badges.length === 0) return null;

  return (
    <div className={cn("flex flex-wrap gap-1", className)}>
      {badges.map((badge) => (
        <Badge
          key={badge.id}
          className={cn(
            "border font-semibold",
            size === "sm" ? "text-[10px] px-1.5 py-0 h-4" : "text-xs px-2 py-0.5",
            badge.className
          )}
          title={badge.title}
        >
          {badge.emoji} {badge.label}
        </Badge>
      ))}
    </div>
  );
}
