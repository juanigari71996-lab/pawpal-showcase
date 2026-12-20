import { useCallback, useEffect, useMemo } from "react";
import { Link, useSearchParams } from "react-router";
import { useMutation } from "convex/react";
import { api } from "@convex/api";
import { Search, MessageCircle, CalendarCheck, House, Cat, Clock, MapPin, BadgeDollarSign, Heart, AtSign, Mail, Wallet } from "lucide-react";
import { PawLogo } from "@/components/shared/paw-logo";
import googlePlayBadge from "@assets/badges/google-play-es.png";
import { FotoPortada } from "@/components/shared/foto-portada";
import { leerOrigen, linkAppStore, linkGooglePlay, origenDeLlegada, primeraVezHoy, type EventoOrigen, type Origen } from "@/lib/origen";
import { esIosViejo } from "@/lib/ios-viejo";

// Landing de los volantes y afiches (pedido de PM, 05/11/2026): qué es PawPal, en corto, y dónde bajar la app.
// Llegan por pawpal.lat/qr/<pieza>, que redirige acá con utm_source=afiche&utm_medium=qr&utm_campaign=<pieza>.
const GOOGLE_PLAY_URL = "https://play.google.com/store/apps/details?id=lat.pawpal.app";
// El botón de App Store aparece el día que Apple apruebe la app: se pasa APP_STORE_APROBADA a true (script
// SUBIR-APP-STORE.vbs en el PC) y se sube la web. Hasta entonces no se muestra.
const APP_STORE_APROBADA = true;
const APP_STORE_URL = "https://apps.apple.com/app/id6830176491";
// Badge oficial de Apple (es-MX, assets/badges/app-store-es.svg). 48px = mismo alto visible que el PNG de Google Play
// (64px con margen transparente). Si el archivo no está, se usa un botón de texto.
const appStoreBadge = Object.values(
  import.meta.glob<string>("@assets/badges/app-store-es.svg", { eager: true, import: "default" }),
)[0];

const serif = { fontFamily: "'Instrument Serif', serif" };

type Contar = (evento: EventoOrigen) => void;

/**
 * Guarda de dónde vino la persona (la primera vez) para contar registros por volante, afiche o anuncio,
 * y suma la visita al contador del día de esa campaña (convex/origen.ts, una vez por día por navegador).
 * Devuelve el origen de esta visita y `contar` para los clics.
 */
function useOrigenBienvenido(): { origen: Origen | null; contar: Contar } {
  const [params] = useSearchParams();
  const sumar = useMutation(api.origen.contar);
  // Con utm_* o ?poster=, esa campaña; sin utm pero con fbclid (clic desde Facebook o Instagram), meta / fbclid / bienvenido.
  const desdeUrl = useMemo(() => origenDeLlegada("/bienvenido", params), [params]);
  const poster = params.get("poster");
  const origen = desdeUrl ?? leerOrigen();

  const contar = useCallback<Contar>(
    (evento) => {
      if (!primeraVezHoy(desdeUrl, evento)) return;
      void sumar({ source: desdeUrl?.source ?? null, medium: desdeUrl?.medium ?? null, campaign: desdeUrl?.campaign ?? null, evento }).catch(() => {});
    },
    [desdeUrl, sumar],
  );

  useEffect(() => {
    if (desdeUrl) {
      try {
        if (poster) localStorage.setItem("pawpal_poster_source", poster);
        if (!localStorage.getItem("pawpal_origen")) {
          localStorage.setItem("pawpal_origen", JSON.stringify({ ...desdeUrl, landing: "/bienvenido", at: new Date().toISOString() }));
        }
      } catch {}
    }
    contar("visita");
  }, [desdeUrl, poster, contar]);

  return { origen, contar };
}

function Bullet({ icon: Icon, children }: { icon: typeof Search; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span className="mt-0.5 shrink-0 rounded-lg bg-pp-mint p-1.5">
        <Icon className="h-4 w-4 text-pp-green" />
      </span>
      <span className="text-[15px] leading-snug text-pp-text/80">{children}</span>
    </li>
  );
}

function Duenos({ contar }: { contar: Contar }) {
  return (
    <section className="rounded-3xl bg-white/70 border border-white p-6 shadow-sm">
      <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-pp-green/70">Para dueños</p>
      <h2 className="mt-2 text-[2rem] leading-[1.05] text-pp-text" style={serif}>
        Cuando viajás, <em className="text-pp-green">que se quede con alguien del barrio.</em>
      </h2>
      <ul className="mt-5 space-y-3">
        <Bullet icon={House}>Guardería en una casa, no en un galpón.</Bullet>
        <Bullet icon={Cat}>Gatos: alguien va a tu casa y él no se mueve de su lugar.</Bullet>
        <Bullet icon={MessageCircle}>Ves su perfil y chateás antes de reservar.</Bullet>
      </ul>
      <Link
        to="/search"
        onClick={() => contar("clic_buscar")}
        className="mt-6 flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-pp-green text-[16px] font-bold text-white transition hover:shadow-lg hover:shadow-pp-green/20"
      >
        <Search className="h-[18px] w-[18px] opacity-80" />
        Buscar cuidador
      </Link>
    </section>
  );
}

function Cuidadores({ contar }: { contar: Contar }) {
  return (
    <section className="rounded-3xl bg-pp-green p-6 text-white shadow-sm">
      <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-white/70">Se buscan cuidadores</p>
      <h2 className="mt-2 text-[2rem] leading-[1.05]" style={serif}>
        Ganá plata cuidando mascotas <em className="text-pp-mint">en tu barrio.</em>
      </h2>
      <ul className="mt-5 space-y-3">
        {[
          { icon: MapPin, text: "Tu horario, tu zona y tu precio: paseos, guardería en tu casa o visitas." },
          { icon: BadgeDollarSign, text: "Hoy PawPal no cobra comisión: el cuidador cobra el 100 %." },
          { icon: Wallet, text: "Te pagan directo a vos: efectivo, alias, link de Mercado Pago o USDT." },
          { icon: Clock, text: "Registrarte es gratis y lleva unos minutos. Para aparecer: tu foto, unas líneas sobre vos y tus precios." },
        ].map(({ icon: Icon, text }) => (
          <li key={text} className="flex items-start gap-3">
            <span className="mt-0.5 shrink-0 rounded-lg bg-white/15 p-1.5">
              <Icon className="h-4 w-4 text-white" />
            </span>
            <span className="text-[15px] leading-snug text-white/90">{text}</span>
          </li>
        ))}
      </ul>
      <Link
        to="/signup/sitter"
        onClick={() => contar("clic_cuidador")}
        className="mt-6 flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-white text-[16px] font-bold text-pp-green transition hover:shadow-lg"
      >
        <Heart className="h-[18px] w-[18px] opacity-70" />
        Quiero ser cuidador
      </Link>
    </section>
  );
}

export default function BienvenidoPage() {
  const { origen, contar } = useOrigenBienvenido();
  const [params] = useSearchParams();
  // El frente del volante (cuidadores) muestra primero el bloque de cuidadores; el resto, primero el de dueños.
  const cuidadorPrimero = /cuidador/i.test(params.get("utm_campaign") ?? params.get("poster") ?? "");
  // Ítem 29 (23/11, #75): iPhone con iOS 14 o anterior, donde la app no se puede instalar
  const iosViejo = useMemo(() => esIosViejo(), []);

  return (
    <div className="min-h-[100dvh] text-pp-text" style={{ background: "linear-gradient(170deg, #FAF8F4 0%, #F5F0E8 45%, #EDE8DE 100%)" }}>
      <div className="mx-auto w-full max-w-md px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]">
        <header className="flex items-center justify-between">
          <PawLogo size="sm" linkTo="/" className="text-pp-text" />
          <span className="text-[11px] font-medium text-pp-text/40">Buenos Aires · Montevideo</span>
        </header>

        {/* Arriba */}
        <section className="pt-8">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-pp-green/70">Para tu perro o tu gato</p>
          <h1 className="mt-3 text-[2.75rem] leading-[1] tracking-tight" style={serif}>
            Una persona, <em className="text-pp-green">no un lugar.</em>
          </h1>
          <p className="mt-4 text-[16px] leading-relaxed text-pp-text/70">
            PawPal te conecta con cuidadores de tu barrio para paseos, guardería en su casa o cuidado en la tuya. Los
            conocés antes de reservar.
          </p>
          {iosViejo ? (
            <div className="mt-6 rounded-2xl bg-white p-4 shadow-sm" data-qa="ios-viejo">
              <p className="text-[15px] font-bold text-pp-text">Tu iPhone no admite la app, pero podés usar PawPal desde la web</p>
              <p className="mt-1.5 text-[14px] leading-relaxed text-pp-text/70">
                La app pide iOS 15 o más. En la web tenés lo mismo: buscar, escribirle al cuidador y reservar. Para tenerla
                a mano, abrí pawpal.lat en Safari, tocá Compartir y después "Agregar a inicio".
              </p>
              <Link
                to="/"
                className="mt-4 flex h-12 w-full items-center justify-center rounded-2xl bg-pp-green text-[16px] font-bold text-white"
              >
                Usar PawPal en la web
              </Link>
            </div>
          ) : (<>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <a
              href={linkGooglePlay(GOOGLE_PLAY_URL, origen)}
              onClick={() => contar("clic_google_play")}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Disponible en Google Play"
              className="block"
            >
              {/* El PNG oficial trae margen transparente alrededor: el -ml lo alinea con el texto. */}
              <img src={googlePlayBadge} alt="Disponible en Google Play" className="-ml-[10px] h-[64px] w-auto" />
            </a>
            {APP_STORE_APROBADA && (
              <a
                href={linkAppStore(APP_STORE_URL, origen)}
                onClick={() => contar("clic_app_store")}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Descargalo en el App Store"
                className="block"
              >
                {appStoreBadge ? (
                  <img src={appStoreBadge} alt="Descargalo en el App Store" className="h-[48px] w-auto" />
                ) : (
                  <span className="inline-flex h-[44px] items-center rounded-lg bg-black px-4 text-sm font-semibold text-white">Descargalo en el App Store</span>
                )}
              </a>
            )}
          </div>
          <Link to="/" className="mt-3 inline-block text-[14px] font-semibold text-pp-green underline-offset-4 hover:underline">
            o seguí desde la web
          </Link>
          </>)}
          <div className="mt-7 overflow-hidden rounded-3xl shadow-xl shadow-pp-green/10">
            <FotoPortada alt="Una cuidadora con un perro" className="aspect-[4/3] w-full object-cover" />
          </div>
        </section>

        {/* Cómo funciona */}
        <section className="pt-10">
          <h2 className="text-[1.9rem] leading-tight" style={serif}>
            Cómo <em className="text-pp-green">funciona</em>
          </h2>
          <ol className="mt-5 space-y-4">
            {[
              { icon: Search, title: "Buscás cerca tuyo.", text: "Mirás perfiles con zona, servicios y precio." },
              { icon: MessageCircle, title: "Chateás antes de reservar.", text: "Le contás sus mañas y, si querés, se conocen." },
              { icon: CalendarCheck, title: "Reservás y te quedás tranquilo.", text: "Por el chat te puede mandar novedades mientras no estás." },
            ].map(({ icon: Icon, title, text }, i) => (
              <li key={title} className="flex gap-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-pp-green text-white">
                  <Icon className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-[15px] font-bold">
                    {i + 1}. {title}
                  </p>
                  <p className="text-[15px] leading-snug text-pp-text/70">{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <div className="space-y-5 pt-10">
          {cuidadorPrimero ? (
            <>
              <Cuidadores contar={contar} />
              <Duenos contar={contar} />
            </>
          ) : (
            <>
              <Duenos contar={contar} />
              <Cuidadores contar={contar} />
            </>
          )}
        </div>

        <footer className="mt-10 space-y-2 border-t border-pp-text/10 pt-6 text-[13px] text-pp-text/60">
          <a href="https://instagram.com/pawpal.lat" target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 hover:text-pp-green">
            <AtSign className="h-4 w-4" /> @pawpal.lat
          </a>
          <a href="mailto:soporte@pawpal.lat" className="flex items-center gap-2 hover:text-pp-green">
            <Mail className="h-4 w-4" /> soporte@pawpal.lat
          </a>
          <p>Buenos Aires y Montevideo</p>
        </footer>
      </div>
    </div>
  );
}
