import { SitterCard } from "./sitter-card";
import { Button } from "@/components/ui/button";
import { ChevronRight } from "lucide-react";
import { useQuery } from "convex/react";
import { api } from "@convex/api";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "react-router";
import { IMAGES } from "@/lib/images";

export function FeaturedSitters() {
  const data = useQuery(api.sitters.getSittersByLocation, {});
  const sitters = data?.sitters;

  return (
    <section className="bg-white py-24">
      <div className="mx-auto max-w-[1200px] px-6 lg:px-8">

        <div className="flex flex-col md:flex-row justify-between items-end mb-12 gap-6">
          <div className="max-w-xl">
            <span className="inline-block bg-pp-mint text-pp-green text-xs font-bold uppercase tracking-widest px-4 py-1.5 rounded-full mb-5">
              Cuidadores destacados
            </span>
            <h2
              className="text-3xl sm:text-4xl lg:text-5xl text-pp-text tracking-tight"
              style={{ fontFamily: "'Instrument Serif', serif" }}
            >
              Los mejores cuidadores, cerca tuyo.
            </h2>
            <p className="text-pp-muted text-lg mt-4">
              Verificados, con reseñas reales y disponibles cuando los necesitás.
            </p>
          </div>
          <Button
            variant="outline"
            className="rounded-full border-pp-border text-pp-green hover:bg-pp-mint hover:border-pp-green font-semibold hidden md:flex shrink-0"
            asChild
          >
            <Link to="/search">
              Ver todos los cuidadores <ChevronRight className="ml-2 w-4 h-4" />
            </Link>
          </Button>
        </div>

        <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6${sitters === undefined ? "" : " pp-reveal"}`}>
          {sitters === undefined ? (
            Array(3).fill(0).map((_, i) => (
              <Skeleton key={i} className="h-[420px] w-full rounded-2xl" />
            ))
          ) : (sitters ?? []).length === 0 ? (
            <div className="col-span-3 text-center py-16 rounded-2xl border-2 border-dashed border-pp-border">
              <p className="text-4xl mb-3">🐾</p>
              <p className="font-semibold text-pp-text">Todavía no hay cuidadores disponibles.</p>
              <p className="text-pp-muted text-sm mt-1">Pronto habrá cuidadores disponibles en tu zona.</p>
            </div>
          ) : (
            (sitters ?? []).slice(0, 3).map((sitter, idx) => (
              <SitterCard
                key={sitter.user._id}
                id={sitter.user._id}
                name={sitter.user.name}
                city={sitter.user.city || ""}
                rating={sitter.profile?.rating || 0}
                reviews={sitter.profile?.reviewCount || 0}
                price={(() => { const p = sitter.services.map((s: any) => s.basePrice ?? s.price).filter((v: any) => v != null && v > 0); return p.length ? Math.min(...p) : null; })()}
                services={sitter.services.map(s => s.name)}
                badges={[
                  (sitter.profile as any)?.isVerified ? "verified" : "",
                  sitter.profile?.rating && sitter.profile.rating >= 4.8 ? "top-rated" : "",
                ].filter(Boolean)}
                coverImage={sitter.user.avatarUrl || IMAGES.sitterCovers[idx % IMAGES.sitterCovers.length]}
              />
            ))
          )}
        </div>

        <div className="mt-10 text-center md:hidden">
          <Button
            variant="outline"
            className="w-full rounded-full border-pp-border text-pp-green hover:bg-pp-mint"
            asChild
          >
            <Link to="/search">Ver todos los cuidadores <ChevronRight className="ml-2 w-4 h-4" /></Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

