import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';

/**
 * Plugin propio de la app de iPhone (ios-publicar/overlay/ios/App/App/SceneDelegate.swift), 01/12/2026:
 * - signInWithApple: el inicio de sesión nativo de Apple (pauta 4.8 de Apple: si hay Google, tiene que estar Apple).
 * - Google: cuando la app va a abrir la página de Google de Convex Auth, el plugin la abre en una hoja segura
 *   dentro de la app (ASWebAuthenticationSession) en vez de Safari, y avisa con el evento "callback" cuando vuelve.
 * En Android y en la web no existe: solo se usa con platform === "ios".
 */
export interface RespuestaApple {
  identityToken: string;
  user: string;
  email?: string;
  givenName?: string;
  familyName?: string;
}

export interface VueltaDeGoogle {
  /** lat.pawpal.app://auth/<ruta>?...&code=... */
  url?: string;
  /** "cancelado" si la persona cerró la hoja, o el error */
  error?: string;
}

interface PawPalAuthPlugin {
  /** nonce: el texto al azar de este intento; la app le pasa a Apple su SHA-256 */
  signInWithApple(opts: { nonce: string }): Promise<RespuestaApple>;
  addListener(evento: 'callback', fn: (d: VueltaDeGoogle) => void): Promise<PluginListenerHandle>;
}

export const PawPalAuth = registerPlugin<PawPalAuthPlugin>('PawPalAuth');

/** Texto al azar para un intento de inicio con Apple (el servidor verifica que el token de Apple lo traiga) */
export function crearNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** La persona cerró la hoja de Apple o de Google sin entrar */
export function fueCancelado(error: unknown): boolean {
  const e = error as { code?: string; message?: string } | null;
  return e?.code === 'CANCELADO' || /cancel/i.test(String(e?.message ?? error ?? ''));
}
