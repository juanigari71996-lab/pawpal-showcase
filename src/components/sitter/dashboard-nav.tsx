import { NavLink, useNavigate } from "react-router";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  Calendar,
  DollarSign,
  Clock,
  Briefcase,
  LogOut,
  MessageCircle,
  Trophy,
} from "lucide-react";
import { PawLogo } from "@/components/shared/paw-logo";
import { useAuthActions } from "@convex-dev/auth/react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useCurrentUser } from "@/hooks/use-current-user";
import { ProfileTabAvatar } from "@/components/shared/profile-tab-avatar";
import { useQuery } from "convex/react";
import { api } from "@convex/api";

import { RoleSwitcher } from "@/components/shared/role-switcher";
import { concursoEnLaBarra } from "@/lib/concurso-pestana";

// Mobile tab bar: exactly these four plus Perfil. Calendario and Ganancias live in Perfil on mobile.
const tabItems = [
  { icon: LayoutDashboard, label: "Inicio", to: "/sitter/dashboard" },
  { icon: Clock, label: "Reservas", to: "/sitter/bookings" },
  { icon: MessageCircle, label: "Mensajes", to: "/messages" },
  { icon: Briefcase, label: "Servicios", to: "/sitter/services" },
];

const sidebarItems = [
  { icon: LayoutDashboard, label: "Inicio", to: "/sitter/dashboard" },
  { icon: Clock, label: "Reservas", to: "/sitter/bookings" },
  { icon: Calendar, label: "Calendario", to: "/sitter/availability" },
  { icon: MessageCircle, label: "Mensajes", to: "/messages" },
  { icon: Briefcase, label: "Servicios", to: "/sitter/services" },
  { icon: DollarSign, label: "Ganancias", to: "/sitter/earnings" },
];

// La mascota del verano (21/12 al 3/2): los cuidadores también votan, así que la pestaña está en las dos barras
const concursoItem = { icon: Trophy, label: "Concurso", to: "/concurso" };

// Ítem 14 (CUIDADOR-16): solicitudes que esperan respuesta en "Reservas" y charlas sin leer en "Mensajes"
function Contador({ n, etiqueta, className }: { n: number; etiqueta: string; className?: string }) {
  if (!n) return null;
  return (
    <span
      className={cn("flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white", className)}
      aria-label={`${n} ${etiqueta}`}
    >
      {n > 9 ? "9+" : n}
    </span>
  );
}

function useContadores() {
  const pendientes = useQuery(api.panelCuidador.solicitudesPendientes) ?? 0;
  const sinLeer = useQuery(api.panelCuidador.charlasSinLeer) ?? 0;
  return (to: string) =>
    to === "/sitter/bookings"
      ? { n: pendientes, etiqueta: pendientes === 1 ? "solicitud nueva" : "solicitudes nuevas" }
      : to === "/messages"
        ? { n: sinLeer, etiqueta: sinLeer === 1 ? "charla sin leer" : "charlas sin leer" }
        : null;
}

const tabClass = (isActive: boolean) =>
  cn(
    "flex flex-1 flex-col items-center justify-center gap-1 py-1 text-[11px] font-medium transition-colors min-w-0",
    isActive ? "text-pp-green" : "text-pp-muted hover:text-pp-text"
  );

const sidebarClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
    isActive
      ? "bg-amber-50 text-amber-700"
      : "text-pp-muted hover:bg-pp-bg hover:text-pp-text"
  );

export function SitterDashboardNav() {
  const { signOut } = useAuthActions();
  const navigate = useNavigate();
  const { user } = useCurrentUser();
  const contador = useContadores();
  const concurso = concursoEnLaBarra() ? [concursoItem] : [];
  const mobileItems = [...tabItems, ...concurso];
  const sidebarLinks = [...sidebarItems, ...concurso];

  const handleLogout = async () => {
    await signOut();
    navigate("/");
    toast.success("Sesión cerrada");
  };

  return (
    <>
      {/* Mobile Bottom Nav */}
      <nav className="fixed bottom-0 left-0 right-0 z-50 flex items-stretch border-t border-pp-border bg-white px-1 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:hidden">
        {mobileItems.map((item) => (
          <NavLink key={item.to} to={item.to} className={({ isActive }) => tabClass(isActive)}>
            {({ isActive }) => {
              const c = contador(item.to);
              return (
                <>
                  <span className="relative">
                    <item.icon className="h-6 w-6" strokeWidth={isActive ? 2 : 1.75} />
                    {c && <Contador {...c} className="absolute -right-2.5 -top-1.5" />}
                  </span>
                  <span className="truncate">{item.label}</span>
                </>
              );
            }}
          </NavLink>
        ))}
        <NavLink to="/perfil" className={({ isActive }) => tabClass(isActive)}>
          {({ isActive }) => (
            <>
              <ProfileTabAvatar user={user} active={isActive} />
              <span className="truncate">Perfil</span>
            </>
          )}
        </NavLink>
      </nav>

      {/* Desktop Sidebar */}
      <aside className="hidden w-60 flex-col border-r border-pp-border bg-white md:flex shrink-0 sticky top-0 h-screen">
        {/* Logo */}
        <div className="flex h-16 items-center border-b border-pp-border px-5 shrink-0">
          <PawLogo size="sm" linkTo="/" className="text-pp-text" />
        </div>

        {/* Nav items */}
        <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto">
          {sidebarLinks.map((item) => (
            <NavLink key={item.to} to={item.to} className={sidebarClass}>
              <item.icon className="h-4 w-4 shrink-0" />
              {item.label}
              {(() => {
                const c = contador(item.to);
                return c ? <Contador {...c} className="ml-auto" /> : null;
              })()}
            </NavLink>
          ))}
          <NavLink to="/perfil" className={sidebarClass}>
            <ProfileTabAvatar user={user} active={false} />
            Perfil
          </NavLink>
        </nav>

        {/* User + footer */}
        <div className="p-3 border-t border-pp-border space-y-2 shrink-0">
          <RoleSwitcher currentMode="sitter" />
          <Button
            variant="ghost"
            className="w-full justify-start gap-3 text-sm font-medium text-pp-muted hover:text-rose-600 hover:bg-rose-50 rounded-xl"
            onClick={handleLogout}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            Cerrar sesión
          </Button>
        </div>
      </aside>
    </>
  );
}
