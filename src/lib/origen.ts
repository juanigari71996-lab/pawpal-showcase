// Origen de visitas y altas por campaña (convex/origen.ts). Todo en localStorage del navegador:
// - pawpal_origen: la primera visita por campaña ({source, medium, campaign, landing, at}); lo guardan /bienvenido y
//   OrigenLlegada (cualquier otra página que se abra con utm_* o fbclid).
// - pawpal_origen_contado: qué eventos ya se contaron hoy, para mandar cada uno una vez por día.
// - pawpal_origen_cuenta: id de la última cuenta a la que ya se le mandó el origen.

export type Origen = {
  source: string | null;
  medium: string | null;
  campaign: string | null;
  landing?: string;
  at?: string;
};

export type EventoOrigen = "visita" | "clic_google_play" | "clic_app_store" | "clic_buscar" | "clic_cuidador";

const CLAVE_ORIGEN = "pawpal_origen";
const CLAVE_CONTADO = "pawpal_origen_contado";
const CLAVE_CUENTA = "pawpal_origen_cuenta";

/** Día en Buenos Aires (UTC-3) como "AAAA-MM-DD". */
export function diaBA(ms = Date.now()): string {
  return new Date(ms - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** Origen que viene en la URL (utm_* o el viejo ?poster=), o null si no hay. */
export function origenDeUrl(params: URLSearchParams): Origen | null {
  const poster = params.get("poster");
  const origen = {
    source: params.get("utm_source") ?? (poster ? "afiche" : null),
    medium: params.get("utm_medium") ?? (poster ? "qr" : null),
    campaign: params.get("utm_campaign") ?? poster,
  };
  return origen.source || origen.campaign ? origen : null;
}

/** Páginas que pueden recibir un clic de Meta sin utm (primera parte de la ruta). El resto cuenta como "otra-ruta". */
const RUTAS_CAMPANA = new Set([
  "bienvenido", "conoce-pawpal", "cuidadores", "como-funciona", "seguridad", "convertite-en-cuidador",
  "search", "explorar", "sitter", "business", "ref", "signup", "login", "competencia",
]);

/** Campaña de una llegada sin utm: "/" es "home"; si no, la primera parte de la ruta, si está en la lista. */
export function campanaDeRuta(ruta: string): string {
  const primera = (ruta.split("/")[1] ?? "").toLowerCase();
  if (!primera) return "home";
  return RUTAS_CAMPANA.has(primera) ? primera : "otra-ruta";
}

/**
 * Origen de la llegada a cualquier página: utm_* o ?poster=, como origenDeUrl. Si no hay y vino fbclid, es un clic desde
 * Facebook o Instagram: meta / fbclid / la página. Meta agrega fbclid a todo clic hacia afuera, de anuncio u orgánico
 * (bio, posts, historias), por eso el medium es "fbclid" y no "ad" (decisión del PM, 08/11/2026).
 */
export function origenDeLlegada(ruta: string, params: URLSearchParams): Origen | null {
  const desdeUrl = origenDeUrl(params);
  if (desdeUrl) return desdeUrl;
  return params.get("fbclid") ? { source: "meta", medium: "fbclid", campaign: campanaDeRuta(ruta) } : null;
}

/** Guarda el origen de la primera visita por campaña. Si ya había uno, no lo pisa (cuenta el primer contacto). */
export function guardarOrigen(origen: Origen, landing: string) {
  try {
    if (!localStorage.getItem(CLAVE_ORIGEN)) {
      localStorage.setItem(CLAVE_ORIGEN, JSON.stringify({ ...origen, landing, at: new Date().toISOString() }));
    }
  } catch {}
}

export function leerOrigen(): Origen | null {
  try {
    const o = JSON.parse(localStorage.getItem(CLAVE_ORIGEN) ?? "null");
    return o && typeof o === "object" ? o : null;
  } catch {
    return null;
  }
}

/**
 * Marca el evento como contado hoy y devuelve true si es la primera vez del día en este navegador.
 * Sin localStorage (modo privado estricto) devuelve true: mejor contar de más que no contar.
 */
export function primeraVezHoy(origen: Origen | null, evento: EventoOrigen): boolean {
  const dia = diaBA();
  const clave = [evento, origen?.source ?? "", origen?.medium ?? "", origen?.campaign ?? ""].join("|");
  try {
    const guardado = JSON.parse(localStorage.getItem(CLAVE_CONTADO) ?? "null");
    const hoy: string[] = guardado?.dia === dia && Array.isArray(guardado.claves) ? guardado.claves : [];
    if (hoy.includes(clave)) return false;
    localStorage.setItem(CLAVE_CONTADO, JSON.stringify({ dia, claves: [...hoy, clave].slice(-50) }));
    return true;
  } catch {
    return true;
  }
}

/** ¿Ya se le mandó el origen a esta cuenta desde este navegador? */
export function origenYaMandado(userId: string): boolean {
  try {
    return localStorage.getItem(CLAVE_CUENTA) === userId;
  } catch {
    return true;
  }
}

export function marcarOrigenMandado(userId: string) {
  try {
    localStorage.setItem(CLAVE_CUENTA, userId);
  } catch {}
}

/** Link a Google Play con el origen en el referrer (lo muestra la consola de Play en "Adquisición"). */
export function linkGooglePlay(base: string, origen: Origen | null): string {
  if (!origen?.source || !origen.campaign) return base;
  const ref = new URLSearchParams({
    utm_source: origen.source,
    utm_medium: origen.medium ?? "",
    utm_campaign: origen.campaign,
  }).toString();
  return `${base}&referrer=${encodeURIComponent(ref)}`;
}

/** Provider token de App Store Connect: sin él, App Store Connect no muestra la campaña (ct). */
export const APP_STORE_PT = "129732897";

/** Link al App Store con la campaña en ct (como pawpal.lat/app). */
export function linkAppStore(base: string, origen: Origen | null): string {
  if (!origen?.campaign) return base;
  return `${base}${base.includes("?") ? "&" : "?"}pt=${APP_STORE_PT}&ct=${encodeURIComponent(origen.campaign.slice(0, 40))}&mt=8`;
}
