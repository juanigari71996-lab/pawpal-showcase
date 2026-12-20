import { ReactNode } from "react";
import { SitterDashboardNav } from "./dashboard-nav";
import { Search } from "lucide-react";
import { PawLogo } from "@/components/shared/paw-logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link, useNavigate } from "react-router";
import { useAuthenticatedUser } from "@/lib/mock-user";
import { NotificationsDropdown } from "@/components/shared/notifications-dropdown";
import { UserAvatarDropdown } from "@/components/shared/user-avatar-dropdown";
import { CurrencySelector } from "@/components/shared/currency-selector";
import { RoleConfirmationBanner } from "@/components/shared/role-confirmation-banner";
import { useKeepMode } from "@/hooks/use-current-user";

interface SitterDashboardLayoutProps {
  children: ReactNode;
  /**
   * Pantallas compartidas (Perfil, Ayuda, Mi Perfil) siguen el modo en que está la persona. Las demás son del
   * modo cuidador: entrar a una (por ejemplo desde un aviso) deja la cuenta en modo cuidador (#56).
   */
  followMode?: boolean;
}

export function SitterDashboardLayout({ children, followMode = false }: SitterDashboardLayoutProps) {
  const navigate = useNavigate();
  const { user } = useAuthenticatedUser();
  useKeepMode(followMode ? null : "sitter");

  return (
    <div className="flex min-h-screen bg-pp-bg overflow-x-clip">
      <SitterDashboardNav />
      <div className="flex flex-1 flex-col min-w-0">
        {/* Top bar */}
        {/* Safe-area padding sits outside the fixed-height row so content never gets squeezed */}
        <header className="sticky top-0 z-40 border-b border-pp-border bg-white/95 backdrop-blur-md" style={{ paddingTop: "env(safe-area-inset-top)" }}>
          <div className="flex h-14 md:h-16 items-center justify-between gap-4 px-4 md:px-8">
          <div className="flex flex-1 items-center gap-4">
            {/* Mobile logo */}
            <PawLogo size="sm" linkTo="/" className="md:hidden text-pp-text" />
            {/* Search */}
            <div className="relative hidden w-full max-w-sm md:block">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-pp-muted" />
              <Input
                type="search"
                placeholder="Buscar reservas..."
                className="w-full bg-pp-bg border-pp-border rounded-full pl-9 h-9 text-sm placeholder:text-pp-muted focus-visible:ring-pp-green/30 focus-visible:border-pp-green"
                onKeyDown={(e) => { if (e.key === "Enter") navigate("/sitter/bookings"); }}
              />
            </div>
          </div>
          {/* Mobile keeps the logo and the bell (avisos de cancelaciones, disputas, cobros: hallazgo #40);
              account options live in the Perfil tab */}
          {user && (
            <div className="md:hidden">
              <NotificationsDropdown allLink="/sitter/bookings" />
            </div>
          )}
          <div className="hidden md:flex items-center gap-2">
            {user && (
              <Button
                variant="ghost"
                size="sm"
                className="text-xs font-medium text-pp-green hover:bg-pp-mint rounded-full"
                asChild
              >
                <Link to={`/sitter/${user._id}`}>Ver perfil público</Link>
              </Button>
            )}
            <CurrencySelector />
            <NotificationsDropdown allLink="/sitter/bookings" />
            <UserAvatarDropdown mode="sitter" />
          </div>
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
