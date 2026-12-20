// Panel del cuidador (versión 23/11, ítem 17 · CUIDADOR-6 y CUIDADOR-8).
// - EstadoExplorar: siempre visible, dice si aparece en Explorar o qué le falta, con la misma regla que arma el índice
//   de Explorar (convex/panelCuidador.ts, estado). Antes el cartel se escondía cuando lo faltante ya estaba en la barra.
// - MientrasLlega: en vez de cinco ceros, lo que puede hacer mientras espera su primera solicitud.
import { useState } from "react";
import { Link } from "react-router";
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/api";
import { CheckCircle2, AlertTriangle, ChevronRight, Eye, MapPin, Wallet, IdCard, Bell, Share2 } from "lucide-react";
import { toast } from "sonner";
import { CompartirPerfilBoton } from "@/components/sitter/compartir-perfil";
import { HojaBarrioCuidador, barrioDe, tieneBarrios } from "@/components/sitter/barrio-cuidador";
import { cn } from "@/lib/utils";

type Estado = NonNullable<ReturnType<typeof useEstadoPanel>>;

export function useEstadoPanel() {
  return useQuery(api.panelCuidador.estado);
}

// En el panel, "disponible" se cambia ahí mismo, arriba: no se manda a otra pantalla
const EN_EL_PANEL: Record<string, string> = {
  available: "Prendé “Disponible”, acá arriba",
};

/** Guarda el centro del barrio en la cuenta (users.updateUserLocation) desde el panel. */
function useMarcarBarrio() {
  const [abierta, setAbierta] = useState(false);
  const guardar = useMutation(api.users.updateUserLocation);
  const elegir = async (b: { lat: number; lng: number; name: string }) => {
    setAbierta(false);
    try {
      await guardar({ latitude: b.lat, longitude: b.lng, source: "manual" });
      toast.success(`Listo: marcaste ${b.name}`);
    } catch {
      toast.error("No pudimos guardar tu barrio. Probá de nuevo.");
    }
  };
  return { abierta, abrir: () => setAbierta(true), cerrar: () => setAbierta(false), elegir };
}

export function EstadoExplorar({ estado, userId, nombre, conBarrio }: { estado: Estado; userId: string; nombre: string; conBarrio: boolean }) {
  const barrio = useMarcarBarrio();
  if (estado.visible) {
    const falta = conBarrio && !estado.conUbicacion && tieneBarrios(estado.ciudad);
    return (
      <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4" data-explorar="visible">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="font-bold text-emerald-900">Ya aparecés en Explorar</p>
            <p className="mt-0.5 text-sm text-emerald-800">
              Los dueños{estado.ciudad ? ` de ${estado.ciudad}` : ""} te pueden encontrar y pedirte una reserva.
            </p>
          </div>
        </div>
        {falta && (
          <button
            type="button"
            onClick={barrio.abrir}
            className="mt-3 flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-white px-3 text-left text-sm font-medium text-pp-text"
          >
            <span className="flex items-center gap-2"><MapPin className="h-4 w-4 text-pp-green" aria-hidden /> Marcá tu barrio para salir más cerca</span>
            <ChevronRight className="h-4 w-4 shrink-0 text-pp-muted" />
          </button>
        )}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Link
            to={`/sitter/${userId}`}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-white px-3 text-sm font-bold text-emerald-900 hover:bg-emerald-100"
          >
            <Eye className="h-4 w-4" aria-hidden /> Ver mi perfil
          </Link>
          <CompartirPerfilBoton userId={userId} nombre={nombre} etiqueta="Compartir" />
        </div>
        <HojaBarrioCuidador abierta={barrio.abierta} ciudad={estado.ciudad} onElegir={barrio.elegir} onCerrar={barrio.cerrar} />
      </section>
    );
  }
  // De vacaciones: el motivo ya está en el recuadro de Vacaciones; acá solo lo que faltaría además
  const deVacaciones = estado.faltan.some((g) => g.key === "vacation");
  const faltan = estado.faltan.filter((g) => g.key !== "vacation");
  return (
    <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4" data-explorar="oculto">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="font-bold text-amber-900">{deVacaciones ? "No aparecés en Explorar mientras estés de vacaciones" : "Todavía no aparecés en Explorar"}</p>
          {faltan.length > 0 && (
            <p className="mt-0.5 text-sm text-amber-800">
              {deVacaciones
                ? "Para aparecer cuando vuelvas, te falta esto:"
                : faltan.length === 1
                  ? "Los dueños no te pueden encontrar. Te falta esto:"
                  : `Los dueños no te pueden encontrar. Te faltan ${faltan.length} cosas:`}
            </p>
          )}
        </div>
      </div>
      {faltan.length > 0 && (
        <ul className="mt-3 space-y-2">
          {faltan.map((g) =>
            EN_EL_PANEL[g.key] ? (
              <li key={g.key} className="rounded-xl border border-amber-100 bg-white px-3 py-2.5 text-sm font-medium text-pp-text">
                {EN_EL_PANEL[g.key]}
              </li>
            ) : (
              <li key={g.key}>
                <Link
                  to={g.link}
                  className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-amber-100 bg-white px-3 py-2 text-sm font-medium text-pp-text hover:border-amber-300"
                >
                  <span>{g.label}</span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-pp-muted" />
                </Link>
              </li>
            )
          )}
        </ul>
      )}
    </section>
  );
}

export function MientrasLlega({ estado, userId, nombre }: { estado: Estado; userId: string; nombre: string }) {
  const datosCobro = useQuery(api.pagoDirecto.misDatosCobro);
  const barrio = useMarcarBarrio();
  const cobroListo = !!datosCobro && !!(datosCobro.alias || datosCobro.link || datosCobro.usdt);
  const nombreBarrio = estado.conUbicacion ? barrioDe(estado.lat, estado.lng) : null;
  const dni = estado.dni;

  const pasos: { key: string; icon: typeof Share2; titulo: string; texto: string; hecho: boolean; accion: React.ReactNode }[] = [
    {
      key: "compartir",
      icon: Share2,
      titulo: "Compartí tu perfil",
      texto: "Mandáselo a tus clientes y vecinos: la primera reserva suele llegar por gente que ya te conoce.",
      hecho: false,
      accion: <CompartirPerfilBoton userId={userId} nombre={nombre} variante="borde" className="w-full" />,
    },
    {
      key: "cobro",
      icon: Wallet,
      titulo: "Cargá cómo te pagan",
      texto: cobroListo ? "Listo: el dueño ve tus datos cuando aceptás la reserva." : "Tu alias, tu link de Mercado Pago o tu dirección USDT. El dueño los ve recién cuando aceptás.",
      hecho: cobroListo,
      accion: cobroListo ? null : <PasoLink to="/sitter/earnings">Cargar mis datos de cobro</PasoLink>,
    },
    ...(tieneBarrios(estado.ciudad) || estado.conUbicacion
      ? [
          {
            key: "barrio",
            icon: MapPin,
            titulo: "Marcá tu barrio",
            texto: estado.conUbicacion
              ? `Listo${nombreBarrio ? `: ${nombreBarrio}` : ""}. Los dueños de tu zona te ven más cerca.`
              : "Sin barrio, a los dueños que comparten su ubicación les aparecés al final.",
            hecho: estado.conUbicacion,
            accion: estado.conUbicacion ? null : (
              <button type="button" onClick={barrio.abrir} className={pasoBoton}>
                Elegir mi barrio
              </button>
            ),
          },
        ]
      : []),
    {
      key: "dni",
      icon: IdCard,
      titulo: "Subí tu DNI (opcional)",
      texto:
        dni === "approved"
          ? "Listo: tenés el sello Verificado."
          : dni === "pending"
            ? "Lo estamos revisando. Cuando esté, te aparece el sello Verificado."
            : "No es obligatorio. Te da el sello Verificado en tu perfil.",
      hecho: dni === "approved" || dni === "pending",
      accion: dni === "approved" || dni === "pending" ? null : <PasoLink to="/sitter/profile">Subir mi DNI</PasoLink>,
    },
    {
      key: "responder",
      icon: Bell,
      titulo: "Cuando llegue, contestá rápido",
      texto: "Te avisamos en la campanita y con un número en Reservas. Si contestás tus chats en menos de 1 hora ganás la insignia Responde rápido.",
      hecho: false,
      accion: null,
    },
  ];

  return (
    <section className="rounded-2xl border border-pp-border/60 bg-white p-4 sm:p-5" aria-labelledby="mientras-llega">
      <h2 id="mientras-llega" className="text-lg font-bold text-pp-text" style={{ fontFamily: "'Instrument Serif', serif" }}>
        Mientras llega tu primera solicitud
      </h2>
      <ol className="mt-3 space-y-3">
        {pasos.map((p) => (
          <li key={p.key} className="flex items-start gap-3" data-paso={p.key} data-hecho={p.hecho ? "si" : "no"}>
            <span className={cn("mt-0.5 shrink-0 rounded-lg p-1.5", p.hecho ? "bg-emerald-50" : "bg-pp-mint/60")}>
              {p.hecho ? <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-label="Hecho" /> : <p.icon className="h-4 w-4 text-pp-green" aria-hidden />}
            </span>
            <div className="min-w-0 flex-1">
              <p className={cn("text-sm font-semibold", p.hecho ? "text-pp-muted" : "text-pp-text")}>{p.titulo}</p>
              <p className="text-xs leading-snug text-pp-muted">{p.texto}</p>
              {p.accion && <div className="mt-2">{p.accion}</div>}
            </div>
          </li>
        ))}
      </ol>
      <HojaBarrioCuidador abierta={barrio.abierta} ciudad={estado.ciudad} onElegir={barrio.elegir} onCerrar={barrio.cerrar} />
    </section>
  );
}

const pasoBoton =
  "inline-flex min-h-11 w-full items-center justify-center gap-1 rounded-xl border border-pp-green/40 bg-white px-4 text-sm font-bold text-pp-green hover:bg-pp-mint/40";

function PasoLink({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <Link to={to} className={pasoBoton}>
      {children} <ChevronRight className="h-4 w-4" aria-hidden />
    </Link>
  );
}
