import { useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/api";
import { toast } from "sonner";
import { RefreshCw, Search, Trash2, Trophy, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// Competencia "Premium gratis" (convex/competencia.ts): ranking de cuidadores y negocios y carga a mano de puntos
// (historias de IG, foto del afiche, ajustes). Growth (24/11): buscar al participante y cargar con una nota que diga el
// @ de Instagram, así no se duplica. PM (24/11): las historias suman una por día; se carga el día de la historia.

type Tipo = "cuidador" | "negocio";
type Motivo = "historia_ig" | "afiche" | "ajuste";

const errorDe = (e: any) => (typeof e?.data === "string" ? e.data : e?.message ?? "No se pudo");
const fecha = (ms?: number | null) =>
  ms ? new Date(ms).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) : "—";
const MOTIVO: Record<Motivo, string> = { historia_ig: "Historia IG", afiche: "Afiche", ajuste: "Ajuste" };
const PRIMER_DIA = "2026-11-26";
const ULTIMO_DIA = "2026-12-06";
/** Hoy en Buenos Aires (AAAA-MM-DD), dentro del plazo de la competencia. */
const hoyBA = () => {
  const d = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
  return d < PRIMER_DIA ? PRIMER_DIA : d > ULTIMO_DIA ? ULTIMO_DIA : d;
};
const diaCorto = (d?: string | null) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : "");

function Traidos({ participanteId }: { participanteId: string }) {
  const lista = useQuery(api.competencia.traidosDe, { participanteId });
  if (!lista) return <p className="text-xs text-muted-foreground">Cargando…</p>;
  if (!lista.length) return <p className="text-xs text-muted-foreground">Todavía no trajo a nadie.</p>;
  return (
    <ul className="text-xs space-y-1">
      {lista.map((u, i) => (
        <li key={i} className={u.cuenta ? "" : "text-muted-foreground line-through"}>
          {u.nombre || "(sin nombre)"} · {u.email} · alta {fecha(u.altaEn)} · {u.mascotas} mascota(s) ·{" "}
          {u.via === "contacto" ? "le escribió o reservó primero" : "por su link"}{u.cuenta ? "" : " · no cuenta"}
        </li>
      ))}
    </ul>
  );
}

function Fila({ f, tipo, top }: { f: any; tipo: Tipo; top: number }) {
  const cargar = useMutation(api.competencia.cargarPuntos);
  const borrar = useMutation(api.competencia.borrarPuntos);
  const [abierta, setAbierta] = useState(false);
  const [motivo, setMotivo] = useState<Motivo>("historia_ig");
  const [nota, setNota] = useState("");
  const [puntos, setPuntos] = useState("");
  const [dia, setDia] = useState(hoyBA());
  const [verTraidos, setVerTraidos] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const gana = f.puesto != null && f.puesto <= top;
  const d = f.desglose;

  const guardar = async () => {
    setGuardando(true);
    try {
      await cargar({
        tipo,
        participanteId: f.participanteId,
        motivo,
        nota: nota.trim() || undefined,
        puntos: motivo === "ajuste" ? Number(puntos) : undefined,
        dia: motivo === "historia_ig" ? dia : undefined,
      });
      toast.success(`${MOTIVO[motivo]} cargada a ${f.nombre}`);
      setNota("");
      setPuntos("");
    } catch (e) {
      toast.error(errorDe(e));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className={`rounded-xl border p-3 ${gana ? "border-amber-400 bg-amber-50/40" : ""}`}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="w-10 font-bold">{f.puesto ?? "—"}</span>
        <span className="font-semibold min-w-0 break-words">{f.nombre || "(sin nombre)"}</span>
        <span className="text-xs text-muted-foreground">{f.ciudad}</span>
        <span className="ml-auto font-bold">{f.puntos} pts</span>
      </div>
      <p className="text-xs text-muted-foreground mt-1">
        {d.duenos} dueño(s) · {tipo === "cuidador" ? `${d.resenas} reseña(s) · perfil ${d.perfilCompleto ? "completo" : "incompleto"} · DNI ${d.dni ? "sí" : "no"}` : `${d.productos} producto(s) · afiche ${d.afiche ? "sí" : "no"}`} · {d.historias} historia(s)
        {d.ajuste ? ` · ajuste ${d.ajuste > 0 ? "+" : ""}${d.ajuste}` : ""} · llegó {fecha(f.llegoEn)}
      </p>
      {f.faltan.length > 0 && <p className="text-xs text-red-600 mt-1">No participa todavía: falta {f.faltan.join(", ")}</p>}
      {f.manuales.length > 0 && (
        <ul className="mt-2 space-y-1">
          {f.manuales.map((m: any) => (
            <li key={m._id} className="flex flex-wrap items-center gap-x-2 text-xs">
              <span className="font-medium">{MOTIVO[m.motivo as Motivo]}</span>
              <span>{m.puntos > 0 ? "+" : ""}{m.puntos}</span>
              {m.dia && <span>· historia del {diaCorto(m.dia)}</span>}
              <span className="text-muted-foreground">{fecha(m.en)}</span>
              <button
                type="button"
                aria-label="Borrar esta carga"
                className="ml-auto p-1 text-muted-foreground hover:text-red-600"
                onClick={() => borrar({ id: m._id }).then(() => toast.success("Borrada")).catch((e) => toast.error(errorDe(e)))}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
              {m.nota && <span className="basis-full text-muted-foreground break-words">{m.nota}</span>}
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2 mt-2">
        <Button size="sm" variant="outline" onClick={() => setAbierta((x) => !x)}>Cargar puntos</Button>
        <Button size="sm" variant="ghost" onClick={() => setVerTraidos((x) => !x)}>
          <Users className="w-3.5 h-3.5 mr-1" /> Dueños que trajo
        </Button>
      </div>
      {verTraidos && <div className="mt-2"><Traidos participanteId={f.participanteId} /></div>}
      {abierta && (
        <div className="mt-3 flex flex-wrap gap-2 items-end">
          <div>
            <Label className="text-xs">Tipo</Label>
            <select className="block border rounded-md h-9 px-2 text-sm" value={motivo} onChange={(e) => setMotivo(e.target.value as Motivo)}>
              <option value="historia_ig">Historia IG (+5, una por día)</option>
              {tipo === "negocio" && <option value="afiche">Foto del afiche (+5)</option>}
              <option value="ajuste">Ajuste (con nota)</option>
            </select>
          </div>
          {motivo === "historia_ig" && (
            <div>
              <Label className="text-xs">Día de la historia</Label>
              <Input type="date" value={dia} min={PRIMER_DIA} max={ULTIMO_DIA} onChange={(e) => setDia(e.target.value)} className="w-40" />
            </div>
          )}
          <div className="flex-1 min-w-[200px]">
            <Label className="text-xs">Nota: @ de Instagram (obligatoria)</Label>
            <Input value={nota} onChange={(e) => setNota(e.target.value)} placeholder="@usuario · historia de las 18:30" maxLength={200} />
          </div>
          {motivo === "ajuste" && (
            <div>
              <Label className="text-xs">Puntos</Label>
              <Input value={puntos} onChange={(e) => setPuntos(e.target.value)} inputMode="numeric" placeholder="-10" className="w-24" />
            </div>
          )}
          <Button size="sm" onClick={guardar} disabled={guardando || !nota.trim()}>Guardar</Button>
        </div>
      )}
    </div>
  );
}

export default function AdminCompetenciaPage() {
  const [tipo, setTipo] = useState<Tipo>("cuidador");
  const [buscar, setBuscar] = useState("");
  const datos = useQuery(api.competencia.ranking, { tipo });
  const recalcular = useMutation(api.competencia.recalcularAhora);
  const filas = useMemo(() => {
    const q = buscar.trim().toLowerCase();
    return (datos?.filas ?? []).filter((f: any) => !q || `${f.nombre} ${f.ciudad}`.toLowerCase().includes(q));
  }, [datos, buscar]);

  return (
    <div className="p-4 sm:p-6 space-y-4 max-w-4xl">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold flex items-center gap-2"><Trophy className="w-6 h-6" /> Competencia Premium gratis</h1>
        <Button
          size="sm"
          variant="outline"
          className="ml-auto"
          onClick={() => recalcular({}).then(() => toast.success("Recalculando: en un minuto está al día")).catch((e) => toast.error(errorDe(e)))}
        >
          <RefreshCw className="w-3.5 h-3.5 mr-1" /> Recalcular ahora
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        Del 26/11 al 24/12 (hora de Buenos Aires). Ganan los {datos?.top ?? (tipo === "cuidador" ? 20 : 10)} primeros; los que
        ganan se ven en dorado. Último cálculo: {fecha(datos?.calculadoEn)}. Sin cobro: el premio vence solo el 25/2.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant={tipo === "cuidador" ? "default" : "outline"} onClick={() => setTipo("cuidador")}>Cuidadores</Button>
        <Button size="sm" variant={tipo === "negocio" ? "default" : "outline"} onClick={() => setTipo("negocio")}>Negocios</Button>
        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-4 h-4 absolute left-2 top-2.5 text-muted-foreground" />
          <Input className="pl-8" value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar por nombre o ciudad" />
        </div>
      </div>
      {!datos ? (
        <p className="text-sm text-muted-foreground">Cargando…</p>
      ) : filas.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {datos.filas.length ? "Nadie coincide con la búsqueda." : "Todavía no hay ranking: tocá Recalcular ahora."}
        </p>
      ) : (
        <div className="space-y-2">
          {filas.map((f: any) => <Fila key={f.participanteId} f={f} tipo={tipo} top={datos.top} />)}
        </div>
      )}
    </div>
  );
}
