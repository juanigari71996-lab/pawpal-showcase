import { useEffect, useState } from "react";
import { useConvexAuth } from "convex/react";

// #60, segunda parte (08/11/2026). Al abrir o recargar la app, la primera respuesta de getCurrentUser puede llegar
// antes de que el cliente aplique el login guardado: `user` queda en null con `isLoading` en false, y la barra y el
// encabezado le mostraban "Ingresar" a alguien con sesión (~0,1 s en la compu, más con el celular y una red lenta).
// Mientras el login se está aplicando, o hay login y el usuario todavía no llegó, la barra muestra el lugar neutro.
// Tope de 6 s: si sigue igual, de verdad no hay usuario (cuenta borrada: StaleLoginCleaner cierra la sesión a los 4 s).
// Solo para la barra y el encabezado: las pantallas de login y alta siguen usando `isLoading` de useCurrentUser.
export function useCargandoSesion(hayUsuario: boolean, isLoading: boolean): boolean {
  const { isLoading: authCargando, isAuthenticated: hayLogin } = useConvexAuth();
  const esperando = !hayUsuario && (authCargando || hayLogin);
  const [vencido, setVencido] = useState(false);
  useEffect(() => {
    if (!esperando) {
      setVencido(false);
      return;
    }
    const t = setTimeout(() => setVencido(true), 6000);
    return () => clearTimeout(t);
  }, [esperando]);
  return isLoading || (esperando && !vencido);
}
