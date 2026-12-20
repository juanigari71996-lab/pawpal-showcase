import { Star, MapPin, Shield, Award } from "lucide-react";
import { LiquidHeart } from "@/components/ui/liquid-heart";
import { Link } from "react-router";
import { useQuery, useMutation } from "convex/react";
import { api } from "@convex/api";
import { useAuthenticatedUser } from "@/lib/mock-user";
import { toast } from "sonner";
import { Id } from "@convex/dataModel";
import { cn } from "@/lib/utils";
import { useState } from "react";
import { useFormatPriceIn } from "@/lib/currency-context";
import { currencyForCity } from "@/lib/cities";
// Old sitter-special-badges removed — badges now come from sitterBadges table

interface SitterCardProps {
  id: string;
  name: string;
  city: string;
  rating: number;
  reviews: number;
  price: number | null;
  services: string[];
  badges: string[];
  badge?: string;
  dynamicBadges?: { name: string; emoji?: string; color: string }[];
  showFavoriteButton?: boolean;
  coverImage?: string;
  completedBookings?: number;
  distance?: number | null;
}

function meritBadgeConfig(badge?: string) {
  switch (badge) {
    case "bronce": return { label: "Bronce", icon: "text-amber-600 bg-amber-50 border-amber-200" };
    case "plata": return { label: "Plata", icon: "text-slate-600 bg-slate-50 border-slate-200" };
    case "oro": return { label: "Oro", icon: "text-yellow-700 bg-yellow-50 border-yellow-200" };
    case "elite": return { label: "Elite", icon: "text-violet-700 bg-violet-50 border-violet-200" };
    default: return null;
  }
}

export function SitterCard({
  id,
  name,
  city,
  rating,
  reviews,
  price,
  services,
  badges,
  badge,
  dynamicBadges,
  showFavoriteButton = true,
  coverImage,
  completedBookings,
  distance,
}: SitterCardProps) {
  const { userId, isOwner } = useAuthenticatedUser();
  const formatPrice = useFormatPriceIn(currencyForCity(city));
  const [isTogglingFavorite, setIsTogglingFavorite] = useState(false);
  const [heartPop, setHeartPop] = useState(false);

  const isFavorite = useQuery(
    api.favorites.isFavorite,
    userId && isOwner && showFavoriteButton
      ? { ownerId: userId, sitterId: id as Id<"users"> }
      : "skip"
  );
  const addFavorite = useMutation(api.favorites.addFavorite);
  const removeFavorite = useMutation(api.favorites.removeFavorite);

  const handleToggleFavorite = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!userId || !isOwner || isTogglingFavorite) return;
    setIsTogglingFavorite(true);
    try {
      if (isFavorite) {
        await removeFavorite({ ownerId: userId, sitterId: id as Id<"users"> });
        toast.success("Eliminado de favoritos");
      } else {
        await addFavorite({ ownerId: userId, sitterId: id as Id<"users"> });
        toast.success("Guardado en favoritos");
        setHeartPop(true);
        setTimeout(() => setHeartPop(false), 500);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error al actualizar favoritos");
    } finally {
      setIsTogglingFavorite(false);
    }
  };

  const meritConfig = meritBadgeConfig(badge);

  return (
    <Link
      to={`/sitter/${id}`}
      className={cn(
        "group block rounded-2xl overflow-hidden transition-all duration-300",
        "hover:-translate-y-1 hover:shadow-[0_12px_40px_-8px_rgba(0,0,0,0.12)]"
      )}
    >
      {/* Image */}
      <div className="relative aspect-[4/3] bg-gradient-to-br from-pp-mint to-emerald-100 overflow-hidden">
        {coverImage ? (
          <img
            src={coverImage}
            alt={name}
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
            width={400}
            height={300}
            loading="lazy"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="w-20 h-20 rounded-full bg-white/80 backdrop-blur-sm flex items-center justify-center">
              <span className="text-3xl font-black text-pp-green">{name[0]}</span>
            </div>
          </div>
        )}

        {/* Gradient overlay at bottom for readability */}
        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/30 to-transparent" />

        {/* Rating pill on image */}
        {rating > 0 && (
          <div className="absolute bottom-3 left-3 flex items-center gap-1.5 bg-white/95 backdrop-blur-sm rounded-lg px-2.5 py-1.5 shadow-sm">
            <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
            <span className="text-sm font-bold text-pp-text">{rating.toFixed(1)}</span>
            <span className="text-xs text-pp-muted">({reviews})</span>
          </div>
        )}

        {/* Top-right badges */}
        <div className="absolute top-3 right-3 flex flex-col gap-1.5">
          {badges.includes("verified") && (
            <span className="inline-flex items-center gap-1 bg-white/95 backdrop-blur-sm text-pp-green text-[11px] font-bold px-2.5 py-1 rounded-full shadow-sm">
              <Shield className="w-3 h-3" /> Verificado
            </span>
          )}
          {badges.includes("top-rated") && (
            <span className="inline-flex items-center gap-1 bg-amber-50/95 backdrop-blur-sm text-amber-700 text-[11px] font-bold px-2.5 py-1 rounded-full shadow-sm">
              <Award className="w-3 h-3" /> Muy bien valorado
            </span>
          )}
        </div>

        {/* Favorite button */}
        {showFavoriteButton && isOwner && (
          <button
            onClick={handleToggleFavorite}
            disabled={isTogglingFavorite}
            aria-label={isFavorite ? "Quitar de favoritos" : "Guardar en favoritos"}
            aria-pressed={!!isFavorite}
            className={cn(
              "absolute top-3 left-3 z-10 rounded-full p-2.5 shadow-md transition-all duration-200",
              "hover:scale-110 active:scale-90",
              isFavorite
                ? "bg-white text-rose-500"
                : "bg-white/80 backdrop-blur-sm text-pp-muted hover:text-rose-500 hover:bg-white"
            )}
          >
            <LiquidHeart filled={isFavorite} className={cn(
              "h-[18px] w-[18px] transition-transform duration-300",
              heartPop && "scale-[1.25]"
            )} />
          </button>
        )}
      </div>

      {/* Content */}
      <div className="p-4 bg-white border-x border-b border-pp-border/60 rounded-b-2xl">
        {/* Name + Location */}
        <div className="flex items-start justify-between gap-2 mb-2.5">
          <div className="min-w-0">
            <h3 className="font-bold text-[17px] text-pp-text truncate group-hover:text-pp-green transition-colors">
              {name}
            </h3>
            <p className="flex items-center gap-1 text-sm text-pp-muted mt-0.5">
              <MapPin className="w-3 h-3 shrink-0" />
              <span className="truncate">{city || "Argentina"}</span>
              {distance != null && <span className="text-pp-green font-semibold shrink-0">· {distance} km</span>}
            </p>
          </div>
          {meritConfig && (
            <span className={cn("shrink-0 text-[10px] font-bold border rounded-full px-2 py-0.5", meritConfig.icon)}>
              {meritConfig.label}
            </span>
          )}
        </div>

        {/* Services */}
        <div className="flex flex-wrap gap-1 mb-3">
          {services.slice(0, 3).map((service) => (
            <span
              key={service}
              className="text-xs text-pp-muted bg-pp-bg rounded-md px-2 py-0.5"
            >
              {service}
            </span>
          ))}
          {services.length > 3 && (
            <span className="text-xs text-pp-muted bg-pp-bg rounded-md px-2 py-0.5">
              +{services.length - 3}
            </span>
          )}
        </div>

        {dynamicBadges && dynamicBadges.length > 0 && (
          <div className="flex flex-wrap gap-1 mb-3">
            {dynamicBadges.slice(0, 3).map((b, i) => (
              <span
                key={i}
                className="inline-flex items-center gap-0.5 text-[9px] font-medium px-1.5 py-0.5 rounded-full text-white"
                style={{ background: b.color }}
              >
                {b.emoji && <span>{b.emoji}</span>}
                {b.name}
              </span>
            ))}
          </div>
        )}

        {/* Price */}
        <div className="flex items-baseline gap-1 pt-2.5 border-t border-pp-border/40">
          {price != null && price > 0 ? (
            <>
              <span className="text-xs text-pp-muted">Desde</span>
              <span className="text-lg font-black text-pp-green">{formatPrice(price)}</span>
            </>
          ) : (
            <span className="text-sm text-pp-muted">Consultar precio</span>
          )}
        </div>
      </div>
    </Link>
  );
}
