// Vitrina de la tienda en el perfil público del negocio (tienda fase 1, 23/11). "Lo quiero" abre una hoja con el
// mensaje ya escrito (se puede cambiar) y al mandarlo abre el chat con el negocio. PawPal no cobra ni intermedia:
// el pago y la entrega se arreglan directo.
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { api } from "@convex/api";
import type { Id } from "@convex/dataModel";
import { toast } from "sonner";
import { Package, ShoppingBag, X } from "lucide-react";
import { useCurrency } from "@/lib/currency-context";
import { CATEGORIAS_PRODUCTO, MAX_MENSAJE_TIENDA, etiquetaCategoria, mensajeLoQuiero } from "@/lib/tienda";

export type ProductoVitrina = {
  _id: Id<"businessProducts">;
  nombre: string;
  precio: number;
  categoria: string;
  descripcion: string;
  hayStock: boolean;
  fotoUrl: string | null;
};

const pesos = (n: number) => `$${Math.round(n).toLocaleString("es-AR")}`;

export function TiendaVitrina({
  businessId,
  businessName,
  esMiNegocio,
}: {
  businessId: Id<"businesses">;
  businessName: string;
  esMiNegocio: boolean;
}) {
  const productos = useQuery(api.tienda.productosDeNegocio, { businessId });
  const { formatPrice } = useCurrency();
  const [categoria, setCategoria] = useState<string>("todas");
  const [elegido, setElegido] = useState<ProductoVitrina | null>(null);

  const categorias = useMemo(() => {
    const presentes = new Set((productos ?? []).map((p) => p.categoria));
    return CATEGORIAS_PRODUCTO.filter((c) => presentes.has(c.value));
  }, [productos]);

  // Llegó con #tienda (desde "Ver tienda" del banner o del panel): baja hasta la vitrina
  const { hash } = useLocation();
  useEffect(() => {
    if (hash === "#tienda" && productos && productos.length > 0) {
      document.getElementById("tienda")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [hash, productos]);

  if (productos === undefined) {
    return (
      <div style={{ marginBottom: "var(--pw-s8)" }} aria-hidden="true">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="aspect-square rounded-2xl bg-pp-bg animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (productos.length === 0) {
    if (!esMiNegocio) return null;
    return (
      <div id="tienda" className="rounded-2xl border-2 border-dashed border-pp-border p-5 text-center" style={{ marginBottom: "var(--pw-s8)" }}>
        <p className="font-semibold text-pp-text">Tu tienda todavía no tiene productos</p>
        <Link to="/business/publicaciones?publicar=producto" className="mt-2 inline-block text-sm font-semibold text-pp-green underline underline-offset-2">
          Cargar productos
        </Link>
      </div>
    );
  }

  const lista = categoria === "todas" ? productos : productos.filter((p) => p.categoria === categoria);

  return (
    <div id="tienda" style={{ marginBottom: "var(--pw-s8)", scrollMarginTop: 16 }} data-testid="tienda-vitrina">
      <h2 style={{ fontSize: 24, fontWeight: 500, letterSpacing: "-0.02em", marginBottom: 6 }} className="flex items-center gap-2">
        <ShoppingBag size={20} style={{ color: "var(--pw-bg-green)" }} /> Tienda
      </h2>
      <p className="text-sm text-pp-muted mb-4">
        Tocá un producto y escribile a {businessName}. El pago y la entrega los arreglás directo, sin comisión.
      </p>

      {categorias.length > 1 && (
        <div className="-mx-1 mb-4 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Categorías">
          {[{ value: "todas", label: "Todo" }, ...categorias].map((c) => (
            <button
              key={c.value}
              type="button"
              role="tab"
              aria-selected={categoria === c.value}
              onClick={() => setCategoria(c.value)}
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
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {lista.map((p) => (
          <button
            key={p._id}
            type="button"
            onClick={() => setElegido(p)}
            className="group text-left rounded-2xl border border-pp-border bg-white overflow-hidden flex flex-col"
            data-testid="producto-tienda"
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
            <div className="flex flex-1 flex-col gap-1 p-3">
              <p className="text-sm font-semibold text-pp-text leading-snug line-clamp-2 break-words">{p.nombre}</p>
              <p className="text-sm font-bold text-pp-green">{formatPrice(p.precio)}</p>
              <span
                className={`mt-auto inline-flex min-h-[36px] items-center justify-center rounded-full text-xs font-bold ${
                  p.hayStock ? "bg-pp-green text-white" : "border border-pp-border text-pp-muted"
                }`}
              >
                {esMiNegocio ? "Ver" : p.hayStock ? "Lo quiero" : "Consultar"}
              </span>
            </div>
          </button>
        ))}
      </div>

      {elegido && (
        <HojaProducto
          producto={elegido}
          businessName={businessName}
          esMiNegocio={esMiNegocio}
          precioTexto={formatPrice(elegido.precio)}
          onClose={() => setElegido(null)}
        />
      )}
    </div>
  );
}

/** Hoja del producto con "Lo quiero". También la usa /tiendas (con `tiendaId`, suma "Ver la tienda"). */
export function HojaProducto({
  producto,
  businessName,
  esMiNegocio,
  precioTexto,
  onClose,
  tiendaId,
}: {
  producto: ProductoVitrina;
  businessName: string;
  esMiNegocio: boolean;
  precioTexto: string;
  onClose: () => void;
  tiendaId?: Id<"businesses">;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated } = useConvexAuth();
  const consultar = useMutation(api.tienda.consultarProducto);
  const [mensaje, setMensaje] = useState(() =>
    producto.hayStock
      ? mensajeLoQuiero(businessName, producto.nombre, pesos(producto.precio))
      : `¡Hola ${businessName}! Vi en PawPal "${producto.nombre}" y figura agotado. ¿Cuándo vuelven a tener?`
  );
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", esc);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  const enviar = async () => {
    if (!isAuthenticated) {
      toast.error(`Entrá a tu cuenta (o creá una gratis) para escribirle a ${businessName}`);
      navigate("/login", { state: { from: { pathname: location.pathname, search: location.search } } });
      return;
    }
    if (!mensaje.trim()) return toast.error("Escribí tu mensaje");
    setEnviando(true);
    try {
      const charla = await consultar({ productoId: producto._id, mensaje });
      toast.success(`Le escribiste a ${businessName}. Te avisamos cuando conteste.`);
      navigate(`/messages/${charla}`);
    } catch (e) {
      toast.error(e instanceof ConvexError && typeof e.data === "string" ? e.data : "No se pudo enviar. Probá de nuevo.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={producto.nombre}>
      <button type="button" aria-label="Cerrar" className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div
        className="relative w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white p-5"
        style={{ paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" }}
        data-testid="hoja-producto"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar"
          className="absolute right-3 top-3 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-pp-muted shadow-sm"
        >
          <X className="h-5 w-5" />
        </button>
        <div className="mb-4 aspect-square w-full overflow-hidden rounded-2xl bg-pp-bg flex items-center justify-center">
          {producto.fotoUrl ? (
            <img src={producto.fotoUrl} alt={producto.nombre} className="h-full w-full object-contain" />
          ) : (
            <Package className="h-12 w-12 text-pp-muted" />
          )}
        </div>
        <p className="text-xs font-semibold uppercase tracking-wide text-pp-muted">
          {etiquetaCategoria(producto.categoria)}
          {!producto.hayStock && " · Agotado"}
        </p>
        <h3 className="mt-1 text-xl font-bold text-pp-text leading-snug break-words">{producto.nombre}</h3>
        <p className="mt-1 text-lg font-bold text-pp-green">{precioTexto}</p>
        {tiendaId && (
          <Link
            to={`/business/${tiendaId}#tienda`}
            className="mt-1 inline-flex min-h-[44px] items-center text-sm font-semibold text-pp-green underline underline-offset-2"
            data-testid="ver-tienda"
          >
            Vendido por {businessName}: ver la tienda
          </Link>
        )}
        {producto.descripcion && (
          <p className="mt-3 whitespace-pre-line text-sm text-pp-muted leading-relaxed break-words">{producto.descripcion}</p>
        )}

        {esMiNegocio ? (
          <p className="mt-5 rounded-xl bg-pp-bg px-4 py-3 text-sm text-pp-muted">
            Así ven este producto los clientes. Lo editás en{" "}
            <Link to="/business/publicaciones" className="font-semibold text-pp-green underline underline-offset-2">
              Mis publicaciones
            </Link>
            .
          </p>
        ) : (
          <>
            <label htmlFor="mensaje-tienda" className="mt-5 block text-sm font-semibold text-pp-text">
              Tu mensaje para {businessName}
            </label>
            <textarea
              id="mensaje-tienda"
              rows={4}
              maxLength={MAX_MENSAJE_TIENDA}
              value={mensaje}
              onChange={(e) => setMensaje(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-pp-border px-3 py-2.5 text-base text-pp-text focus:outline-none focus:ring-2 focus:ring-pp-green/30"
            />
            <button
              type="button"
              onClick={enviar}
              disabled={enviando}
              className="mt-3 w-full min-h-[48px] rounded-full bg-pp-green text-white font-bold disabled:opacity-60"
              data-testid="enviar-consulta"
            >
              {enviando ? "Enviando…" : producto.hayStock ? "Lo quiero: escribirle" : "Consultar"}
            </button>
            <p className="mt-3 text-xs text-pp-muted leading-relaxed">
              Te abrimos el chat con {businessName}. El pago y la entrega o el retiro los arreglás directo con el negocio:
              PawPal no cobra comisión ni intermedia en el pago.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
