import { Fragment, lazy, Suspense, useEffect, useState } from "react";
import { toast } from "sonner";
import { DashboardLayout } from "@/components/owner/dashboard-layout";
import { Search, ArrowRight, Heart, Star, Route, Home, Clock, GraduationCap, ShieldCheck, MapPin, Map as MapIcon, Store } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { useQuery, useMutation } from "convex/react";
import type { Id } from "@convex/dataModel";
import { api } from "@convex/api";
import { Skeleton } from "@/components/ui/skeleton";
import { AdBanner } from "@/components/ui/ad-banner";
import { useCurrentUser } from "@/hooks/use-current-user";
import { useCurrency, type Currency } from "@/lib/currency-context";
import { DEFAULT_CITY, currencyForCity } from "@/lib/cities";
import { argsRadio, puntoDeBusqueda, RADIO_INICIAL, siguienteRadio } from "@/lib/busqueda-radio";
import { OLD_TO_NEW, getServiceName } from "@/lib/services-config";
import { cn } from "@/lib/utils";
import { useUbicacion } from "@/lib/ubicacion";
import { abrirSelectorUbicacion } from "@/components/shared/pedir-ubicacion";
import { BarraProgreso, InsigniaChip, useSincronizarInsignias } from "@/components/shared/insignias";
import { TiendasExplorar } from "@/components/owner/tiendas-explorar";
import { NegocioCardExplorar, negocioOfrece, type NegocioExplorar } from "@/components/owner/negocio-card-explorar";
import { useNegociosAliados } from "@/components/business/aliado-chip";
import { NotificationsDropdown } from "@/components/shared/notifications-dropdown";
import { guardarPendiente } from "@/lib/pendiente";
import { useVolverAlLugar } from "@/lib/volver-al-lugar";
import { TarjetaMascotaExplorar } from "@/components/owner/mascota-rapida";

// Leaflet only loads when there's a map to show
const MapaCercano = lazy(() => import("@/components/search/mapa-cercano"));

const CHIPS = [
  { code: "", label: "Todos", Icon: null, fg: "" },
  { code: "paseo", label: "Paseo", Icon: Route, fg: "text-pp-green" },
  { code: "guarderia", label: "Guardería", Icon: Home, fg: "text-[#8A5A12]" },
  { code: "visita", label: "Visita", Icon: Clock, fg: "text-[#3B4FA0]" },
  { code: "entrenamiento", label: "Entrenamiento", Icon: GraduationCap, fg: "text-[#9A3B5B]" },
  // PM 18/11: los negocios van mezclados con los cuidadores; este chip muestra solo negocios
  { code: "negocios", label: "Negocios", Icon: Store, fg: "text-pp-green" },
];

/** Un negocio cada 3 cuidadores (los que tienen fotos primero, ya ordenados por el servidor); el resto, al final. */
type ItemExplorar = { tipo: "cuidador"; s: any } | { tipo: "negocio"; n: NegocioExplorar };
const CADA_CUANTOS = 3;
// Sin tope: con pocos cuidadores los negocios que sobran van al final, así ninguno queda afuera (y el chip "Negocios",
// que no tiene cuidadores, los muestra todos).
function mezclar(cuidadores: any[], negocios: NegocioExplorar[]): ItemExplorar[] {
  const negs = negocios;
  const lista: ItemExplorar[] = [];
  let j = 0;
  cuidadores.forEach((s, i) => {
    lista.push({ tipo: "cuidador", s });
    if ((i + 1) % CADA_CUANTOS === 0 && j < negs.length) lista.push({ tipo: "negocio", n: negs[j++] });
  });
  while (j < negs.length) lista.push({ tipo: "negocio", n: negs[j++] });
  return lista;
}

// Old service codes ("walking", "boarding"...) map to the current taxonomy
const LEGACY_GUARDERIA = ["boarding", "daycare", "overnight"];
const serviceCode = (type: string) =>
  LEGACY_GUARDERIA.includes(type) ? "guarderia" : (OLD_TO_NEW[type]?.type ?? type);

const offers = (s: any, code: string) =>
  !code || (s.services ?? []).some((svc: any) => serviceCode(svc.type) === code);

/** Explorar: public, Airbnb-style. Search pill, service chips, one or two carousels. */
export default function OwnerDashboardPage() {
  const navigate = useNavigate();
  const { user, isOwner } = useCurrentUser();
  const { formatPrice } = useCurrency();
  useSincronizarInsignias(!!user);
  // La entrada manda ?servicio=paseo|guarderia|visita para llegar ya filtrado
  const [searchParams] = useSearchParams();
  const initialChip = searchParams.get("servicio") ?? "";
  const [chip, setChip] = useState(CHIPS.some((c) => c.code === initialChip) ? initialChip : "");
  const userId = (user as any)?._id as Id<"users"> | undefined;
  const favorites = useQuery(api.favorites.getFavorites, userId && isOwner ? { ownerId: userId } : "skip");
  const favoriteIds = new Set((favorites ?? []).map((f: any) => f?.sitterId as string));
  // Para el nombre del cuidador cuando guarda un favorito sin cuenta (se completa más abajo)
  let activeSittersRef: any[] = [];
  const toggleFavorite = useMutation(api.favorites.toggleFavorite);
  const onToggleFavorite = async (sitterId: string) => {
    if (!userId) {
      // Sin cuenta: se crea y queda guardado (23/11, ítem 1; antes mandaba a "Bienvenido de vuelta")
      const s = activeSittersRef.find((x: any) => x.user?._id === sitterId);
      guardarPendiente({ tipo: "favorito", sitterId, nombre: s?.user?.name, volver: "/explorar" });
      navigate("/signup/owner");
      return;
    }
    if (!isOwner) {
      toast.info("Activá el modo cliente para guardar favoritos");
      return;
    }
    try {
      const r = await toggleFavorite({ sitterId: sitterId as Id<"users"> });
      toast.success(r?.action === "removed" ? "Sacado de favoritos" : "Guardado en favoritos");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No pudimos guardar el favorito");
    }
  };

  // Desde dónde se busca (10/12, toda Argentina y Uruguay): la ubicación de este teléfono (GPS, barrio o ciudad elegidos)
  // o, si no hay, el centro de la ciudad de la cuenta. Radio de 10 km; sin resultados se puede ampliar a 25 y 50 km.
  const ubicacion = useUbicacion();
  const punto = puntoDeBusqueda(ubicacion, (user as any)?.city);
  const city = punto?.city || (user as any)?.city || DEFAULT_CITY;
  const [radio, setRadio] = useState(RADIO_INICIAL);
  const clavePunto = punto ? `${punto.lat},${punto.lng}` : "";
  useEffect(() => setRadio(RADIO_INICIAL), [clavePunto]);
  const coords = punto ? { lat: punto.lat, lng: punto.lng } : null;

  const sitterData = useQuery(
    api.sitters.getSittersByLocation,
    // Con punto: los más cercanos primero (el servidor ordena por distancia, Destacado sigue arriba)
    punto ? { ...argsRadio(punto, radio), limit: 12 } : { city, limit: 12 }
  );

  // Negocios aprobados de la ciudad, con sus servicios unidos a los tipos de los cuidadores (PM 18/11)
  const negocios = useQuery(api.businesses.negociosParaExplorar, { city });
  const negociosAliados = useNegociosAliados();
  const activeSitters = sitterData?.sitters ?? [];
  activeSittersRef = activeSitters;
  const displayCity = punto?.texto ?? city;
  const loading = sitterData === undefined;
  // Al volver de un perfil, Explorar queda donde estaba (23/11, ítem 20)
  useVolverAlLugar(!loading && negocios !== undefined);
  // Lo siguiente de casi todos es abrir un perfil: se baja ese pedazo de la app cuando Explorar ya está quieto
  useEffect(() => {
    if (loading) return;
    const precargar = () => void import("@/pages/sitter-profile").catch(() => {});
    if ("requestIdleCallback" in window) {
      const id = window.requestIdleCallback(precargar, { timeout: 4000 });
      return () => window.cancelIdleCallback(id);
    }
    const t = setTimeout(precargar, 1500);
    return () => clearTimeout(t);
  }, [loading]);

  // Featured ("Destacado" badge) first, then the rest (with a location the server already sorted by distance)
  const isDestacado = (s: any) => s.badges?.some((b: any) => b.name === "Destacado");
  const ordered = [...activeSitters.filter(isDestacado), ...activeSitters.filter((s) => !isDestacado(s))];
  const mapCenter = coords;
  const masRadio = siguienteRadio(radio);
  // Una sola lista vertical de tarjetas grandes (antes eran dos carruseles que repetían a las mismas personas)
  const nearby = chip === "negocios" ? [] : ordered.filter((s) => offers(s, chip)).slice(0, 12);
  const items = mezclar(nearby, ((negocios ?? []) as NegocioExplorar[]).filter((n) => negocioOfrece(n, chip)));

  const searchPath = chip === "negocios" ? "/search?modo=negocios" : chip ? `/search?service=${chip}` : "/search";
  const mapPath = chip ? `/search?service=${chip}&vista=mapa` : "/search?vista=mapa";

  return (
    <DashboardLayout hideMobileHeader>
      <div className="flex flex-col gap-7">
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-2">
          {/* Search pill */}
          <button
            type="button"
            onClick={() => navigate("/search")}
            className="flex h-16 w-full min-w-0 flex-1 items-center gap-3.5 rounded-full border border-pp-border bg-white px-5 text-left text-pp-text transition-colors hover:border-pp-text/30 active:scale-[0.99] md:max-w-xl"
            style={{ boxShadow: "0 6px 20px rgba(4,36,28,0.08)" }}
          >
            <Search className="h-[22px] w-[22px] shrink-0" strokeWidth={2} />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-base font-medium">¿Qué necesitás?</span>
              <span className="truncate text-[13px] text-pp-muted">Paseo, guardería, visita · Cerca tuyo</span>
            </span>
          </button>
          {/* La campanita también en el celular: acá llega "aceptó tu reserva" o "no puede esa fecha" (23/11, ítem 3) */}
          {user && (
            <div className="shrink-0 rounded-full border border-pp-border bg-white md:hidden">
              <NotificationsDropdown allLink="/owner/bookings" />
            </div>
          )}
          </div>

          {/* Service chips */}
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 scrollbar-hide md:mx-0 md:px-0">
            {CHIPS.map((c) => (
              <button
                key={c.label}
                type="button"
                onClick={() => setChip(c.code)}
                aria-pressed={chip === c.code}
                className={cn(
                  "flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-4 text-[13px] font-bold transition-colors",
                  chip === c.code
                    ? "border-pp-text bg-pp-text text-white"
                    : "border-pp-border bg-white text-pp-text hover:border-pp-text/40"
                )}
              >
                {c.Icon && <c.Icon className={cn("h-4 w-4", chip === c.code ? "text-white" : c.fg)} strokeWidth={2} />}
                {c.label}
              </button>
            ))}
          </div>
        </div>

        {/* Where we're looking: tap to change barrio */}
        <button
          type="button"
          onClick={abrirSelectorUbicacion}
          className="-mt-3 flex h-10 items-center gap-1.5 self-start rounded-full px-1 text-[13px] font-bold text-pp-text"
        >
          <MapPin className="h-4 w-4 text-pp-green" strokeWidth={2.25} />
          {punto ? (
            <>
              Cerca de {punto.texto} <span className="font-medium text-pp-green underline underline-offset-4">Cambiar</span>
            </>
          ) : (
            <span className="font-medium text-pp-green underline underline-offset-4">Elegí tu barrio o ciudad para ver los más cercanos</span>
          )}
        </button>

        {/* Dueños sin mascota: nombre + perro/gato acá mismo (08/12; antes Explorar nunca la nombraba) */}
        {user && isOwner && <TarjetaMascotaExplorar />}

        {/* Tus guardados arriba de todo (23/11, ítem 7, DUENO-8): antes los favoritos no se veían en ningún lado */}
        {favorites && favorites.length > 0 && <TusGuardados favoritos={favorites as any[]} />}

        {/* Dueños con sesión: "Listo para reservar" (se oculta al completar o por una semana con la X) */}
        {user && isOwner && <BarraProgreso modo="dueno" />}

        {mapCenter && nearby.length > 0 && (
          <Link
            to={mapPath}
            className="relative block h-[180px] overflow-hidden rounded-[20px] border border-pp-border bg-pp-bg"
            aria-label="Ver cuidadores en el mapa"
          >
            <Suspense fallback={null}>
              <MapaCercano center={mapCenter} sitters={nearby} />
            </Suspense>
            <span className="pointer-events-none absolute inset-0 z-[500]" />
            <span className="absolute bottom-3 right-3 z-[600] flex h-10 items-center gap-1.5 rounded-full bg-white px-4 text-[13px] font-bold text-pp-text shadow-md">
              <MapIcon className="h-4 w-4" /> Ver mapa
            </span>
            <span className="absolute bottom-1 left-2 z-[600] text-[10px] text-pp-muted">© OpenStreetMap</span>
          </Link>
        )}


        {loading ? (
          <CarouselSkeleton />
        ) : items.length === 0 && punto && chip !== "negocios" ? (
          // Radio sin cuidadores (PM 02/12): ampliar el radio o buscar en otra ciudad
          <div className="flex flex-col items-start gap-3 rounded-[20px] bg-pp-bg p-6">
            <p className="text-base font-medium text-pp-text">
              {chip ? "No hay cuidadores con este servicio" : "No hay cuidadores"} en un radio de {radio} km
            </p>
            <p className="text-sm text-pp-muted">Estamos sumando cuidadores en toda Argentina y Uruguay.</p>
            <div className="mt-1 flex flex-wrap gap-2">
              {masRadio && (
                <button
                  type="button"
                  onClick={() => setRadio(masRadio)}
                  className="inline-flex h-11 items-center rounded-full bg-pp-green px-6 text-sm font-medium text-white"
                >
                  Ampliar a {masRadio} km
                </button>
              )}
              <button
                type="button"
                onClick={abrirSelectorUbicacion}
                className={cn(
                  "inline-flex h-11 items-center rounded-full px-6 text-sm font-medium",
                  masRadio ? "border border-pp-border bg-white text-pp-text" : "bg-pp-green text-white"
                )}
              >
                Buscar en otra ciudad
              </button>
            </div>
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-start gap-3 rounded-[20px] bg-pp-bg p-6">
            <p className="text-base font-medium text-pp-text">
              {chip === "negocios"
                ? "Todavía no hay negocios en tu zona."
                : chip
                  ? "Todavía no hay cuidadores con este servicio acá."
                  : "Todavía no hay cuidadores en tu zona."}
            </p>
            <p className="text-sm text-pp-muted">Probá buscar en otra zona o con otro servicio.</p>
            <Link
              to={searchPath}
              className="mt-1 inline-flex h-11 items-center rounded-full bg-pp-green px-6 text-sm font-medium text-white"
            >
              Buscar
            </Link>
          </div>
        ) : (
          <SitterList
            title={
              chip === "negocios"
                ? "Negocios oficiales"
                : chip
                  ? `${CHIPS.find((c) => c.code === chip)?.label} cerca tuyo`
                  : items.some((it) => it.tipo === "negocio")
                    ? "Cuidadores y negocios cerca tuyo"
                    : "Cuidadores cerca tuyo"
            }
            subtitle={displayCity}
            items={items}
            negociosAliados={negociosAliados}
            chip={chip}
            formatPrice={formatPrice}
            moreLink={searchPath}
            favoriteIds={favoriteIds}
            onToggleFavorite={onToggleFavorite}
          />
        )}

        {/* Tienda fase 1 (23/11): pet shops con productos; sin tiendas, invita a abrir una (PM 18/11) */}
        <TiendasExplorar city={city} />
      </div>
    </DashboardLayout>
  );
}

function TusGuardados({ favoritos }: { favoritos: any[] }) {
  return (
    <section className="flex flex-col gap-3" data-qa="tus-guardados">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-pp-text">Tus guardados</h2>
        <Link to="/owner/favorites" className="flex h-10 items-center text-[13px] font-bold text-pp-green underline-offset-4 hover:underline">
          Ver todos
        </Link>
      </div>
      <div className="-mx-4 flex gap-4 overflow-x-auto px-4 pb-1 scrollbar-hide md:mx-0 md:px-0">
        {favoritos.map((f) => {
          const nombre = (f.sitter?.name ?? "").trim().split(/\s+/)[0] || "Cuidador";
          const foto = f.sitter?.avatarUrl || f.profile?.coverImage;
          return (
            <Link key={f._id} to={`/sitter/${f.sitterId}`} className="flex w-[72px] shrink-0 flex-col items-center gap-1.5">
              <span className="relative h-16 w-16 overflow-hidden rounded-full bg-pp-bg ring-2 ring-white" style={{ boxShadow: "0 2px 8px rgba(4,36,28,0.12)" }}>
                {foto ? (
                  <img src={foto} alt="" className="h-full w-full object-cover" loading="lazy" />
                ) : (
                  <span className="flex h-full w-full items-center justify-center text-xl font-bold text-pp-muted">{nombre[0]}</span>
                )}
              </span>
              <span className="w-full truncate text-center text-[13px] font-medium text-pp-text">{nombre}</span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

function CarouselSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-6 w-48 rounded-lg" />
      {Array.from({ length: 2 }).map((_, i) => (
        <div key={i} className="flex flex-col gap-3">
          <Skeleton className="aspect-[16/10] w-full rounded-[20px]" />
          <Skeleton className="h-4 w-40 rounded" />
          <Skeleton className="h-3.5 w-56 rounded" />
        </div>
      ))}
    </div>
  );
}

const priceOf = (svc: any) => svc.basePrice ?? svc.price ?? 0;
const unitFor = (svc: any) => {
  const d = String(svc?.duration ?? "");
  if (/noche/i.test(d)) return "por noche";
  if (/d[ií]a/i.test(d)) return "por día";
  const code = serviceCode(svc?.type ?? "");
  if (code === "paseo") return "por paseo";
  if (code === "visita") return "por visita";
  return "por servicio";
};

/** Lista vertical de tarjetas grandes: foto, nombre, servicios y el precio (el valor pesa más que la etiqueta). */
const AD_INTERVAL = 5;

function SitterList({
  title,
  subtitle,
  items,
  negociosAliados,
  chip,
  formatPrice,
  moreLink,
  favoriteIds,
  onToggleFavorite,
}: {
  title: string;
  subtitle: string;
  items: ItemExplorar[];
  negociosAliados: Set<string>;
  chip: string;
  formatPrice: (n: number, from?: Currency) => string;
  moreLink: string;
  favoriteIds: Set<string>;
  onToggleFavorite: (sitterId: string) => void;
}) {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-end justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-xl font-bold tracking-tight text-pp-text">{title}</h2>
          <p className="text-[13px] font-medium text-pp-muted">{subtitle}</p>
        </div>
        <Link
          to={moreLink}
          className="flex h-10 shrink-0 items-center gap-1 rounded-full px-3 text-[13px] font-bold text-pp-text hover:bg-pp-bg"
        >
          Ver todos <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item, index) => {
          // Aliados / marcas: uno cada 5 tarjetas (Growth, propuesta aprobada el 07/11)
          const aviso = index > 0 && index % AD_INTERVAL === 0 && (
            <div className="col-span-full">
              <AdBanner placement={`search-inline-${index / AD_INTERVAL}`} slot={index / AD_INTERVAL - 1} />
            </div>
          );
          if (item.tipo === "negocio") {
            return (
              <Fragment key={`negocio-${item.n._id}`}>
                {aviso}
                <NegocioCardExplorar
                  n={item.n}
                  chip={chip}
                  aliado={negociosAliados.has(String(item.n._id))}
                  formatPrice={formatPrice}
                />
              </Fragment>
            );
          }
          const s = item.s;
          const user = s.user;
          const firstName = user?.name?.split(" ")[0] ?? "Cuidador";
          const lastInitial = user?.name?.trim().split(/\s+/)[1]?.[0];
          const displayName = lastInitial ? `${firstName} ${lastInitial}.` : firstName;
          const services = (s.services ?? []).filter((svc: any) => priceOf(svc) > 0);
          // Precio que se muestra: el del servicio filtrado, si no el más barato
          const pool = chip ? services.filter((svc: any) => serviceCode(svc.type) === chip) : services;
          const shown = (pool.length ? pool : services).reduce(
            (best: any, svc: any) => (!best || priceOf(svc) < priceOf(best) ? svc : best),
            null as any
          );
          const kinds = Array.from(
            new Set((s.services ?? []).map((svc: any) => CHIPS.find((c) => c.code === serviceCode(svc.type))?.label ?? getServiceName(svc.type)))
          ).slice(0, 3);
          const reviewCount = s.profile?.reviewCount ?? 0;
          const years = s.profile?.experienceYears ?? 0;
          const km = typeof s.distance === "number" ? s.distance : null;
          const meta = [
            km != null ? (km < 1 ? "a menos de 1 km" : `a ${km.toLocaleString("es-AR", { maximumFractionDigits: 1 })} km`) : null,
            kinds.join(" · "),
            years > 0 ? `${years} ${years === 1 ? "año" : "años"} de exp.` : null,
          ]
            .filter(Boolean)
            .join(" · ");
          const isFav = favoriteIds.has(user?._id);

          return (
            <Fragment key={user?._id}>
            {aviso}
            <div className="relative">
              <Link to={`/sitter/${user?._id}`} className="group flex flex-col gap-3">
                <div className="relative aspect-[16/10] w-full overflow-hidden rounded-[20px] bg-pp-bg">
                  {user?.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={firstName}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      loading="lazy"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-4xl font-bold text-pp-muted">
                      {firstName[0]}
                    </div>
                  )}
                  {/* Una insignia elegida por el cuidador (convex/insignias.ts) */}
                  {s.insignia && <InsigniaChip insignia={s.insignia} size="sm" className="absolute bottom-3 left-3" />}
                  {reviewCount === 0 ? (
                    <span className="absolute left-3 top-3 rounded-full bg-white px-3 py-1.5 text-[13px] font-bold text-pp-green shadow-sm">
                      Nuevo en PawPal
                    </span>
                  ) : (
                    <span className="absolute left-3 top-3 flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[13px] font-bold text-pp-text shadow-sm">
                      <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                      {Number(s.profile?.rating ?? 0).toFixed(1)} ({reviewCount})
                    </span>
                  )}
                </div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <p className="truncate text-[15px] font-bold text-pp-text">{displayName}</p>
                      {/* DNI aprobado (PM 07/11): profile.isVerified viene de getSittersByLocation desde 22566a7 */}
                      {s.profile?.isVerified && (
                        <span
                          className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-pp-mint px-2 py-0.5 text-[11px] font-bold text-pp-green"
                          title="Identidad verificada por PawPal"
                        >
                          <ShieldCheck className="h-3 w-3" aria-hidden="true" /> Verificado
                        </span>
                      )}
                    </div>
                    <p className="line-clamp-1 text-[13px] font-medium text-pp-muted">{meta}</p>
                  </div>
                  {shown && (
                    <div className="flex shrink-0 flex-col items-end gap-0.5">
                      <p className="text-[15px] font-bold tabular-nums text-pp-text">
                        {formatPrice(priceOf(shown), currencyForCity(user?.city))}
                      </p>
                      <p className="text-[13px] font-medium text-pp-muted">{unitFor(shown)}</p>
                    </div>
                  )}
                </div>
              </Link>
              <button
                type="button"
                onClick={() => onToggleFavorite(user?._id)}
                aria-label={isFav ? "Sacar de favoritos" : "Guardar en favoritos"}
                aria-pressed={isFav}
                className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-pp-text shadow-sm backdrop-blur-sm"
              >
                <Heart className={cn("h-5 w-5", isFav && "fill-rose-500 text-rose-500")} />
              </button>
            </div>
            </Fragment>
          );
        })}
      </div>
    </section>
  );
}
