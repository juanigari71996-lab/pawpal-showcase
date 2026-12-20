import { Link } from "react-router";
import { Camera, Check, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { pasosNegocio, type NegocioParaProgreso } from "@/lib/progreso-negocio";

const ORO = "#E8B931";

/**
 * Business panel (PM 18/11): how complete the business looks in Explorar. Same look as the sitter bar
 * (components/shared/insignias.tsx). Without photos it leads with a "Subir fotos" button, since Explorar puts the
 * businesses with photos first. Hidden once everything is done.
 */
export function ProgresoNegocio({ business, className }: { business: NegocioParaProgreso; className?: string }) {
  const pasos = pasosNegocio(business);
  const hechos = pasos.filter((p) => p.hecho).length;
  const total = pasos.length;
  if (hechos >= total) return null;
  const pct = Math.round((hechos / total) * 100);
  const sinFotos = (business.galleryUrls?.length ?? 0) === 0;
  const siguiente = pasos.find((p) => !p.hecho)!;
  const hechosTexto = pasos.filter((p) => p.hecho).map((p) => p.label.toLowerCase());

  return (
    <section
      aria-label="Progreso de tu negocio"
      data-testid="progreso-negocio"
      className={cn("rounded-[20px] border border-pp-border bg-white p-4 sm:p-5", className)}
    >
      <p className="text-[15px] font-bold text-pp-text">
        Tu negocio está al{" "}
        <span className="rounded-md px-1.5 py-0.5 text-[#04241C]" style={{ background: ORO }}>
          {pct}%
        </span>
      </p>
      <p className="mt-1 text-[13px] text-pp-muted">
        {sinFotos
          ? "Tu negocio sale en Explorar junto a los cuidadores, y los que tienen fotos van primero. Sin fotos casi nadie entra."
          : total - hechos === 1
            ? "Te falta un solo paso."
            : `Te faltan ${total - hechos} pasos. Los negocios completos reciben más consultas.`}
      </p>

      {sinFotos && (
        <Link
          to="/business/profile#fotos"
          data-testid="subir-fotos-negocio"
          className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-full bg-pp-green px-5 text-sm font-bold text-white hover:bg-pp-greenHover"
        >
          <Camera className="h-4 w-4" />
          Subir fotos
        </Link>
      )}

      <div className="mt-3 flex gap-1" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={hechos}>
        {pasos.map((p) => (
          <span key={p.id} className={cn("h-2 flex-1 rounded-full", p.hecho ? "bg-pp-green" : "bg-pp-border/70")} />
        ))}
      </div>

      {hechosTexto.length > 0 && (
        <p className="mt-3 flex items-start gap-2 text-[13px] text-pp-muted">
          <span className="mt-px flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-pp-green">
            <Check className="h-2.5 w-2.5 text-white" strokeWidth={3} />
          </span>
          <span>Ya hiciste: {hechosTexto.join(", ")}</span>
        </p>
      )}
      <ul className="mt-1 flex flex-col">
        {pasos
          .filter((p) => !p.hecho)
          .map((p) => (
            <li key={p.id}>
              <Link
                to={p.link}
                className={cn("flex min-h-11 items-center gap-2.5 text-sm text-pp-text", p.id === siguiente.id && "font-bold")}
              >
                <span className="h-5 w-5 shrink-0 rounded-full border-2 border-pp-border" />
                <span className="flex-1">{p.label}</span>
                <ChevronRight className="h-4 w-4 shrink-0 text-pp-muted" />
              </Link>
            </li>
          ))}
      </ul>
    </section>
  );
}
