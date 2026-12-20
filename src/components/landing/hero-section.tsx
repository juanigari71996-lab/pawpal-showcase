import { SearchBar } from "./search-bar";
import { Star, ShieldCheck, CreditCard } from "lucide-react";
import { useQuery } from "convex/react";
import { api } from "@convex/api";
import { Link } from "react-router";

export function HeroSection() {
  const data = useQuery(api.sitters.getSittersByLocation, {});
  const avatars = data?.sitters?.slice(0, 5) ?? [];

  return (
    <section className="relative overflow-hidden pt-28 sm:pt-36 pb-20 sm:pb-28">
      {/* Deep green gradient background */}
      <div
        className="absolute inset-0"
        style={{
          background: "linear-gradient(165deg, #004D3D 0%, #006B54 40%, #008566 75%, #339E7A 100%)",
        }}
      />

      {/* Subtle grain texture overlay */}
      <div
        className="absolute inset-0 opacity-[0.035] pointer-events-none"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)' opacity='1'/%3E%3C/svg%3E")`,
        }}
      />

      {/* Decorative organic shapes */}
      <div className="absolute top-10 -right-20 w-96 h-96 bg-white/[0.04] rounded-full blur-3xl" />
      <div className="absolute -bottom-24 -left-24 w-80 h-80 bg-emerald-300/[0.06] rounded-full blur-3xl" />

      {/* Large paw watermark */}
      <div className="absolute right-8 bottom-12 opacity-[0.03] select-none pointer-events-none hidden lg:block">
        <svg width="320" height="320" viewBox="0 0 100 100" fill="white">
          <ellipse cx="50" cy="63" rx="22" ry="17" />
          <ellipse cx="24" cy="38" rx="11" ry="9" />
          <ellipse cx="40" cy="27" rx="11" ry="9" />
          <ellipse cx="60" cy="27" rx="11" ry="9" />
          <ellipse cx="76" cy="38" rx="11" ry="9" />
        </svg>
      </div>

      <div className="relative z-10 mx-auto max-w-[1200px] px-6 lg:px-8">
        {/* Badge */}
        <div className="flex justify-center mb-8 animate-[fadeInDown_0.6s_ease-out]">
          <div className="inline-flex items-center gap-2.5 bg-white/10 backdrop-blur-sm text-white/90 border border-white/15 px-5 py-2 rounded-full text-sm font-medium">
            <span className="flex h-2 w-2 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-300 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-300" />
            </span>
            Cuidadores en Buenos Aires y Montevideo
          </div>
        </div>

        {/* Headline */}
        <div className="text-center max-w-4xl mx-auto mb-10 animate-[fadeInUp_0.7s_ease-out_0.1s_both]">
          <h1
            className="text-4xl sm:text-5xl md:text-6xl lg:text-7xl text-white leading-[1.08] tracking-tight mb-6"
            style={{ fontFamily: "'Instrument Serif', serif" }}
          >
            El cuidado que tu mascota
            <br className="hidden sm:block" />
            <span className="relative">
              {" "}merece
              <svg className="absolute -bottom-2 left-0 w-full" viewBox="0 0 200 12" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M2 8C40 2 80 2 100 6C120 10 160 4 198 6" stroke="#CFF5E7" strokeWidth="3" strokeLinecap="round" opacity="0.5" />
              </svg>
            </span>
            , cerca de casa.
          </h1>
          <p className="text-lg sm:text-xl text-white/70 leading-relaxed max-w-2xl mx-auto">
            Encontrá personas apasionadas por los animales, verificadas y con reseñas reales. Paseos, guardería, cuidado en casa y más.
          </p>
        </div>

        {/* Search bar */}
        <div className="flex justify-center mb-14 animate-[fadeInUp_0.7s_ease-out_0.25s_both]">
          <SearchBar />
        </div>

        {/* Social proof row */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-6 sm:gap-10 animate-[fadeInUp_0.7s_ease-out_0.4s_both]">
          {/* Stacked avatars */}
          <div className="flex items-center gap-3">
            <div className="flex -space-x-3">
              {avatars.map((s, i) => (
                <Link
                  key={s.user._id}
                  to={`/sitter/${s.user._id}`}
                  className="relative rounded-full border-2 border-white/30 w-10 h-10 bg-emerald-800 overflow-hidden hover:scale-110 hover:z-10 transition-transform"
                  style={{ zIndex: avatars.length - i }}
                >
                  {s.user.avatarUrl ? (
                    <img src={s.user.avatarUrl} alt={s.user.name} className="w-full h-full object-cover" />
                  ) : (
                    <span className="flex items-center justify-center w-full h-full text-white text-xs font-bold">
                      {s.user.name[0]}
                    </span>
                  )}
                </Link>
              ))}
              {avatars.length > 0 && (
                <div className="relative rounded-full border-2 border-white/30 w-10 h-10 bg-emerald-900 flex items-center justify-center">
                  <span className="text-white text-[10px] font-bold">+{Math.max(0, (data?.sitters?.length ?? 0) - 5)}</span>
                </div>
              )}
            </div>
            <div className="text-white/80 text-sm leading-tight">
              <p className="font-semibold text-white">Cuidadores activos</p>
              <p className="text-white/60 text-xs">disponibles ahora</p>
            </div>
          </div>

          <div className="hidden sm:block w-px h-10 bg-white/15" />

          {/* Trust chips */}
          <div className="flex flex-wrap justify-center gap-2.5">
            {[
              { icon: ShieldCheck, label: "Verificados" },
              { icon: Star, label: "Reseñas reales" },
              { icon: CreditCard, label: "Pagos seguros" },
            ].map(({ icon: Icon, label }) => (
              <span
                key={label}
                className="inline-flex items-center gap-1.5 text-sm text-white/80 bg-white/8 border border-white/10 px-3.5 py-2 rounded-full backdrop-blur-sm"
              >
                <Icon className="w-3.5 h-3.5 text-emerald-300" />
                {label}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
