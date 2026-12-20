// Competencia "Premium gratis" (convex/competencia.ts): de qué perfil de cuidador o de negocio llegó esta persona a la
// web (un link compartido), para sumarle puntos a ese perfil si después crea su cuenta y carga a su mascota.
// Todo en localStorage del navegador, como el origen por campaña (src/lib/origen.ts):
// - pawpal_traido_por: el primer perfil con el que se abrió la web ({tipo, id, at}); no se pisa (cuenta el primero).
// - pawpal_traido_por_cuenta: id de la última cuenta a la que ya se le mandó.

export type TraidoPor = { tipo: "cuidador" | "negocio"; id: string; at?: string };

const CLAVE = "pawpal_traido_por";
const CLAVE_CUENTA = "pawpal_traido_por_cuenta";

const PANELES_CUIDADOR = ["dashboard", "bookings", "availability", "services", "earnings", "profile"];
const PANELES_NEGOCIO = ["dashboard", "bookings", "profile", "publicaciones", "productos"];

/** Ruta de llegada → perfil público que la trajo (misma regla que traidoPorDeRuta en convex/competencia.ts). */
export function traidoPorDeRuta(ruta: string): TraidoPor | null {
  const r = String(ruta ?? "").split("?")[0].split("#")[0].replace(/\/+$/, "");
  const c = /^\/sitter\/([a-z0-9]{10,64})$/i.exec(r);
  if (c && !PANELES_CUIDADOR.includes(c[1].toLowerCase())) return { tipo: "cuidador", id: c[1] };
  const n = /^\/business\/([a-z0-9]{10,64})$/i.exec(r);
  if (n && !PANELES_NEGOCIO.includes(n[1].toLowerCase())) return { tipo: "negocio", id: n[1] };
  return null;
}

/** Guarda el perfil de llegada si todavía no había uno (cuenta el primer contacto). */
export function guardarTraidoPor(t: TraidoPor) {
  try {
    if (!localStorage.getItem(CLAVE)) localStorage.setItem(CLAVE, JSON.stringify({ tipo: t.tipo, id: t.id, at: new Date().toISOString() }));
  } catch {}
}

export function leerTraidoPor(): TraidoPor | null {
  try {
    const o = JSON.parse(localStorage.getItem(CLAVE) ?? "null");
    return o && typeof o === "object" && (o.tipo === "cuidador" || o.tipo === "negocio") && typeof o.id === "string" ? o : null;
  } catch {
    return null;
  }
}

export function traidoPorYaMandado(userId: string): boolean {
  try {
    return localStorage.getItem(CLAVE_CUENTA) === userId;
  } catch {
    return true;
  }
}

export function marcarTraidoPorMandado(userId: string) {
  try {
    localStorage.setItem(CLAVE_CUENTA, userId);
  } catch {}
}
