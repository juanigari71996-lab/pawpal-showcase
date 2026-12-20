import { SitterCard } from "@/components/landing/sitter-card";
import { AdBanner } from "@/components/ui/ad-banner";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "react-router";

const AD_INTERVAL = 5;

interface SitterListProps {
  sitters: any[] | undefined;
}

function CardSkeleton() {
  return (
    <div className="rounded-2xl overflow-hidden">
      <div className="aspect-[4/3] bg-gradient-to-br from-gray-100 to-gray-50 pp-shimmer" />
      <div className="p-4 bg-white border-x border-b border-pp-border/60 rounded-b-2xl space-y-3">
        <div className="flex justify-between">
          <div className="space-y-2 flex-1">
            <div className="h-5 bg-gray-100 rounded-lg w-3/4 pp-shimmer" />
            <div className="h-3.5 bg-gray-50 rounded-lg w-1/2 pp-shimmer" />
          </div>
          <div className="h-6 w-14 bg-gray-50 rounded-full pp-shimmer" />
        </div>
        <div className="flex gap-1.5">
          <div className="h-5 bg-gray-50 rounded-md w-16 pp-shimmer" />
          <div className="h-5 bg-gray-50 rounded-md w-20 pp-shimmer" />
        </div>
        <div className="pt-2.5 border-t border-pp-border/40">
          <div className="h-6 bg-gray-100 rounded-lg w-24 pp-shimmer" />
        </div>
      </div>
    </div>
  );
}

export function SitterList({ sitters }: SitterListProps) {
  if (sitters === undefined) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
        {Array(6).fill(0).map((_, i) => (
          <CardSkeleton key={i} />
        ))}
      </div>
    );
  }

  if (sitters.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <div className="w-20 h-20 rounded-full bg-pp-bg flex items-center justify-center mb-5">
          <Search className="w-9 h-9 text-pp-muted/50" />
        </div>
        <h3
          className="text-2xl text-pp-text mb-2"
          style={{ fontFamily: "'Instrument Serif', serif" }}
        >
          No encontramos cuidadores
        </h3>
        <p className="text-pp-muted text-sm max-w-sm mb-6">
          Todavía no tenemos cuidadores en esta zona con esos filtros. Probá con otra ciudad o ajustá los filtros.
        </p>
        <Button asChild variant="outline" className="rounded-full border-pp-border">
          <Link to="/search">Ver todos los cuidadores</Link>
        </Button>
      </div>
    );
  }

  const items: React.ReactNode[] = [];

  sitters.forEach((sitter, index) => {
    if (index > 0 && index % AD_INTERVAL === 0) {
      items.push(
        <div key={`ad-${index}`} className="col-span-full">
          <AdBanner placement={`search-inline-${Math.floor(index / AD_INTERVAL)}`} slot={Math.floor(index / AD_INTERVAL) - 1} />
        </div>
      );
    }

    items.push(
      <SitterCard
        key={sitter.user._id}
        id={sitter.user._id}
        name={sitter.user.name}
        city={sitter.user.city || ""}
        rating={sitter.profile?.rating || 0}
        reviews={sitter.profile?.reviewCount || 0}
        price={(() => { const p = sitter.services.map((s: any) => s.basePrice ?? s.price).filter((v: any) => v != null && v > 0); return p.length ? Math.min(...p) : null; })()}
        services={sitter.services.map((s: any) => s.name)}
        badges={[
          sitter.profile?.isVerified ? "verified" : "",
        ].filter(Boolean)}
        badge={sitter.profile?.badge}
        dynamicBadges={(sitter as any).badges}
        coverImage={sitter.user.avatarUrl}
        distance={(sitter as any).distance}
      />
    );
  });

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5 pp-reveal">
      {items}
    </div>
  );
}
