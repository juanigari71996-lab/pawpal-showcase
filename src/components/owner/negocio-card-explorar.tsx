// Tarjeta de un negocio en Explorar, con la misma forma que la de un cuidador (PM 18/11: "que se muestre en el
// explorar normal, marcado como un negocio oficial"). Los datos salen de businesses:negociosParaExplorar.
import { Link } from "react-router";
import { BadgeCheck, ShoppingBag, Store } from "lucide-react";
import type { Currency } from "@/lib/currency-context";
import { currencyForCity } from "@/lib/cities";
import { TIPOS_NEGOCIO } from "@/lib/tienda";
import { NOMBRE_TIPO, type TipoServicioNegocio } from "@/lib/servicios-negocio";
import { AliadoChip } from "@/components/business/aliado-chip";

export interface NegocioExplorar {
  _id: string;
  businessName: string;
  businessType: string;
  city: string;
  address: string | null;
  logoUrl: string | null;
  portada: string | null;
  fotos: number;
  rating: number;
  totalReviews: number;
  productos: number;
  servicios: { indice: number; name: string; price: number; duration: string | null; tipo: TipoServicioNegocio; modalidad?: "diurna" | "noche" }[];
}

/** El negocio ofrece lo del chip (paseo, guardería, visita o entrenamiento); sin chip o con "Negocios", todos. */
export const negocioOfrece = (n: NegocioExplorar, chip: string) =>
  !chip || chip === "negocios" || n.servicios.some((s) => s.tipo === chip);

const unidad = (s: NegocioExplorar["servicios"][number]) =>
  s.tipo === "paseo" ? "por paseo"
  : s.tipo === "guarderia" ? (s.modalidad === "noche" ? "por noche" : "por día")
  : s.tipo === "visita" ? "por visita"
  : s.tipo === "entrenamiento" ? "por clase"
  : s.duration ? `por ${s.duration}` : "por servicio";

export function NegocioCardExplorar({
  n,
  chip,
  aliado,
  formatPrice,
}: {
  n: NegocioExplorar;
  chip: string;
  aliado: boolean;
  formatPrice: (n: number, from?: Currency) => string;
}) {
  const conPrecio = n.servicios.filter((s) => s.price > 0);
  const delChip = chip && chip !== "negocios" ? conPrecio.filter((s) => s.tipo === chip) : [];
  const mostrado = (delChip.length ? delChip : conPrecio).reduce<NegocioExplorar["servicios"][number] | null>(
    (mejor, s) => (!mejor || s.price < mejor.price ? s : mejor),
    null
  );
  const tipos = Array.from(new Set(n.servicios.map((s) => NOMBRE_TIPO[s.tipo]))).slice(0, 3);
  const meta = [TIPOS_NEGOCIO[n.businessType] ?? "Negocio", ...tipos].join(" · ");
  // Desde un chip, el perfil abre con ese servicio elegido
  const destino = delChip.length && mostrado ? `/business/${n._id}?servicio=${mostrado.indice}` : `/business/${n._id}`;

  return (
    <Link to={destino} className="group flex flex-col gap-3" data-testid="negocio-explorar">
      <div className="relative aspect-[16/10] w-full overflow-hidden rounded-[20px] bg-pp-mint">
        {n.portada ? (
          <img
            src={n.portada}
            alt={n.businessName}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            loading="lazy"
          />
        ) : n.logoUrl ? (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-pp-mint to-emerald-100">
            <img src={n.logoUrl} alt={n.businessName} className="h-24 w-24 rounded-2xl object-cover shadow-md" loading="lazy" />
          </div>
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-pp-mint to-emerald-100">
            <Store className="h-12 w-12 text-pp-green" />
          </div>
        )}
        <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-pp-green px-3 py-1.5 text-[13px] font-bold text-white shadow-sm">
          <BadgeCheck className="h-3.5 w-3.5" /> Negocio oficial
        </span>
        {aliado && <AliadoChip className="absolute bottom-3 left-3" />}
      </div>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="truncate text-[15px] font-bold text-pp-text">{n.businessName}</p>
          <p className="line-clamp-1 text-[13px] font-medium text-pp-muted">{meta}</p>
          {n.productos > 0 && (
            <p className="inline-flex items-center gap-1 text-[12px] font-bold text-pp-green">
              <ShoppingBag className="h-3.5 w-3.5" /> Tienda · {n.productos} {n.productos === 1 ? "producto" : "productos"}
            </p>
          )}
        </div>
        {mostrado && (
          <div className="flex shrink-0 flex-col items-end gap-0.5">
            <p className="text-[15px] font-bold tabular-nums text-pp-text">{formatPrice(mostrado.price, currencyForCity(n.city))}</p>
            <p className="text-[13px] font-medium text-pp-muted">{unidad(mostrado)}</p>
          </div>
        )}
      </div>
    </Link>
  );
}
