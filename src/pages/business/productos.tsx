// "Mis publicaciones" (PM 18/11, parte 3: "que los publique y tenga la opción para poner si es un producto o un
// servicio"). Un solo botón "Publicar": producto (foto, precio, categoría, stock; sale en su tienda y en el buscador de
// Tiendas) o servicio (tipo de los cuidadores + nombre, precio, duración; paseo, guardería, visita y entrenamiento salen en
// Explorar en ese filtro). Antes los productos estaban acá y los servicios en Editar perfil. Tienda fase 1 (23/11): "Lo
// quiero" abre el chat; el pago y la entrega se arreglan directo, sin comisión.
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { api } from "@convex/api";
import type { Id } from "@convex/dataModel";
import { toast } from "sonner";
import { Package, Plus, Pencil, Trash2, ExternalLink, EyeOff, Store, PawPrint, X } from "lucide-react";
import { BusinessDashboardLayout } from "@/components/business/dashboard-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { PhotoUpload } from "@/components/ui/photo-upload";
import { useCurrency } from "@/lib/currency-context";
import {
  CATEGORIAS_PRODUCTO,
  MAX_DESCRIPCION_PRODUCTO,
  MAX_NOMBRE_PRODUCTO,
  etiquetaCategoria,
  type CategoriaProducto,
} from "@/lib/tienda";
import {
  OPCIONES_TIPO_SERVICIO,
  opcionDeValor,
  tipoDeServicioNegocio,
  valorTipo,
  type Modalidad,
  type TipoServicioNegocio,
} from "@/lib/servicios-negocio";

type Producto = {
  _id: Id<"businessProducts">;
  nombre: string;
  precio: number;
  categoria: CategoriaProducto;
  descripcion: string;
  hayStock: boolean;
  ocultoPorAdmin: boolean;
  fotoUrl: string | null;
};

type Servicio = {
  indice: number;
  name: string;
  price: number;
  duration: string;
  description: string;
  tipo: TipoServicioNegocio;
  modalidad?: Modalidad;
};

type Borrador = {
  id: Id<"businessProducts"> | null;
  nombre: string;
  precio: string;
  categoria: CategoriaProducto;
  descripcion: string;
  hayStock: boolean;
  fotoId: Id<"_storage"> | null;
  fotoUrl: string | null;
};

type BorradorServicio = {
  indice: number | null;
  tipoValor: string;
  name: string;
  price: string;
  duration: string;
  description: string;
};

const vacio: Borrador = {
  id: null,
  nombre: "",
  precio: "",
  categoria: "alimento",
  descripcion: "",
  hayStock: true,
  fotoId: null,
  fotoUrl: null,
};

/** Los tipos que también usan los cuidadores: salen en Explorar, en ese filtro. */
const EN_EXPLORAR: TipoServicioNegocio[] = ["paseo", "guarderia", "visita", "entrenamiento"];
const MAX_NOMBRE_SERVICIO = 60;
const MAX_DESCRIPCION_SERVICIO = 300;

/** Nombre que se propone al elegir el tipo ("Guardería por noche (pensionado)" → "Pensionado"). */
function nombreDeTipo(valor: string) {
  if (valor === "guarderia-noche") return "Pensionado";
  if (valor === "otro") return "";
  return opcionDeValor(valor).label;
}

const PLACEHOLDER_DURACION: Record<string, string> = {
  paseo: "Ej: 1 hora",
  "guarderia-diurna": "Ej: de 8 a 19",
  "guarderia-noche": "Ej: por noche",
  visita: "Ej: 30 minutos",
  entrenamiento: "Ej: clase de 1 hora",
  peluqueria: "Ej: 2 horas",
  veterinaria: "Ej: 30 minutos",
};

const mensajeDe = (e: unknown, def: string) =>
  e instanceof ConvexError && typeof e.data === "string" ? e.data : def;

/** "12.500" o "12500" -> 12500 */
const aNumero = (s: string) => Number(s.replace(/\./g, "").replace(",", "."));

export default function BusinessProductos() {
  const datos = useQuery(api.tienda.misProductos, {});
  const crear = useMutation(api.tienda.crearProducto);
  const editar = useMutation(api.tienda.editarProducto);
  const borrar = useMutation(api.tienda.borrarProducto);
  const agregarServicio = useMutation(api.businesses.agregarServicio);
  const editarServicio = useMutation(api.businesses.editarServicio);
  const borrarServicio = useMutation(api.businesses.borrarServicio);
  const { formatPrice } = useCurrency();
  const [params, setParams] = useSearchParams();

  const [eligiendo, setEligiendo] = useState(false);
  const [borrador, setBorrador] = useState<Borrador | null>(null);
  const [servicio, setServicio] = useState<BorradorServicio | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [aBorrar, setABorrar] = useState<Id<"businessProducts"> | null>(null);
  const [servicioABorrar, setServicioABorrar] = useState<number | null>(null);

  // ?publicar=servicio|producto (desde el inicio del panel y la barra de progreso) abre el formulario directo
  const pedido = params.get("publicar");
  useEffect(() => {
    if (!datos || !datos.negocio.isVerified || !pedido) return;
    if (pedido === "servicio") abrirServicioNuevo();
    else if (pedido === "producto") setBorrador({ ...vacio });
    else setEligiendo(true);
    setParams((p) => {
      p.delete("publicar");
      return p;
    }, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datos === undefined, pedido]);

  if (datos === undefined) {
    return (
      <BusinessDashboardLayout>
        <div className="p-6 text-center text-pp-muted">Cargando…</div>
      </BusinessDashboardLayout>
    );
  }

  if (datos === null || !datos.negocio.isVerified) {
    return (
      <BusinessDashboardLayout>
        <div className="p-6 flex items-center justify-center min-h-[60vh]">
          <div className="text-center space-y-4 max-w-sm">
            <div className="bg-pp-mint/30 rounded-full p-6 inline-flex">
              <Store className="h-12 w-12 text-pp-green" />
            </div>
            <h2 className="text-xl font-black text-pp-text">
              {datos === null ? "Primero registrá tu negocio" : "Tu negocio está en revisión"}
            </h2>
            <p className="text-pp-muted text-sm">
              {datos === null
                ? "Cuando lo aprobemos vas a poder publicar tus servicios y productos en PawPal."
                : "Cuando lo aprobemos vas a poder publicar tus servicios y productos acá. Te avisamos por mail."}
            </p>
            {datos === null && (
              <Button asChild className="rounded-full bg-pp-green hover:bg-pp-greenHover text-white font-bold">
                <Link to="/become-business">Registrar mi negocio</Link>
              </Button>
            )}
          </div>
        </div>
      </BusinessDashboardLayout>
    );
  }

  const { negocio, productos, max, servicios, maxServicios } = datos;
  const lleno = productos.length >= max;
  const serviciosLlenos = servicios.length >= maxServicios;
  const editando = borrador !== null || servicio !== null;
  const esTienda = negocio.businessType === "petshop";

  function abrirServicioNuevo() {
    const t = tipoDeServicioNegocio({ name: "" }, negocio.businessType);
    const tipoValor = valorTipo(t.tipo, t.modalidad);
    setEligiendo(false);
    setBorrador(null);
    setServicio({ indice: null, tipoValor, name: nombreDeTipo(tipoValor), price: "", duration: "", description: "" });
  }
  const abrirProductoNuevo = () => {
    setEligiendo(false);
    setServicio(null);
    setBorrador({ ...vacio });
  };
  const abrirEdicion = (p: Producto) => {
    setServicio(null);
    setBorrador({
      id: p._id,
      nombre: p.nombre,
      precio: String(p.precio),
      categoria: p.categoria,
      descripcion: p.descripcion,
      hayStock: p.hayStock,
      fotoId: null,
      fotoUrl: p.fotoUrl,
    });
  };
  const abrirEdicionServicio = (s: Servicio) => {
    setBorrador(null);
    setServicio({
      indice: s.indice,
      tipoValor: valorTipo(s.tipo, s.modalidad),
      name: s.name,
      price: String(s.price),
      duration: s.duration,
      description: s.description,
    });
  };
  const cambiarTipo = (tipoValor: string) => {
    setServicio((s) => {
      if (!s) return s;
      // Si el nombre era el que propusimos para el tipo anterior (o estaba vacío), lo cambiamos con el tipo
      const propuesto = !s.name.trim() || s.name === nombreDeTipo(s.tipoValor);
      return { ...s, tipoValor, name: propuesto ? nombreDeTipo(tipoValor) : s.name };
    });
  };

  const guardar = async () => {
    if (!borrador) return;
    const precio = aNumero(borrador.precio);
    if (borrador.nombre.trim().length < 2) return toast.error("Poné el nombre del producto");
    if (!Number.isFinite(precio) || precio <= 0) return toast.error("Poné un precio mayor a cero");
    setGuardando(true);
    try {
      const comunes = {
        nombre: borrador.nombre,
        precio,
        categoria: borrador.categoria,
        descripcion: borrador.descripcion,
        hayStock: borrador.hayStock,
        ...(borrador.fotoId ? { fotoId: borrador.fotoId } : {}),
      };
      if (borrador.id) {
        await editar({ productoId: borrador.id, ...comunes });
        toast.success("Producto actualizado");
      } else {
        await crear(comunes);
        toast.success("Producto publicado en tu tienda");
      }
      setBorrador(null);
    } catch (e) {
      toast.error(mensajeDe(e, "No se pudo guardar. Probá de nuevo."));
    } finally {
      setGuardando(false);
    }
  };

  const guardarServicio = async () => {
    if (!servicio) return;
    const precio = aNumero(servicio.price);
    if (servicio.name.trim().length < 2) return toast.error("Poné el nombre del servicio");
    if (!Number.isFinite(precio) || precio <= 0) return toast.error("Poné un precio mayor a cero");
    const opcion = opcionDeValor(servicio.tipoValor);
    const datosServicio = {
      name: servicio.name,
      price: precio,
      duration: servicio.duration || undefined,
      description: servicio.description || undefined,
      tipo: opcion.tipo,
      ...(opcion.modalidad && { modalidad: opcion.modalidad }),
    };
    setGuardando(true);
    try {
      if (servicio.indice !== null) {
        await editarServicio({ indice: servicio.indice, ...datosServicio });
        toast.success("Servicio actualizado");
      } else {
        await agregarServicio(datosServicio);
        toast.success(
          EN_EXPLORAR.includes(opcion.tipo) ? "Servicio publicado: ya sale en Explorar" : "Servicio publicado en tu perfil"
        );
      }
      setServicio(null);
    } catch (e) {
      toast.error(mensajeDe(e, "No se pudo guardar. Probá de nuevo."));
    } finally {
      setGuardando(false);
    }
  };

  const cambiarStock = async (p: Producto) => {
    try {
      await editar({ productoId: p._id, hayStock: !p.hayStock });
      toast.success(p.hayStock ? "Marcado como agotado" : "Marcado como disponible");
    } catch (e) {
      toast.error(mensajeDe(e, "No se pudo cambiar. Probá de nuevo."));
    }
  };

  const confirmarBorrado = async (id: Id<"businessProducts">) => {
    try {
      await borrar({ productoId: id });
      toast.success("Producto borrado");
    } catch (e) {
      toast.error(mensajeDe(e, "No se pudo borrar. Probá de nuevo."));
    } finally {
      setABorrar(null);
    }
  };

  const confirmarBorradoServicio = async (indice: number) => {
    try {
      await borrarServicio({ indice });
      toast.success("Servicio borrado");
    } catch (e) {
      toast.error(mensajeDe(e, "No se pudo borrar. Probá de nuevo."));
    } finally {
      setServicioABorrar(null);
    }
  };

  const opcionServicio = servicio ? opcionDeValor(servicio.tipoValor) : null;

  const seccionServicios = (
    <section className="space-y-3" aria-labelledby="titulo-servicios">
      <h2 id="titulo-servicios" className="text-base font-black text-pp-text">
        Servicios <span className="text-pp-muted font-semibold">({servicios.length})</span>
      </h2>
      {servicios.length === 0 ? (
        <p className="text-sm text-pp-muted">
          Paseo, guardería, pensionado, baño… Con el tipo correcto salís en Explorar junto a los cuidadores.
        </p>
      ) : (
        <ul className="space-y-3">
          {servicios.map((s) => (
            <li key={s.indice} className="rounded-2xl border border-pp-border bg-white p-3 flex gap-3 items-start" data-testid="mi-servicio">
              <div className="h-12 w-12 shrink-0 rounded-xl bg-pp-mint/30 flex items-center justify-center">
                <PawPrint className="h-5 w-5 text-pp-green" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-bold text-pp-text leading-snug break-words">{s.name}</p>
                <p className="text-sm font-bold text-pp-green">
                  {formatPrice(s.price)}
                  {s.duration && <span className="font-medium text-pp-muted"> · {s.duration}</span>}
                </p>
                <div className="mt-1 flex flex-wrap gap-1.5 text-[11px] font-semibold">
                  <span className="rounded-full bg-pp-bg px-2 py-0.5 text-pp-muted">{opcionDeValor(valorTipo(s.tipo, s.modalidad)).label}</span>
                  {EN_EXPLORAR.includes(s.tipo) && (
                    <span className="rounded-full bg-pp-green/10 px-2 py-0.5 text-pp-green">Sale en Explorar</span>
                  )}
                </div>
                {servicioABorrar === s.indice ? (
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                    <span className="text-pp-text">¿Borrar este servicio?</span>
                    <Button size="sm" variant="destructive" className="rounded-full" onClick={() => confirmarBorradoServicio(s.indice)}>
                      Sí, borrar
                    </Button>
                    <Button size="sm" variant="ghost" className="rounded-full" onClick={() => setServicioABorrar(null)}>
                      No
                    </Button>
                  </div>
                ) : (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Button size="sm" variant="outline" className="rounded-full h-9" onClick={() => abrirEdicionServicio(s)}>
                      <Pencil className="h-3.5 w-3.5" /> Editar
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="rounded-full h-9 text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                      onClick={() => setServicioABorrar(s.indice)}
                      aria-label={`Borrar ${s.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Borrar
                    </Button>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  const seccionProductos = (
    <section className="space-y-3" aria-labelledby="titulo-productos">
      <h2 id="titulo-productos" className="text-base font-black text-pp-text">
        Productos <span className="text-pp-muted font-semibold">({productos.length} de {max})</span>
      </h2>
      {lleno && !borrador && (
        <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
          Llegaste al máximo de {max} productos por ahora. Borrá uno para sumar otro.
        </p>
      )}
      {productos.length === 0 ? (
        <p className="text-sm text-pp-muted">
          Alimento, correas, juguetes… Con foto y precio aparecen en tu tienda y en el buscador de Tiendas.
        </p>
      ) : (
        <ul className="space-y-3">
          {productos.map((p) => (
            <li
              key={p._id}
              className="rounded-2xl border border-pp-border bg-white p-3 flex gap-3 items-start"
              data-testid="mi-producto"
            >
              <div className="h-20 w-20 shrink-0 rounded-xl bg-pp-bg overflow-hidden flex items-center justify-center">
                {p.fotoUrl ? (
                  <img src={p.fotoUrl} alt={p.nombre} className="h-full w-full object-cover" loading="lazy" />
                ) : (
                  <Package className="h-7 w-7 text-pp-muted" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-bold text-pp-text leading-snug break-words">{p.nombre}</p>
                <p className="text-sm font-bold text-pp-green">{formatPrice(p.precio)}</p>
                <div className="mt-1 flex flex-wrap gap-1.5 text-[11px] font-semibold">
                  <span className="rounded-full bg-pp-bg px-2 py-0.5 text-pp-muted">{etiquetaCategoria(p.categoria)}</span>
                  {!p.hayStock && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-700">Agotado</span>}
                  {p.ocultoPorAdmin && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-rose-700">
                      <EyeOff className="h-3 w-3" /> Oculto por PawPal: escribinos a soporte@pawpal.lat
                    </span>
                  )}
                </div>
                {aBorrar === p._id ? (
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                    <span className="text-pp-text">¿Borrar este producto?</span>
                    <Button size="sm" variant="destructive" className="rounded-full" onClick={() => confirmarBorrado(p._id)}>
                      Sí, borrar
                    </Button>
                    <Button size="sm" variant="ghost" className="rounded-full" onClick={() => setABorrar(null)}>
                      No
                    </Button>
                  </div>
                ) : (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Button size="sm" variant="outline" className="rounded-full h-9" onClick={() => abrirEdicion(p)}>
                      <Pencil className="h-3.5 w-3.5" /> Editar
                    </Button>
                    <Button size="sm" variant="outline" className="rounded-full h-9" onClick={() => cambiarStock(p)}>
                      {p.hayStock ? "Marcar agotado" : "Hay stock"}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="rounded-full h-9 text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                      onClick={() => setABorrar(p._id)}
                      aria-label={`Borrar ${p.nombre}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Borrar
                    </Button>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  return (
    <BusinessDashboardLayout>
      <div className="p-4 md:p-8 max-w-3xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-black text-pp-text">Mis publicaciones</h1>
            <p className="text-sm text-pp-muted break-words">
              {servicios.length} {servicios.length === 1 ? "servicio" : "servicios"} · {productos.length}{" "}
              {productos.length === 1 ? "producto" : "productos"} · {negocio.businessName}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" className="rounded-full border-pp-border font-semibold">
              <Link to={`/business/${negocio._id}`}>
                <ExternalLink className="h-4 w-4" /> Ver mi perfil
              </Link>
            </Button>
            {!editando && !eligiendo && (
              <Button
                onClick={() => setEligiendo(true)}
                className="rounded-full bg-pp-green hover:bg-pp-greenHover text-white font-bold"
                data-testid="publicar"
              >
                <Plus className="h-4 w-4" /> Publicar
              </Button>
            )}
          </div>
        </div>

        {/* Elegir qué publicar */}
        {eligiendo && !editando && (
          <div className="rounded-3xl border border-pp-green/30 bg-white p-5 space-y-3" data-testid="elegir-publicacion">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-black text-pp-text">¿Qué querés publicar?</h2>
              <button
                type="button"
                onClick={() => setEligiendo(false)}
                aria-label="Cerrar"
                className="-mr-2 flex h-10 w-10 items-center justify-center rounded-full text-pp-muted hover:bg-pp-bg"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={abrirServicioNuevo}
                disabled={serviciosLlenos}
                data-testid="publicar-servicio"
                className="text-left rounded-2xl border-2 border-pp-border p-4 hover:border-pp-green hover:bg-pp-mint/10 disabled:opacity-50 min-h-[44px]"
              >
                <PawPrint className="h-6 w-6 text-pp-green" />
                <p className="mt-2 font-black text-pp-text">Un servicio</p>
                <p className="text-sm text-pp-muted">Algo que hacés: paseo, guardería, pensionado, baño, consulta.</p>
                <p className="mt-1 text-xs font-semibold text-pp-green">Paseo, guardería, visita y entrenamiento salen en Explorar.</p>
                {serviciosLlenos && <p className="mt-1 text-xs text-amber-700">Llegaste a {maxServicios}: borrá uno para sumar otro.</p>}
              </button>
              <button
                type="button"
                onClick={abrirProductoNuevo}
                disabled={lleno}
                data-testid="publicar-producto"
                className="text-left rounded-2xl border-2 border-pp-border p-4 hover:border-pp-green hover:bg-pp-mint/10 disabled:opacity-50 min-h-[44px]"
              >
                <Package className="h-6 w-6 text-pp-green" />
                <p className="mt-2 font-black text-pp-text">Un producto</p>
                <p className="text-sm text-pp-muted">Algo que vendés: alimento, correas, juguetes, accesorios.</p>
                <p className="mt-1 text-xs font-semibold text-pp-green">Sale en tu tienda y en el buscador de Tiendas.</p>
                {lleno && <p className="mt-1 text-xs text-amber-700">Llegaste a {max}: borrá uno para sumar otro.</p>}
              </button>
            </div>
          </div>
        )}

        {/* Formulario de servicio */}
        {servicio && opcionServicio && (
          <div className="rounded-3xl border border-pp-green/30 bg-white p-5 space-y-4" data-testid="form-servicio">
            <h2 className="text-lg font-black text-pp-text">{servicio.indice !== null ? "Editar servicio" : "Servicio nuevo"}</h2>
            <div className="space-y-1.5">
              <Label htmlFor="s-tipo">Tipo de servicio</Label>
              <NativeSelect
                id="s-tipo"
                value={servicio.tipoValor}
                onChange={(e) => cambiarTipo(e.target.value)}
                data-testid="tipo-servicio"
              >
                {OPCIONES_TIPO_SERVICIO.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </NativeSelect>
              <p className={EN_EXPLORAR.includes(opcionServicio.tipo) ? "text-xs text-pp-green font-semibold" : "text-xs text-pp-muted"}>
                {EN_EXPLORAR.includes(opcionServicio.tipo)
                  ? `Sale en Explorar, junto a los cuidadores, cuando alguien busca ${opcionServicio.label.replace(/ \(.*\)$/, "").toLowerCase()}.`
                  : "Sale en tu perfil y en la búsqueda de Negocios."}
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="s-nombre">Nombre</Label>
              <Input
                id="s-nombre"
                value={servicio.name}
                maxLength={MAX_NOMBRE_SERVICIO}
                placeholder="Ej: Paseo en grupo chico"
                onChange={(e) => setServicio({ ...servicio, name: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="s-precio">Precio (pesos)</Label>
                <Input
                  id="s-precio"
                  inputMode="decimal"
                  value={servicio.price}
                  placeholder="Ej: 8000"
                  onChange={(e) => setServicio({ ...servicio, price: e.target.value.replace(/[^\d.,]/g, "") })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="s-duracion">Duración (opcional)</Label>
                <Input
                  id="s-duracion"
                  value={servicio.duration}
                  maxLength={40}
                  placeholder={PLACEHOLDER_DURACION[servicio.tipoValor] ?? "Ej: 1 hora"}
                  onChange={(e) => setServicio({ ...servicio, duration: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="s-desc">Descripción (opcional)</Label>
              <Textarea
                id="s-desc"
                rows={3}
                maxLength={MAX_DESCRIPCION_SERVICIO}
                value={servicio.description}
                placeholder="Qué incluye, para qué tamaños, si buscás y llevás..."
                onChange={(e) => setServicio({ ...servicio, description: e.target.value })}
              />
            </div>
            <div className="flex gap-2 justify-end">
              <Button variant="ghost" className="rounded-full" onClick={() => setServicio(null)} disabled={guardando}>
                Cancelar
              </Button>
              <Button
                onClick={guardarServicio}
                disabled={guardando}
                className="rounded-full bg-pp-green hover:bg-pp-greenHover text-white font-bold"
                data-testid="guardar-servicio"
              >
                {guardando ? "Guardando…" : servicio.indice !== null ? "Guardar" : "Publicar"}
              </Button>
            </div>
          </div>
        )}

        {/* Formulario de producto */}
        {borrador && (
          <div className="rounded-3xl border border-pp-green/30 bg-white p-5 space-y-4" data-testid="form-producto">
            <h2 className="text-lg font-black text-pp-text">{borrador.id ? "Editar producto" : "Producto nuevo"}</h2>
            <div className="flex flex-col sm:flex-row gap-5">
              <PhotoUpload
                variant="square"
                currentUrl={borrador.fotoUrl ?? undefined}
                onUploadComplete={(r) =>
                  setBorrador((b) => (b ? { ...b, fotoId: r.storageId as Id<"_storage">, fotoUrl: r.url } : b))
                }
              />
              <div className="flex-1 space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="p-nombre">Nombre</Label>
                  <Input
                    id="p-nombre"
                    value={borrador.nombre}
                    maxLength={MAX_NOMBRE_PRODUCTO}
                    placeholder="Ej: Alimento Royal Canin Mini Adult 3 kg"
                    onChange={(e) => setBorrador({ ...borrador, nombre: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="p-precio">Precio (pesos)</Label>
                    <Input
                      id="p-precio"
                      inputMode="decimal"
                      value={borrador.precio}
                      placeholder="Ej: 25000"
                      onChange={(e) => setBorrador({ ...borrador, precio: e.target.value.replace(/[^\d.,]/g, "") })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="p-categoria">Categoría</Label>
                    <NativeSelect
                      id="p-categoria"
                      value={borrador.categoria}
                      onChange={(e) => setBorrador({ ...borrador, categoria: e.target.value as CategoriaProducto })}
                    >
                      {CATEGORIAS_PRODUCTO.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </NativeSelect>
                  </div>
                </div>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-desc">Descripción (opcional)</Label>
              <Textarea
                id="p-desc"
                rows={3}
                maxLength={MAX_DESCRIPCION_PRODUCTO}
                value={borrador.descripcion}
                placeholder="Tamaño, sabor, para qué mascota es, si hacés envíos..."
                onChange={(e) => setBorrador({ ...borrador, descripcion: e.target.value })}
              />
            </div>
            <label className="flex items-center gap-3 text-sm font-semibold text-pp-text min-h-[44px] cursor-pointer">
              <input
                type="checkbox"
                className="h-5 w-5 accent-[#006B54]"
                checked={borrador.hayStock}
                onChange={(e) => setBorrador({ ...borrador, hayStock: e.target.checked })}
              />
              Hay stock
            </label>
            <div className="flex gap-2 justify-end">
              <Button variant="ghost" className="rounded-full" onClick={() => setBorrador(null)} disabled={guardando}>
                Cancelar
              </Button>
              <Button
                onClick={guardar}
                disabled={guardando}
                className="rounded-full bg-pp-green hover:bg-pp-greenHover text-white font-bold"
                data-testid="guardar-producto"
              >
                {guardando ? "Guardando…" : borrador.id ? "Guardar" : "Publicar"}
              </Button>
            </div>
          </div>
        )}

        {servicios.length === 0 && productos.length === 0 && !editando && !eligiendo ? (
          <div className="rounded-3xl border-2 border-dashed border-pp-border bg-white p-8 text-center space-y-3">
            <Store className="h-10 w-10 text-pp-green mx-auto" />
            <p className="font-bold text-pp-text">Todavía no publicaste nada</p>
            <p className="text-sm text-pp-muted">
              Publicá lo que hacés (paseo, guardería, baño) y lo que vendés (alimento, accesorios). Con foto y precio te
              encuentran más.
            </p>
            <Button onClick={() => setEligiendo(true)} className="rounded-full bg-pp-green hover:bg-pp-greenHover text-white font-bold">
              <Plus className="h-4 w-4" /> Publicar
            </Button>
          </div>
        ) : esTienda ? (
          <>
            {seccionProductos}
            {seccionServicios}
          </>
        ) : (
          <>
            {seccionServicios}
            {seccionProductos}
          </>
        )}

        <div className="rounded-2xl border border-pp-border bg-white p-4 text-sm text-pp-muted leading-relaxed">
          Tus servicios y productos se ven en tu perfil de PawPal. Las reservas te llegan a Reservas; cuando alguien toca{" "}
          <strong className="text-pp-text">"Lo quiero"</strong> en un producto, te escribe por el chat de PawPal. El pago y la
          entrega los arreglás directo con esa persona. PawPal no cobra comisión y publicar es gratis hasta el 31/12.
        </div>
      </div>
    </BusinessDashboardLayout>
  );
}
