import { ReactNode } from "react";
import { useCurrentUser } from "@/hooks/use-current-user";
import { DashboardNav } from "@/components/owner/dashboard-nav";
import { SitterDashboardNav } from "@/components/sitter/dashboard-nav";

/**
 * Wraps the messages pages with the correct dashboard nav (tab bar),
 * so the bottom tab bar persists in mobile while viewing messages.
 */
export function MessagesWrapper({ children }: { children: ReactNode }) {
  const { activeMode } = useCurrentUser();
  const Nav = activeMode === "sitter" ? SitterDashboardNav : DashboardNav;

  return (
    // Alto fijo (23/11): con min-h la página crecía con la charla, la lista no scrolleaba sola y el cuadro para
    // escribir quedaba abajo de la barra de pestañas
    <div className="flex h-[100dvh] bg-pp-bg">
      <Nav />
      <div className="flex flex-1 flex-col min-w-0 min-h-0">
        {children}
      </div>
    </div>
  );
}
