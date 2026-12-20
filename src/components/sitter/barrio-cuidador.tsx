// Barrio del cuidador (versión 23/11, ítem 19 · CUIDADOR-5). Sin coordenadas, Explorar lo deja último para el dueño
// que compartió su ubicación. Se elige de la misma lista que usan los dueños (src/lib/barrios.ts) y en la cuenta se
// guarda el centro del barrio (users.updateUserLocation), nunca la dirección. En el perfil público sale redondeado.
import { useEffect } from "react";
import { SelectorBarrio } from "@/components/shared/pedir-ubicacion";
import { barrioCercano, type Barrio } from "@/lib/barrios";

/** Las ciudades que tienen lista de barrios. */
export const CIUDADES_CON_BARRIOS: ReadonlyArray<Barrio["city"]> = ["Buenos Aires", "Montevideo"];

export function tieneBarrios(ciudad: string | null | undefined): ciudad is Barrio["city"] {
  return !!ciudad && (CIUDADES_CON_BARRIOS as readonly string[]).includes(ciudad);
}

/** El barrio que corresponde a un punto guardado (el centro que se eligió, o el más cercano a menos de 4 km). */
export function barrioDe(lat: unknown, lng: unknown): string | null {
  if (typeof lat !== "number" || typeof lng !== "number") return null;
  return barrioCercano(lat, lng)?.name ?? null;
}

export function HojaBarrioCuidador({
  abierta,
  ciudad,
  onElegir,
  onCerrar,
}: {
  abierta: boolean;
  ciudad?: string | null;
  onElegir: (b: Barrio) => void;
  onCerrar: () => void;
}) {
  // Escape cierra, como cualquier hoja
  useEffect(() => {
    if (!abierta) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onCerrar();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [abierta, onCerrar]);

  if (!abierta) return null;
  return (
    <div
      className="fixed inset-0 z-[2000] flex items-end justify-center bg-black/40 md:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pedir-ubicacion-titulo"
      onClick={(e) => e.target === e.currentTarget && onCerrar()}
    >
      <div
        className="flex max-h-[92dvh] w-full flex-col rounded-t-[28px] bg-white text-pp-text shadow-2xl md:max-w-md md:rounded-[28px]"
        style={{ paddingBottom: "max(env(safe-area-inset-bottom), 16px)" }}
      >
        <SelectorBarrio
          aviso={null}
          cargando={false}
          titulo="¿En qué barrio estás?"
          texto="Así te encuentran los dueños de tu zona. En tu cuenta guardamos el centro del barrio, nunca tu dirección."
          ciudad={tieneBarrios(ciudad) ? ciudad : undefined}
          onElegir={onElegir}
          onCerrar={onCerrar}
        />
      </div>
    </div>
  );
}
