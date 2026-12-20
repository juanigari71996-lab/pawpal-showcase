import { useState } from "react";
import { Link } from "react-router";
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/api";
import type { Id } from "@convex/dataModel";
import { toast } from "sonner";
import { Heart, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

// "La mascota del verano" (convex/mascotaVerano.ts): todas las mascotas anotadas, por país, con su dueño (para contactar
// a los ganadores el 3/2) y quién las votó. Growth revisa los votos raros (muchos en pocas horas, mails parecidos) y los
// anula; si hay trampa, saca a la mascota con una nota.
// Seguridad H11 (14/12): los votos de cuentas con correo y contraseña ("sin comprobar") suman hasta 30 por mascota y por
// día; los que pasan quedan "en revisión" hasta que acá se aprueban o se anulan, de a uno o todos juntos.

const errorDe = (e: any) => (typeof e?.data === "string" ? e.data : e?.message ?? "No se pudo");
const fecha = (ms?: number | null) =>
  ms ? new Date(ms).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) : "—";

function Votos({ id }: { id: Id<"veranoMascotas"> }) {
  const votos = useQuery(api.mascotaVerano.adminVotos, { id });
  const anular = useMutation(api.mascotaVerano.adminAnularVoto);
  if (!votos) return <p className="text-xs text-muted-foreground">Cargando…</p>;
  if (!votos.length) return <p className="text-xs text-muted-foreground">Sin votos.</p>;
  return (
    <ul className="space-y-1 text-xs">
      {votos.map((x) => (
        <li key={x.votoId} className="flex flex-wrap items-center gap-2">
          <span className={x.anulado ? "text-muted-foreground line-through" : ""}>
            {fecha(x.en)} · {x.email || "(sin mail)"} · {x.nombre || "(sin nombre)"} · cuenta {fecha(x.cuentaCreada)}
            {x.google ? " · Google" : ""}
            {x.apple ? " · Apple" : ""}
            {x.sinComprobar ? " · sin comprobar" : ""}
          </span>
          {x.enRevision && <span className="rounded bg-amber-100 px-1.5 text-amber-800">en revisión</span>}
          {x.enRevision && (
            <button
              type="button"
              className="underline text-pp-green"
              onClick={() => anular({ votoId: x.votoId, anular: false }).catch((e) => toast.error(errorDe(e)))}
            >
              aprobar
            </button>
          )}
          <button
            type="button"
            className="underline text-muted-foreground"
            onClick={() => anular({ votoId: x.votoId, anular: !x.anulado }).catch((e) => toast.error(errorDe(e)))}
          >
            {x.anulado ? "devolver" : "anular"}
          </button>
        </li>
      ))}
    </ul>
  );
}

function Fila({ f }: { f: any }) {
  const anularMascota = useMutation(api.mascotaVerano.adminAnularMascota);
  const enLote = useMutation(api.mascotaVerano.adminVotosEnLote);
  const lote = (accion: "aprobarRevision" | "anularRevision" | "anularSinComprobar", hecho: string) =>
    enLote({ id: f.id, accion })
      .then((r) => toast.success(`${hecho}: ${r.cambiados}`))
      .catch((e) => toast.error(errorDe(e)));
  const [ver, setVer] = useState(false);
  const [nota, setNota] = useState("");
  return (
    <div className="rounded-xl border p-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className="w-8 text-center font-bold">{f.puesto ?? "—"}</span>
        {f.foto ? <img src={f.foto} alt="" className="h-10 w-10 rounded-lg object-cover" /> : <span className="h-10 w-10 rounded-lg bg-muted" />}
        <div className="min-w-0 flex-1">
          <p className="font-semibold">
            <Link to={`/m/${f.id}`} className="hover:underline">{f.nombre}</Link> · {f.ciudad} ({f.pais}) ·{" "}
            <span className={f.estado === "activa" ? "" : "text-red-600"}>{f.estado}</span>
          </p>
          <p className="text-xs text-muted-foreground">
            {f.dueno ? `${f.dueno.nombre} · ${f.dueno.email}` : "(sin dueño)"} · anotada {fecha(f.anotadaEn)}
            {f.nota ? ` · nota: ${f.nota}` : ""}
          </p>
        </div>
        <span className="inline-flex items-center gap-1 font-bold">
          <Heart className="h-4 w-4" /> {f.votos}
        </span>
        <span className="text-xs text-muted-foreground">
          {f.votos24h} en 24 h{f.anulados ? ` · ${f.anulados} anulados` : ""}
          {f.sinComprobar ? ` · ${f.sinComprobar} sin comprobar` : ""}
        </span>
        {f.enRevision > 0 && (
          <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">{f.enRevision} en revisión</span>
        )}
        <Button size="sm" variant="outline" onClick={() => setVer(!ver)}>
          {ver ? "Ocultar votos" : "Ver votos"}
        </Button>
      </div>
      {ver && (
        <div className="mt-3 space-y-3 border-t pt-3">
          <Votos id={f.id} />
          {(f.enRevision > 0 || f.sinComprobar > 0) && (
            <div className="flex flex-wrap items-center gap-2">
              {f.enRevision > 0 && (
                <>
                  <Button size="sm" variant="outline" onClick={() => lote("aprobarRevision", "Aprobados")}>
                    Aprobar los {f.enRevision} en revisión
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => lote("anularRevision", "Anulados")}>
                    Anular los {f.enRevision} en revisión
                  </Button>
                </>
              )}
              {f.sinComprobar + f.enRevision > 0 && (
                <Button size="sm" variant="destructive" onClick={() => lote("anularSinComprobar", "Anulados")}>
                  Anular todos los de cuentas sin comprobar
                </Button>
              )}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Input value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Nota (por qué se anula)" className="h-9 max-w-xs" />
            <Button
              size="sm"
              variant={f.estado === "anulada" ? "outline" : "destructive"}
              onClick={() =>
                anularMascota({ id: f.id, anular: f.estado !== "anulada", nota })
                  .then(() => toast.success(f.estado === "anulada" ? "Vuelve a participar" : "Sacada del concurso"))
                  .catch((e) => toast.error(errorDe(e)))
              }
            >
              {f.estado === "anulada" ? "Devolver al concurso" : "Sacar por trampa"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminConcursoPage() {
  const datos = useQuery(api.mascotaVerano.adminLista, {});
  const [pais, setPais] = useState<"AR" | "UY" | "todos">("todos");
  const [q, setQ] = useState("");
  if (!datos) return <p className="p-6 text-muted-foreground">Cargando…</p>;
  const texto = q.trim().toLowerCase();
  const filas = datos.filas.filter(
    (f: any) =>
      (pais === "todos" || f.pais === pais) &&
      (!texto || `${f.nombre} ${f.ciudad} ${f.dueno?.email ?? ""} ${f.dueno?.nombre ?? ""}`.toLowerCase().includes(texto))
  );
  const activas = datos.filas.filter((f: any) => f.estado === "activa");
  return (
    <div className="space-y-4 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-bold">La mascota del verano</h1>
        <p className="text-sm text-muted-foreground">
          {datos.abierto ? "Abierto" : "Cerrado"} · del {fecha(datos.inicio)} al {fecha(datos.fin)} · ganadores {datos.ganadores} ·{" "}
          {activas.length} anotadas · {activas.reduce((s: number, f: any) => s + f.votos, 0)} votos
          {activas.some((f: any) => f.enRevision > 0)
            ? ` · ${activas.reduce((s: number, f: any) => s + f.enRevision, 0)} en revisión`
            : ""}
          . El puesto se recalcula cada hora. Votos de cuentas con correo y contraseña: hasta 30 por mascota por día; el resto queda en revisión.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {(["todos", "AR", "UY"] as const).map((x) => (
          <Button key={x} size="sm" variant={pais === x ? "default" : "outline"} onClick={() => setPais(x)}>
            {x === "todos" ? "Todos" : x === "AR" ? "Argentina" : "Uruguay"}
          </Button>
        ))}
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Mascota, ciudad o mail" className="h-9 pl-8" />
        </div>
      </div>
      <div className="space-y-2">
        {filas.map((f: any) => (
          <Fila key={f.id} f={f} />
        ))}
        {!filas.length && <p className="text-sm text-muted-foreground">No hay mascotas anotadas.</p>}
      </div>
    </div>
  );
}
