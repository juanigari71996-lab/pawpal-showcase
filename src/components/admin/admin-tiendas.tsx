// Admin > Negocios > Tiendas (tienda fase 1, 23/11): ver los productos de cada negocio, ocultar uno que no se puede
// vender y unir el negocio con su aliado (el banner del aliado muestra "Ver tienda").
import { useState } from "react";
import { Link } from "react-router";
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { api } from "@convex/api";
import type { Id } from "@convex/dataModel";
import { toast } from "sonner";
import { Eye, EyeOff, Package, ShoppingBag } from "lucide-react";
import { NativeSelect } from "@/components/ui/native-select";
import { TIPOS_NEGOCIO, etiquetaCategoria } from "@/lib/tienda";

const err = (e: unknown, def: string) => (e instanceof ConvexError && typeof e.data === "string" ? e.data : def);

export function AdminTiendas() {
  const datos = useQuery(api.tienda.adminTiendas, {});
  const ocultar = useMutation(api.tienda.ocultarProducto);
  const vincular = useMutation(api.tienda.vincularAliado);
  const [abierta, setAbierta] = useState<string | null>(null);

  if (datos === undefined) return <div className="py-8 text-center text-pp-muted">Cargando tiendas…</div>;

  return (
    <section className="space-y-3" data-testid="admin-tiendas">
      <div className="flex items-center gap-2">
        <ShoppingBag className="h-5 w-5 text-emerald-600" />
        <h2 className="text-xl font-bold text-pp-text">Tiendas</h2>
        <span className="text-sm text-pp-muted">
          {datos.tiendas.filter((t) => t.productos.length > 0).length} con productos · {datos.tiendas.length} negocios aprobados
        </span>
      </div>
      {datos.tiendas.length === 0 && <p className="text-sm text-pp-muted">Todavía no hay negocios aprobados.</p>}
      {datos.tiendas.map((t) => (
        <div key={t._id} className="rounded-2xl border border-pp-border bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <Link to={`/business/${t._id}#tienda`} className="font-bold text-pp-text hover:underline">
                {t.businessName}
              </Link>
              <p className="text-xs text-pp-muted">
                {TIPOS_NEGOCIO[t.businessType] ?? t.businessType} · {t.city} · {t.productos.length} productos
                {t.productos.some((p) => p.ocultoPorAdmin) && ` (${t.productos.filter((p) => p.ocultoPorAdmin).length} ocultos)`}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-pp-muted" htmlFor={`aliado-${t._id}`}>
                Aliado
              </label>
              <div className="w-56">
                <NativeSelect
                  id={`aliado-${t._id}`}
                  className="h-10 text-sm"
                  value={t.aliadoId ?? ""}
                  onChange={async (e) => {
                    try {
                      await vincular({
                        businessId: t._id,
                        ...(e.target.value ? { aliadoId: e.target.value as Id<"aliados"> } : {}),
                      });
                      toast.success(e.target.value ? "Aliado unido a la tienda" : "Aliado desunido");
                    } catch (er) {
                      toast.error(err(er, "No se pudo guardar"));
                    }
                  }}
                >
                  <option value="">Sin aliado</option>
                  {datos.aliados.map((a) => (
                    <option key={a._id} value={a._id} disabled={Boolean(a.businessId && a.businessId !== t._id)}>
                      {a.nombre} ({a.barrio})
                    </option>
                  ))}
                </NativeSelect>
              </div>
            </div>
          </div>
          {t.productos.length > 0 && (
            <button
              type="button"
              className="text-sm font-semibold text-emerald-700 underline underline-offset-2"
              onClick={() => setAbierta(abierta === t._id ? null : t._id)}
            >
              {abierta === t._id ? "Ocultar lista" : "Ver productos"}
            </button>
          )}
          {abierta === t._id && (
            <ul className="divide-y divide-pp-border">
              {t.productos.map((p) => (
                <li key={p._id} className="flex items-center gap-3 py-2">
                  <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-pp-bg flex items-center justify-center">
                    {p.fotoUrl ? <img src={p.fotoUrl} alt="" className="h-full w-full object-cover" /> : <Package className="h-5 w-5 text-pp-muted" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className={`truncate text-sm font-semibold ${p.ocultoPorAdmin ? "text-pp-muted line-through" : "text-pp-text"}`}>{p.nombre}</p>
                    <p className="text-xs text-pp-muted">
                      ${p.precio.toLocaleString("es-AR")} · {etiquetaCategoria(p.categoria)}
                      {!p.hayStock && " · agotado"}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 rounded-full border border-pp-border px-3 py-1.5 text-xs font-semibold"
                    onClick={async () => {
                      try {
                        await ocultar({ productoId: p._id, oculto: !p.ocultoPorAdmin });
                        toast.success(p.ocultoPorAdmin ? "Producto visible otra vez" : "Producto oculto");
                      } catch (er) {
                        toast.error(err(er, "No se pudo cambiar"));
                      }
                    }}
                  >
                    {p.ocultoPorAdmin ? (
                      <>
                        <Eye className="h-3.5 w-3.5" /> Mostrar
                      </>
                    ) : (
                      <>
                        <EyeOff className="h-3.5 w-3.5" /> Ocultar
                      </>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </section>
  );
}
