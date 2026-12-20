import { useEffect } from "react";
import { useMutation } from "convex/react";
import { api } from "@convex/api";
import { guardarOrigen, origenDeLlegada, primeraVezHoy } from "@/lib/origen";

// Página y query con las que se abrió la web. Se leen al cargar el módulo, antes de que el router redirija:
// "/" manda a quien tiene sesión a su panel y la query se pierde.
const LLEGADA = typeof window === "undefined" ? null : { ruta: window.location.pathname, query: window.location.search };

// Visitas por campaña a cualquier página (pedido del PM, 08/11/2026). Los anuncios de Meta apuntan a "/" sin utm, y antes
// solo contaba /bienvenido. Si la llegada trae utm_* o fbclid, suma la visita del día (convex/origen.ts, una vez por día
// por navegador) y guarda el origen para atribuir el alta (OrigenEnCuenta). /bienvenido lo cuenta su propia página.
// Montado una vez, en la raíz de la app, antes de OrigenEnCuenta.
export function OrigenLlegada() {
  const sumar = useMutation(api.origen.contar);

  useEffect(() => {
    if (!LLEGADA || LLEGADA.ruta.replace(/\/+$/, "").toLowerCase() === "/bienvenido") return;
    const origen = origenDeLlegada(LLEGADA.ruta, new URLSearchParams(LLEGADA.query));
    if (!origen) return;
    guardarOrigen(origen, LLEGADA.ruta);
    if (!primeraVezHoy(origen, "visita")) return;
    void sumar({ source: origen.source, medium: origen.medium, campaign: origen.campaign, evento: "visita" }).catch(() => {});
  }, [sumar]);

  return null;
}
