import { ReactNode } from "react";
import { DashboardLayout } from "@/components/owner/dashboard-layout";
import { SitterDashboardLayout } from "@/components/sitter/dashboard-layout";
import { useCurrentUser } from "@/hooks/use-current-user";

/**
 * Marco para las pantallas que usan los dos modos (Ayuda, Mi Perfil): muestra las pestañas del modo en que está
 * la persona y no lo cambia. Antes usaban siempre el marco de cliente, y un cuidador que tocaba "Ayuda" quedaba
 * con las pestañas de cliente (#56).
 */
export function ModeLayout({ children }: { children: ReactNode }) {
  const { activeMode } = useCurrentUser();
  if (activeMode === "sitter") return <SitterDashboardLayout followMode>{children}</SitterDashboardLayout>;
  return <DashboardLayout followMode>{children}</DashboardLayout>;
}
