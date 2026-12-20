import { useEffect, useRef, useState } from "react";
import { useVolver } from "@/lib/volver";
import { Link, useSearchParams } from "react-router";
import {
  ChevronLeft,
  List,
  Map as MapIcon,
  LayoutGrid,
  MapPin,
  Store,
  User,
  SlidersHorizontal,
  X,
  Navigation,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { SearchFilters, type FilterValues, DEFAULT_FILTERS } from "@/components/search/search-filters";
import { SitterList } from "@/components/search/sitter-list";
import { SitterMap } from "@/components/search/sitter-map";
import { BusinessCard } from "@/components/search/business-card";
import { useNegociosAliados } from "@/components/business/aliado-chip";
import { NativeSelect } from "@/components/ui/native-select";
import { useQuery } from "convex/react";
import { api } from "@convex/api";
import { DEFAULT_CITY } from "@/lib/cities";
import { buscarLocalidad } from "@/lib/localidades";
import { argsRadio, puntoDeBusqueda, RADIO_INICIAL, siguienteRadio } from "@/lib/busqueda-radio";
import { abrirSelectorUbicacion } from "@/components/shared/pedir-ubicacion";
import { useAuthenticatedUser } from "@/lib/mock-user";
import { cn } from "@/lib/utils";
import { usarMiUbicacion, useUbicacion } from "@/lib/ubicacion";
import { toast } from "sonner";

// Tienda fase 1 (23/11): "Pet shops" primero. "Con tienda" (PM 18/11) = los que venden productos, de cualquier tipo.
const BUSINESS_TYPE_OPTIONS = [
  { value: "all", label: "Todos los tipos" },
  { value: "tienda", label: "Con tienda" },
  { value: "petshop", label: "Pet shops" },
  { value: "hotel", label: "Hotel canino" },
  { value: "kennel", label: "Guardería" },
  { value: "trainer", label: "Entrenador" },
  { value: "groomer", label: "Peluquería" },
  { value: "daycare", label: "Centro de día" },
  { value: "vet", label: "Veterinaria" },
  { value: "other", label: "Otro" },
];

const SERVICE_MAP: Record<string, string> = {
  "Guardería": "guarderia",
  "Paseo": "paseo",
  "Alimentación / visita": "visita",
  "Entrenamiento": "entrenamiento",
  // Legacy labels for backwards compat
  "Hospedaje": "guarderia",
  "Guardería de día": "guarderia",
  "Cuidado todo el día": "guarderia",
  "Cuidado a domicilio": "guarderia",
  "Alimentación": "visita",
  "Visita a domicilio": "visita",
};

// Reverse map: code → Spanish label (for URL param → panel sync)
const CODE_TO_LABEL: Record<string, string> = {
  guarderia: "Guardería",
  paseo: "Paseo",
  visita: "Alimentación / visita",
  entrenamiento: "Entrenamiento",
  // Legacy codes
  walking: "Paseo",
  visit: "Alimentación / visita",
  home_visit: "Alimentación / visita",
  home_care: "Guardería",
  daycare: "Guardería",
  overnight: "Guardería",
  boarding: "Guardería",
  training: "Entrenamiento",
};
const PET_MAP: Record<string, "dog" | "cat" | "other"> = {
  "Perros": "dog",
  "Gatos": "cat",
  "Otros": "other",
};
const SIZE_MAP: Record<string, "small" | "medium" | "large"> = {
  "Pequeño": "small",
  "Mediano": "medium",
  "Grande": "large",
};

export default function SearchPage() {
  const volver = useVolver("/explorar");
  const [searchParams] = useSearchParams();
  const serviceParam = searchParams.get("service");
  const { user } = useAuthenticatedUser();

  // ?modo=negocios (desde la tarjeta de tiendas de Explorar) abre directo en Negocios
  const [mode, setMode] = useState<"sitters" | "businesses">(searchParams.get("modo") === "negocios" ? "businesses" : "sitters");
  // Explorar's "Ver mapa" opens /search?vista=mapa
  const [view, setView] = useState<"list" | "map">(searchParams.get("vista") === "mapa" ? "map" : "list");
  const [sheetOpen, setSheetOpen] = useState(false);
  // Desde dónde se busca (10/12, toda Argentina y Uruguay): ?city= (links de los mails y del buscador de la portada),
  // si no la ubicación de este teléfono (GPS, barrio o ciudad elegidos), si no el centro de la ciudad de la cuenta.
  // Con punto se busca por radio (10 km de entrada); la X del chip vuelve a la búsqueda por ciudad, por puntaje.
  const ubicacion = useUbicacion();
  const ciudadUrl = searchParams.get("city");
  const [usarUrl, setUsarUrl] = useState(() => !!buscarLocalidad(ciudadUrl));
  const [sinRadio, setSinRadio] = useState(false);
  const ubicacionInicial = useRef(ubicacion);
  useEffect(() => {
    // Eligió otra zona en la hoja de ubicación: manda sobre el ?city= del link
    if (ubicacion !== ubicacionInicial.current) {
      setUsarUrl(false);
      setSinRadio(false);
    }
  }, [ubicacion]);
  const punto = usarUrl ? puntoDeBusqueda(null, ciudadUrl) : puntoDeBusqueda(ubicacion, (user as any)?.city);
  const city = punto?.city || (user as any)?.city || DEFAULT_CITY;
  // ?tipo=tienda (menú "Tiendas" y "Ver todas" de Explorar) o ?tipo=petshop
  const [businessTypeFilter, setBusinessTypeFilter] = useState(
    searchParams.get("tipo") === "tienda" ? "tienda" : searchParams.get("tipo") === "petshop" ? "petshop" : "all"
  );
  // Translate URL service code to Spanish label for the filter panel
  const initialServiceLabel = serviceParam ? (CODE_TO_LABEL[serviceParam] ?? serviceParam) : null;
  const [activeFilters, setActiveFilters] = useState<FilterValues>({
    services: initialServiceLabel ? [initialServiceLabel] : [],
    pets: [],
    sizes: [],
    priceRange: [0, 10000],
    minRating: null,
    maxDistance: 20,
    badges: [],
  });
  const [sortBy, setSortBy] = useState("relevancia");

  // Radio de búsqueda: 10 km de entrada, vuelve a 10 cuando cambia el punto
  const userCoords = punto && !sinRadio ? { lat: punto.lat, lng: punto.lng } : null;
  const [geoRadius, setGeoRadius] = useState<number>(RADIO_INICIAL);
  const clavePunto = punto ? `${punto.lat},${punto.lng}` : "";
  useEffect(() => setGeoRadius(RADIO_INICIAL), [clavePunto]);
  const [geoLoading, setGeoLoading] = useState(false);

  const handleRequestLocation = async () => {
    setGeoLoading(true);
    const { ubicacion: u, outsideCity } = await usarMiUbicacion();
    setGeoLoading(false);
    if (u) {
      setUsarUrl(false);
      setSinRadio(false);
      setVisibleCount(20);
      // La cuenta guarda solo el barrio, y solo de dueños (UbicacionEnCuenta): un cuidador que busca desde otro lado no se mueve en el mapa
    } else if (outsideCity) {
      toast.info("Por ahora PawPal está en Argentina y Uruguay. Elegí la ciudad donde buscás.");
    } else {
      toast.info("No pudimos obtener tu ubicación. Podés elegir el barrio o la ciudad a mano.");
    }
  };

  const VALID_SERVICE_CODES = new Set(Object.values(SERVICE_MAP));
  const rawService = activeFilters.services.length > 0 ? activeFilters.services[0] : undefined;
  const serviceType = rawService
    ? (VALID_SERVICE_CODES.has(rawService) ? rawService : SERVICE_MAP[rawService])
    : undefined;
  const petType = activeFilters.pets.length > 0
    ? PET_MAP[activeFilters.pets[0]]
    : undefined;
  const petSize = petType === "dog" && activeFilters.sizes.length > 0
    ? SIZE_MAP[activeFilters.sizes[0]]
    : undefined;
  const minRating = activeFilters.minRating ?? undefined;

  const [visibleCount, setVisibleCount] = useState(20);

  const sittersData = useQuery(
    api.sitters.getSittersByLocation,
    mode === "sitters"
      ? {
          // Con punto: por radio, sin ciudad (entran los de las ciudades vecinas). Sin punto: la ciudad, por puntaje.
          ...(userCoords && punto ? argsRadio(punto, geoRadius) : { city }),
          ...(serviceType && { serviceType }),
          ...(petType && { petType }),
          ...(petSize && { petSize }),
          ...(minRating && { minRating }),
          limit: visibleCount,
        }
      : "skip"
  );
  // "Cargar más" solo sube el límite: mientras llega la lista más larga se sigue mostrando la actual,
  // en vez de vaciar la página (y mover el scroll) por un momento.
  const filtersKey = JSON.stringify([mode, city, serviceType, petType, petSize, minRating, userCoords, geoRadius]);
  const lastSitters = useRef<{ key: string; data: NonNullable<typeof sittersData> } | null>(null);
  if (sittersData !== undefined) lastSitters.current = { key: filtersKey, data: sittersData };
  const shownSitters = sittersData ?? (lastSitters.current?.key === filtersKey ? lastSitters.current.data : undefined);
  const loadingMoreSitters = sittersData === undefined && shownSitters !== undefined;
  const sitters = shownSitters?.sitters;
  const hasMoreSitters = shownSitters?.hasMore ?? false;

  const todosLosNegocios = useQuery(
    api.businesses.getVerifiedBusinesses,
    mode === "businesses"
      ? {
          city,
          ...(businessTypeFilter && businessTypeFilter !== "all" && businessTypeFilter !== "tienda" && { businessType: businessTypeFilter }),
        }
      : "skip"
  );
  const soloTiendas = businessTypeFilter === "tienda";
  const negociosAliados = useNegociosAliados();
  const businesses = soloTiendas
    ? todosLosNegocios?.filter((b: any) => (b.productosVisibles ?? 0) > 0)
    : todosLosNegocios;

  const filteredSitters = (() => {
    if (!sitters) return undefined;
    let results = [...sitters];

    const [minPrice, maxPrice] = activeFilters.priceRange;
    if (minPrice > 0 || maxPrice < 10000) {
      results = results.filter((s) => {
        const prices = s.services.map((svc: any) => svc.basePrice ?? svc.price ?? 0);
        const lowest = Math.min(...prices);
        return lowest >= minPrice && lowest <= maxPrice;
      });
    }

    if (activeFilters.badges.length > 0) {
      results = results.filter((s) =>
        activeFilters.badges.includes(s.profile.badge ?? "")
      );
    }

    switch (sortBy) {
      case "precio-bajo":
        results.sort((a, b) => {
          const aP = a.services.map((s: any) => s.basePrice ?? s.price).filter((v: any) => v != null && v > 0);
          const bP = b.services.map((s: any) => s.basePrice ?? s.price).filter((v: any) => v != null && v > 0);
          const aMin = aP.length ? Math.min(...aP) : Infinity;
          const bMin = bP.length ? Math.min(...bP) : Infinity;
          return aMin - bMin;
        });
        break;
      case "precio-alto":
        results.sort((a, b) => {
          const aP = a.services.map((s: any) => s.basePrice ?? s.price).filter((v: any) => v != null && v > 0);
          const bP = b.services.map((s: any) => s.basePrice ?? s.price).filter((v: any) => v != null && v > 0);
          const aMax = aP.length ? Math.max(...aP) : 0;
          const bMax = bP.length ? Math.max(...bP) : 0;
          return bMax - aMax;
        });
        break;
      case "calificacion":
        results.sort((a, b) => b.profile.rating - a.profile.rating);
        break;
      case "resenas":
        results.sort((a, b) => b.profile.reviewCount - a.profile.reviewCount);
        break;
    }

    return results;
  })();

  const handleApplyFilters = (filters: FilterValues) => {
    setActiveFilters(filters);
    setVisibleCount(20);
    setSheetOpen(false);
  };

  const activeFilterCount = [
    activeFilters.services.length > 0,
    activeFilters.pets.length > 0,
    activeFilters.sizes.length > 0,
    activeFilters.priceRange[0] > 0 || activeFilters.priceRange[1] < 10000,
    activeFilters.minRating !== null,
    activeFilters.badges.length > 0,
  ].filter(Boolean).length;

  return (
    <div className="min-h-screen bg-pp-bg">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-xl border-b border-black/5" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-3 space-y-3">
          <div className="flex items-center gap-2 sm:gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="rounded-full shrink-0 h-10 w-10 hover:bg-pp-bg"
              onClick={() => volver()}
            >
              <ChevronLeft className="w-5 h-5" />
            </Button>

            {/* Dónde: abre la hoja de barrio o ciudad (cualquier ciudad de Argentina y Uruguay) */}
            <div className="flex-grow min-w-0 max-w-xs">
              <button
                type="button"
                onClick={abrirSelectorUbicacion}
                className="flex h-10 w-full min-w-0 items-center gap-2 rounded-full bg-pp-bg pl-3.5 pr-3 text-left text-sm font-medium text-pp-text"
                aria-label="Cambiar zona"
              >
                <MapPin className="w-4 h-4 text-pp-green shrink-0" />
                <span className="min-w-0 flex-1 truncate">{punto?.texto ?? city}</span>
                <span className="shrink-0 text-xs font-semibold text-pp-green">Cambiar</span>
              </button>
            </div>

            {/* Geolocation button */}
            {ubicacion?.source === "gps" && userCoords && !usarUrl ? (
              <div className="flex items-center gap-1.5 bg-pp-mint text-pp-green rounded-full pl-3 pr-1.5 py-1 text-xs font-semibold shrink-0">
                <Navigation className="w-3 h-3" />
                <span className="hidden min-[440px]:inline">Tu ubicación</span>
                <button onClick={() => { setSinRadio(true); setVisibleCount(20); }} className="ml-1 p-0.5 rounded-full hover:bg-pp-green/10" aria-label="Buscar por ciudad"><X className="w-3 h-3" /></button>
              </div>
            ) : (
              <Button
                variant="outline"
                size="sm"
                className="rounded-full border-pp-border gap-1.5 text-xs font-semibold shrink-0"
                onClick={handleRequestLocation}
                disabled={geoLoading}
                aria-label="Mi ubicación"
              >
                {geoLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Navigation className="w-3.5 h-3.5" />}
                <span className="hidden min-[440px]:inline">Mi ubicación</span>
              </Button>
            )}

            {/* Segmented mode control */}
            <div className="hidden sm:flex items-center bg-pp-bg rounded-full p-1 gap-0.5">
              <button
                onClick={() => setMode("sitters")}
                className={cn(
                  "flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-semibold transition-all duration-200",
                  mode === "sitters"
                    ? "bg-white text-pp-text shadow-sm"
                    : "text-pp-muted hover:text-pp-text"
                )}
              >
                <User className="w-3.5 h-3.5" />
                Cuidadores
              </button>
              <button
                onClick={() => setMode("businesses")}
                className={cn(
                  "flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-semibold transition-all duration-200",
                  mode === "businesses"
                    ? "bg-white text-pp-text shadow-sm"
                    : "text-pp-muted hover:text-pp-text"
                )}
              >
                <Store className="w-3.5 h-3.5" />
                Negocios
              </button>
            </div>

            {/* Mobile filters button */}
            {mode === "sitters" && (
              <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
                <SheetTrigger asChild>
                  <Button
                    variant="outline"
                    className="rounded-full h-10 gap-2 border-pp-border md:hidden relative shrink-0"
                    aria-label="Filtros"
                  >
                    <SlidersHorizontal className="w-4 h-4" />
                    <span className="hidden min-[440px]:inline">Filtros</span>
                    {activeFilterCount > 0 && (
                      <span className="absolute -top-1 -right-1 h-5 w-5 bg-pp-green text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                        {activeFilterCount}
                      </span>
                    )}
                  </Button>
                </SheetTrigger>
                <SheetContent side="right" className="w-full sm:w-[400px] overflow-y-auto">
                  <SheetHeader className="mb-6">
                    <SheetTitle>Filtros</SheetTitle>
                  </SheetHeader>
                  <SearchFilters filters={activeFilters} onChange={handleApplyFilters} />
                </SheetContent>
              </Sheet>
            )}
          </div>

          {/* Mobile segmented control */}
          <div className="flex sm:hidden items-center bg-pp-bg rounded-full p-1 gap-0.5">
            <button
              onClick={() => setMode("sitters")}
              className={cn(
                "flex-1 flex items-center justify-center gap-1.5 py-2 rounded-full text-sm font-semibold transition-all duration-200",
                mode === "sitters"
                  ? "bg-white text-pp-text shadow-sm"
                  : "text-pp-muted"
              )}
            >
              <User className="w-3.5 h-3.5" />
              Cuidadores
            </button>
            <button
              onClick={() => setMode("businesses")}
              className={cn(
                "flex-1 flex items-center justify-center gap-1.5 py-2 rounded-full text-sm font-semibold transition-all duration-200",
                mode === "businesses"
                  ? "bg-white text-pp-text shadow-sm"
                  : "text-pp-muted"
              )}
            >
              <Store className="w-3.5 h-3.5" />
              Negocios
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1400px] px-4 sm:px-6 py-6 sm:py-8">
        <div className="flex flex-col lg:flex-row gap-8">
          {/* Desktop Filters Sidebar */}
          {mode === "sitters" && (
            <aside className="hidden md:block w-64 flex-shrink-0">
              <div className="sticky top-28 max-h-[calc(100vh-8rem)] overflow-y-auto bg-white rounded-2xl border border-pp-border/60 p-5 shadow-sm">
                <div className="flex items-center justify-between mb-5">
                  <h2 className="text-base font-bold text-pp-text">Filtros</h2>
                  {activeFilterCount > 0 && (
                    <span className="text-xs font-semibold text-pp-green bg-pp-mint px-2 py-0.5 rounded-full">
                      {activeFilterCount} activos
                    </span>
                  )}
                </div>
                <SearchFilters filters={activeFilters} onChange={handleApplyFilters} />
              </div>
            </aside>
          )}

          {/* Results Area */}
          <div className="flex-grow min-w-0">
            {/* SITTERS MODE */}
            {mode === "sitters" && (
              <>
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
                  <div>
                    <h1
                      className="text-2xl sm:text-3xl text-pp-text tracking-tight"
                      style={{ fontFamily: "'Instrument Serif', serif" }}
                    >
                      {filteredSitters === undefined
                        ? "Buscando cuidadores..."
                        : `${filteredSitters.length}${hasMoreSitters ? "+" : ""} ${filteredSitters.length === 1 && !hasMoreSitters ? "cuidador" : "cuidadores"}`}
                    </h1>
                    <p className="text-sm text-pp-muted mt-0.5 flex items-center gap-1">
                      <MapPin className="w-3 h-3" /> {userCoords && punto ? `${punto.texto} · hasta ${geoRadius} km` : city}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <Select value={sortBy} onValueChange={setSortBy}>
                      <SelectTrigger className="w-full sm:w-[170px] rounded-full border-pp-border/60 bg-white h-9 text-sm">
                        <SelectValue placeholder="Ordenar por" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="relevancia">Relevancia</SelectItem>
                        <SelectItem value="precio-bajo">Precio menor</SelectItem>
                        <SelectItem value="precio-alto">Precio mayor</SelectItem>
                        <SelectItem value="calificacion">Mejor valorados</SelectItem>
                        <SelectItem value="resenas">Más reseñas</SelectItem>
                      </SelectContent>
                    </Select>

                    {/* View toggle */}
                    <div className="hidden sm:flex items-center bg-white border border-pp-border/60 rounded-full p-0.5">
                      <button
                        onClick={() => setView("list")}
                        className={cn(
                          "p-2 rounded-full transition-all",
                          view === "list" ? "bg-pp-bg text-pp-text" : "text-pp-muted hover:text-pp-text"
                        )}
                      >
                        <LayoutGrid className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setView("map")}
                        className={cn(
                          "p-2 rounded-full transition-all",
                          view === "map" ? "bg-pp-bg text-pp-text" : "text-pp-muted hover:text-pp-text"
                        )}
                      >
                        <MapIcon className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Distance radius slider (only when geolocation active) */}
                {userCoords && (
                  <div className="flex items-center gap-3 mb-4 p-3 rounded-xl bg-pp-mint/50 border border-pp-green/10">
                    <Navigation className="w-4 h-4 text-pp-green shrink-0" />
                    <div className="flex-1 space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold text-pp-green">Radio de búsqueda</span>
                        <span className="font-bold text-pp-green">{geoRadius} km</span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={50}
                        value={geoRadius}
                        onChange={(e) => { setGeoRadius(Number(e.target.value)); setVisibleCount(20); }}
                        className="w-full accent-pp-green h-1.5"
                      />
                    </div>
                  </div>
                )}

                {/* Active filter chips */}
                {(() => {
                  const chips: { label: string; onRemove: () => void }[] = [];
                  activeFilters.services.forEach((s) => chips.push({ label: s, onRemove: () => setActiveFilters((f) => ({ ...f, services: f.services.filter((x) => x !== s) })) }));
                  activeFilters.pets.forEach((p) => chips.push({ label: p, onRemove: () => setActiveFilters((f) => ({ ...f, pets: f.pets.filter((x) => x !== p) })) }));
                  activeFilters.sizes.forEach((sz) => chips.push({ label: sz, onRemove: () => setActiveFilters((f) => ({ ...f, sizes: f.sizes.filter((x) => x !== sz) })) }));
                  if (activeFilters.priceRange[1] < 10000) chips.push({ label: `Hasta ARS ${activeFilters.priceRange[1].toLocaleString("es-AR")}`, onRemove: () => setActiveFilters((f) => ({ ...f, priceRange: [0, 10000] })) });
                  if (activeFilters.minRating) chips.push({ label: `${activeFilters.minRating}+ estrellas`, onRemove: () => setActiveFilters((f) => ({ ...f, minRating: null })) });
                  activeFilters.badges.forEach((b) => chips.push({ label: b, onRemove: () => setActiveFilters((f) => ({ ...f, badges: f.badges.filter((x) => x !== b) })) }));
                  if (chips.length === 0) return null;
                  return (
                    <div className="flex flex-wrap gap-2 mb-4">
                      {chips.map((chip) => (
                        <span key={chip.label} className="inline-flex items-center gap-1 bg-gray-100 rounded-full px-3 py-1 text-sm text-pp-text">
                          {chip.label}
                          <button onClick={chip.onRemove} className="ml-0.5 text-pp-muted hover:text-pp-text"><X className="w-3 h-3" /></button>
                        </span>
                      ))}
                    </div>
                  );
                })()}

                {/* Mobile view toggle */}
                <div className="sm:hidden mb-5">
                  <div className="flex bg-white border border-pp-border/60 rounded-xl p-1">
                    <button
                      onClick={() => setView("list")}
                      className={cn(
                        "flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-lg text-sm font-medium transition-all",
                        view === "list" ? "bg-pp-bg text-pp-text" : "text-pp-muted"
                      )}
                    >
                      <List className="w-4 h-4" /> Lista
                    </button>
                    <button
                      onClick={() => setView("map")}
                      className={cn(
                        "flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-lg text-sm font-medium transition-all",
                        view === "map" ? "bg-pp-bg text-pp-text" : "text-pp-muted"
                      )}
                    >
                      <MapIcon className="w-4 h-4" /> Mapa
                    </button>
                  </div>
                </div>

                {/* Radio sin cuidadores (PM 02/12): ampliar o buscar en otra ciudad */}
                {userCoords && filteredSitters !== undefined && filteredSitters.length === 0 && (
                  <div className="mb-5 flex flex-col items-start gap-3 rounded-2xl border border-pp-border/60 bg-white p-5">
                    <p className="text-base font-semibold text-pp-text">No hay cuidadores en un radio de {geoRadius} km</p>
                    <p className="text-sm text-pp-muted">Estamos sumando cuidadores en toda Argentina y Uruguay.</p>
                    <div className="flex flex-wrap gap-2">
                      {siguienteRadio(geoRadius) && (
                        <Button className="rounded-full bg-pp-green hover:bg-pp-dark text-white" onClick={() => { setGeoRadius(siguienteRadio(geoRadius)!); setVisibleCount(20); }}>
                          Ampliar a {siguienteRadio(geoRadius)} km
                        </Button>
                      )}
                      <Button variant="outline" className="rounded-full border-pp-border" onClick={abrirSelectorUbicacion}>
                        Buscar en otra ciudad
                      </Button>
                    </div>
                  </div>
                )}

                {view === "list" ? <SitterList sitters={filteredSitters} /> : <SitterMap city={city} sitters={filteredSitters} userCoords={userCoords} />}

                {hasMoreSitters && view === "list" && (
                  <div className="flex justify-center mt-8">
                    <Button
                      variant="outline"
                      className="rounded-full border-pp-border px-8"
                      onClick={() => setVisibleCount((c) => c + 20)}
                      disabled={loadingMoreSitters}
                    >
                      {loadingMoreSitters ? "Cargando..." : "Cargar más cuidadores"}
                    </Button>
                  </div>
                )}
              </>
            )}

            {/* BUSINESSES MODE */}
            {mode === "businesses" && (
              <>
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
                  <div>
                    <h1
                      className="text-2xl sm:text-3xl text-pp-text tracking-tight"
                      style={{ fontFamily: "'Instrument Serif', serif" }}
                    >
                      {businesses === undefined
                        ? "Buscando negocios..."
                        : soloTiendas
                          ? `${businesses.length} ${businesses.length === 1 ? "tienda" : "tiendas"}`
                          : `${businesses.length} ${businesses.length === 1 ? "negocio" : "negocios"}`}
                    </h1>
                    <p className="text-sm text-pp-muted mt-0.5 flex items-center gap-1">
                      <MapPin className="w-3 h-3" /> {city}
                    </p>
                  </div>
                  {/* Select nativo: el de Radix puede ignorar el toque dentro de la app (ver native-select.tsx) */}
                  <div className="w-full sm:w-[200px]">
                    <NativeSelect
                      value={businessTypeFilter}
                      onChange={(e) => setBusinessTypeFilter(e.target.value)}
                      aria-label="Tipo de negocio"
                      className="h-11 rounded-full border-pp-border/60 text-sm"
                    >
                      {BUSINESS_TYPE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </NativeSelect>
                  </div>
                </div>

                {businesses === undefined ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <div key={i} className="rounded-2xl overflow-hidden">
                        <div className="h-44 bg-gradient-to-br from-slate-100 to-slate-50 animate-pulse" />
                        <div className="p-4 bg-white border-x border-b border-pp-border/60 rounded-b-2xl space-y-3">
                          <div className="h-5 bg-gray-100 rounded-lg w-3/4 animate-pulse" />
                          <div className="h-3.5 bg-gray-50 rounded-lg w-1/2 animate-pulse" />
                          <div className="h-8 bg-gray-50 rounded-lg w-full animate-pulse" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : businesses.length === 0 && (soloTiendas || businessTypeFilter === "petshop") ? (
                  // Sin tiendas todavía: lo dice y le ofrece abrir la suya a quien tenga un pet shop
                  <div className="flex flex-col items-center justify-center py-20 text-center" data-testid="tiendas-vacio">
                    <div className="w-20 h-20 rounded-full bg-pp-mint flex items-center justify-center mb-5">
                      <Store className="w-9 h-9 text-pp-green" />
                    </div>
                    <h3
                      className="text-2xl text-pp-text mb-2"
                      style={{ fontFamily: "'Instrument Serif', serif" }}
                    >
                      Todavía no hay tiendas en {city}
                    </h3>
                    <p className="text-pp-muted text-sm max-w-sm">
                      Acá van a aparecer los negocios que venden por PawPal. Les escribís por el chat y arreglan el pago
                      y la entrega directo, sin comisión.
                    </p>
                    <p className="text-pp-text text-sm font-semibold max-w-sm mt-5">¿Tenés un pet shop? Sin costo hasta el 31/12.</p>
                    <Button asChild variant="outline" className="mt-3 h-11 rounded-full border-pp-border px-6 font-semibold">
                      <Link to="/become-business">Abrir mi tienda</Link>
                    </Button>
                  </div>
                ) : businesses.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-24 text-center">
                    <div className="w-20 h-20 rounded-full bg-slate-100 flex items-center justify-center mb-5">
                      <Store className="w-9 h-9 text-slate-300" />
                    </div>
                    <h3
                      className="text-2xl text-pp-text mb-2"
                      style={{ fontFamily: "'Instrument Serif', serif" }}
                    >
                      Sin negocios en {city}
                    </h3>
                    <p className="text-pp-muted text-sm max-w-sm">
                      Aún no hay negocios verificados en esta ciudad. Sé el primero en registrar el tuyo.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
                    {/* Primero los que tienen tienda con productos */}
                    {[...businesses]
                      .sort((a: any, b: any) => (b.productosVisibles ?? 0) - (a.productosVisibles ?? 0))
                      .map((b: any) => (
                      <BusinessCard
                        key={b._id}
                        id={b._id}
                        businessName={b.businessName}
                        businessType={b.businessType}
                        city={b.city}
                        rating={b.rating}
                        totalReviews={b.totalReviews}
                        services={b.services}
                        logoUrl={b.logoUrl}
                        isVerified={b.isVerified}
                        productos={b.productosVisibles ?? 0}
                        aliado={negociosAliados.has(String(b._id))}
                      />
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
