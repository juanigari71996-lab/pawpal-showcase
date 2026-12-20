// Tiendas tipo Mercado Libre (PM 18/11, parte 4: "que puedas entrar a una tienda cualquiera, o que busques
// productos"). Buscador de productos de todas las tiendas a la vez (texto, categoría, ciudad), grilla con foto, precio,
// producto y tienda, la ficha con "Lo quiero" (abre el chat con la tienda) y "Todas las tiendas". PawPal no cobra ni
// maneja el pago: se arregla directo con la tienda.
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useQuery } from "convex/react";
import { api } from "@convex/api";
import type { Id } from "@convex/dataModel";
import { ChevronLeft, MapPin, Package, Search, Store, X } from "lucide-react";
import { useVolver } from "@/lib/volver";
import { useCurrency } from "@/lib/currency-context";
import { useCurrentUser } from "@/hooks/use-current-user";
import { NativeSelect } from "@/components/ui/native-select";
import { CATEGORIAS_PRODUCTO, etiquetaCategoria, TIPOS_NEGOCIO } from "@/lib/tienda";
import { AliadoChip, useNegociosAliados } from "@/components/business/aliado-chip";
import { HojaProducto, type ProductoVitrina } from "@/components/business/tienda-vitrina";
import { DashboardNav } from "@/components/owner/dashboard-nav";
import { SitterDashboardNav } from "@/components/sitter/dashboard-nav";

type Resultado = ProductoVitrina & { tienda: { _id: Id<"businesses">; businessName: string; city: string } };

const TODAS = "todas";

export default function Tiendas() {
  const volver = useVolver("/explorar");
  const { formatPrice } = useCurrency();
  const { user, activeMode } = useCurrentUser();
  // Con la barra de la app (como Mensajes): en la compu el menú de la izquierda sigue ahí al entrar desde "Tiendas",
  // y en el celu quedan las pestañas de abajo. Sigue el modo en que está la persona, no lo cambia.
  const Nav = activeMode === "sitter" ? SitterDashboardNav : DashboardNav;
  const aliados = useNegociosAliados();
  const [params, setParams] = useSearchParams();

  const texto = params.get("q") ?? "";
  const categoria = params.get("cat") ?? TODAS;
  const ciudadParam = params.get("ciudad");
  const [escrito, setEscrito] = useState(texto);
  const [buscado, setBuscado] = useState(texto);
  const [elegido, setElegido] = useState<Resultado | null>(null);

  // Escribir busca solo, medio segundo después de la última letra; la búsqueda queda en la dirección (atrás/adelante)
  useEffect(() => {
    const t = setTimeout(() => setBuscado(escrito.trim()), 350);
    return () => clearTimeout(t);
  }, [escrito]);
  useEffect(() => {
    if (buscado === texto) return;
    setParams((p) => {
      if (buscado) p.set("q", buscado);
      else p.delete("q");
      return p;
    }, { replace: true });
  }, [buscado, texto, setParams]);

  const todas = useQuery(api.tienda.todasLasTiendas, {});
  // Ciudades con tiendas; la del usuario primero si tiene alguna
  const ciudades = useMemo(() => [...new Set((todas ?? []).map((t) => t.city))].sort(), [todas]);
  const ciudadUsuario = (user as any)?.city as string | undefined;
  const ciudad =
    ciudadParam ?? (ciudadUsuario && ciudades.includes(ciudadUsuario) && ciudades.length > 1 ? ciudadUsuario : TODAS);

  const resultados = useQuery(api.tienda.buscarProductos, {
    ...(buscado ? { texto: buscado } : {}),
    ...(categoria !== TODAS ? { categoria: categoria as any } : {}),
    ...(ciudad !== TODAS ? { city: ciudad } : {}),
  });
  const tiendas = (todas ?? []).filter((t) => ciudad === TODAS || t.city === ciudad);

  const cambiar = (clave: string, valor: string) =>
    setParams((p) => {
      if (valor === TODAS) p.delete(clave);
      else p.set(clave, valor);
      return p;
    }, { replace: true });

  const sinTiendas = todas !== undefined && todas.length === 0;
  const filtrando = !!buscado || categoria !== TODAS;

  return (
    <div className="flex min-h-screen bg-pp-bg overflow-x-clip">
      <Nav />
      <div className="flex flex-1 flex-col min-w-0">
        <header
          className="sticky top-0 z-40 bg-white/90 backdrop-blur-xl border-b border-black/5"
          style={{ paddingTop: "env(safe-area-inset-top)" }}
        >
          <div className="mx-auto max-w-[1200px] px-4 sm:px-6 py-3 space-y-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => volver()}
                aria-label="Volver"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full hover:bg-pp-bg"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-pp-muted" />
                <input
                  type="search"
                  inputMode="search"
                  enterKeyHint="search"
                  value={escrito}
                  onChange={(e) => setEscrito(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && setBuscado(escrito.trim())}
                  placeholder="Buscá alimento, correas, juguetes…"
                  aria-label="Buscar productos en las tiendas"
                  data-testid="buscar-productos"
                  className="h-11 w-full rounded-full border-none bg-pp-bg pl-10 pr-10 text-base [&::-webkit-search-cancel-button]:hidden text-pp-text placeholder:text-pp-muted focus:outline-none focus:ring-2 focus:ring-pp-green/30"
                />
                {escrito && (
                  <button
                    type="button"
                    onClick={() => { setEscrito(""); setBuscado(""); }}
                    aria-label="Borrar búsqueda"
                    className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-pp-muted hover:bg-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="-mx-1 flex min-w-0 flex-1 gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Categorías">
                {[{ value: TODAS, label: "Todo" }, ...CATEGORIAS_PRODUCTO].map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    role="tab"
                    aria-selected={categoria === c.value}
                    onClick={() => cambiar("cat", c.value)}
                    className={`shrink-0 rounded-full border px-4 text-sm font-semibold min-h-[40px] transition-colors ${
                      categoria === c.value
                        ? "border-pp-green bg-pp-green text-white"
                        : "border-pp-border bg-white text-pp-muted hover:border-pp-green/40"
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
              {ciudades.length > 1 && (
                <div className="relative shrink-0">
                  <MapPin className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-pp-green" />
                  <NativeSelect
                    value={ciudad}
                    onChange={(e) => cambiar("ciudad", e.target.value)}
                    aria-label="Ciudad"
                    className="h-10 max-w-[150px] rounded-full pl-9"
                    data-testid="ciudad-tiendas"
                  >
                    <option value={TODAS}>Todas</option>
                    {ciudades.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </NativeSelect>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 pt-5 pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-10 space-y-8">
          <div>
            <h1 className="text-2xl font-black text-pp-text">Tiendas</h1>
            <p className="text-sm text-pp-muted">
              Productos de los pet shops de PawPal. Tocá uno y escribile a la tienda: el pago y la entrega o el retiro los
              arreglás directo, sin comisión.
            </p>
          </div>

          {sinTiendas ? (
            <div className="rounded-3xl border-2 border-dashed border-pp-border bg-white p-8 text-center space-y-3" data-testid="tiendas-vacio">
              <Store className="h-10 w-10 text-pp-green mx-auto" />
              <p className="font-bold text-pp-text">Todavía no hay tiendas abiertas</p>
              <p className="text-sm text-pp-muted">¿Tenés un pet shop? Abrí la tuya, sin costo hasta el 31/12.</p>
              <Link
                to="/become-business"
                className="inline-flex min-h-11 items-center rounded-full bg-pp-green px-5 text-sm font-bold text-white hover:bg-pp-greenHover"
              >
                Abrir mi tienda
              </Link>
            </div>
          ) : (
            <>
              <section aria-labelledby="titulo-productos" className="space-y-3">
                <h2 id="titulo-productos" className="text-base font-black text-pp-text" aria-live="polite">
                  {resultados === undefined
                    ? "Buscando…"
                    : filtrando
                      ? `${resultados.total} ${resultados.total === 1 ? "producto" : "productos"}${buscado ? ` para "${buscado}"` : ""}${categoria !== TODAS ? ` en ${etiquetaCategoria(categoria)}` : ""}`
                      : "Productos"}
                </h2>
                {resultados === undefined ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3" aria-hidden="true">
                    {Array.from({ length: 8 }).map((_, i) => (
                      <div key={i} className="aspect-[3/4] rounded-2xl bg-white animate-pulse" />
                    ))}
                  </div>
                ) : resultados.productos.length === 0 ? (
                  <div className="rounded-2xl border border-pp-border bg-white p-6 text-center" data-testid="sin-resultados">
                    <p className="font-semibold text-pp-text">No encontramos productos{buscado ? ` para "${buscado}"` : ""}</p>
                    <p className="mt-1 text-sm text-pp-muted">Probá con otra palabra o mirá todas las tiendas.</p>
                    {filtrando && (
                      <button
                        type="button"
                        onClick={() => { setEscrito(""); setBuscado(""); cambiar("cat", TODAS); }}
                        className="mt-3 min-h-11 rounded-full border border-pp-border px-5 text-sm font-semibold text-pp-text hover:border-pp-green"
                      >
                        Ver todo
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
                    {resultados.productos.map((p) => (
                      <button
                        key={p._id}
                        type="button"
                        onClick={() => setElegido(p)}
                        className="group text-left rounded-2xl border border-pp-border bg-white overflow-hidden flex flex-col hover:shadow-md transition-shadow"
                        data-testid="producto-resultado"
                      >
                        <div className="relative aspect-square bg-pp-bg flex items-center justify-center overflow-hidden">
                          {p.fotoUrl ? (
                            <img src={p.fotoUrl} alt={p.nombre} loading="lazy" className="h-full w-full object-cover" />
                          ) : (
                            <Package className="h-8 w-8 text-pp-muted" />
                          )}
                          {!p.hayStock && (
                            <span className="absolute left-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-bold text-amber-700">
                              Agotado
                            </span>
                          )}
                        </div>
                        <div className="flex flex-1 flex-col gap-0.5 p-3">
                          <p className="text-lg font-bold text-pp-text leading-tight">{formatPrice(p.precio)}</p>
                          <p className="text-sm text-pp-text leading-snug line-clamp-2 break-words">{p.nombre}</p>
                          <p className="mt-auto pt-1 text-xs text-pp-muted truncate">{p.tienda.businessName}</p>
                          {aliados.has(String(p.tienda._id)) && <AliadoChip chico className="self-start mt-1" />}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
                {resultados && resultados.total > resultados.productos.length && (
                  <p className="text-sm text-pp-muted">
                    Ves los primeros {resultados.productos.length} de {resultados.total}. Buscá algo más preciso para ver el resto.
                  </p>
                )}
              </section>

              <section aria-labelledby="titulo-tiendas" className="space-y-3">
                <h2 id="titulo-tiendas" className="text-base font-black text-pp-text">
                  Todas las tiendas {todas !== undefined && <span className="text-pp-muted font-semibold">({tiendas.length})</span>}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {tiendas.map((t) => (
                    <Link
                      key={t._id}
                      to={`/business/${t._id}#tienda`}
                      className="flex items-center gap-3 rounded-2xl border border-pp-border bg-white p-3 hover:border-pp-green/50"
                      data-testid="tienda-lista"
                    >
                      <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-pp-mint/30 flex items-center justify-center">
                        {t.logoUrl || t.portada ? (
                          <img src={(t.logoUrl ?? t.portada)!} alt="" className="h-full w-full object-cover" loading="lazy" />
                        ) : (
                          <Store className="h-6 w-6 text-pp-green" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-pp-text truncate">{t.businessName}</p>
                        <p className="text-xs text-pp-muted truncate">
                          {TIPOS_NEGOCIO[t.businessType] ?? "Tienda"} · {t.address ? `${t.address}, ` : ""}{t.city}
                        </p>
                        <p className="text-xs font-semibold text-pp-green">
                          {t.productos} {t.productos === 1 ? "producto" : "productos"}
                        </p>
                        {aliados.has(String(t._id)) && <AliadoChip chico className="mt-1" />}
                      </div>
                    </Link>
                  ))}
                </div>
                <p className="text-sm text-pp-muted">
                  ¿Tenés un pet shop?{" "}
                  <Link to="/become-business" className="font-semibold text-pp-green underline underline-offset-2">
                    Abrí tu tienda
                  </Link>
                  , sin costo hasta el 31/12.
                </p>
              </section>
            </>
          )}
        </main>
      </div>

      {elegido && (
        <HojaProducto
          producto={elegido}
          businessName={elegido.tienda.businessName}
          esMiNegocio={false}
          precioTexto={formatPrice(elegido.precio)}
          onClose={() => setElegido(null)}
          tiendaId={elegido.tienda._id}
        />
      )}
    </div>
  );
}
