/**
 * Ítem 29 (23/11, #75, fila N): la app de iPhone pide iOS 15 o más (Capacitor 8). En un iPhone con iOS 14 o anterior
 * no aparece en el App Store o no se instala, y nada le decía que use la web. vercel.json manda /app a /bienvenido en
 * esos teléfonos, y /bienvenido muestra la web en lugar del botón del App Store.
 * Ojo: los iPad con iPadOS 13 o más se presentan como Mac y no entran acá (tampoco los manda vercel.json al App Store).
 */
export const IOS_MINIMO_APP = 15;

/** Versión de iOS del navegador (14 para "iPhone OS 14_8"), o null si no es un iPhone, iPad o iPod. */
export function versionIos(ua: string): number | null {
  const m = /(iPhone|iPad|iPod).*? OS (\d+)_/.exec(ua);
  return m ? Number(m[2]) : null;
}

export function esIosViejo(ua: string = typeof navigator !== "undefined" ? navigator.userAgent : ""): boolean {
  const v = versionIos(ua);
  return v !== null && v < IOS_MINIMO_APP;
}
