import { useEffect } from "react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { api } from "@convex/api";
import { leerOrigen, marcarOrigenMandado, origenYaMandado } from "@/lib/origen";

// Si esta persona llegó por una campaña (pawpal_origen, lo guardan /bienvenido y OrigenLlegada) y tiene sesión, manda ese
// origen a su cuenta una sola vez. El servidor decide si cuenta: solo si la cuenta se creó después de la
// visita (convex/origen.ts). Sirve para todas las formas de registrarse (mail, Google, reserva).
// Montado una vez, en la raíz de la app.
export function OrigenEnCuenta() {
  const { isAuthenticated } = useConvexAuth();
  const user = useQuery(api.authFunctions.getCurrentUser, isAuthenticated ? {} : "skip");
  const guardar = useMutation(api.origen.guardarEnCuenta);
  const userId = user?._id as string | undefined;
  const yaTiene = Boolean((user as any)?.origen);

  useEffect(() => {
    if (!userId) return;
    const origen = leerOrigen();
    if (!origen || origenYaMandado(userId)) return;
    const visitaEn = Date.parse(origen.at ?? "");
    if (yaTiene || !Number.isFinite(visitaEn)) {
      marcarOrigenMandado(userId);
      return;
    }
    guardar({
      source: origen.source,
      medium: origen.medium,
      campaign: origen.campaign,
      landing: origen.landing,
      visitaEn,
    })
      .then(() => marcarOrigenMandado(userId))
      .catch(() => {});
  }, [userId, yaTiene, guardar]);

  return null;
}
