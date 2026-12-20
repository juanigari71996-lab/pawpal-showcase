// Modo vacaciones con fechas (versión 23/11, ítem 15 · CUIDADOR-17 y PANTALLAS-13).
// Antes era un interruptor de 32×18 px que, de un toque y sin preguntar, cancelaba todas las reservas (también las
// pagadas) y lo ocultaba de Explorar sin apagarse nunca. Ahora: un botón de 44 px abre la elección de fechas, se ve qué
// pasa con las reservas de esos días (convex/vacaciones.ts, previa) y recién ahí se confirma. Las reservas confirmadas
// no se cancelan nunca desde acá; las vacaciones se prenden y se apagan solas en esas fechas (cron diario).
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { api } from "@convex/api";
import { Palmtree, Loader2, CalendarDays, AlertTriangle, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type Perfil = { isOnVacation?: boolean; vacationStart?: string; vacationEnd?: string };
type Resumen = { _id: string; dueno: string; servicio: string; desde: string; hasta: string; pagada: boolean };

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
/** "2026-12-20" → "20/12" */
const ddmm = (f?: string | null) => (f && FECHA.test(f) ? `${f.slice(8, 10)}/${f.slice(5, 7)}` : "");
/** Hoy en Buenos Aires, como lo cuenta el servidor (todayLocal). */
function hoyLocal() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());
}
function sumarDias(f: string, n: number) {
  const d = new Date(f + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
const errorDe = (e: unknown, def: string) =>
  e instanceof ConvexError && typeof e.data === "string" ? e.data : e instanceof Error && e.message && !e.message.includes("Server Error") ? e.message : def;

const boton =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition-colors disabled:opacity-60";

export function VacacionesControl({ perfil, className }: { perfil: Perfil; className?: string }) {
  const [elegir, setElegir] = useState(false);
  const [confirmarVuelta, setConfirmarVuelta] = useState(false);
  const [terminando, setTerminando] = useState(false);
  const terminar = useMutation(api.vacaciones.terminar);

  const hoy = hoyLocal();
  const desde = perfil.vacationStart && FECHA.test(perfil.vacationStart) ? perfil.vacationStart : null;
  const hasta = perfil.vacationEnd && FECHA.test(perfil.vacationEnd) ? perfil.vacationEnd : null;
  const prendidas = !!perfil.isOnVacation;
  const programadas = !prendidas && !!desde && !!hasta && hasta >= hoy;

  const onTerminar = async () => {
    setTerminando(true);
    try {
      await terminar({});
      toast.success(prendidas ? "Listo: ya aparecés de nuevo en Explorar" : "Cancelaste tus vacaciones");
      setConfirmarVuelta(false);
    } catch (e) {
      toast.error(errorDe(e, "No pudimos guardar el cambio. Probá de nuevo."));
    } finally {
      setTerminando(false);
    }
  };

  let titulo: string | null = null;
  let detalle: string | null = null;
  if (prendidas && hasta) {
    titulo = `De vacaciones hasta el ${ddmm(hasta)}`;
    detalle = `No aparecés en Explorar. El ${ddmm(sumarDias(hasta, 1))} volvés a aparecer sin hacer nada.`;
  } else if (prendidas) {
    titulo = "Estás de vacaciones, sin fecha de vuelta";
    detalle = "No aparecés en Explorar ni te pueden reservar. Poné la fecha de vuelta y se apagan solas ese día.";
  } else if (programadas) {
    titulo = `Vacaciones del ${ddmm(desde)} al ${ddmm(hasta)}`;
    detalle = "Hasta que empiecen seguís apareciendo en Explorar; para esos días nadie te puede pedir una reserva.";
  }

  return (
    <div className={cn("rounded-xl", className)} data-vacaciones={prendidas ? "prendidas" : programadas ? "programadas" : "no"}>
      {titulo ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
          <div className="flex items-start gap-2">
            <Palmtree className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden />
            <div className="min-w-0">
              <p className="text-sm font-bold text-amber-900">{titulo}</p>
              <p className="mt-0.5 text-xs leading-snug text-amber-800">{detalle}</p>
            </div>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setElegir(true)} className={cn(boton, "border border-amber-300 bg-white px-2 text-[13px] text-amber-900 hover:bg-amber-100")}>
              {prendidas && !hasta ? "Poner fecha de vuelta" : "Cambiar fechas"}
            </button>
            <button type="button" onClick={() => setConfirmarVuelta(true)} className={cn(boton, "border border-amber-300 bg-white px-2 text-[13px] text-amber-900 hover:bg-amber-100")}>
              {prendidas ? "Volver antes" : "Cancelarlas"}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setElegir(true)}
          className={cn(boton, "w-full justify-between border border-pp-border/60 bg-white px-3 text-pp-text hover:bg-amber-50")}
        >
          <span className="flex items-center gap-2">
            <Palmtree className="h-4 w-4 text-amber-500" aria-hidden />
            Vacaciones
          </span>
          <span className="text-xs font-semibold text-pp-muted">Elegir fechas</span>
        </button>
      )}

      <ElegirFechas
        abierto={elegir}
        onCerrar={() => setElegir(false)}
        inicial={{ desde: desde && desde > hoy ? desde : prendidas ? hoy : "", hasta: hasta ?? "" }}
        hoy={hoy}
      />

      <Dialog open={confirmarVuelta} onOpenChange={setConfirmarVuelta}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>{prendidas ? "¿Volvés antes?" : `¿Cancelás tus vacaciones del ${ddmm(desde)} al ${ddmm(hasta)}?`}</DialogTitle>
            <DialogDescription>
              {prendidas
                ? "Desde ahora aparecés de nuevo en Explorar y te pueden reservar."
                : "Seguís apareciendo en Explorar y te pueden pedir reservas para esos días."}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <button type="button" onClick={onTerminar} disabled={terminando} className={cn(boton, "h-12 bg-pp-green text-white hover:bg-pp-dark")}>
              {terminando && <Loader2 className="h-4 w-4 animate-spin" />}
              {prendidas ? "Sí, volver ahora" : "Sí, cancelarlas"}
            </button>
            <button type="button" onClick={() => setConfirmarVuelta(false)} className={cn(boton, "h-12 text-pp-text hover:bg-pp-bg")}>
              No
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ElegirFechas({
  abierto,
  onCerrar,
  inicial,
  hoy,
}: {
  abierto: boolean;
  onCerrar: () => void;
  inicial: { desde: string; hasta: string };
  hoy: string;
}) {
  const [desde, setDesde] = useState(inicial.desde);
  const [hasta, setHasta] = useState(inicial.hasta);
  const [guardando, setGuardando] = useState(false);
  const programar = useMutation(api.vacaciones.programar);

  // Cada vez que se abre arranca con las fechas guardadas
  useEffect(() => {
    if (abierto) {
      setDesde(inicial.desde);
      setHasta(inicial.hasta);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto]);

  const completas = FECHA.test(desde) && FECHA.test(hasta);
  const error = !completas
    ? null
    : hasta < desde
      ? "La fecha de vuelta tiene que ser después de la de salida."
      : hasta < hoy
        ? "Esas fechas ya pasaron."
        : null;
  const previa = useQuery(api.vacaciones.previa, abierto && completas && !error ? { desde, hasta } : "skip");

  const onConfirmar = async () => {
    setGuardando(true);
    try {
      const r = await programar({ desde, hasta });
      const ini = desde < hoy ? hoy : desde;
      const base = r.empiezaHoy
        ? `Listo: estás de vacaciones hasta el ${ddmm(hasta)}.`
        : `Listo: tus vacaciones del ${ddmm(ini)} al ${ddmm(hasta)} quedaron programadas.`;
      const extra = r.solicitudesCanceladas
        ? ` Cancelamos ${plural(r.solicitudesCanceladas, "solicitud", "solicitudes")} de esos días y le avisamos al dueño.`
        : "";
      toast.success(base + extra);
      onCerrar();
    } catch (e) {
      toast.error(errorDe(e, "No pudimos guardar tus vacaciones. Probá de nuevo."));
    } finally {
      setGuardando(false);
    }
  };

  const campo = "h-12 w-full rounded-xl border border-pp-border bg-white px-3 text-[16px] text-pp-text";

  return (
    <Dialog open={abierto} onOpenChange={(o) => !o && onCerrar()}>
      <DialogContent className="rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Palmtree className="h-5 w-5 text-amber-500" aria-hidden /> Tus vacaciones
          </DialogTitle>
          <DialogDescription>Elegí los días que no vas a trabajar. Las reservas que ya confirmaste no se cancelan.</DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label htmlFor="vac-desde" className="text-xs text-pp-muted">Desde</Label>
            <input id="vac-desde" type="date" min={hoy} value={desde} onChange={(e) => setDesde(e.target.value)} className={campo} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="vac-hasta" className="text-xs text-pp-muted">Hasta (inclusive)</Label>
            <input id="vac-hasta" type="date" min={desde || hoy} value={hasta} onChange={(e) => setHasta(e.target.value)} className={campo} />
          </div>
        </div>

        {error && <p className="text-sm font-medium text-red-600">{error}</p>}

        {completas && !error && (
          <div className="space-y-3 text-sm" aria-live="polite">
            {previa === undefined ? (
              <p className="flex items-center gap-2 text-pp-muted"><Loader2 className="h-4 w-4 animate-spin" /> Revisando tus reservas de esos días…</p>
            ) : previa === null ? null : (
              <>
                <p className="flex items-start gap-2 rounded-xl bg-pp-bg p-3 text-pp-text">
                  <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-pp-green" aria-hidden />
                  <span>
                    {previa.empiezaHoy ? `Desde hoy hasta el ${ddmm(previa.hasta)}` : `Del ${ddmm(previa.desde)} al ${ddmm(previa.hasta)}`} no vas a
                    aparecer en Explorar y nadie te va a poder reservar esos días. El {ddmm(previa.vuelve)} volvés a aparecer sin hacer nada.
                  </span>
                </p>
                {previa.solicitudes.length > 0 && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
                    <p className="font-semibold">
                      {plural(previa.solicitudes.length, "solicitud sin responder", "solicitudes sin responder")} en esas fechas: se cancelan y le avisamos al dueño.
                    </p>
                    <ListaReservas items={previa.solicitudes} />
                  </div>
                )}
                {previa.confirmadas.length > 0 ? (
                  <div className="rounded-xl border border-amber-300 bg-white p-3 text-pp-text">
                    <p className="flex items-start gap-2 font-semibold">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden />
                      {previa.confirmadas.length === 1
                        ? "Tenés 1 reserva confirmada en esas fechas. No la cancelamos: sigue en pie."
                        : `Tenés ${previa.confirmadas.length} reservas confirmadas en esas fechas. No las cancelamos: siguen en pie.`}
                    </p>
                    <ListaReservas items={previa.confirmadas} />
                    <p className="mt-2 text-xs text-pp-muted">
                      Si no vas a poder, cancelala desde{" "}
                      <Link to="/sitter/bookings" className="font-semibold text-pp-green underline" onClick={onCerrar}>Reservas</Link>{" "}
                      y avisale al dueño por el chat{previa.confirmadas.some((b: Resumen) => b.pagada) ? " para coordinar la devolución" : ""}.
                    </p>
                  </div>
                ) : (
                  previa.solicitudes.length === 0 && (
                    <p className="flex items-center gap-2 text-pp-muted"><CheckCircle2 className="h-4 w-4 text-pp-green" aria-hidden /> No tenés reservas en esas fechas.</p>
                  )
                )}
              </>
            )}
          </div>
        )}

        <div className="grid gap-2">
          <button
            type="button"
            onClick={onConfirmar}
            disabled={!completas || !!error || !previa || guardando}
            className={cn(boton, "h-12 bg-pp-green text-white hover:bg-pp-dark")}
          >
            {guardando && <Loader2 className="h-4 w-4 animate-spin" />}
            Confirmar vacaciones
          </button>
          <button type="button" onClick={onCerrar} className={cn(boton, "h-12 text-pp-text hover:bg-pp-bg")}>
            Cancelar
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ListaReservas({ items }: { items: Resumen[] }) {
  return (
    <ul className="mt-2 space-y-1 text-xs">
      {items.map((b) => (
        <li key={b._id} className="flex flex-wrap items-center gap-x-1.5">
          <span className="font-semibold">{b.dueno}</span>
          <span>· {b.servicio} · {b.desde === b.hasta ? ddmm(b.desde) : `${ddmm(b.desde)} al ${ddmm(b.hasta)}`}</span>
          {b.pagada && <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">Pagada</span>}
        </li>
      ))}
    </ul>
  );
}
