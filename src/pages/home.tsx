import { Navigate } from "react-router";
import EntradaPage, { ENTRY_CHOICE_KEY } from "@/pages/entrada";
import { useCurrentUser } from "@/hooks/use-current-user";
import { isNative } from "@/lib/capacitor";

function rememberedSearchChoice() {
  try {
    return localStorage.getItem(ENTRY_CHOICE_KEY) === "buscar";
  } catch {
    return false;
  }
}

export function HomePage() {
  const { user, isLoading, activeMode } = useCurrentUser();
  if (!isLoading && user) {
    if (activeMode === "sitter") return <Navigate to="/sitter/dashboard" replace />;
    if (activeMode === "owner") return <Navigate to="/explorar" replace />;
    // Admin/business users see the entry screen at "/" — /admin is only accessible manually
  }
  // In the app, once someone picked "Buscar servicios" we skip the entry screen next time
  if (isNative && rememberedSearchChoice()) return <Navigate to="/explorar" replace />;
  return <EntradaPage />;
}
