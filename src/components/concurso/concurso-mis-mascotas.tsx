// "La mascota del verano" en Mis mascotas: anotar cada mascota con foto (país y ciudad), ver sus votos, compartir su
// página o sacarla del concurso. A una mascota sin foto se le sube acá mismo (sin el formulario entero, que pide
// temperamento y más) y sigue directo a anotarla. Solo se ve mientras el concurso está abierto (21/12 al 31/1). Los avisos de campanita y
// push abren /owner/pets?concurso=1: si hay una sola mascota con foto sin anotar, se abre directo el formulario.
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/api";
import type { Id } from "@convex/dataModel";
import { Camera, Heart, PawPrint, Trophy } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CompartirMascota } from "@/components/concurso/compartir-mascota";
import { PhotoUpload } from "@/components/ui/photo-upload";
import { NOMBRE_CONCURSO, PAIS_NOMBRE, paisDeCiudad, type Pais } from "@/lib/mascota-verano";

type Mascota = {
  petId: Id<"pets">;
  nombre: string;
  foto: string | null;
  inscripcion: { id: Id<"veranoMascotas">; estado: string; votos: number; puesto: number | null; ciudad: string; pais: Pais } | null;
};

export function ConcursoMisMascotas({ onAgregar }: { onAgregar: () => void }) {
  const e = useQuery(api.mascotaVerano.miEstado, {});
  const anotar = useMutation(api.mascotaVerano.anotar);
  const retirar = useMutation(api.mascotaVerano.retirar);
  const updatePet = useMutation(api.pets.updatePet);
  const [sinFoto, setSinFoto] = useState<Mascota | null>(null);
  const [params, setParams] = useSearchParams();
  const [elegida, setElegida] = useState<Mascota | null>(null);
  const [lista, setLista] = useState<{ id: string; nombre: string } | null>(null);
  const [pais, setPais] = useState<Pais>("AR");
  const [ciudad, setCiudad] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [sacar, setSacar] = useState<string | null>(null);

  const abrir = (m: Mascota) => {
    setLista(null);
    setPais(paisDeCiudad(e?.ciudadCuenta));
    setCiudad(e?.ciudadCuenta ?? "");
    setElegida(m);
  };

  useEffect(() => {
    if (!e || params.get("concurso") !== "1") return;
    if (e.abierto) {
      const libres = (e.mascotas as Mascota[]).filter((m) => m.foto && !m.inscripcion);
      if (libres.length === 1) abrir(libres[0]);
    }
    params.delete("concurso");
    setParams(params, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [e]);

  if (!e || !e.abierto) return null;
  const mascotas = e.mascotas as Mascota[];

  const onAnotar = async () => {
    if (!elegida) return;
    setEnviando(true);
    try {
      const id = await anotar({ petId: elegida.petId, pais, ciudad });
      setLista({ id, nombre: elegida.nombre });
      toast.success(`¡${elegida.nombre} ya participa!`);
    } catch (err: any) {
      toast.error(err?.data ?? (err instanceof Error ? err.message : "No pudimos anotarla. Probá de nuevo."));
    } finally {
      setEnviando(false);
    }
  };

  const onFoto = async (m: Mascota, storageId: string, url: string) => {
    try {
      await updatePet({ petId: m.petId, photoStorageId: storageId });
      setSinFoto(null);
      toast.success(`Listo, ${m.nombre} ya tiene foto`);
      abrir({ ...m, foto: url });
    } catch (err: any) {
      toast.error(err?.data ?? (err instanceof Error ? err.message : "No pudimos guardar la foto. Probá de nuevo."));
    }
  };

  const onSacar = async (id: Id<"veranoMascotas">, nombre: string) => {
    try {
      await retirar({ id });
      toast.success(`Sacaste a ${nombre} del concurso. Podés volver a anotarla cuando quieras.`);
    } catch (err: any) {
      toast.error(err?.data ?? "No pudimos sacarla. Probá de nuevo.");
    }
    setSacar(null);
  };

  return (
    <section className="rounded-2xl border border-pp-border bg-white p-4 sm:p-5" data-qa="concurso-mis-mascotas">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <span className="inline-block rounded-full bg-[#E8B931]/20 px-2.5 py-0.5 text-xs font-bold text-pp-text">Concurso</span>
          <h2 className="mt-1 text-lg font-bold text-pp-text">{NOMBRE_CONCURSO}</h2>
          <p className="text-sm text-pp-muted">Anotá a tu mascota con una foto y juntá votos hasta el 31/1.</p>
        </div>
        <Link to="/concurso" className="text-sm font-semibold text-pp-green hover:underline">
          Ranking y bases
        </Link>
      </div>

      {mascotas.length === 0 ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-pp-bg p-3">
          <p className="text-sm text-pp-text">Cargá a tu mascota con una foto para participar.</p>
          <button type="button" onClick={onAgregar} className="inline-flex min-h-11 items-center rounded-xl bg-pp-green px-4 text-sm font-bold text-white hover:bg-pp-dark">
            Agregar mascota
          </button>
        </div>
      ) : (
        <ul className="mt-4 grid gap-2">
          {mascotas.map((m) => {
            const i = m.inscripcion;
            return (
              <li key={m.petId} className="flex flex-wrap items-center gap-3 rounded-xl bg-pp-bg p-2.5">
                {m.foto ? (
                  <img src={m.foto} alt="" className="h-12 w-12 shrink-0 rounded-xl object-cover" />
                ) : (
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-pp-mint">
                    <PawPrint className="h-5 w-5 text-pp-green" aria-hidden />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold text-pp-text">{m.nombre}</p>
                  {i?.estado === "activa" ? (
                    <p className="flex flex-wrap items-center gap-x-3 text-xs text-pp-muted">
                      <span className="inline-flex items-center gap-1">
                        <Heart className="h-3.5 w-3.5 text-pp-green" aria-hidden /> {i.votos} {i.votos === 1 ? "voto" : "votos"}
                      </span>
                      {i.puesto != null && (
                        <span className="inline-flex items-center gap-1">
                          <Trophy className="h-3.5 w-3.5" aria-hidden /> {i.puesto}° en {PAIS_NOMBRE[i.pais]}
                        </span>
                      )}
                    </p>
                  ) : i?.estado === "anulada" ? (
                    <p className="text-xs text-pp-muted">No participa. Si creés que es un error, escribinos a soporte@pawpal.lat.</p>
                  ) : !m.foto ? (
                    <p className="text-xs text-pp-muted">Le falta una foto para participar.</p>
                  ) : (
                    <p className="text-xs text-pp-muted">Todavía no está anotada.</p>
                  )}
                </div>
                {i?.estado === "activa" ? (
                  <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                    <CompartirMascota id={i.id} nombre={m.nombre} etiqueta="Compartir" />
                    <Link to={`/m/${i.id}`} className="inline-flex min-h-11 items-center rounded-xl border border-pp-border bg-white px-3 text-sm font-semibold text-pp-text">
                      Ver página
                    </Link>
                    {sacar === i.id ? (
                      <button type="button" onClick={() => onSacar(i.id, m.nombre)} className="min-h-11 px-2 text-xs font-semibold text-red-600 underline">
                        Sí, sacarla
                      </button>
                    ) : (
                      <button type="button" onClick={() => setSacar(i.id)} className="min-h-11 px-2 text-xs text-pp-muted underline">
                        Sacar del concurso
                      </button>
                    )}
                  </div>
                ) : i?.estado === "anulada" ? null : !m.foto ? (
                  <button
                    type="button"
                    onClick={() => setSinFoto(m)}
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-pp-green/40 bg-white px-3 text-sm font-bold text-pp-green"
                  >
                    <Camera className="h-4 w-4" aria-hidden /> Subir foto
                  </button>
                ) : (
                  <button type="button" onClick={() => abrir(m)} className="inline-flex min-h-11 items-center rounded-xl bg-pp-green px-4 text-sm font-bold text-white hover:bg-pp-dark">
                    Anotar a {m.nombre}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <Dialog open={!!sinFoto} onOpenChange={(o) => !o && setSinFoto(null)}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Foto de {sinFoto?.nombre}</DialogTitle>
            <DialogDescription>Elegí una foto donde se vea bien. Es la que va a ver la gente que vota.</DialogDescription>
          </DialogHeader>
          {sinFoto && (
            <div className="flex justify-center py-2">
              <PhotoUpload variant="square" onUploadComplete={({ storageId, url }) => onFoto(sinFoto, storageId, url)} />
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!elegida} onOpenChange={(o) => !o && setElegida(null)}>
        <DialogContent className="rounded-2xl">
          {lista ? (
            <>
              <DialogHeader>
                <DialogTitle>¡{lista.nombre} ya participa!</DialogTitle>
                <DialogDescription>Ahora compartí su página por WhatsApp y en tus historias para juntar votos.</DialogDescription>
              </DialogHeader>
              <CompartirMascota id={lista.id} nombre={lista.nombre} className="w-full" />
            </>
          ) : elegida ? (
            <>
              <DialogHeader>
                <DialogTitle>Anotar a {elegida.nombre}</DialogTitle>
                <DialogDescription>Su página va a mostrar su nombre, su foto y su ciudad. Nada tuyo.</DialogDescription>
              </DialogHeader>
              <div className="grid gap-3">
                <label className="grid gap-1 text-sm font-semibold text-pp-text">
                  País
                  <select
                    value={pais}
                    onChange={(ev) => setPais(ev.target.value as Pais)}
                    className="h-12 rounded-xl border border-pp-border bg-white px-3 text-[15px] font-normal"
                  >
                    <option value="AR">Argentina</option>
                    <option value="UY">Uruguay</option>
                  </select>
                </label>
                <label className="grid gap-1 text-sm font-semibold text-pp-text">
                  Ciudad donde vive {elegida.nombre}
                  <input
                    value={ciudad}
                    onChange={(ev) => setCiudad(ev.target.value)}
                    maxLength={60}
                    placeholder="Por ejemplo: Córdoba"
                    className="h-12 rounded-xl border border-pp-border bg-white px-3 text-[15px] font-normal"
                  />
                </label>
                <button
                  type="button"
                  onClick={onAnotar}
                  disabled={enviando || ciudad.trim().length < 2}
                  className="inline-flex h-12 items-center justify-center rounded-xl bg-pp-green text-sm font-bold text-white hover:bg-pp-dark disabled:opacity-60"
                >
                  Anotar a {elegida.nombre}
                </button>
                <Link to="/concurso#bases" className="text-center text-xs text-pp-muted underline">
                  Ver las bases
                </Link>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </section>
  );
}
