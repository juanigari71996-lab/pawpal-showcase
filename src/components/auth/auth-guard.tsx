import { useCurrentUser } from "@/hooks/use-current-user";
import { Navigate, useLocation } from "react-router";
import { Loader2 } from "lucide-react";
import { useCargandoSesion } from "@/hooks/use-cargando-sesion";

interface AuthGuardProps {
  children: React.ReactNode;
  allowedRoles?: ("owner" | "sitter" | "admin")[];
}

export function AuthGuard({ children, allowedRoles }: AuthGuardProps) {
  const { user, isLoading, allRoles } = useCurrentUser();
  const location = useLocation();
  // Ítem 24 (23/11, #60 segunda parte): al volver de Mercado Pago o abrir un link con sesión, la primera respuesta
  // puede traer user en null antes de aplicar el login guardado. Se espera a la sesión antes de mandar a /login,
  // porque desde ahí se terminaba en Explorar sin la reserva.
  const cargando = useCargandoSesion(!!user, isLoading);

  if (cargando) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-pp-green" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles) {
    const hasRequiredRole = allowedRoles.some((r) => allRoles.includes(r));
    if (!hasRequiredRole) {
      if (allRoles.includes("owner")) return <Navigate to="/owner/dashboard" replace />;
      if (allRoles.includes("sitter")) return <Navigate to="/sitter/dashboard" replace />;
      if (allRoles.includes("admin")) return <Navigate to="/admin" replace />;
    }
  }

  return <>{children}</>;
}
