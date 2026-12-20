// Página pública de una mascota anotada en "La mascota del verano": pawpal.lat/m/<id>. Es lo que el dueño comparte por
// WhatsApp y en historias. Votar pide cuenta: sin cuenta, se guarda el voto pendiente, se crea la cuenta y /continuar
// lo termina. No muestra nada del dueño.
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/api";
import { Heart, MapPin, Trophy } from "lucide-react";
import { toast } from "sonner";
import { PawLogo } from "@/components/shared/paw-logo";
import { ConBarraApp } from "@/components/shared/con-barra-app";
import { PawLoaderFullscreen } from "@/components/ui/paw-loader";
import { CompartirMascota } from "@/components/concurso/compartir-mascota";
import { guardarPendiente } from "@/lib/pendiente";
import { NOMBRE_CONCURSO, PAIS_NOMBRE, TEXTOS } from "@/lib/mascota-verano";

/** Mismo destino que los avisos del concurso (convex/mascotaVerano.ts, LINK_AVISO). */
const LINK_ANOTAR = "/owner/pets?concurso=1";

const serif = { fontFamily: "'Instrument Serif', serif" };

export default function MascotaVeranoPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const p = useQuery(api.mascotaVerano.pagina, { id });
  const votar = useMutation(api.mascotaVerano.votar);
  const [enviando, setEnviando] = useState(false);
  const [recienVoto, setRecienVoto] = useState(false);
  const [recienEnRevision, setRecienEnRevision] = useState(false);

  if (p === undefined) return <PawLoaderFullscreen message="Cargando..." />;

  const onVotar = async () => {
    if (!p) return;
    if (!p.logueado) {
      guardarPendiente({ tipo: "votar", mascotaId: p.id, nombre: p.nombre, volver: `/m/${p.id}` });
      navigate("/signup/owner");
      return;
    }
    setEnviando(true);
    try {
      const r: any = await votar({ id: p.id });
      const enRevision = !!r?.enRevision;
      setRecienVoto(true);
      setRecienEnRevision(enRevision);
      toast.success(enRevision ? TEXTOS.enRevision(p.nombre) : TEXTOS.gracias(p.nombre));
    } catch (e: any) {
      toast.error(e?.data ?? (e instanceof Error ? e.message : "No pudimos guardar tu voto. Probá de nuevo."));
    } finally {
      setEnviando(false);
    }
  };

  const ahora = Date.now();

  return (
    <ConBarraApp>
      <header className="border-b border-pp-border bg-white" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <div className="max-w-xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <PawLogo size="sm" linkTo="/" className="text-pp-text" />
          <Link to="/concurso" className="text-sm font-semibold text-pp-green hover:underline">
            {NOMBRE_CONCURSO}
          </Link>
        </div>
      </header>

      <main className="max-w-xl mx-auto px-4 py-6">
        {!p ? (
          <div className="rounded-2xl border border-pp-border bg-white p-8 text-center">
            <p className="text-pp-text font-semibold">{TEXTOS.noParticipa}</p>
            <Link to="/concurso" className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-pp-green px-5 text-sm font-bold text-white hover:bg-pp-dark">
              Ver {NOMBRE_CONCURSO}
            </Link>
          </div>
        ) : (
          <article className="overflow-hidden rounded-2xl border border-pp-border bg-white shadow-sm">
            <img src={p.foto} alt={`Foto de ${p.nombre}`} className="aspect-square w-full object-cover" />
            <div className="p-5 space-y-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-pp-muted">{NOMBRE_CONCURSO}</p>
                <h1 className="text-4xl text-pp-text leading-tight" style={serif}>
                  {p.nombre}
                </h1>
                <p className="mt-1 flex items-center gap-1 text-sm text-pp-muted">
                  <MapPin className="h-4 w-4" aria-hidden />
                  {p.ciudad}, {PAIS_NOMBRE[p.pais]}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="inline-flex items-center gap-1 rounded-full bg-pp-mint px-3 py-1 font-bold text-pp-green">
                  <Heart className="h-4 w-4" aria-hidden />
                  {p.votos} {p.votos === 1 ? "voto" : "votos"}
                </span>
                {p.puesto != null && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-pp-border px-3 py-1 font-semibold text-pp-text">
                    <Trophy className="h-4 w-4" aria-hidden />
                    Va {p.puesto}° en {PAIS_NOMBRE[p.pais]}
                  </span>
                )}
              </div>

              {p.esMia ? (
                <div className="space-y-3">
                  <p className="text-sm text-pp-muted">{TEXTOS.esMia(p.nombre)}</p>
                  <CompartirMascota id={p.id} nombre={p.nombre} className="w-full" />
                </div>
              ) : !p.abierto ? (
                <p className="rounded-xl bg-pp-bg p-3 text-sm text-pp-muted">{ahora < p.inicio ? TEXTOS.antes : TEXTOS.despues}</p>
              ) : p.yaVoto || recienVoto ? (
                <div className="space-y-3">
                  <p className="text-sm text-pp-muted">
                    {recienEnRevision || (!recienVoto && (p as any).votoEnRevision)
                      ? TEXTOS.enRevision(p.nombre)
                      : recienVoto
                        ? TEXTOS.gracias(p.nombre)
                        : TEXTOS.yaVotaste(p.nombre)}
                  </p>
                  <CompartirMascota id={p.id} nombre={p.nombre} className="w-full" />
                  {/* Quien acaba de votar ya tiene cuenta: invitarlo a anotar a la suya (14/12, captar dueños con mascota) */}
                  <Link
                    to={LINK_ANOTAR}
                    className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-pp-green px-5 text-base font-bold text-white hover:bg-pp-dark"
                  >
                    <Trophy className="h-5 w-5" aria-hidden />
                    {TEXTOS.anotarLaMia}
                  </Link>
                </div>
              ) : (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={onVotar}
                    disabled={enviando}
                    className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-pp-green px-5 text-base font-bold text-white hover:bg-pp-dark disabled:opacity-60"
                  >
                    <Heart className="h-5 w-5" aria-hidden />
                    {TEXTOS.votar(p.nombre)}
                  </button>
                  {!p.logueado && (
                    <p className="text-center text-xs text-pp-muted">
                      {TEXTOS.votarSinCuenta}{" "}
                      <button
                        type="button"
                        className="font-semibold text-pp-green underline"
                        onClick={() => {
                          guardarPendiente({ tipo: "votar", mascotaId: p.id, nombre: p.nombre, volver: `/m/${p.id}` });
                          navigate("/login");
                        }}
                      >
                        Ya tengo cuenta
                      </button>
                    </p>
                  )}
                </div>
              )}
            </div>
          </article>
        )}

        <div className="mt-6 rounded-2xl border border-pp-border bg-white p-5 text-center">
          <p className="font-semibold text-pp-text">{TEXTOS.anotateVos}</p>
          <p className="mt-1 text-sm text-pp-muted">{TEXTOS.premio}</p>
          {/* Con cuenta va directo a anotarla; sin cuenta, primero las bases */}
          <Link to={p?.logueado ? LINK_ANOTAR : "/concurso"} className="mt-3 inline-flex min-h-11 items-center rounded-xl border border-pp-green/40 px-5 text-sm font-bold text-pp-green hover:bg-pp-mint/40">
            {p?.logueado ? "Anotar a mi mascota" : "Cómo participar"}
          </Link>
        </div>
      </main>
    </ConBarraApp>
  );
}
