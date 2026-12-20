// Tipo de servicio de un negocio (PM 18/11: negocios en Explorar junto a los cuidadores).
// La misma lista y la misma deducción están en convex/businesses.ts (tipoDeServicioNegocio): si cambiás una, cambiá la otra.

export type TipoServicioNegocio = "paseo" | "guarderia" | "visita" | "entrenamiento" | "peluqueria" | "veterinaria" | "otro";
export type Modalidad = "diurna" | "noche";

/** Opciones del select del panel. Las cuatro primeras son las de los cuidadores y salen en los chips de Explorar. */
export const OPCIONES_TIPO_SERVICIO: { value: string; label: string; tipo: TipoServicioNegocio; modalidad?: Modalidad }[] = [
  { value: "paseo", label: "Paseo", tipo: "paseo" },
  { value: "guarderia-diurna", label: "Guardería por día", tipo: "guarderia", modalidad: "diurna" },
  { value: "guarderia-noche", label: "Guardería por noche (pensionado)", tipo: "guarderia", modalidad: "noche" },
  { value: "visita", label: "Visita a domicilio", tipo: "visita" },
  { value: "entrenamiento", label: "Entrenamiento", tipo: "entrenamiento" },
  { value: "peluqueria", label: "Peluquería y baño", tipo: "peluqueria" },
  { value: "veterinaria", label: "Veterinaria", tipo: "veterinaria" },
  { value: "otro", label: "Otro", tipo: "otro" },
];

export const valorTipo = (tipo: TipoServicioNegocio, modalidad?: Modalidad) =>
  tipo === "guarderia" ? `guarderia-${modalidad ?? "diurna"}` : tipo;

export const opcionDeValor = (value: string) => OPCIONES_TIPO_SERVICIO.find((o) => o.value === value) ?? OPCIONES_TIPO_SERVICIO[7];

/** Nombre corto para tarjetas: "Paseo", "Guardería", "Peluquería"... */
export const NOMBRE_TIPO: Record<TipoServicioNegocio, string> = {
  paseo: "Paseo",
  guarderia: "Guardería",
  visita: "Visita",
  entrenamiento: "Entrenamiento",
  peluqueria: "Peluquería",
  veterinaria: "Veterinaria",
  otro: "Otros servicios",
};

const sinTildes = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function tipoDeServicioNegocio(
  s: { name: string; description?: string; tipo?: TipoServicioNegocio; modalidad?: Modalidad },
  businessType: string
): { tipo: TipoServicioNegocio; modalidad?: Modalidad } {
  if (s.tipo) return s.tipo === "guarderia" ? { tipo: "guarderia", modalidad: s.modalidad ?? "diurna" } : { tipo: s.tipo };
  const t = sinTildes(`${s.name} ${s.description ?? ""}`);
  if (/\bpase|caminata/.test(t)) return { tipo: "paseo" };
  if (/pension|noche|noctur|alojam|hosped|estadia|hotel/.test(t)) return { tipo: "guarderia", modalidad: "noche" };
  if (/guarder|pasar el dia|por dia|daycare|jornada|medio dia/.test(t)) return { tipo: "guarderia", modalidad: "diurna" };
  if (/adiestr|entren|educacion|obediencia/.test(t)) return { tipo: "entrenamiento" };
  if (/veterin|consulta|vacun|clinica|castrac|desparasit/.test(t)) return { tipo: "veterinaria" };
  if (/pelu|bano|corte|grooming|estetica|deslanad/.test(t)) return { tipo: "peluqueria" };
  if (/visita/.test(t)) return { tipo: "visita" };
  switch (businessType) {
    case "hotel": return { tipo: "guarderia", modalidad: "noche" };
    case "kennel":
    case "daycare": return { tipo: "guarderia", modalidad: "diurna" };
    case "trainer": return { tipo: "entrenamiento" };
    case "groomer": return { tipo: "peluqueria" };
    case "vet": return { tipo: "veterinaria" };
    default: return { tipo: "otro" };
  }
}
