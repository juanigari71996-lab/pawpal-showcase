import { Link, useNavigate } from "react-router";
import { useQuery } from "convex/react";
import { api } from "@convex/api";
import { isNative } from "@/lib/capacitor";
import { Star, Check } from "lucide-react";
import { FotoPortada } from "@/components/shared/foto-portada";
import paseoPerros from "@assets/paseo-perros.jpg";
import hospedajeBeagle from "@assets/hospedaje-beagle.jpg";
import guarderiaPerros from "@assets/guarderia-perros.jpg";
import gatoVentana from "@assets/gato-ventana.jpg";
import confianzaPerfil from "@assets/confianza-perfil.jpg";

/* ================================================================
   LANDING V2 — Premium redesign replicating DESIGN_REFERENCE_home_2.html

   Structure: 4 sections with SHARP tone cuts (no gradients between):
   1. Hero (dark)   — #04241C
   2. Services (light) — #FFFFFF
   3. Sitters (dark) — #04241C
   4. Trust (light)  — #FFFFFF
   ================================================================ */

// --------------- Header (web only) ---------------

function WebHeader() {
  const navigate = useNavigate();
  return (
    <header
      className="sticky top-0 z-50 flex items-center justify-between"
      style={{
        background: "var(--pw-bg-dark)",
        padding: "var(--pw-s5) var(--pw-s5) 0",
      }}
    >
      <Link to="/" className="flex items-center gap-2">
        <img
          src="/logo-96.png"
          alt="PawPal"
          className="rounded-[9px]"
          style={{ width: 32, height: 32 }}
        />
        <span
          style={{
            color: "#fff",
            fontSize: 18,
            fontWeight: 500,
            letterSpacing: "-0.02em",
          }}
        >
          PawPal
        </span>
      </Link>
      <div className="flex items-center" style={{ gap: "var(--pw-s3)" }}>
        <button
          onClick={() => navigate("/login")}
          style={{
            color: "var(--pw-on-dark-soft)",
            fontSize: 14,
            background: "none",
            border: "none",
            cursor: "pointer",
            fontFamily: "var(--pw-font)",
          }}
        >
          Iniciar sesión
        </button>
        <button
          onClick={() => navigate("/signup/owner")}
          className="pw-btn pw-btn-light"
          style={{ height: 38, padding: "0 18px", fontSize: 14 }}
        >
          Registrarse
        </button>
      </div>
    </header>
  );
}

// --------------- Hero Section (dark) ---------------

function HeroSection() {
  const navigate = useNavigate();
  return (
    <section className="pw-sec-dark pw-hero-section" style={{ paddingTop: "var(--pw-s8)" }}>
      <p className="pw-kicker" style={{ color: "var(--pw-mint)" }}>
        Cuidado de mascotas
      </p>
      <h1
        className="pw-display"
        style={{ marginTop: "var(--pw-s5)" }}
      >
        El cuidado<br />que merece
      </h1>
      <p
        className="pw-lead"
        style={{
          color: "var(--pw-on-dark-soft)",
          marginTop: "var(--pw-s4)",
          maxWidth: "30ch",
        }}
      >
        Cuidadores cerca tuyo. Reservá en minutos.
      </p>
      <div
        className="flex"
        style={{ gap: "var(--pw-s3)", marginTop: "var(--pw-s6)" }}
      >
        <button
          className="pw-btn pw-btn-light"
          onClick={() => navigate("/search")}
        >
          Buscar cuidador
        </button>
        <button
          className="pw-btn pw-btn-ghost"
          onClick={() => navigate("/search")}
          style={{ width: 46, padding: 0 }}
          aria-label="Favoritos"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
          </svg>
        </button>
      </div>
      <FotoPortada className="pw-hero-photo" alt="Cuidadora feliz con dos perros" />
    </section>
  );
}

// --------------- Services Section (light) ---------------

const services = [
  { img: hospedajeBeagle, alt: "Guardería", label: "Guardería", sub: "Tu top servicio", filter: "guarderia" },
  { img: paseoPerros, alt: "Paseo", label: "Paseo", sub: "Desde $2.500", filter: "paseo" },
  { img: guarderiaPerros, alt: "Guardería diurna", label: "Guardería diurna", sub: "Pasa el día", filter: "guarderia" },
  { img: gatoVentana, alt: "Alimentación / visita", label: "Alimentación / visita", sub: "En su hogar", filter: "visita" },
];

function ServicesSection() {
  const navigate = useNavigate();
  return (
    <section className="pw-sec-light">
      <h2 className="pw-h2">Todo en un lugar</h2>
      <p className="pw-meta" style={{ marginTop: 6 }}>
        Elegí el servicio para tu mascota
      </p>
      <div className="pw-service-grid">
        {services.map((s) => (
          <button
            key={s.label}
            className="pw-service"
            onClick={() => navigate(`/search?service=${s.filter}`)}
          >
            <img src={s.img} alt={s.alt} loading="lazy" />
            <div className="pw-scrim" />
            <div className="pw-service-label">
              <b>{s.label}</b>
              <span>{s.sub}</span>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}

// --------------- Featured Sitters Section (dark) ---------------

function SitterAvatar({ name, photoUrl }: { name: string; photoUrl?: string | null }) {
  const initial = name.charAt(0).toUpperCase();
  if (photoUrl) {
    return (
      <img
        src={photoUrl}
        alt={name}
        className="pw-sitter-ph"
        loading="lazy"
      />
    );
  }
  return (
    <div
      className="pw-sitter-ph pw-sitter-initial"
    >
      {initial}
    </div>
  );
}

function FeaturedSittersSection() {
  const data = useQuery(api.sitters.getSittersByLocation, {});
  const sitters = data?.sitters;

  // Show up to 4 top sitters
  const topSitters = sitters?.slice(0, 4);

  return (
    <section className="pw-sec-dark">
      <p className="pw-kicker" style={{ color: "var(--pw-mint)" }}>
        Cuidadores destacados
      </p>
      <h2
        className="pw-h2"
        style={{ color: "#fff", marginTop: "var(--pw-s4)" }}
      >
        Gente de confianza
      </h2>
      <div style={{ marginTop: "var(--pw-s6)" }}>
        {topSitters === undefined ? (
          // Loading skeleton
          Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="pw-sitter">
              <div className="pw-sitter-ph pw-sitter-initial" style={{ opacity: 0.3 }}>&nbsp;</div>
              <div style={{ flex: 1 }}>
                <div style={{ width: 120, height: 16, borderRadius: 8, background: "rgba(255,255,255,0.08)" }} />
                <div style={{ width: 160, height: 13, borderRadius: 6, background: "rgba(255,255,255,0.06)", marginTop: 6 }} />
              </div>
            </div>
          ))
        ) : topSitters && topSitters.length > 0 ? (
          topSitters.map((s) => {
            const user = s.user;
            const profile = s.profile as any;
            const firstName = user.name?.split(" ")[0] || "Cuidador";
            const lastInitial = (user.name?.split(" ")[1] || "")[0] || "";
            const displayName = `${firstName} ${lastInitial}${lastInitial ? "." : ""}`;
            const isVerified = profile?.identityVerified;
            const neighborhood = (user as any).neighborhood || (user as any).city || "";
            // Map service type codes to Spanish labels
            const serviceLabels: Record<string, string> = {
              guarderia: "Guardería", paseo: "Paseo", visita: "Alimentación / visita",
              entrenamiento: "Entrenamiento",
              // Legacy codes
              walking: "Paseo", visit: "Alimentación / visita", home_visit: "Alimentación / visita",
              home_care: "Guardería", daycare: "Guardería",
              overnight: "Guardería", boarding: "Guardería", training: "Entrenamiento",
            };
            const serviceText = s.services
              ?.slice(0, 2)
              .map((svc: any) => serviceLabels[svc.type] || svc.type)
              .join(", ") || "";
            const subtitle = [neighborhood, serviceText].filter(Boolean).join(" · ");
            const rating = profile?.rating;

            return (
              <Link
                to={`/sitter/${user._id}`}
                key={user._id}
                className="pw-sitter"
              >
                <SitterAvatar name={user.name || "C"} photoUrl={user.avatarUrl} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="pw-sitter-name">
                    {displayName}
                    {isVerified && (
                      <Check
                        size={14}
                        style={{ color: "var(--pw-mint)" }}
                        strokeWidth={2.5}
                      />
                    )}
                  </div>
                  {subtitle && (
                    <div className="pw-sitter-sub">{subtitle}</div>
                  )}
                </div>
                {rating != null && rating > 0 && (
                  <div className="pw-sitter-rate">
                    <Star size={13} fill="currentColor" strokeWidth={0} />
                    {" "}{rating.toFixed(1)}
                  </div>
                )}
              </Link>
            );
          })
        ) : (
          <p style={{ color: "var(--pw-on-dark-soft)", fontSize: 15 }}>
            Pronto habrá cuidadores disponibles en tu zona.
          </p>
        )}
      </div>
    </section>
  );
}

// --------------- Trust Section (light) ---------------

function TrustSection() {
  const navigate = useNavigate();
  return (
    <section className="pw-sec-light">
      <h2 className="pw-h2">
        Tranquilidad<br />en cada reserva
      </h2>
      <p
        className="pw-meta"
        style={{ marginTop: "var(--pw-s4)", maxWidth: "34ch" }}
      >
        Mirá el perfil y las reseñas de cada cuidador y chateá antes de reservar. Hoy PawPal no cobra comisión: el cuidador cobra el 100 %.
      </p>
      <div style={{ position: "relative", marginTop: "var(--pw-s6)" }}>
        <img
          src={confianzaPerfil}
          alt="Momento de confianza"
          loading="lazy"
          style={{
            width: "100%",
            height: 360,
            objectFit: "cover",
            borderRadius: "var(--pw-r-card)",
            display: "block",
          }}
        />
      </div>
      <button
        className="pw-btn pw-btn-green"
        style={{ marginTop: "var(--pw-s6)", width: "100%" }}
        onClick={() => navigate("/signup/owner")}
      >
        Empezar ahora
      </button>
    </section>
  );
}

// --------------- Footer (minimal) ---------------

function MinimalFooter() {
  return (
    <footer
      style={{
        background: "var(--pw-bg-dark)",
        padding: "var(--pw-s6) var(--pw-s5)",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
      }}
    >
      <div className="flex items-center gap-2">
        <img
          src="/logo-96.png"
          alt="PawPal"
          className="rounded-[7px]"
          style={{ width: 24, height: 24 }}
        />
        <span style={{ color: "var(--pw-on-dark-soft)", fontSize: 13, fontFamily: "var(--pw-font)" }}>
          PawPal
        </span>
      </div>
      <div className="flex items-center" style={{ gap: "var(--pw-s4)" }}>
        <Link to="/terms" style={{ color: "var(--pw-on-dark-soft)", fontSize: 12, textDecoration: "none" }}>
          Términos
        </Link>
        <Link to="/privacy" style={{ color: "var(--pw-on-dark-soft)", fontSize: 12, textDecoration: "none" }}>
          Privacidad
        </Link>
        <Link to="/help" style={{ color: "var(--pw-on-dark-soft)", fontSize: 12, textDecoration: "none" }}>
          Ayuda
        </Link>
      </div>
    </footer>
  );
}

// --------------- Main Export ---------------

export default function LandingV2() {
  return (
    <div
      style={{
        fontFamily: "var(--pw-font)",
        background: "var(--pw-bg-white)",
        color: "var(--pw-ink)",
        WebkitFontSmoothing: "antialiased",
      }}
    >
      {/* On web: sticky header with login/register.
          On native app: simplified logo header (tab bar handles main navigation). */}
      {!isNative ? <WebHeader /> : (
        <header
          style={{
            background: "var(--pw-bg-dark)",
            padding: "var(--pw-s4) var(--pw-s5) 0",
          }}
        >
          <div className="flex items-center gap-2">
            <img src="/logo-96.png" alt="PawPal" className="rounded-[9px]" style={{ width: 28, height: 28 }} />
            <span style={{ color: "#fff", fontSize: 17, fontWeight: 500, letterSpacing: "-0.02em" }}>PawPal</span>
          </div>
        </header>
      )}

      <main>
        <HeroSection />
        <ServicesSection />
        <FeaturedSittersSection />
        <TrustSection />
      </main>

      <MinimalFooter />
    </div>
  );
}
