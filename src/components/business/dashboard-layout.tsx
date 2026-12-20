import { NavLink, useNavigate } from "react-router";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  Calendar,
  User,
  LogOut,
  Settings,
  Store,
  PlusCircle,
  MessageCircle,
  ArrowLeft,
} from "lucide-react";
import { PawLogo } from "@/components/shared/paw-logo";
import { useAuthActions } from "@convex-dev/auth/react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { RoleSwitcher } from "@/components/shared/role-switcher";
import { UserAvatarDropdown } from "@/components/shared/user-avatar-dropdown";
import { CurrencySelector } from "@/components/shared/currency-selector";

// Tienda fase 1 (23/11): "Productos" y "Mensajes" (las consultas de "Lo quiero" llegan al chat)
const navItems = [
  { icon: LayoutDashboard, label: "Inicio", to: "/business/dashboard" },
  // "Publicar" (PM 18/11): servicios y productos en "Mis publicaciones"
  { icon: PlusCircle, label: "Publicar", to: "/business/publicaciones" },
  { icon: Calendar, label: "Reservas", to: "/business/bookings" },
  { icon: MessageCircle, label: "Mensajes", to: "/messages" },
  { icon: User, label: "Perfil", to: "/business/profile" },
];

interface BusinessDashboardLayoutProps {
  children: React.ReactNode;
}

export function BusinessDashboardLayout({ children }: BusinessDashboardLayoutProps) {
  const { signOut } = useAuthActions();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await signOut();
    navigate("/");
    toast.success("Sesión cerrada");
  };

  return (
    <div className="flex min-h-screen bg-pp-bg">
      {/* Desktop Sidebar */}
      <aside className="hidden w-60 flex-col border-r border-pp-border bg-white md:flex shrink-0 sticky top-0 h-screen">
        <div className="flex h-16 items-center border-b border-pp-border px-5 shrink-0">
          <PawLogo size="sm" linkTo="/" className="text-pp-text" />
        </div>

        <div className="px-4 py-3 border-b border-pp-border">
          <div className="flex items-center gap-2 px-3 py-2 bg-pp-mint/30 rounded-xl">
            <Store className="h-4 w-4 text-pp-green shrink-0" />
            <span className="text-xs font-bold text-pp-green">Negocio Oficial</span>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto">
          {navItems.map((item) => (
            <NavLink
              key={item.to + item.label}
              to={item.to}
              end={item.to === "/business/dashboard"}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors",
                  isActive
                    ? "bg-pp-mint text-pp-green"
                    : "text-pp-muted hover:bg-pp-bg hover:text-pp-text"
                )
              }
            >
              <item.icon className="h-4 w-4 shrink-0" />
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="p-3 border-t border-pp-border space-y-2 shrink-0">
          <RoleSwitcher currentMode="business" />
          <Button
            variant="ghost"
            className="w-full justify-start gap-3 text-sm font-semibold text-pp-muted hover:text-rose-600 hover:bg-rose-50 rounded-xl"
            onClick={handleLogout}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            Cerrar sesión
          </Button>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-pp-border bg-white/90 backdrop-blur-md px-4 md:hidden" style={{ paddingTop: "env(safe-area-inset-top)" }}>
          <PawLogo size="sm" linkTo="/" className="text-pp-text" />
          <div className="flex items-center gap-2">
            <CurrencySelector />
            <UserAvatarDropdown mode="owner" />
          </div>
        </header>
        <main className="flex-1 min-w-0 pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="fixed bottom-0 left-0 right-0 z-50 flex h-auto items-center justify-around border-t border-pp-border bg-white px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:hidden">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === "/business/dashboard"}
            className={({ isActive }) =>
              cn(
                "flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-xl text-xs font-semibold transition-colors min-w-[44px] min-h-[44px]",
                isActive ? "text-pp-green" : "text-pp-muted hover:text-pp-green"
              )
            }
          >
            {({ isActive }) => (
              <>
                <div className={cn("p-1.5 rounded-lg transition-colors", isActive ? "bg-pp-mint" : "bg-transparent")}>
                  <item.icon className="h-4 w-4" />
                </div>
                <span className="truncate">{item.label}</span>
              </>
            )}
          </NavLink>
        ))}
        {/* Ítem 25 (23/11, PANTALLAS-3): "Salir" cerraba la sesión; ahora vuelve a la app. Cerrar sesión, desde Perfil */}
        <NavLink
          to="/perfil"
          aria-label="Volver a PawPal"
          className="flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-xl text-xs font-semibold text-pp-muted hover:text-pp-green transition-colors min-w-[44px] min-h-[44px]"
        >
          <div className="p-1.5 rounded-lg">
            <ArrowLeft className="h-4 w-4" />
          </div>
          <span>Volver</span>
        </NavLink>
      </nav>
    </div>
  );
}
