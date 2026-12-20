/**
 * Iniciar sesión con Apple en la app de iPhone (01/12/2026).
 * La app usa el inicio nativo de Apple y manda el identityToken: un JWT que firma Apple. Acá se verifica con las
 * claves públicas de Apple (https://appleid.apple.com/auth/keys): firma RS256, emisor Apple, que sea para nuestra app
 * (lat.pawpal.app), que no esté vencido y que traiga el nonce que la app generó para este intento (así un token
 * robado no sirve para otro intento). No hace falta ninguna clave secreta de nuestro lado.
 */

export const APPLE_ISSUER = "https://appleid.apple.com";
export const APPLE_AUDIENCE = "lat.pawpal.app";
export const APPLE_JWKS_URL = "https://appleid.apple.com/auth/keys";

export type AppleJwk = { kty: string; kid: string; n: string; e: string; alg?: string; use?: string };

export type DatosApple = {
  /** Id fijo de la persona para nuestra app (no cambia aunque cambie el correo) */
  sub: string;
  email?: string;
  emailVerificado: boolean;
  /** true cuando eligió "Ocultar mi correo" (es una dirección @privaterelay.appleid.com) */
  correoOculto: boolean;
};

export class TokenAppleInvalido extends Error {
  constructor(motivo: string) {
    super(`Token de Apple inválido: ${motivo}`);
    this.name = "TokenAppleInvalido";
  }
}

function bytesDeBase64Url(s: string): Uint8Array {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function jsonDeBase64Url(s: string): any {
  try {
    return JSON.parse(new TextDecoder().decode(bytesDeBase64Url(s)));
  } catch {
    throw new TokenAppleInvalido("no se puede leer");
  }
}

export async function sha256Hex(texto: string): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto)));
  return Array.from(h, (b) => b.toString(16).padStart(2, "0")).join("");
}

const verdadero = (v: unknown) => v === true || v === "true";

export async function verificarTokenApple(
  token: string,
  opts: { nonce: string; claves: AppleJwk[]; ahoraMs: number; audiencia?: string },
): Promise<DatosApple> {
  const partes = token.split(".");
  if (partes.length !== 3) throw new TokenAppleInvalido("formato");
  const [h, p, firma] = partes;
  const header = jsonDeBase64Url(h);
  if (header?.alg !== "RS256" || typeof header?.kid !== "string") throw new TokenAppleInvalido("algoritmo");
  const jwk = opts.claves.find((k) => k.kid === header.kid && k.kty === "RSA");
  if (!jwk) throw new TokenAppleInvalido("clave desconocida");
  const clave = await crypto.subtle.importKey(
    "jwk",
    { kty: "RSA", n: jwk.n, e: jwk.e, ext: true },
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const ok = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    clave,
    bytesDeBase64Url(firma).buffer as ArrayBuffer,
    new TextEncoder().encode(`${h}.${p}`),
  );
  if (!ok) throw new TokenAppleInvalido("firma");

  const c = jsonDeBase64Url(p);
  if (c?.iss !== APPLE_ISSUER) throw new TokenAppleInvalido("emisor");
  const audiencia = opts.audiencia ?? APPLE_AUDIENCE;
  const aud = Array.isArray(c?.aud) ? c.aud : [c?.aud];
  if (!aud.includes(audiencia)) throw new TokenAppleInvalido("audiencia");
  const ahora = Math.floor(opts.ahoraMs / 1000);
  if (typeof c?.exp !== "number" || c.exp + 60 < ahora) throw new TokenAppleInvalido("vencido");
  if (typeof c?.iat === "number" && c.iat - 300 > ahora) throw new TokenAppleInvalido("fecha");
  if (typeof c?.sub !== "string" || !c.sub) throw new TokenAppleInvalido("sin sub");
  // La app le pasa a Apple el SHA-256 del nonce y a nosotros el nonce: tienen que coincidir
  if (!opts.nonce || typeof c?.nonce !== "string" || c.nonce !== (await sha256Hex(opts.nonce))) {
    throw new TokenAppleInvalido("nonce");
  }
  const email = typeof c.email === "string" && c.email.includes("@") ? c.email.trim() : undefined;
  return {
    sub: c.sub,
    email,
    emailVerificado: !!email && verdadero(c.email_verified),
    correoOculto: verdadero(c.is_private_email),
  };
}

// Las claves de Apple cambian muy de vez en cuando: se guardan una hora y, si llega un kid nuevo, se piden otra vez
let cache: { claves: AppleJwk[]; hasta: number } | null = null;

export async function clavesApple(kidBuscado?: string): Promise<AppleJwk[]> {
  const ahora = Date.now();
  if (cache && cache.hasta > ahora && (!kidBuscado || cache.claves.some((k) => k.kid === kidBuscado))) {
    return cache.claves;
  }
  const r = await fetch(APPLE_JWKS_URL);
  if (!r.ok) throw new Error(`Apple keys ${r.status}`);
  const j: any = await r.json();
  const claves: AppleJwk[] = Array.isArray(j?.keys) ? j.keys : [];
  if (claves.length === 0) throw new Error("Apple keys vacías");
  cache = { claves, hasta: ahora + 60 * 60 * 1000 };
  return claves;
}

/** El kid del token, para pedir las claves de nuevo si Apple rotó la clave */
export function kidDelToken(token: string): string | undefined {
  try {
    const kid = jsonDeBase64Url(token.split(".")[0])?.kid;
    return typeof kid === "string" ? kid : undefined;
  } catch {
    return undefined;
  }
}

/** Solo para las pruebas */
export function _borrarCacheApple() {
  cache = null;
}
