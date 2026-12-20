/**
 * Canonical service taxonomy for PawPal.
 * These are the ONLY service types in the app. Users pick from this list.
 *
 * Only "guarderia" has subcategories. Everything else is flat.
 */

export type BookingMode = "single_datetime" | "date_with_time_range" | "full_day" | "date_range";

export interface ServiceTypeConfig {
  name: string;
  description: string;
  bookingMode: BookingMode;
  subcategories?: { code: string; name: string; bookingMode: BookingMode }[];
}

export const SERVICE_TYPES: Record<string, ServiceTypeConfig> = {
  guarderia: {
    name: "Guardería",
    description: "Tu mascota se queda con el cuidador. Elegí la modalidad.",
    bookingMode: "date_range",
    subcategories: [
      { code: "noche", name: "Por noche", bookingMode: "date_range" },
      // "Por día": se elige el día, sin horario (lo que el cuidador ofrece es el día, no horas).
      { code: "diurna", name: "Diurna", bookingMode: "full_day" },
      { code: "domicilio", name: "A domicilio", bookingMode: "date_range" },
    ],
  },
  paseo: {
    name: "Paseo",
    description: "Sacamos a tu mascota a caminar y jugar al aire libre.",
    bookingMode: "single_datetime",
  },
  visita: {
    name: "Alimentación / visita",
    description: "Vamos a tu casa a alimentar, darle agua y hacerle compañía a tu mascota.",
    bookingMode: "single_datetime",
  },
  entrenamiento: {
    name: "Entrenamiento",
    description: "Sesiones de adiestramiento y educación para tu mascota.",
    bookingMode: "single_datetime",
  },
};

/** Canonical list of service type codes */
export const SERVICE_TYPE_CODES = Object.keys(SERVICE_TYPES) as string[];

/** Canonical list for display (Guardería first — top product) */
export const SERVICE_TYPE_LIST = Object.entries(SERVICE_TYPES).map(([code, config]) => ({
  code,
  ...config,
}));

/** Get display name for a service type slug. Handles old codes too. */
export function getServiceName(slug: string, subcategory?: string): string {
  // Handle old codes
  const mapped = OLD_TO_NEW[slug];
  if (mapped) {
    const base = SERVICE_TYPES[mapped.type]?.name ?? slug;
    if (mapped.subcategory) {
      const sub = SERVICE_TYPES[mapped.type]?.subcategories?.find(s => s.code === mapped.subcategory);
      return sub ? `${base} — ${sub.name}` : base;
    }
    return base;
  }
  const config = SERVICE_TYPES[slug];
  if (!config) return slug;
  if (subcategory) {
    const sub = config.subcategories?.find(s => s.code === subcategory);
    return sub ? `${config.name} — ${sub.name}` : config.name;
  }
  return config.name;
}

/** Get booking mode for a service type. Falls back to single_datetime. */
export function getBookingMode(slug: string, subcategory?: string): BookingMode {
  const config = SERVICE_TYPES[slug];
  if (!config) return "single_datetime";
  if (subcategory) {
    const sub = config.subcategories?.find(s => s.code === subcategory);
    return sub?.bookingMode ?? config.bookingMode;
  }
  return config.bookingMode;
}

/** Map old service type codes → new canonical */
export const OLD_TO_NEW: Record<string, { type: string; subcategory?: string }> = {
  walking: { type: "paseo" },
  visit: { type: "visita" },
  home_visit: { type: "visita" },
  home_care: { type: "guarderia", subcategory: "domicilio" },
  daycare: { type: "guarderia", subcategory: "diurna" },
  overnight: { type: "guarderia", subcategory: "noche" },
  boarding: { type: "guarderia", subcategory: "noche" },
  training: { type: "entrenamiento" },
};

/**
 * Duration choices per service type, shown as a dropdown when a sitter creates a service.
 * For guardería the choice is also the modality, so it carries the subcategory.
 */
export const DURATION_OPTIONS: Record<string, { label: string; subcategory?: "noche" | "diurna" | "domicilio" }[]> = {
  guarderia: [
    { label: "Por día", subcategory: "diurna" },
    { label: "Por noche", subcategory: "noche" },
    { label: "Por noche, en casa del dueño", subcategory: "domicilio" },
  ],
  paseo: [{ label: "30 min" }, { label: "45 min" }, { label: "1 hora" }, { label: "2 horas" }],
  visita: [{ label: "30 min" }, { label: "45 min" }, { label: "1 hora" }],
  entrenamiento: [{ label: "45 min" }, { label: "1 hora" }, { label: "1 hora y media" }],
};

/**
 * Modo de reserva de un servicio guardado, con su subcategoría y aceptando los códigos viejos.
 * Es la única fuente para saber qué se le pregunta al dueño y cómo se cobra:
 * "date_range" se cobra por noche; el resto, por servicio.
 */
export function bookingModeForService(service?: { type?: string; subcategory?: string } | null): BookingMode {
  if (!service?.type) return "single_datetime";
  const mapped = OLD_TO_NEW[service.type];
  const type = mapped?.type ?? service.type;
  const subcategory = service.subcategory ?? mapped?.subcategory;
  return getBookingMode(type, subcategory);
}

/**
 * Dónde ocurre el servicio según la modalidad: la guardería por noche o por día es en la casa del
 * cuidador; el cuidado por noche en casa del dueño y las visitas, en la casa del dueño. Paseo y
 * entrenamiento arrancan en la casa del dueño (el cuidador lo busca ahí).
 */
export function serviceLocationForService(
  service?: { type?: string; subcategory?: string } | null
): "owner_home" | "sitter_home" {
  if (!service?.type) return "owner_home";
  const mapped = OLD_TO_NEW[service.type];
  const type = mapped?.type ?? service.type;
  const subcategory = service.subcategory ?? mapped?.subcategory;
  if (type === "guarderia") return subcategory === "domicilio" ? "owner_home" : "sitter_home";
  return "owner_home";
}

/** Noches a cobrar: solo los servicios por noche multiplican; el mínimo es 1. */
export function nightsToCharge(mode: BookingMode, startDate?: string, endDate?: string): number {
  if (mode !== "date_range" || !startDate || !endDate || endDate <= startDate) return 1;
  const start = new Date(startDate + "T12:00:00Z").getTime();
  const end = new Date(endDate + "T12:00:00Z").getTime();
  return Math.max(1, Math.round((end - start) / 86400000));
}

/** Minutos de una sesión según el texto de duración ("45 min", "1 hora y media", "2 horas"). */
export function serviceMinutes(duration?: string | null): number | null {
  if (!duration) return null;
  const s = duration.toLowerCase();
  const min = s.match(/(\d+)\s*min/);
  if (min) return Number(min[1]);
  const h = s.match(/(\d+)\s*hora/);
  if (h) return Number(h[1]) * 60 + (s.includes("y media") ? 30 : 0);
  return null;
}

/**
 * Servicio que se crea al registrarse, por tipo. El cuidador después puede cambiarlo en Mis servicios.
 * `unit` es cómo se le pregunta el precio en el registro.
 */
export const SIGNUP_SERVICE_DEFAULTS: Record<string, { subcategory?: "noche" | "diurna" | "domicilio"; duration: string; unit: string }> = {
  guarderia: { subcategory: "noche", duration: "Por noche", unit: "por noche" },
  paseo: { duration: "1 hora", unit: "por paseo de 1 hora" },
  visita: { duration: "30 min", unit: "por visita de 30 min" },
  entrenamiento: { duration: "1 hora", unit: "por sesión de 1 hora" },
};

type DogSizeFlags = { acceptsSmallDogs?: boolean; acceptsMediumDogs?: boolean; acceptsLargeDogs?: boolean };
const DOG_SIZE_KEYS = { small: "acceptsSmallDogs", medium: "acceptsMediumDogs", large: "acceptsLargeDogs" } as const;

/**
 * Si el cuidador toma un perro de este tamaño. Solo un "no" explícito bloquea, y un perfil con los tres
 * tamaños apagados cuenta como "todos": el registro dejaba elegir Perros sin marcar tamaño ("si aplica")
 * y eso se guardaba como que no aceptaba ninguno.
 */
export function acceptsDogSize(profile: DogSizeFlags | null | undefined, size?: string | null): boolean {
  if (!profile) return true;
  if (profile.acceptsSmallDogs !== true && profile.acceptsMediumDogs !== true && profile.acceptsLargeDogs !== true) return true;
  const key = DOG_SIZE_KEYS[size as keyof typeof DOG_SIZE_KEYS];
  return !key || profile[key] !== false;
}

/** Los tres tamaños como los toma de verdad el cuidador (todos prendidos si no marcó ninguno). */
export function effectiveDogSizes(profile: DogSizeFlags | null | undefined) {
  return {
    acceptsSmallDogs: acceptsDogSize(profile, "small"),
    acceptsMediumDogs: acceptsDogSize(profile, "medium"),
    acceptsLargeDogs: acceptsDogSize(profile, "large"),
  };
}
