import { useEffect, useState } from "react";
import { useConvexAuth } from "convex/react";
import { Bell, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { isNative } from "@/lib/capacitor";
import { pedirPermisoPush } from "@/lib/push-notifications";

/**
 * Notifications permission in the app (mounted once, in AppLayout; replaces PushTrasLogin).
 * - Logged in + phone hasn't decided: our own sheet explains why ("te avisamos cuando te reservan o te escriben"),
 *   and only "Activar" fires the system prompt. It waits until the first-open location sheet is closed, so the two
 *   never overlap (in 1.0.10 the system prompt landed on top of it). "Ahora no" comes back after 2 days, max 3 times.
 * - Already allowed: pedirPermisoPush() registers and saves the token, no UI.
 * - Turned off (said no): nothing here; the "Tenés las notificaciones apagadas" notice in Reservas/Mensajes
 *   (codigo/arreglos-1012, aviso-notificaciones.tsx) covers it.
 * Uses the plugin directly so it works with any push-notifications.ts (Android one or the iOS push overlay).
 */
const POSPUESTO_KEY = "pp_push_pospuesto"; // {ts, veces}
const DIAS_REPREGUNTA = 2;
const MAX_POSPONER = 3;
const DIA = 24 * 60 * 60 * 1000;

function leerPospuesto(): { ts: number; veces: number } | null {
  try {
    const v = localStorage.getItem(POSPUESTO_KEY);
    return v ? JSON.parse(v) : null;
  } catch {
    return null;
  }
}

function puedoOfrecer(): boolean {
  const p = leerPospuesto();
  if (!p) return true;
  return p.veces < MAX_POSPONER && Date.now() - p.ts > DIAS_REPREGUNTA * DIA;
}

const hojaUbicacionAbierta = () => !!document.querySelector('[aria-labelledby="pedir-ubicacion-titulo"]');

async function permisoActual(): Promise<"granted" | "prompt" | "denied" | null> {
  try {
    const { PushNotifications } = await import("@capacitor/push-notifications");
    const { receive } = await PushNotifications.checkPermissions();
    if (receive === "granted" || receive === "denied") return receive;
    return "prompt"; // also Android's "prompt-with-rationale" (said no once, can still ask)
  } catch {
    return null;
  }
}

export function PedirNotificaciones() {
  const { isAuthenticated } = useConvexAuth();
  const [hoja, setHoja] = useState(false);
  const [cargando, setCargando] = useState(false);

  useEffect(() => {
    if (!isAuthenticated || !isNative) return;
    let cancelado = false;
    let t = 0;
    const intentar = async () => {
      if (cancelado) return;
      if (hojaUbicacionAbierta()) {
        t = window.setTimeout(intentar, 1500);
        return;
      }
      const p = await permisoActual();
      if (cancelado) return;
      if (p === "granted") await pedirPermisoPush(); // registers + saves the token, no prompt
      else if (p === "prompt" && puedoOfrecer()) setHoja(true);
    };
    t = window.setTimeout(intentar, 2500);
    return () => {
      cancelado = true;
      window.clearTimeout(t);
    };
  }, [isAuthenticated]);

  const onActivar = async () => {
    setCargando(true);
    try {
      const { PushNotifications } = await import("@capacitor/push-notifications");
      const { receive } = await PushNotifications.requestPermissions();
      if (receive === "granted") {
        await pedirPermisoPush();
        toast.success("Listo, te vamos a avisar de reservas y mensajes");
      }
    } catch (err) {
      console.warn("Push permission failed:", err);
    }
    setCargando(false);
    setHoja(false);
  };

  const onAhoraNo = () => {
    const p = leerPospuesto();
    try {
      localStorage.setItem(POSPUESTO_KEY, JSON.stringify({ ts: Date.now(), veces: (p?.veces ?? 0) + 1 }));
    } catch {
      /* ignore */
    }
    setHoja(false);
  };

  if (!hoja) return null;

  return (
    <div className="fixed inset-0 z-[2000] flex items-end justify-center bg-black/40 md:items-center" role="dialog" aria-modal="true" aria-labelledby="pedir-notificaciones-titulo">
      <div
        className="flex w-full flex-col gap-5 rounded-t-[28px] bg-white px-6 pb-2 pt-7 text-pp-text shadow-2xl md:max-w-md md:rounded-[28px]"
        style={{ paddingBottom: "max(env(safe-area-inset-bottom), 16px)" }}
      >
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#EAF5F1]">
          <Bell className="h-8 w-8 text-pp-green" strokeWidth={2} />
        </div>
        <div className="flex flex-col gap-2">
          <h2 id="pedir-notificaciones-titulo" className="text-[24px] font-bold leading-tight tracking-[-0.01em]">
            Enterate al instante
          </h2>
          <p className="text-[15px] leading-relaxed text-pp-muted">
            Te avisamos cuando te piden una reserva, cuando la aceptan y cuando te escriben. Sin spam: solo lo de tus reservas y mensajes.
          </p>
        </div>
        <div className="flex flex-col gap-2 pt-1">
          <button
            type="button"
            onClick={onActivar}
            disabled={cargando}
            className="flex h-14 items-center justify-center gap-2 rounded-full bg-pp-green px-6 text-[17px] font-bold text-white shadow-lg shadow-pp-green/20 transition-colors hover:bg-pp-dark disabled:opacity-70"
          >
            {cargando ? <Loader2 className="h-5 w-5 animate-spin" /> : <Bell className="h-5 w-5" />}
            Activar notificaciones
          </button>
          <button type="button" onClick={onAhoraNo} className="h-11 text-[14px] font-medium text-pp-muted underline-offset-4 hover:underline">
            Ahora no
          </button>
        </div>
      </div>
    </div>
  );
}
