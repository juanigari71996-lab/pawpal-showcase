import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/api";
import { useState, useEffect, useCallback, useSyncExternalStore } from "react";
import { useNavigate } from "react-router";

// ── Modo cliente / cuidador (hallazgo #56, 05/11/2026) ──────────────────────
// El modo es de cada dispositivo: lo cambia solo la persona, con cualquiera de los botones de "Cambiar a ...",
// o al entrar a una pantalla que es de un solo modo (un aviso que lleva a /sitter/bookings, por ejemplo).
// El servidor guarda el último modo elegido para cuando la persona entra en otro dispositivo o vuelve a iniciar
// sesión, pero cambiar el modo en la compu no da vuelta el celular mientras alguien lo está usando.

// Último modo de este dispositivo, sin importar el usuario: evita que la app parpadee en modo cliente
// mientras el usuario todavía está cargando (red lenta, la app que vuelve del fondo).
const MODE_KEY = "pawpal_active_mode";
// Modo de este usuario en este dispositivo.
const deviceKey = (userId: string) => `pawpal_modo_${userId}`;

function readKey(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function readCachedMode(): string | null {
  return readKey(MODE_KEY);
}

const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function rememberActiveMode(mode: string) {
  try { localStorage.setItem(MODE_KEY, mode); } catch {}
}

/** Guarda el modo de este usuario en este dispositivo y avisa a todas las pantallas abiertas. */
export function saveDeviceMode(userId: string, mode: string) {
  try {
    localStorage.setItem(deviceKey(userId), mode);
    localStorage.setItem(MODE_KEY, mode);
  } catch {}
  listeners.forEach((l) => l());
}

export function useCurrentUser() {
  const user = useQuery(api.authFunctions.getCurrentUser);
  const [timedOut, setTimedOut] = useState(false);

  // If Convex never connects (wrong URL, network issue), don't hang forever.
  // After 20 seconds of undefined, treat as unauthenticated.
  // (20s is safe for slow mobile connections in Argentina/Uruguay)
  useEffect(() => {
    if (user !== undefined) {
      setTimedOut(false);
      return;
    }
    const timer = setTimeout(() => setTimedOut(true), 20000);
    return () => clearTimeout(timer);
  }, [user]);

  // Source of truth: roles array (with legacy role fallback)
  const allRoles: string[] = user
    ? Array.from(new Set([...((user as any).roles ?? []), user.role].filter(Boolean)))
    : [];

  const userId = user ? String(user._id) : null;
  const deviceMode = useSyncExternalStore(
    subscribe,
    () => (userId ? readKey(deviceKey(userId)) : null),
    () => null,
  );
  const serverMode: string | null = user ? ((user as any).activeMode ?? user.role ?? null) : null;
  const usable = (m: string | null): m is string => !!m && allRoles.includes(m);
  const activeMode: string = user
    ? usable(deviceMode)
      ? deviceMode
      : usable(serverMode)
        ? serverMode
        : allRoles.includes("owner")
          ? "owner"
          : allRoles.includes("sitter")
            ? "sitter"
            : (serverMode ?? "owner")
    : (readCachedMode() ?? "owner");

  // La primera vez que este dispositivo ve al usuario, queda en el modo que dice el servidor.
  // Desde ahí, solo cambia cuando la persona lo cambia en este dispositivo.
  useEffect(() => {
    if (!userId) return;
    if (!usable(deviceMode)) saveDeviceMode(userId, activeMode);
    else rememberActiveMode(activeMode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, deviceMode, activeMode]);

  return {
    user: user ?? null,
    isLoading: user === undefined && !timedOut,
    isAuthenticated: user !== null && user !== undefined,
    isOwner: allRoles.includes("owner"),
    isSitter: allRoles.includes("sitter"),
    isAdmin: allRoles.includes("admin"),
    allRoles,
    activeMode,
  };
}

/**
 * Cambiar de modo. Lo usan todos los botones "Cambiar a ..." (tarjeta de Perfil, "Mi Perfil", barra lateral,
 * menú de la cuenta): antes solo la tarjeta de Perfil lo guardaba y los otros solo cambiaban de pantalla, así que
 * Mensajes, Perfil y la app al volver a abrirla seguían en el modo anterior (#56).
 */
export function useSwitchMode() {
  const navigate = useNavigate();
  const { user, allRoles } = useCurrentUser();
  const switchActiveMode = useMutation(api.users.switchActiveMode);
  return useCallback(
    async (mode: "owner" | "sitter", options: { go?: boolean } = {}) => {
      if (!user || !allRoles.includes(mode)) return false;
      saveDeviceMode(String(user._id), mode);
      // El servidor guarda el último modo para otros dispositivos y el próximo inicio de sesión.
      switchActiveMode({ mode }).catch(() => {});
      if (options.go !== false) navigate(mode === "sitter" ? "/sitter/dashboard" : "/explorar");
      return true;
    },
    [user, allRoles, switchActiveMode, navigate],
  );
}

/**
 * Las pantallas que son de un solo modo lo dejan puesto: si alguien entra a /sitter/bookings desde un aviso
 * estando en modo cliente, pasa a modo cuidador y Mensajes, Perfil y la app siguen en modo cuidador (#56).
 * No hace nada si el usuario no tiene ese modo.
 */
export function useKeepMode(mode: "owner" | "sitter" | null) {
  const { user, allRoles, activeMode } = useCurrentUser();
  const switchActiveMode = useMutation(api.users.switchActiveMode);
  const has = mode ? allRoles.includes(mode) : false;
  useEffect(() => {
    if (!mode || !user || !has || activeMode === mode) return;
    saveDeviceMode(String(user._id), mode);
    switchActiveMode({ mode }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, user?._id, has, activeMode]);
}
