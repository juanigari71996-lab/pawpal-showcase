import { TrustSection } from "@/components/landing/trust-section";
import { Footer } from "@/components/landing/footer";
import { Link } from "react-router";
import { ArrowLeft } from "lucide-react";
import { PawLogo } from "@/components/shared/paw-logo";

export default function SeguridadPage() {
  return (
    <div className="min-h-screen bg-pp-bg">
      <header className="sticky top-0 z-50 bg-white/80 backdrop-blur-xl border-b border-pp-border/40">
        <div className="mx-auto max-w-[1200px] px-6 py-4 flex items-center justify-between">
          <PawLogo size="sm" linkTo="/" className="text-pp-text" />
          <Link to="/" className="flex items-center gap-1 text-sm text-pp-muted hover:text-pp-green transition-colors">
            <ArrowLeft className="w-4 h-4" /> Volver al inicio
          </Link>
        </div>
      </header>
      <TrustSection />
      <Footer />
    </div>
  );
}
