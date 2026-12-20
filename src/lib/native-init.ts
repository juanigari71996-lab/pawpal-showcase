import type { ConvexReactClient } from 'convex/react';
import { isNative, platform } from './capacitor';

/** Google sign-in in the app comes back to `lat.pawpal.app://auth/<path>?code=...` */
export const APP_AUTH_SCHEME = 'lat.pawpal.app://auth';

/**
 * Google sign-in returns here: reopen the same screen inside the app with the one-time code, and
 * ConvexAuthProvider finishes the sign-in on load
 */
function volverConCodigo(url: string) {
  if (!url.startsWith(APP_AUTH_SCHEME)) return;
  const parsed = new URL(url.replace(APP_AUTH_SCHEME, 'https://app'));
  if (!parsed.searchParams.get('code')) return;
  window.location.href = `${window.location.origin}${parsed.pathname || '/'}${parsed.search}`;
}

/**
 * Initializes native-only plugins (StatusBar, SplashScreen, back button).
 * Safe to call on web — it no-ops when not running in Capacitor.
 */
export async function initNativePlugins(convex: ConvexReactClient) {
  if (!isNative) return;

  const [{ SplashScreen }, { StatusBar, Style }, { App: CapApp }] =
    await Promise.all([
      import('@capacitor/splash-screen'),
      import('@capacitor/status-bar'),
      import('@capacitor/app'),
    ]);

  // Configure status bar
  StatusBar.setStyle({ style: Style.Light });
  StatusBar.setBackgroundColor({ color: '#006B54' });

  // Hide splash screen once the app is rendered
  SplashScreen.hide({ fadeOutDuration: 300 });

  // Android: Google sign-in returns here from the browser
  CapApp.addListener('appUrlOpen', ({ url }) => volverConCodigo(url));

  // iPhone (01/12): Google opens in a secure sheet inside the app and the app's own plugin hands back the code
  if (platform === 'ios') {
    import('./pawpal-auth')
      .then(({ PawPalAuth }) => PawPalAuth.addListener('callback', ({ url }) => {
        if (url) volverConCodigo(url);
      }))
      .catch(() => {
        // Without the plugin Google can't hand the code back (the button shows an error instead)
      });
  }

  // After a while in the background Android can leave the realtime connection dead without
  // closing it, and Convex only notices after a minute, so screens sit on the spinner.
  // Reconnect right away when the app comes back.
  let backgroundedAt = 0;
  CapApp.addListener('pause', () => { backgroundedAt = Date.now(); });
  CapApp.addListener('resume', () => {
    if (!backgroundedAt || Date.now() - backgroundedAt < 20_000) return;
    try {
      (convex as any).sync?.webSocketManager?.closeAndReconnect?.('client');
    } catch {
      // Internal API: if it changes, Convex still reconnects on its own
    }
  });

  // Handle Android hardware back button
  CapApp.addListener('backButton', ({ canGoBack }) => {
    if (canGoBack) {
      window.history.back();
    } else {
      CapApp.exitApp();
    }
  });
}
