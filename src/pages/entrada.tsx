import { Link, useNavigate } from "react-router";
import { Check, Clock, Home, Route } from "lucide-react";
import { PawLogo } from "@/components/shared/paw-logo";
import { FotoPortada } from "@/components/shared/foto-portada";

/** localStorage key: remembers that this device chose "Buscar servicios" so the app opens straight in Explorar. */
export const ENTRY_CHOICE_KEY = "pp_entry_choice";

const SHORTCUTS = [
  { code: "paseo", label: "Paseo", Icon: Route, bg: "bg-[#EAF5F1]", fg: "text-pp-green" },
  { code: "guarderia", label: "Guardería", Icon: Home, bg: "bg-[#F5EFE0]", fg: "text-[#8A5A12]" },
  { code: "visita", label: "Visita", Icon: Clock, bg: "bg-[#EEF1FA]", fg: "text-[#3B4FA0]" },
];

/**
 * Entry screen for logged-out visitors: one screen, two clear choices.
 * Rediseño 11/2026 (skill mobile-app-ui-design): botones en la zona del pulgar,
 * accesos directos por servicio (un toque y Explorar ya filtrado) y dos señales de confianza.
 * The long marketing landing lives at /conoce-pawpal.
 */
export default function EntradaPage() {
  const navigate = useNavigate();

  const goSearch = (servicio?: string) => {
    try {
      localStorage.setItem(ENTRY_CHOICE_KEY, "buscar");
    } catch {
      // Private mode or blocked storage: the choice just isn't remembered
    }
    navigate(servicio ? `/explorar?servicio=${servicio}` : "/explorar");
  };

  return (
    <div
      className="flex min-h-[100dvh] flex-col bg-white text-pp-text"
      style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <header className="mx-auto flex w-full max-w-[1200px] items-center justify-between px-4 py-4 md:px-8 md:py-6">
        <PawLogo size="md" linkTo="" className="text-pp-text" />
        <Link
          to="/login"
          className="inline-flex h-11 items-center px-1 text-[15px] font-bold text-pp-green md:h-10 md:rounded-full md:border md:border-pp-border md:px-5 md:text-sm md:font-medium md:text-pp-text md:hover:border-pp-text"
        >
          Ingresar
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col px-4 md:flex-row-reverse md:items-center md:gap-14 md:px-8 md:pb-12">
        <div className="relative w-full overflow-hidden rounded-3xl bg-pp-bg md:flex-1 md:rounded-[32px]">
          <FotoPortada
            alt="Cuidadora paseando a un perro"
            sizes="(min-width: 768px) 560px, 100vw"
            className="aspect-[16/10] h-full w-full object-cover md:aspect-[4/5] md:max-h-[560px]"
          />
        </div>

        <div className="flex flex-1 flex-col gap-6 pt-6 md:flex-1 md:gap-7 md:pt-0">
          <div className="flex flex-col gap-2">
            <h1 className="text-[28px] font-bold leading-[1.15] tracking-[-0.02em] md:text-[3.4rem] md:leading-[1.08]">
              Cuidado para tu mascota, cerca tuyo.
            </h1>
            <p className="max-w-[30rem] text-[15px] leading-relaxed text-pp-muted md:text-lg">
              Paseos, guardería y visitas con gente de tu barrio.
            </p>
          </div>

          {/* Accesos directos: un toque y Explorar ya filtrado */}
          <div className="flex flex-col gap-3">
            <span className="text-[13px] font-bold uppercase tracking-[0.04em] text-pp-muted">¿Qué necesitás?</span>
            <div className="grid grid-cols-3 gap-2 md:max-w-md">
              {SHORTCUTS.map(({ code, label, Icon, bg, fg }) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => goSearch(code)}
                  className={`flex flex-col items-center gap-2 rounded-2xl px-2 py-4 transition-transform active:scale-[0.98] ${bg}`}
                >
                  <Icon className={`h-6 w-6 ${fg}`} strokeWidth={2} />
                  <span className="text-[15px] font-bold text-pp-text">{label}</span>
                </button>
              ))}
            </div>
          </div>

          <ul className="flex flex-col gap-2 text-[13px] font-medium text-pp-text/80">
            <li className="flex items-center gap-2">
              <Check className="h-4 w-4 shrink-0 text-pp-green" strokeWidth={2.5} />
              Ves perfil, fotos y precios antes de reservar
            </li>
            <li className="flex items-center gap-2">
              <Check className="h-4 w-4 shrink-0 text-pp-green" strokeWidth={2.5} />
              Le escribís al cuidador por el chat de la app
            </li>
          </ul>

          {/* Acciones abajo, en la zona del pulgar */}
          <div className="sticky bottom-0 -mx-4 mt-auto flex flex-col gap-2 bg-white px-4 pb-4 pt-3 shadow-[0_-8px_24px_rgba(4,36,28,0.06)] md:static md:mx-0 md:mt-0 md:flex-row md:gap-3 md:bg-transparent md:p-0 md:shadow-none">
            <button
              type="button"
              onClick={() => goSearch()}
              className="flex h-14 items-center justify-center rounded-full bg-pp-green px-8 text-[17px] font-bold text-white shadow-lg shadow-pp-green/20 transition-colors hover:bg-pp-dark active:scale-[0.99]"
            >
              Buscar cuidadores
            </button>
            <Link
              to="/signup/sitter"
              className="flex h-12 items-center justify-center rounded-full px-8 text-[15px] font-bold text-pp-text transition-colors hover:bg-pp-bg md:h-14 md:border-[1.5px] md:border-pp-text"
            >
              Quiero ser cuidador
            </Link>
          </div>

          <Link
            to="/conoce-pawpal"
            className="hidden text-sm font-medium text-pp-text underline underline-offset-4 md:inline md:self-start"
          >
            Cómo funciona PawPal
          </Link>
        </div>
      </main>
    </div>
  );
}
