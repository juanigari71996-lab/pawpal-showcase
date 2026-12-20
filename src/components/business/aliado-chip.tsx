// Insignia "Aliado PawPal" para los negocios aliados (PM 18/11). Dorado de marca: es una etiqueta, no un botón.
import { useQuery } from "convex/react";
import { api } from "@convex/api";
import { Handshake } from "lucide-react";
import { cn } from "@/lib/utils";

/** Ids de los negocios aliados (una sola lectura chica: los aliados son ~25). */
export function useNegociosAliados(): Set<string> {
  const ids = useQuery(api.tienda.negociosAliados, {});
  return new Set((ids ?? []).map(String));
}

export function AliadoChip({ className, chico }: { className?: string; chico?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full bg-[#E8B931] font-bold text-pp-text shadow-sm",
        chico ? "px-2 py-0.5 text-[10px]" : "px-3 py-1 text-[11px]",
        className
      )}
      data-testid="aliado-chip"
      title="Negocio aliado de PawPal"
    >
      <Handshake className={chico ? "h-3 w-3" : "h-3.5 w-3.5"} />
      Aliado PawPal
    </span>
  );
}
