// Pantallas públicas que también son pestaña de la app (La mascota del verano, 19/12): la barra de abajo en el celu y
// el menú de la izquierda en la compu, igual que Tiendas. Sigue el modo en que está la persona, no lo cambia.
import type { ReactNode } from "react";
import { useCurrentUser } from "@/hooks/use-current-user";
import { DashboardNav } from "@/components/owner/dashboard-nav";
import { SitterDashboardNav } from "@/components/sitter/dashboard-nav";

export function ConBarraApp({ children }: { children: ReactNode }) {
  const { activeMode } = useCurrentUser();
  const Nav = activeMode === "sitter" ? SitterDashboardNav : DashboardNav;
  return (
    <div className="flex min-h-screen bg-pp-bg overflow-x-clip">
      <Nav />
      <div className="flex min-w-0 flex-1 flex-col pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-0">{children}</div>
    </div>
  );
}
