import { MessageCircle, Heart } from "lucide-react";
import type { Pendiente } from "@/lib/pendiente";
import { primerNombre } from "@/lib/pendiente";

/**
 * En el registro y en "Entrar": recuerda qué quería hacer la persona en el perfil del cuidador
 * y que se termina solo después de crear la cuenta (23/11, ítem 1, DUENO-1). También el voto o la inscripción de
 * La mascota del verano.
 */
export function AvisoPendiente({ pendiente, modo }: { pendiente: Pendiente; modo: "registro" | "entrar" }) {
  const nombre = primerNombre(pendiente.nombre) || "la persona que elegiste";
  const escribir = pendiente.tipo === "escribir";
  const Icono = escribir ? MessageCircle : Heart;
  const cuando = modo === "registro" ? "Cuando termines" : "Cuando entres";
  // La mascota del verano (21/12 al 31/1): el voto o la inscripción que quedó sin cuenta
  const accion = pendiente.tipo === "votar"
    ? `${cuando}, queda tu voto para ${pendiente.nombre?.trim() || "esa mascota"}.`
    : pendiente.tipo === "anotar"
    ? `${cuando}, cargás a tu mascota con una foto y la anotás en el concurso.`
    : escribir
    ? modo === "registro"
      ? `Cuando termines se abre el chat con ${nombre}, con tu mensaje listo para enviar.`
      : `Cuando entres se abre el chat con ${nombre}, con tu mensaje listo para enviar.`
    : modo === "registro"
      ? `Cuando termines, guardamos a ${nombre} en tus favoritos.`
      : `Cuando entres, guardamos a ${nombre} en tus favoritos.`;
  return (
    <div
      className="mb-5 flex items-start gap-3 rounded-2xl border border-emerald-200 bg-pp-mint p-3.5"
      data-qa="aviso-pendiente"
      role="status"
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white">
        <Icono className="h-4 w-4 text-pp-green" aria-hidden="true" />
      </span>
      <p className="text-sm leading-relaxed text-pp-text">{accion}</p>
    </div>
  );
}
