import { Button } from "@/components/ui/button";
import { useNavigate } from "react-router";
import { ArrowRight } from "lucide-react";

export function CTASection() {
  const navigate = useNavigate();

  return (
    <section className="relative overflow-hidden py-24 sm:py-32">
      {/* Background */}
      <div
        className="absolute inset-0"
        style={{
          background: "linear-gradient(135deg, #004D3D 0%, #006B54 50%, #008566 100%)",
        }}
      />

      {/* Grain texture */}
      <div
        className="absolute inset-0 opacity-[0.03] pointer-events-none"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)' opacity='1'/%3E%3C/svg%3E")`,
        }}
      />

      {/* Decorative circles */}
      <div className="absolute -top-20 -right-20 w-80 h-80 bg-white/[0.04] rounded-full blur-2xl" />
      <div className="absolute -bottom-20 -left-20 w-64 h-64 bg-emerald-300/[0.06] rounded-full blur-2xl" />

      <div className="relative z-10 mx-auto max-w-[1200px] px-6 lg:px-8 text-center">
        <h2
          className="text-4xl sm:text-5xl lg:text-6xl text-white tracking-tight leading-tight mb-6"
          style={{ fontFamily: "'Instrument Serif', serif" }}
        >
          Encontrá un cuidador hoy.
        </h2>
        <p className="text-white/65 text-lg sm:text-xl max-w-2xl mx-auto leading-relaxed mb-10">
          Probá PawPal y encontrá al cuidador ideal para tu mascota.
        </p>
        <div className="flex flex-col sm:flex-row justify-center gap-4">
          <Button
            className="bg-white text-pp-green hover:bg-pp-mint rounded-full px-10 h-14 text-base font-bold shadow-lg transition-all hover:scale-[1.02] active:scale-[0.98] group"
            onClick={() => navigate("/search")}
          >
            Buscar cuidadores
            <ArrowRight className="ml-2 w-4 h-4 group-hover:translate-x-1 transition-transform" />
          </Button>
          <Button
            variant="outline"
            className="border-white/25 bg-white/10 text-white hover:bg-white/20 rounded-full px-10 h-14 text-base font-semibold backdrop-blur-sm transition-all"
            onClick={() => navigate("/signup/sitter")}
          >
            Convertite en cuidador
          </Button>
        </div>
      </div>
    </section>
  );
}
