import { Link } from "react-router";
import { LifeBuoy, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { useCurrentUser } from "@/hooks/use-current-user";

/** Texto aprobado para la versión del 23/11 (WOOF-1). Sin garantía con plata: PawPal no maneja pagos. */
export const TEXTO_SI_ALGO_SALE_MAL =
  "Si algo sale mal, escribinos desde Ayuda: te respondemos en el día y te ayudamos a resolverlo con el cuidador.";

/** "Si algo sale mal": perfil del cuidador y confirmación de la reserva. */
export function SiAlgoSaleMal({ className }: { className?: string }) {
  const { isAuthenticated } = useCurrentUser();
  // Ayuda con el chat de soporte necesita cuenta; sin cuenta, la ayuda pública
  const ayuda = isAuthenticated ? "/owner/support" : "/help";
  return (
    <section
      className={cn("flex items-start gap-3 rounded-2xl border border-pp-border/60 bg-white p-4", className)}
      aria-label="Si algo sale mal"
      data-qa="si-algo-sale-mal"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-pp-mint">
        <LifeBuoy className="h-[18px] w-[18px] text-pp-green" aria-hidden="true" />
      </span>
      <div className="flex min-w-0 flex-col gap-1.5">
        <p className="text-sm leading-relaxed text-pp-text">{TEXTO_SI_ALGO_SALE_MAL}</p>
        <Link to={ayuda} className="inline-flex items-center gap-0.5 self-start text-sm font-bold text-pp-green underline-offset-4 hover:underline">
          Ir a Ayuda <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
