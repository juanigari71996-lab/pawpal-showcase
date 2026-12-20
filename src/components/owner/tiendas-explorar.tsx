// Tienda fase 1 (23/11): fila de tiendas con productos en Explorar.
// PM 18/11 ("¿dónde están las tiendas?"): la sección se ve siempre. Sin tiendas, lo dice y le ofrece abrir la suya a
// quien tenga un pet shop; con tiendas, la fila de siempre y "Ver todas" lleva a /tiendas (buscador de productos, PM 18/11).
import { Link } from "react-router";
import { useQuery } from "convex/react";
import { api } from "@convex/api";
import { ArrowRight, ShoppingBag, Store } from "lucide-react";
import { TIPOS_NEGOCIO } from "@/lib/tienda";
import { AliadoChip, useNegociosAliados } from "@/components/business/aliado-chip";

export function TiendasExplorar({ city }: { city: string }) {
  const datos = useQuery(api.tienda.tiendasParaExplorar, { city });
  const negociosAliados = useNegociosAliados();
  if (!datos) return null;
  const vacio = datos.tiendas.length === 0;

  return (
    <section className="flex flex-col gap-3" data-testid="tiendas-explorar">
      <div className="flex items-end justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-xl font-bold tracking-tight text-pp-text">Tiendas en PawPal</h2>
          <p className="text-[13px] font-medium text-pp-muted">
            {vacio ? "Pet shops que venden por PawPal, sin comisión." : 'Tocá "Lo quiero" y le escribís al negocio. Sin comisión.'}
          </p>
        </div>
        {!vacio && (
          <Link
            to="/tiendas"
            className="flex h-10 shrink-0 items-center gap-1 rounded-full px-3 text-[13px] font-bold text-pp-text hover:bg-pp-bg"
          >
            Ver todas <ArrowRight className="h-4 w-4" />
          </Link>
        )}
      </div>
      {vacio ? (
        <div
          className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border border-dashed border-pp-border bg-white p-4"
          data-testid="tiendas-explorar-vacio"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-pp-mint">
            <Store className="h-5 w-5 text-pp-green" />
          </span>
          <div className="min-w-0 flex-1 basis-48">
            <p className="text-sm font-semibold text-pp-text">Todavía no hay tiendas abiertas.</p>
            <p className="text-[13px] text-pp-muted">¿Tenés un pet shop? Abrí la tuya, sin costo hasta el 31/12.</p>
          </div>
          <Link
            to="/become-business"
            className="flex h-11 shrink-0 items-center rounded-full border border-pp-border px-4 text-[13px] font-bold text-pp-text hover:bg-pp-bg"
          >
            Abrir mi tienda
          </Link>
        </div>
      ) : (
        <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1 snap-x">
          {datos.tiendas.map((t) => (
            <Link
              key={t._id}
              to={`/business/${t._id}#tienda`}
              className="snap-start shrink-0 w-[150px] rounded-2xl border border-pp-border bg-white overflow-hidden"
            >
              <div className="relative aspect-square bg-pp-bg flex items-center justify-center overflow-hidden">
                {negociosAliados.has(String(t._id)) && <AliadoChip chico className="absolute left-2 top-2" />}
                {t.logoUrl ? (
                  <img src={t.logoUrl} alt={t.businessName} loading="lazy" className="h-full w-full object-cover" />
                ) : (
                  <Store className="h-8 w-8 text-pp-green" />
                )}
              </div>
              <div className="p-3">
                <p className="truncate text-sm font-semibold text-pp-text">{t.businessName}</p>
                <p className="truncate text-xs text-pp-muted">{TIPOS_NEGOCIO[t.businessType] ?? "Negocio"}</p>
                <p className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-pp-green">
                  <ShoppingBag className="h-3.5 w-3.5" /> {t.productos} {t.productos === 1 ? "producto" : "productos"}
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
