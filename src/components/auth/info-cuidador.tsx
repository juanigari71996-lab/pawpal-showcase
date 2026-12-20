// Lo que un cuidador quiere saber antes de dar sus datos (versión 23/11, ítem 13 · CUIDADOR-2):
// cuánto se cobra, que PawPal no cobra comisión, cómo le pagan y qué necesita para aparecer.
// Se muestra en el registro de cuidador (/signup/sitter) y en /become-sitter.
import { BadgeDollarSign, Wallet, Tag, Camera } from "lucide-react";
import { cn } from "@/lib/utils";

/** La frase decidida para la comisión; es la misma en la landing, Ayuda y el registro. */
export const SIN_COMISION = "Hoy PawPal no cobra comisión: el cuidador cobra el 100 %.";

// Precios de referencia de Buenos Aires: los mismos que muestra Mis Servicios (MARKET_DATA en src/pages/sitter/services.tsx).
const LINEAS = [
  { icon: BadgeDollarSign, titulo: "Sin comisión", texto: SIN_COMISION },
  {
    icon: Wallet,
    titulo: "Te pagan directo a vos",
    texto: "El dueño te paga en efectivo, por alias, con tu link de Mercado Pago o en USDT, y te sube el comprobante a la app. PawPal no toca la plata.",
  },
  {
    icon: Tag,
    titulo: "Vos ponés tu precio",
    texto: "Como referencia, en Buenos Aires un paseo de 1 hora se cobra entre ARS 8.000 y 12.000, y una noche de guardería entre ARS 15.000 y 25.000.",
  },
  {
    icon: Camera,
    titulo: "Para aparecer en Explorar",
    texto: "Tu foto, unas líneas sobre vos y un servicio con su precio. Registrarte es gratis.",
  },
];

export function InfoCuidador({ className }: { className?: string }) {
  return (
    <section aria-label="Cómo funciona para cuidadores" className={cn("rounded-2xl border border-pp-mint bg-pp-mint/30 p-4", className)}>
      <ul className="space-y-3">
        {LINEAS.map(({ icon: Icon, titulo, texto }) => (
          <li key={titulo} className="flex items-start gap-3 text-left">
            <span className="mt-0.5 shrink-0 rounded-lg bg-white p-1.5">
              <Icon className="h-4 w-4 text-pp-green" aria-hidden />
            </span>
            <span className="min-w-0 text-[13.5px] leading-snug text-pp-text">
              <strong className="block font-semibold">{titulo}</strong>
              <span className="text-slate-600">{texto}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
