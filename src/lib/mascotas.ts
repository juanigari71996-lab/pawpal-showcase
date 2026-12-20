/**
 * Pet type and size in Spanish for the screens (#5 of the 1.0.12 proposal: "Mascota: Rex (dog, medium)").
 * The database stores dog/cat/other and small/medium/large; older sign-ups may have Spanish values,
 * so both are accepted. Anything unknown is shown as it came.
 */
const TIPOS: Record<string, string> = {
  dog: "perro", perro: "perro",
  cat: "gato", gato: "gato",
  other: "otra mascota", otro: "otra mascota", otra: "otra mascota",
};
const TAMANOS: Record<string, string> = {
  small: "pequeño", pequeno: "pequeño", chico: "pequeño",
  medium: "mediano", mediano: "mediano",
  large: "grande", grande: "grande",
};
const clave = (s: string) => s.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** "perro", "gato", "otra mascota" (lowercase, for the middle of a sentence). */
export function tipoMascota(type?: string | null): string {
  if (!type) return "";
  return TIPOS[clave(type)] ?? type;
}

/** "pequeño", "mediano", "grande" (lowercase). */
export function tamanoMascota(size?: string | null): string {
  if (!size) return "";
  return TAMANOS[clave(size)] ?? size;
}

/** "perro, mediano" / "gato" / "" — for "Mascota: Rex (perro, mediano)". */
export function describirMascota(type?: string | null, size?: string | null): string {
  return [tipoMascota(type), tamanoMascota(size)].filter(Boolean).join(", ");
}

/** First letter uppercase: "Perro", "Mediano". */
export function capital(s: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}
