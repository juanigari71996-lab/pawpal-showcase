import { useEffect, useState } from "react";
import { useLocation } from "react-router";
import { useQuery } from "convex/react";
import { api } from "@convex/api";
import { ArrowLeft, AtSign, MapPin, MessageCircle, Navigation, Store } from "lucide-react";
import { PawLogo } from "@/components/shared/paw-logo";
import { cn } from "@/lib/utils";
import { useVolver } from "@/lib/volver";

// Aliados PawPal (PM 07/11/2026): la misma página para la web (pawpal.lat/aliados) y la app (desde Perfil y desde
// "Ver aliados" en cada banner de aliado). pawpal.lat/aliados#<slug> lleva directo a uno (el link que le manda el bot).

const serif = { fontFamily: "'Instrument Serif', serif" };
const rubroLindo = (r: string) => (r ? r.charAt(0).toUpperCase() + r.slice(1) : "");

function Boton({ href, icon: Icon, children }: { href: string; icon: typeof AtSign; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex h-10 items-center gap-1.5 rounded-full border border-pp-green/25 bg-white px-3.5 text-[13px] font-semibold text-pp-green transition hover:bg-pp-mint"
    >
      <Icon className="h-4 w-4" />
      {children}
    </a>
  );
}

export default function AliadosPage() {
  const aliados = useQuery(api.aliados.mostrar, {});
  const { hash } = useLocation();
  const elegido = decodeURIComponent(hash.replace(/^#/, ""));
  const [resaltado, setResaltado] = useState("");

  // Con #slug: baja hasta ese aliado y lo resalta un momento
  useEffect(() => {
    if (!aliados || !elegido) return;
    const el = document.getElementById(elegido);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setResaltado(elegido);
    const t = setTimeout(() => setResaltado(""), 2500);
    return () => clearTimeout(t);
  }, [aliados, elegido]);

  // Abierta directo (link del bot o de una historia), "Volver" lleva al inicio en vez de sacar de PawPal (#67)
  const volver = useVolver("/");

  return (
    <div className="min-h-[100dvh] text-pp-text" style={{ background: "linear-gradient(170deg, #FAF8F4 0%, #F5F0E8 45%, #EDE8DE 100%)" }}>
      <div className="mx-auto w-full max-w-3xl px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]">
        <header className="flex items-center justify-between gap-3 py-2">
          <button
            type="button"
            onClick={volver}
            aria-label="Volver"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-white/80 shadow-sm"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <PawLogo size="sm" linkTo="/" className="text-pp-text" />
          <span className="w-11" aria-hidden="true" />
        </header>

        <section className="pt-6">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-pp-green/70">Aliados PawPal</p>
          <h1 className="mt-2 text-[2.4rem] leading-[1.05] tracking-tight" style={serif}>
            Locales que <em className="text-pp-green">nos acompañan</em>
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-pp-text/70">
            Veterinarias, pet shops y peluquerías que se sumaron a PawPal. Pasá a conocerlos.
          </p>
        </section>

        <div className="mt-7 space-y-4">
          {aliados === undefined &&
            [0, 1].map((i) => <div key={i} className="h-64 animate-pulse rounded-3xl bg-white/60" aria-hidden="true" />)}

          {aliados?.length === 0 && (
            <div className="rounded-3xl border border-white bg-white/70 p-6 text-center">
              <Store className="mx-auto h-8 w-8 text-pp-green" />
              <p className="mt-3 text-[15px] font-semibold">Todavía no hay aliados publicados.</p>
              <p className="mt-1 text-[14px] text-pp-text/60">
                ¿Tenés una veterinaria o un pet shop? Escribinos a{" "}
                <a href="mailto:hola@pawpal.lat" className="font-semibold text-pp-green underline">
                  hola@pawpal.lat
                </a>
              </p>
            </div>
          )}

          {aliados?.map((a) => (
            <article
              key={a._id}
              id={a.slug}
              className={cn(
                "scroll-mt-24 overflow-hidden rounded-3xl border border-white bg-white shadow-sm transition-shadow",
                resaltado === a.slug && "ring-2 ring-pp-green shadow-lg"
              )}
            >
              <a href={a.link} target="_blank" rel="noopener noreferrer" className="relative block aspect-[3/1] bg-white">
                {a.imagen ? (
                  <img src={a.imagen} alt={a.nombre} loading="lazy" className="absolute inset-0 h-full w-full object-contain" />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center bg-pp-bg">
                    <Store className="h-10 w-10 text-pp-green" />
                  </div>
                )}
              </a>
              <div className="border-t border-pp-border/60 p-4 md:p-5">
                <h2 className="text-[17px] font-bold leading-tight">{a.nombre}</h2>
                <p className="mt-0.5 text-[14px] text-pp-muted">{[rubroLindo(a.rubro), a.barrio].filter(Boolean).join(" · ")}</p>
                {a.direccion && (
                  <p className="mt-2 flex items-start gap-1.5 text-[14px] text-pp-text/80">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-pp-green" />
                    <span>
                      {a.direccion}
                      {a.ciudad && a.ciudad !== "Buenos Aires" ? `, ${a.ciudad}` : ""}
                    </span>
                  </p>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  {a.instagram && (
                    <Boton href={a.instagram} icon={AtSign}>
                      Instagram
                    </Boton>
                  )}
                  {a.whatsapp && (
                    <Boton href={a.whatsapp} icon={MessageCircle}>
                      WhatsApp
                    </Boton>
                  )}
                  {a.maps && (
                    <Boton href={a.maps} icon={Navigation}>
                      Cómo llegar
                    </Boton>
                  )}
                  {!a.instagram && !a.whatsapp && !a.maps && (
                    <Boton href={a.link} icon={AtSign}>
                      Ver más
                    </Boton>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
