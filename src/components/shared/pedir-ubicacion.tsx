import { useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router";
import { Loader2, MapPin, Navigation, Search, X } from "lucide-react";
import { toast } from "sonner";
import { isNative } from "@/lib/capacitor";
import { checkGeolocationPermission } from "@/lib/geolocation";
import { BARRIOS, normalizar, type Barrio } from "@/lib/barrios";
import { getUbicacion, marcarPreguntado, setUbicacion, usarMiUbicacion, yaPreguntamos } from "@/lib/ubicacion";
import { buscarLocalidad, buscarLocalidades, etiquetaLocalidad, type Localidad } from "@/lib/localidades";
import { SelectorCiudad } from "@/components/shared/selector-ciudad";
import { cn } from "@/lib/utils";

const OPEN_EVENT = "pp-ubicacion-abrir";

/** Opens the location sheet straight on the barrio picker (e.g. from the "Palermo · Cambiar" chip in Explorar). */
export function abrirSelectorUbicacion() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

/** Same picker with its own title and line (e.g. after adding a pet, when the account has no barrio yet). */
export function abrirSelectorBarrioPara(textos: { titulo: string; texto?: string }) {
  window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: textos }));
}

// Where the first-open question may appear. In the app: the first screens after opening it.
// On the web only where sitters are listed, so the landing and sign-up stay clean.
const NATIVE_PATHS = ["/", "/explorar", "/search", "/sitter/dashboard"];
const WEB_PATHS = ["/explorar", "/search"];

type Paso = "intro" | "barrio";

/**
 * First-open location question (mounted once, in AppLayout).
 * 1. If the phone already allowed location, it's read silently and nothing is shown.
 * 2. Otherwise, once per device, a bottom sheet explains why and offers "Usar mi ubicación"
 *    (system prompt) or "Elegir mi barrio" (manual fallback, also shown if the prompt is denied).
 */
export function PedirUbicacion() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [paso, setPaso] = useState<Paso>("intro");
  const [aviso, setAviso] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const [textos, setTextos] = useState<{ titulo: string; texto?: string } | null>(null);

  const enRutaPermitida = (isNative ? NATIVE_PATHS : WEB_PATHS).includes(pathname);

  // First open: decide whether to ask
  useEffect(() => {
    if (!enRutaPermitida || getUbicacion() || yaPreguntamos()) return;
    let cancelado = false;
    const t = window.setTimeout(async () => {
      const permiso = await checkGeolocationPermission();
      if (cancelado) return;
      if (permiso === "granted") {
        // Already allowed (e.g. from an older version): use it without asking again
        const { ubicacion } = await usarMiUbicacion();
        if (!ubicacion && !cancelado) {
          setPaso("intro");
          setOpen(true);
        }
        return;
      }
      if (permiso === "unsupported") {
        setPaso("barrio");
        setAviso(null);
      } else {
        setPaso("intro");
      }
      setOpen(true);
    }, 700);
    return () => {
      cancelado = true;
      window.clearTimeout(t);
    };
  }, [enRutaPermitida]);

  // "Cambiar" from Explorar / the map
  useEffect(() => {
    const abrir = (e: Event) => {
      const d = (e as CustomEvent).detail;
      setTextos(d && typeof d.titulo === "string" ? d : null);
      setPaso("barrio");
      setAviso(null);
      setOpen(true);
    };
    window.addEventListener(OPEN_EVENT, abrir);
    return () => window.removeEventListener(OPEN_EVENT, abrir);
  }, []);

  const cerrar = () => {
    marcarPreguntado();
    setOpen(false);
    setCargando(false);
    setTextos(null);
  };

  const onUsarUbicacion = async () => {
    setCargando(true);
    const { ubicacion, outsideCity } = await usarMiUbicacion();
    setCargando(false);
    if (ubicacion) {
      setOpen(false);
      toast.success(`Listo, te mostramos cuidadores cerca de ${ubicacion.label ?? ubicacion.city}`);
      return;
    }
    setAviso(
      outsideCity
        ? "Por ahora PawPal está en Argentina y Uruguay. Elegí la ciudad o el barrio donde buscás cuidador."
        : "No pudimos acceder a tu ubicación. Elegí tu barrio y te mostramos los cuidadores de la zona. Si querés, después la activás en los ajustes del teléfono."
    );
    setPaso("barrio");
  };

  const onElegirBarrio = (b: Barrio) => {
    setUbicacion({ lat: b.lat, lng: b.lng, city: b.city, label: b.name, source: "manual" });
    setOpen(false);
    toast.success(`Listo, te mostramos cuidadores cerca de ${b.name}`);
  };

  // Cualquier ciudad de Argentina o Uruguay (10/12): se busca alrededor de su centro
  const onElegirCiudad = (l: Localidad) => {
    setUbicacion({ lat: l.lat, lng: l.lng, city: l.nombre, source: "manual" });
    setOpen(false);
    toast.success(`Listo, te mostramos cuidadores cerca de ${etiquetaLocalidad(l).split(" · ")[0]}`);
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[2000] flex items-end justify-center bg-black/40 md:items-center" role="dialog" aria-modal="true" aria-labelledby="pedir-ubicacion-titulo">
      <div
        className="flex max-h-[92dvh] w-full flex-col rounded-t-[28px] bg-white text-pp-text shadow-2xl md:max-w-md md:rounded-[28px]"
        style={{ paddingBottom: "max(env(safe-area-inset-bottom), 16px)" }}
      >
        {paso === "intro" ? (
          <div className="flex flex-col gap-5 px-6 pb-2 pt-7">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#EAF5F1]">
              <MapPin className="h-8 w-8 text-pp-green" strokeWidth={2} />
            </div>
            <div className="flex flex-col gap-2">
              <h2 id="pedir-ubicacion-titulo" className="text-[24px] font-bold leading-tight tracking-[-0.01em]">
                Encontrá cuidadores cerca tuyo
              </h2>
              <p className="text-[15px] leading-relaxed text-pp-muted">
                Con tu ubicación te mostramos en el mapa quiénes están en tu barrio y te recomendamos los más cercanos.
                En tu cuenta guardamos solo el barrio, nunca tu ubicación exacta.
              </p>
            </div>
            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={onUsarUbicacion}
                disabled={cargando}
                className="flex h-14 items-center justify-center gap-2 rounded-full bg-pp-green px-6 text-[17px] font-bold text-white shadow-lg shadow-pp-green/20 transition-colors hover:bg-pp-dark disabled:opacity-70"
              >
                {cargando ? <Loader2 className="h-5 w-5 animate-spin" /> : <Navigation className="h-5 w-5" />}
                Usar mi ubicación
              </button>
              <button
                type="button"
                onClick={() => {
                  setAviso(null);
                  setPaso("barrio");
                }}
                className="flex h-12 items-center justify-center rounded-full px-6 text-[15px] font-bold text-pp-text hover:bg-pp-bg"
              >
                Elegir mi barrio o ciudad
              </button>
              <button type="button" onClick={cerrar} className="h-10 text-[13px] font-medium text-pp-muted underline-offset-4 hover:underline">
                Ahora no
              </button>
            </div>
          </div>
        ) : (
          <SelectorBarrio aviso={aviso} onElegir={onElegirBarrio} onElegirCiudad={onElegirCiudad} onCerrar={cerrar} onGps={onUsarUbicacion} cargando={cargando} titulo={textos?.titulo} texto={textos?.texto} />
        )}
      </div>
    </div>
  );
}

// También lo usa el cuidador para marcar su barrio (src/components/sitter/barrio-cuidador.tsx): ahí llega `ciudad`
// (la de su cuenta) y no hay `onGps`, porque su zona es donde ofrece el servicio y no donde está el celular.
export function SelectorBarrio({
  aviso,
  onElegir,
  onElegirCiudad,
  onCerrar,
  onGps,
  cargando,
  titulo,
  texto,
  ciudad: ciudadInicial,
}: {
  aviso: string | null;
  onElegir: (b: Barrio) => void;
  /** Con esto se puede elegir cualquier ciudad de Argentina o Uruguay además de los barrios (dueños, Explorar). */
  onElegirCiudad?: (l: Localidad) => void;
  onCerrar: () => void;
  onGps?: () => void;
  cargando: boolean;
  titulo?: string;
  texto?: string;
  ciudad?: Barrio["city"];
}) {
  const actual = getUbicacion();
  const conCiudades = !!onElegirCiudad;
  const fueraDeBarrios = conCiudades && !!actual && actual.city !== "Buenos Aires" && actual.city !== "Montevideo";
  const [ciudad, setCiudad] = useState<Barrio["city"] | "otra">(
    ciudadInicial ?? (fueraDeBarrios ? "otra" : actual?.city === "Montevideo" ? "Montevideo" : "Buenos Aires")
  );
  const [q, setQ] = useState("");
  const [otra, setOtra] = useState<string>(fueraDeBarrios ? actual!.city : "");

  const lista = useMemo(() => {
    const nq = normalizar(q);
    return BARRIOS.filter((b) => (nq ? normalizar(b.name).includes(nq) : b.city === ciudad)).sort((a, b) =>
      a.city === b.city ? a.name.localeCompare(b.name, "es") : a.city === ciudad ? -1 : 1
    );
  }, [q, ciudad]);
  // Escribiendo: también las ciudades de los dos países (sin repetir las que ya salen como barrio)
  const ciudades = useMemo(() => {
    if (!conCiudades || !q.trim()) return [];
    const barrios = new Set(lista.map((b) => normalizar(b.name)));
    return buscarLocalidades(q, 25).filter((l) => !barrios.has(normalizar(l.nombre)));
  }, [q, lista, conCiudades]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-start justify-between gap-3 px-6 pb-3 pt-6">
        <h2 id="pedir-ubicacion-titulo" className="text-[22px] font-bold leading-tight">
          {titulo ?? (conCiudades ? "¿Dónde buscás?" : "¿En qué barrio buscás?")}
        </h2>
        <button type="button" onClick={onCerrar} aria-label="Cerrar" className="-mr-2 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-pp-bg">
          <X className="h-5 w-5" />
        </button>
      </div>
      {texto && <p className="-mt-1 mb-3 px-6 text-[14px] leading-relaxed text-pp-muted">{texto}</p>}
      {aviso && <p className="mx-6 mb-3 rounded-2xl bg-[#FFF6E5] px-4 py-3 text-[13px] leading-relaxed text-[#7A4E0B]">{aviso}</p>}
      <div className="flex flex-col gap-3 px-6 pb-3">
        <label className="flex h-12 items-center gap-2 rounded-full border border-pp-border px-4 focus-within:border-pp-text">
          <Search className="h-4 w-4 shrink-0 text-pp-muted" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={conCiudades ? "Buscar barrio o ciudad" : "Buscar barrio"}
            className="h-full w-full bg-transparent text-[16px] outline-none placeholder:text-pp-muted"
            autoComplete="off"
          />
        </label>
        {!q && (
          <div className="-mx-6 flex gap-2 overflow-x-auto px-6 scrollbar-hide">
            {([...["Buenos Aires", "Montevideo"], ...(conCiudades ? ["otra"] : [])] as Array<Barrio["city"] | "otra">).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCiudad(c)}
                aria-pressed={ciudad === c}
                className={cn(
                  "h-10 shrink-0 whitespace-nowrap rounded-full border px-3.5 text-[13px] font-bold transition-colors",
                  ciudad === c ? "border-pp-text bg-pp-text text-white" : "border-pp-border bg-white text-pp-text"
                )}
              >
                {c === "otra" ? "Otra ciudad" : c}
              </button>
            ))}
          </div>
        )}
      </div>
      {!q && ciudad === "otra" && onElegirCiudad ? (
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-6 pb-3" style={{ maxHeight: "50dvh" }}>
          <p className="text-[13px] text-pp-muted">Elegí país, provincia o departamento y ciudad. También podés escribirla arriba.</p>
          <SelectorCiudad value={otra} onChange={setOtra} />
          <button
            type="button"
            disabled={!buscarLocalidad(otra)}
            onClick={() => {
              const l = buscarLocalidad(otra);
              if (l) onElegirCiudad(l);
            }}
            className="flex h-12 items-center justify-center rounded-full bg-pp-green px-6 text-[15px] font-bold text-white disabled:opacity-50"
          >
            Ver cuidadores de esta zona
          </button>
        </div>
      ) : (
      <ul className="min-h-0 flex-1 overflow-y-auto px-3 pb-2" style={{ maxHeight: "50dvh" }}>
        {lista.map((b) => (
          <li key={`${b.city}-${b.name}`}>
            <button
              type="button"
              onClick={() => onElegir(b)}
              className={cn(
                "flex h-12 w-full items-center justify-between rounded-xl px-3 text-left text-[15px] font-medium hover:bg-pp-bg",
                actual?.label === b.name && actual?.city === b.city && "bg-[#EAF5F1]"
              )}
            >
              <span>{b.name}</span>
              {q && <span className="text-[13px] text-pp-muted">{b.city}</span>}
            </button>
          </li>
        ))}
        {ciudades.map((l) => (
          <li key={`ciudad-${l.nombre}`}>
            <button
              type="button"
              onClick={() => onElegirCiudad?.(l)}
              className={cn(
                "flex min-h-12 w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-medium hover:bg-pp-bg",
                !actual?.label && actual?.city === l.nombre && "bg-[#EAF5F1]"
              )}
            >
              <span>{etiquetaLocalidad(l).split(" · ")[0]}</span>
              <span className="text-right text-[13px] text-pp-muted">{etiquetaLocalidad(l).split(" · ")[1]}</span>
            </button>
          </li>
        ))}
        {lista.length === 0 && ciudades.length === 0 && (
          <li className="px-3 py-4 text-[14px] text-pp-muted">
            {conCiudades ? "No encontramos ese barrio o ciudad. Probá con otro cercano." : "No encontramos ese barrio. Probá con otro cercano."}
          </li>
        )}
      </ul>
      )}
      {onGps && (
        <div className="border-t border-pp-border px-6 pt-3">
          <button
            type="button"
            onClick={onGps}
            disabled={cargando}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-full text-[14px] font-bold text-pp-green hover:bg-pp-bg disabled:opacity-70"
          >
            {cargando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Navigation className="h-4 w-4" />}
            Usar mi ubicación actual
          </button>
        </div>
      )}
    </div>
  );
}
