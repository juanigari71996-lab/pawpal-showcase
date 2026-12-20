import { Link } from "react-router";
import { BadgeCheck, MapPin, Star, Store, ArrowRight, ShoppingBag } from "lucide-react";
import { useCurrency } from "@/lib/currency-context";
import { TIPOS_NEGOCIO } from "@/lib/tienda";
import { AliadoChip } from "@/components/business/aliado-chip";

const BUSINESS_TYPE_LABELS = TIPOS_NEGOCIO;

const BUSINESS_TYPE_COLORS: Record<string, string> = {
  petshop: "bg-amber-50 text-amber-800",
  hotel: "bg-blue-50 text-blue-700",
  kennel: "bg-amber-50 text-amber-700",
  trainer: "bg-emerald-50 text-emerald-700",
  groomer: "bg-pink-50 text-pink-700",
  daycare: "bg-violet-50 text-violet-700",
  vet: "bg-red-50 text-red-700",
  other: "bg-gray-50 text-gray-700",
};

interface BusinessCardProps {
  id: string;
  businessName: string;
  businessType: string;
  city: string;
  rating?: number;
  totalReviews?: number;
  services: Array<{ name: string; price: number }>;
  logoUrl?: string;
  isVerified: boolean;
  /** Tienda fase 1 (23/11): cuántos productos muestra */
  productos?: number;
  /** Negocio aliado de PawPal: insignia "Aliado PawPal" (PM 18/11) */
  aliado?: boolean;
}

export function BusinessCard({
  id,
  businessName,
  businessType,
  city,
  rating,
  totalReviews,
  services,
  logoUrl,
  isVerified,
  productos = 0,
  aliado = false,
}: BusinessCardProps) {
  const { formatPrice } = useCurrency();

  const lowestPrice =
    services.length > 0 ? Math.min(...services.map((s) => s.price)) : null;

  const typeLabel = BUSINESS_TYPE_LABELS[businessType] ?? businessType;
  const typeColor = BUSINESS_TYPE_COLORS[businessType] ?? BUSINESS_TYPE_COLORS.other;

  return (
    <Link
      to={productos > 0 ? `/business/${id}#tienda` : `/business/${id}`}
      className="group block rounded-2xl overflow-hidden transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_12px_40px_-8px_rgba(0,0,0,0.12)]"
    >
      {/* Logo / hero area */}
      <div className="relative h-44 bg-gradient-to-br from-slate-800 to-slate-900 flex items-center justify-center overflow-hidden">
        {logoUrl ? (
          <img
            src={logoUrl}
            alt={businessName}
            className="w-full h-full object-cover opacity-90 group-hover:opacity-100 group-hover:scale-[1.04] transition-all duration-700"
          />
        ) : (
          <div className="flex flex-col items-center gap-2">
            <div className="bg-white/10 backdrop-blur-sm rounded-2xl p-4 border border-white/10">
              <Store className="h-8 w-8 text-white/80" />
            </div>
          </div>
        )}

        {/* Dark gradient overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />

        {/* Top badges */}
        <div className="absolute top-3 left-3 right-24 flex flex-wrap items-center gap-2">
          {isVerified && (
            <span className="inline-flex items-center gap-1.5 bg-pp-green text-white text-[11px] font-bold px-3 py-1.5 rounded-full shadow-md">
              <BadgeCheck className="h-3.5 w-3.5" />
              Negocio Oficial
            </span>
          )}
          {aliado && <AliadoChip className="py-1.5" />}
        </div>

        {/* Type badge */}
        <div className="absolute top-3 right-3">
          <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${typeColor}`}>
            {typeLabel}
          </span>
        </div>

        {/* Name overlay on image bottom */}
        <div className="absolute bottom-3 left-3 right-3">
          <h3 className="font-black text-white text-lg leading-tight drop-shadow-md truncate">
            {businessName}
          </h3>
        </div>
      </div>

      {/* Content */}
      <div className="p-4 bg-white border-x border-b border-pp-border/60 rounded-b-2xl space-y-3">
        {/* Location + Rating */}
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-sm text-pp-muted">
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            {city}
          </span>
          {rating !== undefined && rating > 0 && (
            <span className="flex items-center gap-1 bg-amber-50 px-2 py-1 rounded-lg">
              <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
              <span className="text-sm font-bold text-amber-700">{rating.toFixed(1)}</span>
              {totalReviews !== undefined && totalReviews > 0 && (
                <span className="text-xs text-pp-muted">({totalReviews})</span>
              )}
            </span>
          )}
        </div>

        {/* Tienda (fase 1, 23/11) */}
        {productos > 0 && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-pp-mint px-2.5 py-1 text-xs font-bold text-pp-green">
            <ShoppingBag className="h-3.5 w-3.5" />
            Tienda · {productos} {productos === 1 ? "producto" : "productos"}
          </span>
        )}

        {/* Services preview */}
        {services.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {services.slice(0, 3).map((s) => (
              <span key={s.name} className="text-xs text-pp-muted bg-pp-bg rounded-md px-2 py-0.5">
                {s.name}
              </span>
            ))}
            {services.length > 3 && (
              <span className="text-xs text-pp-muted bg-pp-bg rounded-md px-2 py-0.5">
                +{services.length - 3}
              </span>
            )}
          </div>
        )}

        {/* Price + CTA */}
        <div className="flex items-center justify-between pt-2.5 border-t border-pp-border/40">
          {lowestPrice !== null ? (
            <div className="flex items-baseline gap-1">
              <span className="text-xs text-pp-muted">Desde</span>
              <span className="text-lg font-black text-pp-green">{formatPrice(lowestPrice)}</span>
            </div>
          ) : (
            <span className="text-xs text-pp-muted">{productos > 0 ? "Precios en la tienda" : "Consultar precios"}</span>
          )}
          <span className="flex items-center gap-1 text-sm font-semibold text-pp-green group-hover:gap-2 transition-all">
            Ver <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </div>
      </div>
    </Link>
  );
}
