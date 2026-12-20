import { ReactNode } from "react";
import { DashboardNav } from "./dashboard-nav";
import { Search } from "lucide-react";
import { PawLogo } from "@/components/shared/paw-logo";
import { Input } from "@/components/ui/input";
import { Link, useNavigate } from "react-router";
import { useCurrentUser } from "@/hooks/use-current-user";
import { useCargandoSesion } from "@/hooks/use-cargando-sesion";
import { NotificationsDropdown } from "@/components/shared/notifications-dropdown";
import { UserAvatarDropdown } from "@/components/shared/user-avatar-dropdown";
import { CurrencySelector } from "@/components/shared/currency-selector";
import { RoleConfirmationBanner } from "@/components/shared/role-confirmation-banner";
import { useKeepMode } from "@/hooks/use-current-user";
import { SitterDashboardLayout } from "@/components/sitter/dashboard-layout";

interface DashboardLayoutProps {
  children: ReactNode;
  /** Explorar has its own search pill on top, so on mobile it skips the header bar */
  hideMobileHeader?: boolean;
  /**
   * Pantallas compartidas (Perfil, Ayuda, Mi Perfil) siguen el modo en que está la persona. Las demás son del
   * modo cliente: entrar a una deja la cuenta en modo cliente (#56).
   */
  followMode?: boolean;
}

export function DashboardLayout(props: DashboardLayoutProps) {
  const { isAuthenticated, isOwner, isSitter } = useCurrentUser();
  // Un cuidador que no activó el modo cliente puede mirar Explorar, pero con sus pestañas: las de cliente
  // lo mandaban a pantallas que no tiene (#56).
  if (isAuthenticated && !isOwner && isSitter) {
    return <SitterDashboardLayout followMode>{props.children}</SitterDashboardLayout>;
  }
  return <OwnerLayout {...props} />;
}

function OwnerLayout({ children, hideMobileHeader = false, followMode = false }: DashboardLayoutProps) {
  const navigate = useNavigate();
  const { isAuthenticated, isLoading } = useCurrentUser();
  const cargando = useCargandoSesion(isAuthenticated, isLoading);
  useKeepMode(followMode ? null : "owner");

  return (
    <div className="flex min-h-screen bg-pp-bg overflow-x-clip">
      <DashboardNav />
      <div className="flex flex-1 flex-col min-w-0">
        {/* Top bar */}
        {/* Safe-area padding sits outside the fixed-height row so content never gets squeezed */}
        {hideMobileHeader && <div className="md:hidden" style={{ height: "env(safe-area-inset-top)" }} />}
        <header className={`sticky top-0 z-40 border-b border-pp-border bg-white/95 backdrop-blur-md ${hideMobileHeader ? "hidden md:block" : ""}`} style={{ paddingTop: "env(safe-area-inset-top)" }}>
          <div className="flex h-14 md:h-16 items-center justify-between gap-4 px-4 md:px-8">
          <div className="flex flex-1 items-center gap-4">
            {/* Mobile logo */}
            <PawLogo size="sm" linkTo="/" className="md:hidden text-pp-text" />
            {/* Search */}
            <div className="relative hidden w-full max-w-sm md:block">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-pp-muted" />
              <Input
                type="search"
                placeholder="Buscar cuidador o servicio..."
                className="w-full bg-pp-bg border-pp-border rounded-full pl-9 h-9 text-sm placeholder:text-pp-muted focus-visible:ring-pp-green/30 focus-visible:border-pp-green"
                onKeyDown={(e) => { if (e.key === "Enter") navigate("/search"); }}
              />
            </div>
          </div>
          {/* Mobile keeps the logo and the bell (avisos: hallazgo #40); account options live in the Perfil tab */}
          {isAuthenticated && (
            <div className="md:hidden">
              <NotificationsDropdown allLink="/owner/bookings" />
            </div>
          )}
          {isAuthenticated ? (
            <div className="hidden md:flex items-center gap-2">
              <CurrencySelector />
              <NotificationsDropdown allLink="/owner/bookings" />
              <UserAvatarDropdown mode="owner" />
            </div>
          ) : cargando ? (
            // #60: mientras carga el usuario, nada de "Ingresar" (a quien ya tiene sesión lo mandaba al login)
            <div className="hidden md:block h-9 w-24 rounded-full bg-pp-bg" aria-hidden="true" data-cargando-sesion />
          ) : (
            <Link to="/login" className="hidden md:inline-flex h-9 items-center rounded-full border border-pp-border px-4 text-sm font-medium text-pp-text hover:border-pp-text">
              Ingresar
            </Link>
          )}
          </div>
        </header>
        <RoleConfirmationBanner />

        <main className="flex-1 pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-10">
          <div className="mx-auto w-full max-w-[1100px] px-4 md:px-8 py-8">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
