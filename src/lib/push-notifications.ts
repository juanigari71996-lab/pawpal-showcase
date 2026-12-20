import { isNative, platform } from './capacitor';
import type { ConvexReactClient } from 'convex/react';
import { api } from '@convex/api';

/**
 * Push notifications on native platforms (Android via FCM, iPhone via APNs).
 * - On launch we do NOT show the system prompt: the first open asks for location instead.
 *   If the phone already allowed notifications, we just register.
 * - After login, `pedirPermisoPush` asks once and registers. The FCM token is saved in Convex
 *   for the logged-in user (saving before login fails, so it's retried after login).
 * No-ops on web.
 */
const ASKED_KEY = 'pp_push_preguntado';

let listenersReady = false;
let pendingToken: string | null = null;
let convexRef: ConvexReactClient | null = null;

const supported = () => isNative;

async function saveToken(token: string) {
  if (!convexRef) return;
  try {
    await convexRef.mutation(api.pushTokens.saveToken, { token, platform });
    pendingToken = null;
  } catch {
    // Not logged in yet: keep it and save it after login
    pendingToken = token;
  }
}

async function setupListeners() {
  if (listenersReady) return;
  listenersReady = true;
  const { PushNotifications } = await import('@capacitor/push-notifications');

  PushNotifications.addListener('registration', (token) => {
    void saveToken(token.value);
  });

  PushNotifications.addListener('registrationError', (error) => {
    console.error('Push registration error:', error);
  });

  // Foreground: the in-app notification system already shows it via Convex subscriptions
  PushNotifications.addListener('pushNotificationReceived', () => {});

  // User tapped on a notification
  PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
    const data = action.notification.data;
    if (data?.link) {
      window.location.href = data.link;
    }
  });
}

export async function initPushNotifications(convex: ConvexReactClient) {
  convexRef = convex;
  if (!supported()) return;
  try {
    const { PushNotifications } = await import('@capacitor/push-notifications');
    const perm = await PushNotifications.checkPermissions();
    if (perm.receive === 'granted') {
      await setupListeners();
      await PushNotifications.register();
    }
  } catch (err) {
    console.warn('Push init failed:', err);
  }
}

/** Call once the user is logged in: asks for notifications the first time, then registers and saves the token. */
export async function pedirPermisoPush() {
  if (!supported()) return;
  try {
    if (pendingToken) await saveToken(pendingToken);
    const { PushNotifications } = await import('@capacitor/push-notifications');
    let perm = await PushNotifications.checkPermissions();
    if (perm.receive === 'prompt' || perm.receive === 'prompt-with-rationale') {
      let asked = false;
      try { asked = localStorage.getItem(ASKED_KEY) === '1'; } catch { /* ignore */ }
      if (asked) return;
      try { localStorage.setItem(ASKED_KEY, '1'); } catch { /* ignore */ }
      perm = await PushNotifications.requestPermissions();
    }
    if (perm.receive !== 'granted') return;
    await setupListeners();
    await PushNotifications.register();
  } catch (err) {
    console.warn('Push permission failed:', err);
  }
}
