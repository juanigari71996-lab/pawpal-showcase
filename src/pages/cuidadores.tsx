import { useState } from "react";
import { Link } from "react-router";
import { PawLogo } from "@/components/shared/paw-logo";
import { Button } from "@/components/ui/button";
import { SitterList } from "@/components/search/sitter-list";
import { useQuery } from "convex/react";
import { api } from "@convex/api";
import { DEFAULT_CITY } from "@/lib/cities";
import { SelectorCiudad } from "@/components/shared/selector-ciudad";
import { useAuthenticatedUser } from "@/lib/mock-user";

export default function CuidadoresPage() {
  const { user } = useAuthenticatedUser();
  const [city, setCity] = useState((user as any)?.city || DEFAULT_CITY);
  const sittersData = useQuery(api.sitters.getSittersByLocation, { city });
  const sitters = sittersData?.sitters;
  const { isAuthenticated, isLoading } = useAuthenticatedUser();

  return (
    <div className="min-h-screen bg-pp-bg">
      {/* Navbar */}
      <nav className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-pp-border">
        <div className="mx-auto max-w-[1200px] px-6 h-16 flex items-center justify-between">
          <PawLogo size="sm" linkTo="/" className="text-pp-text" />

          <div className="flex items-center gap-3">
            {!isLoading && isAuthenticated ? (
              <Button
                asChild
                className="bg-pp-green hover:bg-pp-dark rounded-full px-5 font-bold text-sm text-white"
              >
                <Link to="/owner/dashboard">Mi cuenta</Link>
              </Button>
            ) : (
              <>
                <Button
                  variant="ghost"
                  asChild
                  className="text-sm font-bold rounded-full hidden sm:flex text-pp-muted hover:text-pp-green hover:bg-pp-mint"
                >
                  <Link to="/login">Iniciar sesión</Link>
                </Button>
                <Button
                  asChild
                  className="bg-pp-green hover:bg-pp-dark rounded-full px-5 font-bold text-sm text-white"
                >
                  <Link to="/signup/owner">Registrarse gratis</Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </nav>

      <main className="mx-auto max-w-[1200px] px-6 lg:px-8 py-10 space-y-8">
        {/* Header */}
        <div className="space-y-1">
          <h1 className="text-3xl font-extrabold text-pp-text">Cuidadores de mascotas</h1>
          <p className="text-pp-muted">
            {isAuthenticated
              ? "Explorá perfiles de cuidadores y reservá directamente."
              : "Explorá perfiles de cuidadores sin necesidad de crear una cuenta."}
          </p>
        </div>

        {/* CTA banner — only for non-authenticated users */}
        {!isLoading && !isAuthenticated && (
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-pp-mint border border-emerald-200 rounded-2xl px-6 py-4">
            <p className="text-sm text-pp-green font-semibold">
              ¿Encontraste al cuidador ideal? Creá tu cuenta gratis para reservar.
            </p>
            <Button
              asChild
              size="sm"
              className="bg-pp-green hover:bg-pp-dark rounded-full px-5 text-white font-semibold shrink-0"
            >
              <Link to="/signup/owner">Crear cuenta gratis</Link>
            </Button>
          </div>
        )}

        {/* City filter */}
        <div className="flex items-center gap-4">
          <div className="w-full max-w-xl"><SelectorCiudad value={city} onChange={setCity} compacto /></div>

          <span className="text-sm text-pp-muted">
            {sitters === undefined
              ? "Buscando..."
              : `${sitters.length} cuidador${sitters.length !== 1 ? "es" : ""} en ${city}`}
          </span>
        </div>

        {/* Sitter grid */}
        <SitterList sitters={sitters} />
      </main>
    </div>
  );
}
