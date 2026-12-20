import { useQuery } from "convex/react";
import { api } from "@convex/api";
import { useCurrentUser } from "@/hooks/use-current-user";
import { BusinessDashboardLayout } from "@/components/business/dashboard-layout";
import { Store, Star, CheckCircle2, Calendar, ArrowRight, ShoppingBag } from "lucide-react";
import { Link } from "react-router";
import { TIPOS_NEGOCIO } from "@/lib/tienda";
import { CargandoNegocio, SinNegocio } from "@/components/business/sin-negocio";
import { ProgresoNegocio } from "@/components/business/progreso-negocio";

const BUSINESS_TYPE_LABELS = TIPOS_NEGOCIO;

export default function BusinessDashboard() {
  const { user } = useCurrentUser();
  const business = useQuery(
    api.businesses.getBusinessByUserId,
    user ? { userId: user._id } : "skip"
  );

  // Ítem 25 (23/11, PANTALLAS-3): mientras carga, ruedita; sin negocio, "en revisión" o "registrá tu negocio"
  if (!business) {
    return (
      <BusinessDashboardLayout>
        {business === undefined ? <CargandoNegocio /> : <SinNegocio />}
      </BusinessDashboardLayout>
    );
  }

  const typeLabel = BUSINESS_TYPE_LABELS[business.businessType] ?? business.businessType;

  return (
    <BusinessDashboardLayout>
      <div className="p-4 md:p-8 max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="bg-white rounded-3xl border border-pp-border p-6 flex flex-col sm:flex-row gap-4 items-start sm:items-center">
          <div className="bg-pp-mint/40 rounded-2xl p-4 shrink-0">
            <Store className="h-10 w-10 text-pp-green" />
          </div>
          <div className="min-w-0 w-full sm:w-auto sm:flex-1">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <h1 className="text-2xl font-black text-pp-text max-w-full break-words">{business.businessName}</h1>
              {business.isVerified && (
                <span className="inline-flex items-center gap-1 bg-pp-green/10 text-pp-green text-xs font-bold px-2.5 py-0.5 rounded-full border border-pp-green/20">
                  <CheckCircle2 className="h-3 w-3" />
                  Oficial
                </span>
              )}
            </div>
            <p className="text-pp-muted text-sm font-medium">{typeLabel} · {business.city}</p>
          </div>
        </div>

        {/* Negocios en Explorar (PM 18/11): fotos primero, después el resto del perfil */}
        <ProgresoNegocio business={business} />

        {/* Mis publicaciones (PM 18/11): servicios y productos desde un solo botón */}
        <Link
          to="/business/publicaciones"
          className="block rounded-3xl border border-pp-green/30 bg-pp-mint/20 p-5 hover:bg-pp-mint/40 transition-colors"
          data-testid="ir-a-productos"
        >
          <p className="text-base font-black text-pp-text">
            {business.services.length + (business.productosVisibles ?? 0) > 0
              ? `Tus publicaciones: ${business.services.length} ${business.services.length === 1 ? "servicio" : "servicios"} y ${business.productosVisibles ?? 0} ${business.productosVisibles === 1 ? "producto" : "productos"}`
              : "Publicá tus servicios y productos"}
          </p>
          <p className="text-sm text-pp-muted mt-1">
            Paseo, guardería, visita y entrenamiento salen en Explorar junto a los cuidadores. Los productos van a tu tienda y
            al buscador de Tiendas. Sin comisión, gratis hasta el 31/12.
          </p>
        </Link>

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          <StatCard
            icon={<Star className="h-5 w-5 text-amber-500" />}
            label="Calificación"
            value={business.rating ? business.rating.toFixed(1) : "—"}
            sub={business.totalReviews ? `${business.totalReviews} reseñas` : "Sin reseñas"}
            bg="bg-amber-50"
          />
          {business.businessType === "petshop" && business.services.length === 0 ? (
            <StatCard
              icon={<ShoppingBag className="h-5 w-5 text-pp-green" />}
              label="Productos"
              value={String(business.productosVisibles ?? 0)}
              sub="En tu tienda"
              bg="bg-pp-mint/30"
            />
          ) : (
            <StatCard
              icon={<Calendar className="h-5 w-5 text-pp-green" />}
              label="Servicios"
              value={String(business.services.length)}
              sub="Activos"
              bg="bg-pp-mint/30"
            />
          )}
          <StatCard
            icon={<CheckCircle2 className="h-5 w-5 text-pp-green" />}
            label="Estado"
            value={business.isVerified ? "Verificado" : "Pendiente"}
            sub={business.badge === "official_store" ? "Negocio Oficial" : ""}
            bg="bg-pp-mint/30"
          />
        </div>

        {/* Quick links */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <QuickLink
            title="Gestionar perfil"
            description="Editá tu descripción, horarios y servicios"
            href="/business/profile"
          />
          <QuickLink
            title="Ver perfil público"
            description="Así te ven los clientes en PawPal"
            href={`/business/${business._id}`}
          />
          <QuickLink
            title="Reservas"
            description="Revisá tus reservas entrantes y activas"
            href="/business/bookings"
          />
          <QuickLink
            title="Buscar negocios"
            description="Explorá otros negocios en la plataforma"
            href="/search"
          />
        </div>

        {/* Services preview */}
        {business.services.length > 0 && (
          <div className="bg-white rounded-3xl border border-pp-border p-6">
            <h3 className="text-base font-black text-pp-text mb-4">Tus servicios</h3>
            <div className="space-y-2">
              {business.services.slice(0, 4).map((svc, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between py-2 border-b border-pp-border last:border-0"
                >
                  <span className="text-sm font-semibold text-pp-text">{svc.name}</span>
                  <span className="text-sm font-bold text-pp-green">
                    ARS {svc.price.toLocaleString("es-AR")}
                  </span>
                </div>
              ))}
            </div>
            {business.services.length > 4 && (
              <p className="text-xs text-pp-muted mt-3">
                +{business.services.length - 4} más · <Link to="/business/profile" className="text-pp-green font-semibold underline-offset-2 underline">Ver todos</Link>
              </p>
            )}
          </div>
        )}
      </div>
    </BusinessDashboardLayout>
  );
}

function StatCard({
  icon,
  label,
  value,
  sub,
  bg,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub: string;
  bg: string;
}) {
  return (
    <div className={`${bg} rounded-2xl p-4 border border-pp-border/50`}>
      <div className="flex items-center gap-2 mb-2">{icon}</div>
      <p className="text-2xl font-black text-pp-text leading-none">{value}</p>
      <p className="text-xs font-bold text-pp-muted mt-1">{label}</p>
      {sub && <p className="text-xs text-pp-muted">{sub}</p>}
    </div>
  );
}

function QuickLink({
  title,
  description,
  href,
}: {
  title: string;
  description: string;
  href: string;
}) {
  return (
    <Link
      to={href}
      className="bg-white rounded-2xl border border-pp-border p-4 flex items-center justify-between gap-3 hover:border-pp-green hover:bg-pp-mint/10 transition-colors group"
    >
      <div>
        <p className="text-sm font-bold text-pp-text group-hover:text-pp-green transition-colors">{title}</p>
        <p className="text-xs text-pp-muted mt-0.5">{description}</p>
      </div>
      <ArrowRight className="h-4 w-4 text-pp-muted group-hover:text-pp-green transition-colors shrink-0" />
    </Link>
  );
}
