import { useQuery } from "convex/react";
import { Link } from "react-router";
import { api } from "@convex/api";
import { ExternalLink, Megaphone, Store } from "lucide-react";
import { aliadoEnLugar, useHoraActual } from "@/lib/aliados-orden";

interface AdBannerProps {
  placement: string;
  className?: string;
  /** Lugar dentro de una misma pantalla (0, 1, 2...): cada lugar muestra un aliado distinto, si alcanzan. */
  slot?: number;
}

const rubroLindo = (r: string) => (r ? r.charAt(0).toUpperCase() + r.slice(1) : "");

export function AdBanner({ placement, className, slot = 0 }: AdBannerProps) {
  const banner = useQuery(api.adBanners.getAdBannerByPlacement, { placement });
  const aliados = useQuery(api.aliados.mostrar, {});
  // Tienda fase 1 (23/11): aliados con tienda en PawPal muestran "Ver tienda"
  const tiendas = useQuery(api.tienda.tiendasDeAliados, {});
  const hora = useHoraActual();

  // Cargando: un lugar del mismo alto, para que la lista no salte
  if (banner === undefined || (banner === null && aliados === undefined)) {
    return <div className={`aspect-[3/1] rounded-2xl bg-pp-bg md:aspect-auto md:h-[140px] ${className ?? ""}`} aria-hidden="true" />;
  }

  // 1. Banner pago activo
  if (banner) {
    return (
      <a
        href={banner.linkUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={`relative mx-auto block max-w-[720px] overflow-hidden rounded-2xl border border-pp-border bg-white shadow-sm transition-shadow hover:shadow-md ${className ?? ""}`}
        aria-label={banner.altText}
      >
        <div className="relative aspect-[3/1] bg-white">
          <img src={banner.imageUrl} alt={banner.altText} className="absolute inset-0 h-full w-full object-contain" />
        </div>
        <div className="absolute top-2 right-2 bg-black/40 text-white text-[10px] px-1.5 py-0.5 rounded flex items-center gap-1">
          <ExternalLink className="h-3 w-3" />
          Publicidad
        </div>
      </a>
    );
  }

  // 2. Un aliado: rota cada hora; dentro de una pantalla, cada lugar muestra el siguiente
  const a = aliadoEnLugar(aliados ?? [], slot, hora);
  if (a) {
    return (
      <div
        className={`overflow-hidden rounded-2xl border border-pp-border bg-white shadow-sm transition-shadow hover:shadow-md md:flex ${className ?? ""}`}
        data-aliado={a._id}
      >
        {/* Imagen 3:1 entera (1200 × 400); en compu, a la izquierda con alto fijo para no ocupar media pantalla */}
        <a
          href={a.link}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${a.nombre}, aliado de PawPal${a.barrio ? ` en ${a.barrio}` : ""}`}
          className="relative block aspect-[3/1] bg-white md:w-[420px] md:shrink-0"
        >
          {a.imagen ? (
            <img src={a.imagen} alt={a.nombre} loading="lazy" className="absolute inset-0 h-full w-full object-contain" />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center bg-pp-bg">
              <Store className="h-8 w-8 text-pp-green" />
            </div>
          )}
          <span className="absolute left-2 top-2 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-pp-green shadow-sm">
            Aliado PawPal
          </span>
        </a>
        <div className="flex flex-1 items-center justify-between gap-3 border-t border-pp-border/60 px-4 py-2.5 md:border-l md:border-t-0 md:px-6">
          <a href={a.link} target="_blank" rel="noopener noreferrer" className="min-w-0">
            <p className="truncate text-sm font-semibold text-pp-text md:text-base">{a.nombre}</p>
            <p className="truncate text-xs text-pp-muted md:text-sm">
              {[rubroLindo(a.rubro), a.barrio].filter(Boolean).join(" · ")}
            </p>
          </a>
          {(() => {
            const tienda = tiendas?.find((t) => t.aliadoId === a._id);
            return tienda ? (
              <Link
                to={`/business/${tienda.businessId}#tienda`}
                className="shrink-0 rounded-full bg-pp-green px-3 py-1.5 text-xs font-semibold text-white hover:bg-pp-greenHover"
                data-testid="aliado-ver-tienda"
              >
                Ver tienda
              </Link>
            ) : (
              <Link
                to={`/aliados#${a.slug}`}
                className="shrink-0 rounded-full border border-pp-green/30 px-3 py-1.5 text-xs font-semibold text-pp-green hover:bg-pp-mint"
              >
                Ver aliados
              </Link>
            );
          })()}
        </div>
      </div>
    );
  }

  // 3. Ni banner pago ni aliados
  return (
    <div
      className={`flex items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-pp-border bg-pp-bg py-5 px-6 ${className ?? ""}`}
    >
      <Megaphone className="h-5 w-5 text-pp-muted shrink-0" />
      <div>
        <p className="text-sm font-semibold text-pp-muted">Tu marca aquí</p>
        <p className="text-xs text-pp-muted/70">
          Espacio publicitario disponible — <a href="mailto:hola@pawpal.lat" className="underline hover:text-pp-green">hola@pawpal.lat</a>
        </p>
      </div>
    </div>
  );
}
