// "La mascota del verano" (21/12/2026 al 31/1/2027): qué es, cómo participar, el ranking de cada país y las bases.
// Pública (web y app). Reglas en convex/mascotaVerano.ts; textos en src/lib/mascota-verano.ts.
// 19/12 (PM): es también la pestaña "Concurso" de la app, con la barra de abajo, y se vota desde la lista.
// Votar pide cuenta (lo controla convex/mascotaVerano.ts:votar); sin cuenta, se crea y /continuar termina el voto.
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/api";
import { toast } from "sonner";
import { Camera, Check, Heart, Share2, Trophy } from "lucide-react";
import { PawLogo } from "@/components/shared/paw-logo";
import { ConBarraApp } from "@/components/shared/con-barra-app";
import { guardarPendiente } from "@/lib/pendiente";
import { BASES, NOMBRE_CONCURSO, PAIS_NOMBRE, TEXTOS, type Pais } from "@/lib/mascota-verano";
import { cn } from "@/lib/utils";

const serif = { fontFamily: "'Instrument Serif', serif" };

type Fila = { id: string; nombre: string; foto: string; ciudad: string; votos: number; puesto: number };

/** Votar sin salir de la lista. Sin cuenta: se guarda el voto pendiente, se crea la cuenta y /continuar lo termina. */
function BotonVotar({ f, logueado }: { f: Fila; logueado: boolean }) {
  const navigate = useNavigate();
  const votar = useMutation(api.mascotaVerano.votar);
  const [estado, setEstado] = useState<"" | "enviando" | "listo">("");

  const onVotar = async () => {
    if (!logueado) {
      guardarPendiente({ tipo: "votar", mascotaId: String(f.id), nombre: f.nombre, volver: "/concurso" });
      navigate("/signup/owner");
      return;
    }
    setEstado("enviando");
    try {
      const r: any = await votar({ id: String(f.id) });
      setEstado("listo");
      toast.success(r?.enRevision ? TEXTOS.enRevision(f.nombre) : r?.yaVotaste ? TEXTOS.yaVotaste(f.nombre) : TEXTOS.gracias(f.nombre));
    } catch (e: any) {
      setEstado("");
      toast.error(e?.data ?? (e instanceof Error ? e.message : "No pudimos guardar tu voto. Probá de nuevo."));
    }
  };

  if (estado === "listo") {
    return (
      <span className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full bg-pp-mint px-3 text-sm font-semibold text-pp-green">
        <Check className="h-4 w-4" aria-hidden /> Votaste
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={onVotar}
      disabled={estado === "enviando"}
      aria-label={`Votar a ${f.nombre}`}
      data-qa="votar-lista"
      className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full bg-pp-green px-3 text-sm font-bold text-white hover:bg-pp-dark disabled:opacity-60"
    >
      <Heart className="h-4 w-4" aria-hidden /> Votar
    </button>
  );
}

function Ranking({ pais, logueado, mias }: { pais: Pais; logueado: boolean; mias: Set<string> }) {
  const r = useQuery(api.mascotaVerano.ranking, { pais });
  if (r === undefined) return <div className="h-40 animate-pulse rounded-2xl bg-white" />;
  if (r.filas.length === 0) {
    return (
      <p className="rounded-2xl border border-pp-border bg-white p-6 text-center text-sm text-pp-muted">
        {r.abierto ? `Todavía no hay mascotas de ${PAIS_NOMBRE[pais]}. ¡Anotá la tuya primero!` : TEXTOS.fechas}
      </p>
    );
  }
  return (
    <ol className="grid gap-2">
      {r.filas.map((f) => (
        <li key={f.id} className="flex items-center gap-2 rounded-2xl border border-pp-border bg-white p-2.5 hover:border-pp-green/50">
          <Link to={`/m/${f.id}`} className="flex min-w-0 flex-1 items-center gap-3">
            <span className={cn("w-7 text-center text-sm font-extrabold", f.puesto <= 3 ? "text-pp-green" : "text-pp-muted")}>{f.puesto}</span>
            <img src={f.foto} alt="" className="h-12 w-12 shrink-0 rounded-xl object-cover" loading="lazy" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-bold text-pp-text">{f.nombre}</span>
              <span className="block truncate text-xs text-pp-muted">{f.ciudad}</span>
            </span>
            <span className="inline-flex items-center gap-1 text-sm font-bold text-pp-text">
              <Heart className="h-4 w-4 text-pp-green" aria-hidden />
              {f.votos}
            </span>
          </Link>
          {r.abierto && !mias.has(String(f.id)) && <BotonVotar f={f as Fila} logueado={logueado} />}
        </li>
      ))}
    </ol>
  );
}

export default function ConcursoPage() {
  const navigate = useNavigate();
  const estado = useQuery(api.mascotaVerano.miEstado, {});
  const [pais, setPais] = useState<Pais>("AR");
  // Las propias no se votan (el servidor tampoco lo deja): sin botón en la lista
  const mias = new Set<string>(
    (estado?.mascotas ?? []).flatMap((m: any) => (m.inscripcion ? [String(m.inscripcion.id)] : []))
  );

  const onParticipar = () => {
    if (estado?.logueado) {
      navigate("/owner/pets?concurso=1");
      return;
    }
    guardarPendiente({ tipo: "anotar" });
    navigate("/signup/owner");
  };

  const pasos = [
    { icono: Camera, titulo: "Anotala", texto: "Cargá a tu mascota con una foto y anotala desde Mis mascotas." },
    { icono: Share2, titulo: "Compartí su página", texto: "Mandala por WhatsApp y subila a tus historias." },
    { icono: Heart, titulo: "Juntá votos", texto: "Cada persona vota con su cuenta de PawPal, gratis." },
  ];

  return (
    <ConBarraApp>
      <header className="border-b border-pp-border bg-white" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center gap-3">
          <PawLogo size="sm" linkTo="/" className="text-pp-text" />
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-8 space-y-10">
        <section className="text-center">
          <p className="text-xs font-bold uppercase tracking-wide text-pp-green">Concurso para dueños</p>
          <h1 className="mt-1 text-5xl text-pp-text leading-tight" style={serif}>
            {NOMBRE_CONCURSO}
          </h1>
          <p className="mx-auto mt-3 max-w-lg text-pp-muted">{TEXTOS.bajada}</p>
          <p className="mt-2 text-sm font-semibold text-pp-text">{TEXTOS.fechas}</p>
          {estado?.abierto !== false && (
            <button
              type="button"
              onClick={onParticipar}
              className="mt-5 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-pp-green px-6 text-base font-bold text-white hover:bg-pp-dark"
            >
              Anotar a mi mascota
            </button>
          )}
        </section>

        <section className="grid gap-3 sm:grid-cols-3">
          {pasos.map((p, i) => (
            <div key={p.titulo} className="rounded-2xl border border-pp-border bg-white p-4">
              <p.icono className="h-5 w-5 text-pp-green" aria-hidden />
              <p className="mt-2 font-bold text-pp-text">
                {i + 1}. {p.titulo}
              </p>
              <p className="mt-1 text-sm text-pp-muted">{p.texto}</p>
            </div>
          ))}
        </section>

        <section>
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-xl font-bold text-pp-text">
              <Trophy className="h-5 w-5 text-pp-green" aria-hidden /> Las más votadas
            </h2>
            <div className="inline-flex rounded-full border border-pp-border bg-white p-1" role="tablist">
              {(["AR", "UY"] as Pais[]).map((x) => (
                <button
                  key={x}
                  type="button"
                  role="tab"
                  aria-selected={pais === x}
                  onClick={() => setPais(x)}
                  className={cn("rounded-full px-3 py-1 text-sm font-semibold", pais === x ? "bg-pp-green text-white" : "text-pp-muted")}
                >
                  {PAIS_NOMBRE[x]}
                </button>
              ))}
            </div>
          </div>
          <Ranking pais={pais} logueado={!!estado?.logueado} mias={mias} />
          <p className="mt-2 text-xs text-pp-muted">{TEXTOS.premio}</p>
        </section>

        <section id="bases" className="rounded-2xl border border-pp-border bg-white p-5">
          <h2 className="text-xl font-bold text-pp-text">Bases y condiciones</h2>
          <div className="mt-4 space-y-5">
            {BASES.map((b, i) => (
              <div key={b.titulo}>
                <h3 className="font-bold text-pp-text">
                  {i + 1}. {b.titulo}
                </h3>
                <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-pp-muted">
                  {b.items.map((it) => (
                    <li key={it}>{it}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      </main>
    </ConBarraApp>
  );
}
