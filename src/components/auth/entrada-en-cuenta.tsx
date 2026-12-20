import { useEffect, useRef } from "react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { api } from "@convex/api";

// Ítem 30 (23/11, #73, fila O): "Entraron en la semana" del mail semanal contaba users.lastLoginAt, que nadie escribía
// (siempre 0). Con la sesión abierta durante semanas, "entrar" es abrir la app con sesión: se avisa al abrir y al volver
// a primer plano. El servidor lo guarda como mucho una vez cada 6 horas (convex/actividad.ts); acá, como mucho una vez
// por hora por pestaña, para no llamar de más. Montado una vez, en la raíz de la app.
const CADA_MS = 60 * 60 * 1000;

export function EntradaEnCuenta() {
  const { isAuthenticated } = useConvexAuth();
  // La misma consulta que OrigenEnCuenta (Convex la comparte): se espera a que la cuenta exista (recién registrados)
  const user = useQuery(api.authFunctions.getCurrentUser, isAuthenticated ? {} : "skip");
  const userId = user?._id as string | undefined;
  const registrar = useMutation(api.actividad.registrarEntrada);
  const ultima = useRef(0);

  useEffect(() => {
    if (!userId) return;
    const avisar = () => {
      if (document.visibilityState === "hidden") return;
      const ahora = Date.now();
      if (ahora - ultima.current < CADA_MS) return;
      ultima.current = ahora;
      registrar({})
        .then((hayCuenta) => {
          if (!hayCuenta) ultima.current = 0; // recién registrado: la cuenta todavía no estaba, se reintenta
        })
        .catch(() => {
          ultima.current = 0;
        });
    };
    avisar();
    document.addEventListener("visibilitychange", avisar);
    return () => document.removeEventListener("visibilitychange", avisar);
  }, [userId, registrar]);

  return null;
}
