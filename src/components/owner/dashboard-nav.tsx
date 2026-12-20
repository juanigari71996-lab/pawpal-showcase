import { NavLink, useNavigate } from "react-router";
import { PawPrint, Calendar, LogOut, Search, HelpCircle, MessageCircle, LogIn, ShoppingBag, Trophy } from "lucide-react";
import { PawLogo } from "@/components/shared/paw-logo";
import { cn } from "@/lib/utils";
import { useAuthActions } from "@convex-dev/auth/react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useCurrentUser } from "@/hooks/use-current-user";
import { useCargandoSesion } from "@/hooks/use-cargando-sesion";
import { ProfileTabAvatar } from "@/components/shared/profile-tab-avatar";
import { useQuery } from "convex/react";
import { api } from "@convex/api";

import { RoleSwitcher } from "@/components/shared/role-switcher";
import { concursoEnLaBarra } from "@/lib/concurso-pestana";

// Mobile tab bar: these four plus Perfil, in this order (plus Concurso while "La mascota del verano" runs)
const tabItems = [
  { icon: Search, label: "Explorar", to: "/explorar" },
  { icon: Calendar, label: "Reservas", to: "/owner/bookings" },
  { icon: MessageCircle, label: "Mensajes", to: "/messages" },
  { icon: PawPrint, label: "Mascotas", to: "/owner/pets" },
];

// Tiendas (PM 18/11: "¿dónde están las tiendas?"): en la barra de la compu. En el celular, la sección de Explorar.
const tiendasItem = { icon: ShoppingBag, label: "Tiendas", to: "/tiendas" };

// La mascota del verano (21/12 al 3/2): pestaña propia para ver las mascotas y votar, con o sin cuenta (votar pide cuenta)
const concursoItem = { icon: Trophy, label: "Concurso", to: "/concurso" };

const desktopExtraItems = [
  tiendasItem,
  { icon: HelpCircle, label: "Ayuda", to: "/owner/support" },
];

/** Número de mensajes sin leer, o un punto si hay algo para mirar en Reservas (23/11, ítem 3, DUENO-3) */
function Marca({ n, punto, desktop }: { n?: number; punto?: boolean; desktop?: boolean }) {
  if (n && n > 0) {
    return (
      <span
        className={cn(
          "flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-none text-white",
          desktop ? "ml-auto" : "absolute -right-2 -top-1.5 ring-2 ring-white"
        )}
        data-qa="marca-mensajes"
      >
        {n > 9 ? "9+" : n}
      </span>
    );
  }
  if (punto) {
    return (
      <span
        className={cn("h-2.5 w-2.5 rounded-full bg-rose-500", desktop ? "ml-auto" : "absolute -right-0.5 -top-0.5 ring-2 ring-white")}
        data-qa="marca-reservas"
      />
    );
  }
  return null;
}

const tabClass = (isActive: boolean) =>
  cn(
    "flex flex-1 flex-col items-center justify-center gap-1 py-1 text-[11px] font-medium transition-colors min-w-0",
    isActive ? "text-pp-green" : "text-pp-muted hover:text-pp-text"
  );

export function DashboardNav() {
  const { signOut } = useAuthActions();
  const navigate = useNavigate();
  // #60: mientras carga el usuario, `user` es null. Antes eso mostraba "Ingresar" a quien ya tenía sesión (con
  // conexión lenta, unos segundos). Ahora, mientras carga, un lugar neutro; "Ingresar" solo si de verdad no hay sesión.
  const { user, isLoading } = useCurrentUser();
  // y también mientras se aplica el login guardado (#60, segunda parte)
  const cargando = useCargandoSesion(!!user, isLoading);

  const handleLogout = async () => {
    await signOut();
    navigate("/");
    toast.success("Sesión cerrada");
  };

  const concurso = concursoEnLaBarra() ? [concursoItem] : [];
  const mobileItems = user ? [...tabItems, ...concurso] : [tabItems[0], ...concurso];
  const sidebarItems = user ? [...tabItems, ...concurso, ...desktopExtraItems] : [tabItems[0], ...concurso, tiendasItem];
  const avisos = useQuery(api.dueno.avisos, user ? {} : "skip");
  const marca = (to: string, desktop?: boolean) =>
    to === "/messages" ? <Marca n={avisos?.mensajes} desktop={desktop} />
    : to === "/owner/bookings" ? <Marca punto={avisos?.reservas} desktop={desktop} />
    : null;
  const sinLeer = (to: string) =>
    to === "/messages" && avisos?.mensajes ? `, ${avisos.mensajes} sin leer`
    : to === "/owner/bookings" && avisos?.reservas ? ", hay novedades" : "";

  return (
    <>
      {/* Mobile Bottom Nav */}
      <nav className="fixed bottom-0 left-0 right-0 z-50 flex items-stretch border-t border-pp-border bg-white px-1 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:hidden">
        {mobileItems.map((item) => (
          <NavLink key={item.to} to={item.to} className={({ isActive }) => tabClass(isActive)} aria-label={`${item.label}${sinLeer(item.to)}`}>
            {({ isActive }) => (
              <>
                <span className="relative">
                  <item.icon className="h-6 w-6" strokeWidth={isActive ? 2 : 1.75} />
                  {marca(item.to)}
                </span>
                <span className="truncate">{item.label}</span>
              </>
            )}
          </NavLink>
        ))}
        {user ? (
          <NavLink to="/perfil" className={({ isActive }) => tabClass(isActive)}>
            {({ isActive }) => (
              <>
                <ProfileTabAvatar user={user} active={isActive} />
                <span className="truncate">Perfil</span>
              </>
            )}
          </NavLink>
        ) : cargando ? (
          <div className={tabClass(false)} aria-hidden="true" data-cargando-sesion>
            <span className="h-6 w-6 rounded-full bg-pp-bg" />
            <span className="h-2.5 w-10 rounded-full bg-pp-bg" />
          </div>
        ) : (
          <NavLink to="/login" className={({ isActive }) => tabClass(isActive)}>
            <LogIn className="h-6 w-6" strokeWidth={1.75} />
            <span className="truncate">Ingresar</span>
          </NavLink>
        )}
      </nav>

      {/* Desktop Sidebar */}
      <aside className="hidden w-60 flex-col border-r border-pp-border bg-white md:flex shrink-0 sticky top-0 h-screen">
        {/* Logo */}
        <div className="flex h-16 items-center border-b border-pp-border px-5 shrink-0">
          <PawLogo size="sm" linkTo="/" className="text-pp-text" />
        </div>

        {/* Nav items */}
        <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto">
          {sidebarItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-pp-mint text-pp-green"
                    : "text-pp-muted hover:bg-pp-bg hover:text-pp-text"
                )
              }
            >
              <item.icon className="h-4 w-4 shrink-0" />
              {item.label}
              {marca(item.to, true)}
            </NavLink>
          ))}
          {user && (
            <NavLink
              to="/perfil"
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-pp-mint text-pp-green"
                    : "text-pp-muted hover:bg-pp-bg hover:text-pp-text"
                )
              }
            >
              <ProfileTabAvatar user={user} active={false} />
              Perfil
            </NavLink>
          )}
        </nav>

        {/* Footer */}
        <div className="p-3 border-t border-pp-border space-y-2 shrink-0">
          {user ? (
            <>
              <RoleSwitcher currentMode="owner" />
              <Button
                variant="ghost"
                className="w-full justify-start gap-3 text-sm font-medium text-pp-muted hover:text-rose-600 hover:bg-rose-50 rounded-xl"
                onClick={handleLogout}
              >
                <LogOut className="h-4 w-4 shrink-0" />
                Cerrar sesión
              </Button>
            </>
          ) : cargando ? (
            <div className="h-10 w-full rounded-full bg-pp-bg" aria-hidden="true" data-cargando-sesion />
          ) : (
            <Button
              className="w-full rounded-full bg-pp-green hover:bg-pp-dark font-medium"
              onClick={() => navigate("/login")}
            >
              Ingresar
            </Button>
          )}
        </div>
      </aside>
    </>
  );
}
