/**
 * Insignias y barras de progreso (convex/insignias.ts, "OK insignias" de PM 16/11/2026).
 * Dorado #E8B931 solo como acento (insignias ganadas, porcentaje); los botones siguen en verde.
 */
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/api";
import { toast } from "sonner";
import { Check, ChevronRight, Lock, X } from "lucide-react";
import { cn } from "@/lib/utils";

const ORO = "#E8B931";
const ORO_SUAVE = "#FBF3D5";

type Modo = "cuidador" | "dueno";

// ── Sincronizar: guarda las nuevas y muestra el cartelito ───────────────
let ultimaSync = 0;

/** Llamarla en el panel, Explorar y Perfil. Corre como mucho una vez cada 2 minutos por sesión. */
export function useSincronizarInsignias(activo: boolean) {
  const sincronizar = useMutation(api.insignias.sincronizar);
  const navigate = useNavigate();
  useEffect(() => {
    if (!activo) return;
    const ahora = Date.now();
    if (ahora - ultimaSync < 2 * 60 * 1000) return;
    ultimaSync = ahora;
    sincronizar({})
      .then((r) => {
        const nuevas = r?.nuevas ?? [];
        if (nuevas.length === 0) return;
        const titulo =
          nuevas.length === 1 ? `Ganaste una insignia: ${nuevas[0].emoji} ${nuevas[0].nombre}` : `Ganaste ${nuevas.length} insignias`;
        toast.success(titulo, {
          description: nuevas.length > 1 ? nuevas.map((n) => `${n.emoji} ${n.nombre}`).join("  ") : undefined,
          action: { label: "Ver", onClick: () => navigate("/perfil#insignias") },
          duration: 6000,
        });
      })
      .catch(() => {
        /* no frena nada si falla */
      });
  }, [activo]);
}

// ── Barra de progreso ──────────────────────────────────────────────

const OCULTA_KEY = "pp_barra_dueno_oculta_hasta";

export function BarraProgreso({ modo, className }: { modo: Modo; className?: string }) {
  const datos = useQuery(api.insignias.mias, { modo });
  const [oculta, setOculta] = useState(() => {
    if (modo !== "dueno") return false;
    try {
      return Number(localStorage.getItem(OCULTA_KEY) ?? 0) > Date.now();
    } catch {
      return false;
    }
  });
  if (!datos || oculta) return null;
  const { pasos, hechos, total } = datos;
  if (hechos >= total) return null;

  const pct = Math.round((hechos / total) * 100);
  const siguiente = pasos.find((p) => !p.hecho)!;
  const ocultar = () => {
    try {
      localStorage.setItem(OCULTA_KEY, String(Date.now() + 7 * 24 * 60 * 60 * 1000));
    } catch {
      /* sin storage: se oculta solo por ahora */
    }
    setOculta(true);
  };

  return (
    <section
      aria-label={modo === "cuidador" ? "Progreso de tu perfil" : "Progreso para reservar"}
      className={cn("rounded-[20px] border border-pp-border bg-white p-4 sm:p-5", className)}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[15px] font-bold text-pp-text">
            {modo === "cuidador" ? (
              <>
                Tu perfil está al{" "}
                <span className="rounded-md px-1.5 py-0.5 text-[#04241C]" style={{ background: ORO }}>
                  {pct}%
                </span>
              </>
            ) : (
              <>
                Listo para reservar:{" "}
                <span className="rounded-md px-1.5 py-0.5 text-[#04241C]" style={{ background: ORO }}>
                  {hechos} de {total}
                </span>
              </>
            )}
          </p>
          <p className="mt-1 text-[13px] text-pp-muted">
            {modo === "cuidador"
              ? total - hechos === 1
                ? "Te falta un solo paso."
                : `Te faltan ${total - hechos} pasos. Los perfiles completos reciben más mensajes.`
              : total - hechos === 1
                ? "Te falta un solo paso."
                : "Unos pasos más y tu cuidador ya sabe a quién va a cuidar."}
          </p>
        </div>
        {modo === "dueno" && (
          <button
            type="button"
            onClick={ocultar}
            aria-label="Ocultar por una semana"
            className="-mr-2 -mt-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-pp-muted hover:bg-pp-bg"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Barra por pasos: se ve lo que ya hiciste */}
      <div className="mt-3 flex gap-1" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={hechos}>
        {pasos.map((p) => (
          <span key={p.id} className={cn("h-2 flex-1 rounded-full", p.hecho ? "bg-pp-green" : "bg-pp-border/70")} />
        ))}
      </div>

      {/* Lo hecho en una sola línea; abajo solo lo que falta, el próximo paso en negrita */}
      <p className="mt-3 flex items-start gap-2 text-[13px] text-pp-muted">
        <span className="mt-px flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-pp-green">
          <Check className="h-2.5 w-2.5 text-white" strokeWidth={3} />
        </span>
        <span>Ya hiciste: {pasos.filter((p) => p.hecho).map((p) => p.label.toLowerCase()).join(", ")}</span>
      </p>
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

// ── Chips públicos (perfil del cuidador, tarjeta de Explorar) ─────────────────

export function InsigniaChip({
  insignia,
  size = "md",
  className,
}: {
  insignia: { id: string; nombre: string; emoji: string; descripcion?: string };
  size?: "sm" | "md";
  className?: string;
}) {
  return (
    <span
      title={insignia.descripcion ? `${insignia.nombre}: ${insignia.descripcion}` : insignia.nombre}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full font-bold text-[#04241C] shadow-sm",
        size === "sm" ? "px-2.5 py-1 text-[12px]" : "px-3 py-1 text-[13px]",
        className
      )}
      style={{ background: ORO }}
    >
      <span aria-hidden="true">{insignia.emoji}</span> {insignia.nombre}
    </span>
  );
}

// ── Mis insignias (Perfil) ─────────────────────────────────────────────

export function MisInsignias({ modo }: { modo: Modo }) {
  const datos = useQuery(api.insignias.mias, { modo });
  const elegir = useMutation(api.insignias.elegir);
  const [guardando, setGuardando] = useState(false);

  // Llegar desde la campanita (/perfil#insignias) baja hasta acá
  useEffect(() => {
    if (datos && window.location.hash === "#insignias") {
      document.getElementById("insignias")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [!!datos]);

  if (!datos) return null;
  const ganadas = datos.insignias.filter((i) => i.ganada);
  const visibles = new Set(datos.elegidas ?? datos.visibles);

  const alternar = async (id: string) => {
    const actual = [...visibles].filter((x) => ganadas.some((g) => g.id === x));
    let nuevas: string[];
    if (actual.includes(id)) nuevas = actual.filter((x) => x !== id);
    else {
      if (actual.length >= 3) {
        toast.info("Podés mostrar hasta 3. Sacá una primero.");
        return;
      }
      nuevas = [...actual, id];
    }
    setGuardando(true);
    try {
      const r = await elegir({ ids: nuevas });
      if (r && !r.ok) toast.error(r.error ?? "No se pudo guardar");
    } catch {
      toast.error("No se pudo guardar. Probá de nuevo.");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <section id="insignias" className="scroll-mt-20 flex flex-col gap-3" aria-label="Mis insignias">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-xl font-medium text-pp-text">Mis insignias</h2>
        <span className="text-sm text-pp-muted">
          {ganadas.length} de {datos.insignias.length}
        </span>
      </div>
      <p className="-mt-1 text-sm text-pp-muted">
        {ganadas.length === 0
          ? "Completá tu perfil para ganar las primeras."
          : modo === "cuidador"
            ? "Tocá las que quieras mostrar en tu perfil público (hasta 3)."
            : "Tocá las que quieras mostrar a los cuidadores en el chat (hasta 3)."}
      </p>

      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {datos.insignias.map((i) => {
          const mostrada = i.ganada && visibles.has(i.id);
          if (!i.ganada) {
            return (
              <div key={i.id} className="flex flex-col items-center gap-1.5 rounded-2xl bg-pp-bg p-3 text-center">
                <span className="relative flex h-12 w-12 items-center justify-center rounded-full bg-white text-2xl grayscale opacity-50">
                  {i.emoji}
                  <Lock className="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full bg-white p-0.5 text-pp-muted" />
                </span>
                <span className="text-[12px] font-bold leading-tight text-pp-muted">{i.nombre}</span>
                <span className="text-[11px] leading-snug text-pp-muted">{i.como}</span>
                {i.progreso && (
                  <span className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-white">
                    <span
                      className="block h-full rounded-full bg-pp-green"
                      style={{ width: `${Math.round((i.progreso.actual / i.progreso.meta) * 100)}%` }}
                    />
                  </span>
                )}
              </div>
            );
          }
          // De arranque (perfil completo, primer servicio): son para vos, no se muestran en público (23/11, DUENO-18)
          const soloParaVos = !!(i as { soloParaVos?: boolean }).soloParaVos;
          return (
            <button
              key={i.id}
              type="button"
              disabled={guardando || soloParaVos}
              onClick={() => alternar(i.id)}
              aria-pressed={mostrada}
              className={cn(
                "relative flex flex-col items-center gap-1.5 rounded-2xl border-2 p-3 text-center transition-colors",
                mostrada ? "border-[#E8B931]" : "border-transparent"
              )}
              style={{ background: ORO_SUAVE }}
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-full text-2xl" style={{ background: ORO }}>
                {i.emoji}
              </span>
              <span className="text-[12px] font-bold leading-tight text-[#04241C]">{i.nombre}</span>
              <span className="text-[11px] leading-snug text-[#04241C]/70">{i.descripcion}</span>
              <span
                className={cn(
                  "mt-0.5 rounded-full px-2 py-0.5 text-[10px] font-bold",
                  mostrada ? "bg-[#04241C] text-white" : "bg-white text-pp-muted"
                )}
              >
                {soloParaVos ? "Solo para vos" : mostrada ? "Se muestra" : "Mostrar"}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
