import { useEffect } from "react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { api } from "@convex/api";
import { guardarTraidoPor, leerTraidoPor, marcarTraidoPorMandado, traidoPorDeRuta, traidoPorYaMandado } from "@/lib/traido-por";

// Página con la que se abrió la web, leída al cargar el módulo (antes de que el router redirija), como OrigenLlegada.
// Solo cuenta si la web se ABRIÓ en el perfil público de un cuidador o de un negocio (el link que comparten); entrar
// a un perfil desde Explorar no cuenta. En la app de celular la primera página es "/", así que no anota nada.
const LLEGADA = typeof window === "undefined" ? null : window.location.pathname;

/**
 * Competencia "Premium gratis" (convex/competencia.ts): anota de qué perfil llegó esta persona y, cuando tiene sesión,
 * lo manda a su cuenta una sola vez. El servidor decide si cuenta (solo cuentas creadas después de la visita, nunca
 * uno mismo). Montado una vez, en la raíz de la app.
 */
export function TraidoPorEnCuenta() {
  const { isAuthenticated } = useConvexAuth();
  const user = useQuery(api.authFunctions.getCurrentUser, isAuthenticated ? {} : "skip");
  const guardar = useMutation(api.competencia.guardarTraidoPor);
  const userId = user?._id as string | undefined;
  const yaTiene = Boolean((user as any)?.traidoPor);

  useEffect(() => {
    if (!LLEGADA) return;
    const t = traidoPorDeRuta(LLEGADA);
    if (t) guardarTraidoPor(t);
  }, []);

  useEffect(() => {
    if (!userId) return;
    const t = leerTraidoPor();
    if (!t || traidoPorYaMandado(userId)) return;
    const visitaEn = Date.parse(t.at ?? "");
    if (yaTiene || !Number.isFinite(visitaEn)) {
      marcarTraidoPorMandado(userId);
      return;
    }
    guardar({ tipo: t.tipo, id: t.id, visitaEn })
      .then(() => marcarTraidoPorMandado(userId))
      .catch(() => {});
  }, [userId, yaTiene, guardar]);

  return null;
}
