import { DashboardLayout } from "@/components/owner/dashboard-layout";
import { SitterCard } from "@/components/landing/sitter-card";
import { Heart, Search, PawPrint } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "react-router";
import { toast } from "sonner";
import { useQuery, useMutation } from "convex/react";
import { api } from "@convex/api";
import { useAuthenticatedUser } from "@/lib/mock-user";
import { Skeleton } from "@/components/ui/skeleton";
import { Navigate } from "react-router";
import { Id } from "@convex/dataModel";

export default function OwnerFavoritesPage() {
  const { userId, isLoading: authLoading } = useAuthenticatedUser();
  const favorites = useQuery(
    api.favorites.getFavorites,
    userId ? { ownerId: userId } : "skip"
  );
  const removeFavorite = useMutation(api.favorites.removeFavorite);

  const handleRemoveFavorite = async (sitterId: Id<"users">) => {
    if (!userId) return;
    try {
      await removeFavorite({ ownerId: userId, sitterId });
      toast.success("Eliminado de favoritos");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error al eliminar de favoritos");
    }
  };

  if (authLoading || favorites === undefined) {
    return (
      <DashboardLayout>
        <div className="space-y-6">
          <Skeleton className="h-12 w-48 rounded-xl" />
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array(3).fill(0).map((_, i) => <Skeleton key={i} className="h-80 rounded-2xl" />)}
          </div>
        </div>
      </DashboardLayout>
    );
  }

  if (!userId) return <Navigate to="/login" />;

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Page header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-pp-text">Mis Favoritos</h1>
            <p className="text-pp-muted mt-1">
              {favorites.length > 0
                ? `${favorites.length} cuidador${favorites.length !== 1 ? "es" : ""} guardado${favorites.length !== 1 ? "s" : ""}`
                : "Tus cuidadores preferidos en un solo lugar"}
            </p>
          </div>
          <Button
            variant="outline"
            className="border-pp-border text-pp-text hover:bg-pp-mint hover:border-pp-green rounded-full px-5 font-semibold gap-2 shrink-0"
            asChild
          >
            <Link to="/search">
              <Search className="h-4 w-4" />
              Explorar cuidadores
            </Link>
          </Button>
        </div>

        {favorites.length > 0 ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {favorites.map((favorite) => {
              if (!favorite) return null;
              const sitter = favorite.sitter;
              const profile = favorite.profile;
              const services = favorite.services;

              return (
                <div key={favorite._id} className="relative group">
                  <SitterCard
                    id={sitter._id}
                    name={sitter.name}
                    city={sitter.city ?? ""}
                    // La foto del cuidador (antes salía solo la inicial; 23/11, ítem 7)
                    coverImage={sitter.avatarUrl || (profile as any)?.coverImage || undefined}
                    rating={profile?.rating ?? 0}
                    reviews={profile?.reviewCount ?? 0}
                    price={(() => { const p = services.map((s: any) => s.basePrice ?? s.price).filter((v: any) => v != null && v > 0); return p.length ? Math.min(...p) : null; })()}
                    services={services.map((s) => s.name)}
                    badges={[
                      ...((profile as any)?.isVerified ? ["verified"] : []),
                      // Con una sola reseña de 5 no es "muy bien valorado" (23/11, DUENO-19)
                      ...(profile?.rating && profile.rating >= 4.8 && (profile?.reviewCount ?? 0) >= 3 ? ["top-rated"] : []),
                    ]}
                  />
                  <button
                    onClick={() => handleRemoveFavorite(sitter._id)}
                    className="absolute top-3 left-3 z-10 rounded-full bg-white/90 p-2 text-rose-500 shadow-sm transition-all hover:bg-rose-50 hover:text-rose-600 hover:scale-110"
                    title="Quitar de favoritos"
                    aria-label="Sacar de favoritos"
                  >
                    <Heart className="h-4 w-4 fill-current" />
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-pp-border bg-white py-20 px-8 text-center">
            <div className="bg-pp-mint rounded-2xl p-4 mb-4">
              <PawPrint className="h-8 w-8 text-pp-green" />
            </div>
            <h3 className="text-xl font-bold text-pp-text">Todavía no guardaste ningún cuidador</h3>
            <p className="mt-2 text-pp-muted max-w-xs">
              Guardá un cuidador tocando el <Heart className="inline h-4 w-4 text-rose-500" /> para encontrarlo fácilmente después.
            </p>
            <Button
              className="mt-6 bg-pp-green hover:bg-pp-dark text-white rounded-full px-6 font-semibold"
              asChild
            >
              <Link to="/search">Explorar cuidadores</Link>
            </Button>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
