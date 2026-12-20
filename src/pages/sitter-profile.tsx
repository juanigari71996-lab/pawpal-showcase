import { useState } from "react";
import { useVolver } from "@/lib/volver";
import { Link, useParams, useNavigate } from "react-router";
import { Lightbox } from "@/components/ui/lightbox";
import {
  Star,
  MapPin,
  Shield,
  Clock,
  ChevronLeft,
  Heart,
  Share2,
  Calendar,
  MessageCircle,
  Info,
  XCircle,
  Dog,
  Cat,
  PawPrint,
  ShieldCheck,
  Home,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ReviewCard } from "@/components/sitter/review-card";
import { useCurrency, useFormatPriceIn } from "@/lib/currency-context";
import { currencyForCity } from "@/lib/cities";
import { effectiveDogSizes } from "@/lib/services-config";
import { AvailabilityCalendar } from "@/components/sitter/availability-calendar";
import { BookingSidebar } from "@/components/sitter/booking-sidebar";
import { AdBanner } from "@/components/ui/ad-banner";
import { useQuery, useMutation } from "convex/react";
import { api } from "@convex/api";
import { Skeleton } from "@/components/ui/skeleton";
import { LiquidHeart } from "@/components/ui/liquid-heart";
import { useAuthenticatedUser } from "@/lib/mock-user";
import { toast } from "sonner";
import { Id } from "@convex/dataModel";
import { cn } from "@/lib/utils";
import { MediosDePagoPerfil } from "@/components/pago/datos-cobro-card";
import { InsigniaChip } from "@/components/shared/insignias";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { SiAlgoSaleMal } from "@/components/shared/si-algo-sale-mal";
import { guardarPendiente, primerNombre } from "@/lib/pendiente";
import { CompartirPerfilBoton } from "@/components/sitter/compartir-perfil";

function computeBadge(completedBookings: number, rating: number): string {
  if (completedBookings >= 50 && rating >= 4.9) return "elite";
  if (completedBookings >= 25 && rating >= 4.8) return "oro";
  if (completedBookings >= 10 && rating >= 4.5) return "plata";
  if (completedBookings >= 3 && rating >= 4.0) return "bronce";
  return "nuevo";
}

function meritBadgeConfig(badge: string) {
  switch (badge) {
    case "nuevo":  return { label: "Nuevo",  cls: "bg-pp-mint text-pp-green border-emerald-200",     icon: "🌱" };
    case "bronce": return { label: "Bronce", cls: "bg-amber-50 text-amber-700 border-amber-200",     icon: "🥉" };
    case "plata":  return { label: "Plata",  cls: "bg-slate-50 text-slate-600 border-slate-200",     icon: "🥈" };
    case "oro":    return { label: "Oro",    cls: "bg-yellow-50 text-yellow-700 border-yellow-200",   icon: "🥇" };
    case "elite":  return { label: "Elite",  cls: "bg-violet-50 text-violet-700 border-violet-200",   icon: "⭐" };
    default: return null;
  }
}

export default function SitterProfilePage() {
  const { id: sitterId } = useParams();
  const navigate = useNavigate();
  const volver = useVolver("/explorar");
  const { userId, isOwner, isAuthenticated } = useAuthenticatedUser();

  const isOwnProfile = !!userId && userId === sitterId;
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  // Foto de perfil en grande al tocarla (PM 18/11)
  const [fotoGrande, setFotoGrande] = useState(false);
  // Servicio elegido en la lista: la barra de abajo muestra su precio y la reserva arranca con él
  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(null);

  const sitterData = useQuery(api.sitters.getSitterProfile, { userId: sitterId as Id<"users"> });
  const sitterCurrency = currencyForCity(sitterData?.user?.city);
  const formatPrice = useFormatPriceIn(sitterCurrency);
  const services = useQuery(api.services.getServicesBySitter, { sitterId: sitterId as Id<"users"> });
  const reviews = useQuery(api.reviews.getReviewsForSitter, { sitterId: sitterId as Id<"users"> });
  const sitterBadges = useQuery(api.badges.getBySitter, { sitterId: sitterId as Id<"users"> });

  const isFavorite = useQuery(
    api.favorites.isFavorite,
    userId && isOwner && sitterId
      ? { ownerId: userId, sitterId: sitterId as Id<"users"> }
      : "skip"
  );
  const addFavorite = useMutation(api.favorites.addFavorite);
  const removeFavorite = useMutation(api.favorites.removeFavorite);
  const [isTogglingFavorite, setIsTogglingFavorite] = useState(false);
  const getOrCreateConversation = useMutation(api.messages.getOrCreateConversationId);
  // Sin cuenta, "Escribirle" abre una hoja para escribir el mensaje; se crea la cuenta y se abre el chat con ese
  // mensaje listo para enviar (23/11, ítem 1: antes mandaba a "Bienvenido de vuelta" y se perdía a la cuidadora)
  const [escribirAbierto, setEscribirAbierto] = useState(false);
  const [borrador, setBorrador] = useState("");
  // 3 cuidadores más al final (WOOF-11)
  const otros = useQuery(api.dueno.otrosCuidadores, sitterId ? { sitterId: sitterId as Id<"users"> } : "skip");
  const { convertPrice: convertirPrecio } = useCurrency();
  const formatPriceOtro = (precio: number, moneda?: string) =>
    convertirPrecio(precio, moneda === "UYU" || moneda === "USD" ? moneda : "ARS");

  const sitterNombre = sitterData?.user?.name ?? "";
  const seguirSinCuenta = (adonde: "/signup/owner" | "/login") => {
    guardarPendiente({ tipo: "escribir", sitterId: sitterId!, nombre: sitterNombre, texto: borrador.trim() });
    setEscribirAbierto(false);
    navigate(adonde);
  };
  const favoritoSinCuenta = () => {
    guardarPendiente({ tipo: "favorito", sitterId: sitterId!, nombre: sitterNombre, volver: `/sitter/${sitterId}` });
    navigate("/signup/owner");
  };

  const handleMessage = async () => {
    if (!isAuthenticated) {
      if (!borrador) setBorrador(`Hola ${primerNombre(sitterNombre)}! Vi tu perfil en PawPal y quería hacerte una consulta.`);
      setEscribirAbierto(true);
      return;
    }
    try {
      const convId = await getOrCreateConversation({ otherUserId: sitterId as Id<"users"> });
      navigate(`/messages/${convId}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo iniciar la conversación");
    }
  };

  const handleToggleFavorite = async () => {
    if (!userId || !sitterId || isTogglingFavorite) return;
    setIsTogglingFavorite(true);
    try {
      if (isFavorite) {
        await removeFavorite({ ownerId: userId, sitterId: sitterId as Id<"users"> });
        toast.success("Eliminado de favoritos");
      } else {
        await addFavorite({ ownerId: userId, sitterId: sitterId as Id<"users"> });
        toast.success("Agregado a favoritos");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error al actualizar favoritos");
    } finally { setIsTogglingFavorite(false); }
  };

  // Perfil que no existe o no es de un cuidador: un mensaje, no el esqueleto para siempre
  if (sitterData === null) {
    return (
      <div className="min-h-screen bg-pp-bg flex flex-col items-center justify-center gap-3 p-6 text-center">
        <h1 className="text-xl font-bold text-pp-text">Este perfil no está disponible</h1>
        <p className="text-sm text-pp-muted">Puede que el cuidador ya no esté en PawPal.</p>
        <Button className="mt-2 rounded-full bg-pp-green hover:bg-pp-dark" onClick={() => volver()}>Volver</Button>
      </div>
    );
  }

  // Loading skeleton
  if (!sitterData || !services || !reviews) {
    return (
      <div className="min-h-screen bg-pp-bg">
        <Skeleton className="h-[360px] w-full" />
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 -mt-16 relative z-10">
          <Skeleton className="h-40 w-full rounded-3xl" />
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mt-8">
            <div className="lg:col-span-2 space-y-6">
              <Skeleton className="h-32 w-full rounded-2xl" />
              <Skeleton className="h-64 w-full rounded-2xl" />
            </div>
            <Skeleton className="h-96 w-full rounded-2xl" />
          </div>
        </div>
      </div>
    );
  }

  const { user, profile } = sitterData;
  // Las fechas bloqueadas no son horarios: no se muestran como "00:00-23:59" (#85)
  const availability = sitterData.availability.filter(
    (a: any) => a.isRecurring !== false && a.isAvailable !== false
  );
  const mappedAvailability = availability.reduce((acc: any, curr: any) => {
    const days = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
    const dayName = days[curr.dayOfWeek];
    if (!acc[dayName]) acc[dayName] = [];
    acc[dayName].push(`${curr.startTime}-${curr.endTime}`);
    return acc;
  }, {});

  const heroImage = user.avatarUrl ?? profile.galleryUrls?.[0];
  const badge = (profile as any)?.badge ?? computeBadge(profile?.completedBookings ?? 0, profile?.rating ?? 0);
  const badgeCfg = meritBadgeConfig(badge);
  // "Desde" es el precio más bajo de todos sus servicios, no el del primero (hallazgo #49)
  const prices = services.map((s: any) => s.basePrice ?? s.price ?? 0).filter((n: number) => n > 0);
  const lowestPrice = prices.length ? Math.min(...prices) : 0;
  const priceOf = (s: any) => s.basePrice ?? s.price ?? 0;
  const cheapest = services.reduce((best: any, s: any) => (priceOf(s) > 0 && (!best || priceOf(s) < priceOf(best)) ? s : best), null as any);
  const chosen: any = services.find((s: any) => s._id === selectedServiceId) ?? cheapest;
  const durationLabel = (d?: string) => (!d ? "" : /^por /i.test(d) ? d : `Por ${d}`);
  const bookPath = chosen ? `/book/${sitterId}?servicio=${chosen._id}` : `/book/${sitterId}`;

  // Datos rápidos: solo los que suman. Un cuidador nuevo no muestra "0 reservas · 0% repiten".
  const dogSizes = effectiveDogSizes(profile);
  const sizesCount = [dogSizes.acceptsSmallDogs, dogSizes.acceptsMediumDogs, dogSizes.acceptsLargeDogs].filter(Boolean).length;
  const petsFact = profile?.acceptsDogs && profile?.acceptsCats ? { value: "Perros", label: "y gatos" } : profile?.acceptsDogs ? { value: "Perros", label: "acepta" } : profile?.acceptsCats ? { value: "Gatos", label: "acepta" } : null;
  const quickFacts: { value: string; label: string }[] = [];
  if ((profile?.reviewCount ?? 0) > 0) quickFacts.push({ value: `★ ${profile.rating.toFixed(1)}`, label: `${profile.reviewCount} ${profile.reviewCount === 1 ? "reseña" : "reseñas"}` });
  if ((profile?.completedBookings ?? 0) > 0) quickFacts.push({ value: String(profile.completedBookings), label: profile.completedBookings === 1 ? "reserva" : "reservas" });
  if ((profile?.repeatClientRate ?? 0) > 0) quickFacts.push({ value: `${profile.repeatClientRate}%`, label: "repiten" });
  if ((profile?.experienceYears ?? 0) > 0) quickFacts.push({ value: `${profile.experienceYears} ${profile.experienceYears === 1 ? "año" : "años"}`, label: "de experiencia" });
  if (petsFact) quickFacts.push(petsFact);
  if (profile?.acceptsDogs && sizesCount === 3) quickFacts.push({ value: "Todos", label: "los tamaños" });
  if ((profile?.reviewCount ?? 0) === 0) quickFacts.unshift({ value: "Nuevo", label: "en PawPal" });
  const facts = quickFacts.slice(0, 3);
  const firstName = primerNombre(user.name);
  const sinResenas = (reviews?.totalCount ?? 0) === 0;

  // Su casa (WOOF-5): lo que cargó en Mi Perfil, si lo cargó
  const homeType = (profile as any)?.homeType as string | undefined;
  const hasYard = (profile as any)?.hasYard === true;
  const casa: string[] = [];
  if (homeType === "house") casa.push(hasYard ? "Casa con patio" : "Casa");
  else if (homeType === "apartment") casa.push(hasYard ? "Departamento con patio" : "Departamento");
  else if (hasYard) casa.push("Con patio o jardín");
  if ((profile as any)?.hasOtherPets === true) casa.push("Tiene otras mascotas");

  // Horario: si todos los días disponibles tienen el mismo, se dice entero (antes solo la hora de inicio)
  const horarios = Array.from(new Set(availability.map((a: any) => `${a.startTime}-${a.endTime}`)));
  const horario = horarios.length === 1 && /^\d{2}:\d{2}-\d{2}:\d{2}$/.test(horarios[0]) ? horarios[0].replace("-", " a ") : null;

  return (
    <div className="min-h-screen bg-pp-bg pb-28 lg:pb-8">
      {/* ── Floating nav ── */}
      <div className="fixed top-0 left-0 right-0 z-50 bg-white/80 backdrop-blur-xl border-b border-black/5" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 h-14 flex items-center justify-between">
          <Button variant="ghost" size="icon" className="rounded-full h-9 w-9" onClick={() => volver()}>
            <ChevronLeft className="w-5 h-5" />
          </Button>
          <div className="flex gap-1.5">
            {isOwnProfile ? (
              <>
                {/* Ítem 18 (CUIDADOR-7): el cuidador comparte su propio perfil ("Reservame por PawPal") */}
                <CompartirPerfilBoton userId={String(user._id)} nombre={user.name} variante="borde" etiqueta="Compartir" className="rounded-full px-3 text-xs" />
                <Button variant="outline" size="sm" className="rounded-full text-xs font-semibold h-8 self-center" asChild>
                  <Link to="/sitter/profile">Editar perfil</Link>
                </Button>
              </>
            ) : (
              <>
                <Button variant="ghost" size="icon" className="rounded-full h-9 w-9" aria-label="Escribirle" onClick={handleMessage}>
                  <MessageCircle className="w-4 h-4" />
                </Button>
                <Button variant="ghost" size="icon" className="rounded-full h-9 w-9" onClick={() => {
                  if (navigator.share) navigator.share({ title: user.name, url: window.location.href });
                  else { navigator.clipboard.writeText(window.location.href); toast.success("Enlace copiado"); }
                }}>
                  <Share2 className="w-4 h-4" />
                </Button>
                {isOwner ? (
                  <Button variant="ghost" size="icon" className={cn("rounded-full h-9 w-9", isFavorite && "text-rose-500")} onClick={handleToggleFavorite} disabled={isTogglingFavorite} aria-label={isFavorite ? "Quitar de favoritos" : "Guardar en favoritos"} aria-pressed={!!isFavorite}>
                    <LiquidHeart filled={isFavorite} className="w-4 h-4" />
                  </Button>
                ) : !isOwnProfile && (
                  <Button variant="ghost" size="icon" className="rounded-full h-9 w-9" aria-label="Guardar en favoritos" onClick={favoritoSinCuenta}>
                    <Heart className="w-4 h-4" />
                  </Button>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* ── Hero ── */}
      {/* PM 18/11: antes la foto de perfil (cuadrada, y en las viejas de unos 200 px) se estiraba a todo el ancho y se
          veía cortada y borrosa, sin poder tocarla. Ahora el fondo es esa foto desenfocada y la foto va entera en un
          círculo que se toca para verla en grande. Una portada aparte (CUIDADOR-15 c) queda para la tanda 2. */}
      <div className="relative h-[320px] sm:h-[400px] lg:h-[440px] overflow-hidden bg-pp-green">
        {heroImage ? (
          <img src={heroImage} alt="" aria-hidden="true" className="absolute inset-0 w-full h-full object-cover scale-125 blur-2xl" />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-pp-green to-emerald-700" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-black/10" />

        {/* Vacation banner */}
        {(profile as any)?.isOnVacation && (
          <div className="absolute top-20 left-0 right-0 bg-amber-500/90 backdrop-blur-sm px-4 py-2.5 text-center">
            <p className="text-sm font-semibold text-white">
              Este cuidador está de vacaciones y no acepta reservas temporalmente
            </p>
          </div>
        )}

        {/* Name + location overlaid on image */}
        <div className="absolute bottom-0 left-0 right-0 px-4 sm:px-6 pb-6">
          <div className="mx-auto max-w-[1200px] flex items-end gap-4 sm:gap-6">
            {user.avatarUrl ? (
              <button
                type="button"
                onClick={() => setFotoGrande(true)}
                aria-label={`Ver la foto de ${firstName} en grande`}
                data-testid="foto-perfil"
                className="shrink-0 h-24 w-24 sm:h-32 sm:w-32 lg:h-40 lg:w-40 rounded-full overflow-hidden bg-white ring-4 ring-white shadow-xl cursor-zoom-in transition-transform hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-pp-mint"
              >
                <img src={user.avatarUrl} alt={user.name} className="h-full w-full object-cover" />
              </button>
            ) : (
              <div
                aria-hidden="true"
                className="shrink-0 h-24 w-24 sm:h-32 sm:w-32 lg:h-40 lg:w-40 rounded-full bg-emerald-700 ring-4 ring-white/80 shadow-xl flex items-center justify-center text-4xl sm:text-5xl font-black text-white"
              >
                {user.name[0]}
              </div>
            )}
            <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              {sitterBadges && sitterBadges.length > 0 && sitterBadges.map((b: any) => (
                <span
                  key={b._id}
                  className="inline-flex items-center gap-1 text-[13px] font-bold px-3 py-1 rounded-full bg-white text-pp-green shadow-sm"
                >
                  {b.name}
                </span>
              ))}
              {/* Insignias que eligió mostrar (convex/insignias.ts); "Verificado" ya tiene su sello al lado del nombre */}
              {((sitterData as any)?.insignias ?? [])
                .filter((i: any) => i.id !== "verificado")
                .map((i: any) => <InsigniaChip key={i.id} insignia={i} />)}
              {(profile as any)?.isVerified && (user as any).verificationStatus !== "approved" && (
                <span className="text-xs font-bold bg-white/20 backdrop-blur-sm text-white border border-white/20 rounded-full px-2.5 py-0.5 flex items-center gap-1">
                  <Shield className="w-3 h-3" /> Verificado
                </span>
              )}
            </div>
            <h1 className="text-[28px] sm:text-4xl lg:text-5xl font-bold text-white tracking-tight drop-shadow-md flex flex-wrap items-center gap-3">
              {user.name}
              {(user as any).verificationStatus === "approved" && (
                <span className="inline-flex items-center gap-1 bg-white/20 backdrop-blur-sm text-white text-xs font-bold px-2.5 py-1 rounded-full" title="Identidad verificada por PawPal">
                  <ShieldCheck className="w-3.5 h-3.5" /> Verificado
                </span>
              )}
            </h1>
            <div className="flex flex-wrap items-center gap-3 mt-2 text-white/80 text-sm">
              <span className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> {user.city || "Argentina"}</span>
              {profile?.responseTime && <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> Responde {profile.responseTime}</span>}
              {user.createdAt && <span>Miembro desde {new Date(user.createdAt).getFullYear()}</span>}
            </div>
            </div>
          </div>
        </div>
      </div>
      {fotoGrande && user.avatarUrl && (
        <Lightbox images={[user.avatarUrl]} alt={`Foto de ${user.name}`} onClose={() => setFotoGrande(false)} />
      )}

      {/* ── Content ── */}
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
        {/* Own profile banner */}
        {isOwnProfile && (
          <div className="mt-4 flex items-center gap-2 bg-pp-mint border border-pp-green/20 text-pp-green rounded-2xl px-5 py-3 text-sm font-medium">
            <Info className="w-4 h-4 shrink-0" />
            Estás viendo tu perfil público.{" "}
            <Link to="/sitter/profile" className="underline underline-offset-2 font-bold">Editar</Link>
          </div>
        )}

        {/* Datos rápidos */}
        <div className="grid grid-cols-3 gap-2 mt-6 mb-8">
          {facts.map((f) => (
            <div key={f.label} className="bg-white rounded-2xl border border-pp-border/60 p-3 flex flex-col gap-0.5">
              <span className="text-xl font-bold text-pp-text leading-tight truncate">{f.value}</span>
              <span className="text-[13px] font-medium text-pp-muted">{f.label}</span>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 lg:gap-12">
          {/* Main content */}
          <div className="lg:col-span-2 space-y-8">
            {/* About */}
            <section className="bg-white rounded-3xl border border-pp-border/60 p-6 sm:p-8">
              <h2 className="text-xl font-bold text-pp-text mb-4">
                Sobre {user.name.split(" ")[0]}
              </h2>
              {profile?.bio && (
                <p className="text-pp-muted leading-relaxed mb-6 break-words overflow-hidden">{profile.bio}</p>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-pp-bg rounded-2xl p-4">
                  <h4 className="text-xs font-bold text-pp-muted uppercase tracking-wider mb-3">Mascotas aceptadas</h4>
                  <div className="flex flex-wrap gap-2">
                    {profile?.acceptsDogs && (
                      <span className="inline-flex items-center gap-1.5 bg-white border border-pp-border/60 rounded-full px-3 py-1.5 text-sm font-medium text-pp-text">
                        <Dog className="w-3.5 h-3.5 text-pp-green" /> Perros
                      </span>
                    )}
                    {profile?.acceptsCats && (
                      <span className="inline-flex items-center gap-1.5 bg-white border border-pp-border/60 rounded-full px-3 py-1.5 text-sm font-medium text-pp-text">
                        <Cat className="w-3.5 h-3.5 text-amber-500" /> Gatos
                      </span>
                    )}
                    {(profile as any)?.acceptsOtherPets && (
                      <span className="inline-flex items-center gap-1.5 bg-white border border-pp-border/60 rounded-full px-3 py-1.5 text-sm font-medium text-pp-text">
                        <PawPrint className="w-3.5 h-3.5 text-violet-500" /> Otros
                      </span>
                    )}
                  </div>
                </div>
                <div className="bg-pp-bg rounded-2xl p-4">
                  <h4 className="text-xs font-bold text-pp-muted uppercase tracking-wider mb-3">Tamaños permitidos</h4>
                  <div className="flex flex-wrap gap-2">
                    {effectiveDogSizes(profile).acceptsSmallDogs && <span className="bg-white border border-pp-border/60 rounded-full px-3 py-1.5 text-sm font-medium text-pp-text">Pequeño</span>}
                    {effectiveDogSizes(profile).acceptsMediumDogs && <span className="bg-white border border-pp-border/60 rounded-full px-3 py-1.5 text-sm font-medium text-pp-text">Mediano</span>}
                    {effectiveDogSizes(profile).acceptsLargeDogs && <span className="bg-white border border-pp-border/60 rounded-full px-3 py-1.5 text-sm font-medium text-pp-text">Grande</span>}
                  </div>
                </div>
              </div>
              {profile?.experienceYears > 0 && (
                <div className="mt-4 flex items-center gap-3 bg-pp-bg rounded-2xl p-4">
                  <div className="bg-pp-green rounded-xl p-2.5">
                    <Clock className="w-4 h-4 text-white" />
                  </div>
                  <div>
                    <p className="font-bold text-pp-text text-sm">{profile.experienceYears} años de experiencia</p>
                    <p className="text-xs text-pp-muted">Cuidador profesional</p>
                  </div>
                </div>
              )}
              {casa.length > 0 && (
                <div className="mt-4 bg-pp-bg rounded-2xl p-4">
                  <h4 className="text-xs font-bold text-pp-muted uppercase tracking-wider mb-3">Su casa</h4>
                  <div className="flex flex-wrap gap-2">
                    {casa.map((c) => (
                      <span key={c} className="inline-flex items-center gap-1.5 bg-white border border-pp-border/60 rounded-full px-3 py-1.5 text-sm font-medium text-pp-text">
                        <Home className="w-3.5 h-3.5 text-pp-green" /> {c}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {((profile as any)?.metodosDePago?.length ?? 0) > 0 && (
                <div className="mt-4 bg-pp-bg rounded-2xl p-4">
                  <MediosDePagoPerfil metodos={(profile as any).metodosDePago} />
                </div>
              )}
            </section>

            {/* Gallery */}
            {profile.galleryUrls && profile.galleryUrls.length > 0 && (
              <section className="bg-white rounded-3xl border border-pp-border/60 p-6 sm:p-8">
                <h2 className="text-xl font-bold text-pp-text mb-5">
                  Fotos
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {profile.galleryUrls.map((url: string, i: number) => (
                    <div key={i} className="aspect-square rounded-2xl overflow-hidden group cursor-pointer" onClick={() => setLightboxIndex(i)}>
                      <img src={url} alt={`Foto ${i + 1}`} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                    </div>
                  ))}
                </div>
                {lightboxIndex !== null && (
                  <Lightbox
                    images={profile.galleryUrls}
                    initialIndex={lightboxIndex}
                    onClose={() => setLightboxIndex(null)}
                  />
                )}
              </section>
            )}

            {/* Services */}
            <section className="bg-white rounded-3xl border border-pp-border/60 p-6 sm:p-8">
              <h2 className="text-xl font-bold text-pp-text mb-4">
                Servicios y precios
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {services.map((service: any) => {
                  const isChosen = chosen?._id === service._id;
                  return (
                    <button
                      key={service._id}
                      type="button"
                      onClick={() => setSelectedServiceId(service._id)}
                      aria-pressed={isChosen}
                      className={cn(
                        "flex items-center gap-3 rounded-2xl px-4 py-3 text-left transition-colors",
                        isChosen ? "border-2 border-pp-green bg-pp-green/5" : "border border-pp-border bg-white hover:border-pp-green/40"
                      )}
                    >
                      <span
                        className={cn(
                          "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2",
                          isChosen ? "border-pp-green" : "border-pp-border"
                        )}
                        aria-hidden="true"
                      >
                        {isChosen && <span className="h-2.5 w-2.5 rounded-full bg-pp-green" />}
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="text-[15px] font-bold text-pp-text">{service.name}</span>
                        {service.duration && <span className="text-[13px] font-medium text-pp-muted">{durationLabel(service.duration)}</span>}
                      </span>
                      <span className="shrink-0 text-[15px] font-bold text-pp-text tabular-nums">{formatPrice(priceOf(service))}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Si algo sale mal (23/11, ítem 21, WOOF-1) */}
            <SiAlgoSaleMal />

            {/* Availability */}
            <section className="bg-white rounded-3xl border border-pp-border/60 p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
                <h2 className="text-xl font-bold text-pp-text">
                  Disponibilidad
                </h2>
                {horario && (
                  <span className="whitespace-nowrap text-xs font-semibold text-pp-green bg-pp-mint px-3 py-1 rounded-full flex items-center gap-1">
                    <Calendar className="w-3 h-3" /> De {horario}
                  </span>
                )}
              </div>
              <AvailabilityCalendar availability={mappedAvailability} />
            </section>

            {/* Reviews */}
            <section className="bg-white rounded-3xl border border-pp-border/60 p-6 sm:p-8">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-bold text-pp-text">
                  Reseñas ({reviews.totalCount})
                </h2>
                {reviews.averageRating > 0 && (
                  <div className="flex items-center gap-1.5 bg-amber-50 px-3 py-1.5 rounded-full">
                    <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
                    <span className="text-sm font-bold text-amber-700">{reviews.averageRating}</span>
                  </div>
                )}
              </div>
              <div className="space-y-3">
                {reviews.reviews.slice(0, 5).map((review) => (
                  <ReviewCard
                    key={review._id}
                    author={review.reviewer.name}
                    rating={review.rating}
                    date={new Date(review.createdAt).toLocaleDateString()}
                    text={review.text}
                    petName={review.booking.petName}
                  />
                ))}
              </div>
              {sinResenas && !isOwnProfile && (
                <div className="flex flex-col items-start gap-3 rounded-2xl bg-pp-bg p-4" data-qa="sin-resenas">
                  <p className="text-sm leading-relaxed text-pp-text">
                    {firstName} recién llega a PawPal y todavía no tiene reseñas. Escribile y charlen antes de reservar.
                  </p>
                  <Button variant="outline" className="h-11 rounded-full border-pp-green px-5 font-bold text-pp-green hover:bg-pp-mint" onClick={handleMessage}>
                    <MessageCircle className="w-4 h-4 mr-2" /> Escribirle
                  </Button>
                </div>
              )}
              {reviews.totalCount > 0 && (
                <Button variant="outline" className="w-full mt-5 rounded-xl border-pp-border h-11" asChild>
                  <Link to={`/sitter/${sitterId}/reviews`}>Ver todas las reseñas</Link>
                </Button>
              )}
            </section>

            {/* Si no te convence o no contesta: 3 más cerca (23/11, WOOF-11) */}
            {!isOwnProfile && otros && otros.length > 0 && (
              <section className="bg-white rounded-3xl border border-pp-border/60 p-6 sm:p-8" data-qa="otros-cuidadores">
                <h2 className="text-xl font-bold text-pp-text mb-4">Otros cuidadores cerca</h2>
                <div className="flex flex-col divide-y divide-pp-border/60">
                  {otros.map((o) => {
                    const partes = o.name.trim().split(/\s+/);
                    const nombre = partes[1] ? `${partes[0]} ${partes[1][0]}.` : partes[0];
                    return (
                      <Link key={o._id} to={`/sitter/${o._id}`} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                        {o.avatarUrl ? (
                          <img src={o.avatarUrl} alt="" className="h-14 w-14 shrink-0 rounded-2xl object-cover" loading="lazy" />
                        ) : (
                          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-pp-mint text-lg font-bold text-pp-green">{partes[0][0]}</span>
                        )}
                        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span className="flex min-w-0 items-center gap-1.5">
                            <span className="truncate text-[15px] font-bold text-pp-text">{nombre}</span>
                            {o.verificado && <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-pp-green" aria-label="Verificado" />}
                          </span>
                          <span className="text-[13px] font-medium text-pp-muted">
                            {o.reviewCount > 0 ? `★ ${o.rating.toFixed(1)} (${o.reviewCount})` : "Nuevo en PawPal"}
                          </span>
                        </span>
                        {o.desde && (
                          <span className="flex shrink-0 flex-col items-end gap-0.5">
                            <span className="text-[13px] font-medium text-pp-muted">Desde</span>
                            <span className="text-[15px] font-bold tabular-nums text-pp-text">{formatPriceOtro(o.desde.precio, o.desde.moneda)}</span>
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </div>
              </section>
            )}

            <AdBanner placement="sitter_profile_bottom" />
          </div>

          {/* Sidebar */}
          {!isOwnProfile && (
            <aside className="hidden lg:block">
              <BookingSidebar
                services={services as any}
                sitterId={sitterId!}
                isAvailable={profile?.isAvailable ?? true}
                currency={sitterCurrency}
              />
            </aside>
          )}
        </div>
      </div>

      {/* ── Mobile sticky CTA ── */}
      {!isOwnProfile && (
        <div className="lg:hidden fixed bottom-0 left-0 right-0 z-50 bg-white/90 backdrop-blur-xl border-t border-black/5 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {/* Escribirle tan grande como Reservar (23/11, ítem 2). Sin reseñas, escribirle va primero (verde). */}
          <div className="mx-auto max-w-lg flex flex-col gap-2.5">
            <div className="flex min-w-0 items-baseline gap-2">
              <span className="shrink-0 text-lg font-bold text-pp-text leading-tight tabular-nums">{formatPrice(chosen ? priceOf(chosen) : lowestPrice)}</span>
              <span className="truncate text-[13px] font-medium text-pp-muted">
                {chosen ? [chosen.name, chosen.duration].filter(Boolean).join(" · ") : "Desde"}
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <Button
                variant={sinResenas ? "default" : "outline"}
                className={cn(
                  "h-12 flex-1 min-w-0 rounded-full text-base font-bold",
                  sinResenas ? "bg-pp-green hover:bg-pp-dark text-white shadow-lg shadow-pp-green/20" : "border-pp-text/20 text-pp-text"
                )}
                onClick={handleMessage}
              >
                <MessageCircle className="w-5 h-5 mr-2 shrink-0" /> Escribirle
              </Button>
              {profile?.isAvailable ? (
                <Button
                  variant={sinResenas ? "outline" : "default"}
                  className={cn(
                    "h-12 flex-1 min-w-0 rounded-full text-base font-bold",
                    sinResenas ? "border-pp-text/20 text-pp-text" : "bg-pp-green hover:bg-pp-dark text-white shadow-lg shadow-pp-green/20"
                  )}
                  onClick={() => navigate(bookPath)}
                >
                  Reservar
                </Button>
              ) : (
                <div className="flex-1 flex items-center justify-center gap-2 h-12 px-4 rounded-full bg-gray-100 text-gray-400 font-semibold text-sm">
                  <XCircle className="w-4 h-4" /> No disponible
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Escribirle sin cuenta (23/11, ítem 1) */}
      <Sheet open={escribirAbierto} onOpenChange={setEscribirAbierto}>
        <SheetContent side="bottom" className="rounded-t-3xl px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5 max-h-[90dvh] overflow-y-auto">
          <SheetHeader className="p-0 text-left">
            <SheetTitle className="text-xl font-bold text-pp-text">Escribile a {firstName}</SheetTitle>
            <SheetDescription className="text-sm text-pp-muted">
              Creá tu cuenta gratis y se abre el chat con {firstName}, con tu mensaje listo para enviar.
            </SheetDescription>
          </SheetHeader>
          <div className="mt-4 flex flex-col gap-2">
            <Textarea
              value={borrador}
              onChange={(e) => setBorrador(e.target.value.slice(0, 1000))}
              aria-label={`Tu mensaje para ${firstName}`}
              className="min-h-[112px] rounded-2xl border-pp-border text-base"
            />
            <p className="text-[13px] text-pp-muted">Contale cómo es tu mascota, qué día lo necesitás y en qué barrio estás.</p>
          </div>
          <div className="mt-5 flex flex-col gap-2">
            <Button
              className="h-12 w-full rounded-full bg-pp-green hover:bg-pp-dark text-base font-bold"
              disabled={!borrador.trim()}
              onClick={() => seguirSinCuenta("/signup/owner")}
            >
              Crear cuenta gratis
            </Button>
            <Button variant="ghost" className="h-11 w-full rounded-full text-base font-bold text-pp-text" onClick={() => seguirSinCuenta("/login")}>
              Ya tengo cuenta
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
