import { useCallback, useEffect, useState } from "react";
import { BellOff, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { isNative, platform } from "@/lib/capacitor";
import { pedirPermisoPush } from "@/lib/push-notifications";
import { estadoAviso, type EstadoAviso } from "@/lib/aviso-push";

/**
 * #10 (1.0.12): in the app, when notifications for PawPal are off, a small notice in Reservas and Mensajes.
 * - "denied" (the phone won't show the question again): where to turn them on in the phone settings.
 *   There is no plugin to open the settings screen, so it says the path.
 * While the phone can still ask, nothing here: the own sheet (pedir-notificaciones.tsx) asks again.
 * Rechecks when the app comes back to the foreground; once allowed it registers the device and hides.
 * "Ahora no" hides it for 7 days on this phone. Renders nothing on the web.
 */
const OCULTO_KEY = "pp_aviso_push_oculto_hasta";
const ASKED_KEY = "pp_push_preguntado"; // the same key push-notifications.ts sets after asking once
const SIETE_DIAS = 7 * 24 * 60 * 60 * 1000;

const leer = (k: string) => {
  try { return localStorage.getItem(k); } catch { return null; }
};

const PARA: Record<"dueno" | "cuidador" | "mensajes", string> = {
  dueno: "Prendelas para enterarte cuando un cuidador responde tu solicitud o te escribe.",
  cuidador: "Prendelas para enterarte al momento cuando un dueño te pide un servicio o te escribe.",
  mensajes: "Prendelas para enterarte cuando te escriben.",
};

export function AvisoNotificaciones({ para, className = "" }: { para: keyof typeof PARA; className?: string }) {
  const [estado, setEstado] = useState<EstadoAviso>("nada");

  const revisar = useCallback(async (avisarSiSigue = false) => {
    if (!isNative) return;
    try {
      const { PushNotifications } = await import("@capacitor/push-notifications");
      const perm = await PushNotifications.checkPermissions();
      if (perm.receive === "granted") {
        setEstado("nada");
        void pedirPermisoPush(); // registers the device and saves the token
        return;
      }
      const nuevo = estadoAviso(perm.receive, leer(ASKED_KEY) === "1", Number(leer(OCULTO_KEY) ?? 0), Date.now());
      setEstado(nuevo);
      if (avisarSiSigue && nuevo !== "nada") toast.info("Todavía están apagadas para PawPal.");
    } catch {
      setEstado("nada");
    }
  }, []);

  useEffect(() => {
    if (!isNative) return;
    void revisar();
    // Back from the phone settings: check again
    let quitar: (() => void) | undefined;
    let vivo = true;
    void import("@capacitor/app")
      .then(({ App }) => App.addListener("appStateChange", ({ isActive }) => { if (isActive) void revisar(); }))
      .then((h) => { if (vivo) quitar = () => void h.remove(); else void h.remove(); })
      .catch(() => {});
    return () => { vivo = false; quitar?.(); };
  }, [revisar]);

  if (estado === "nada") return null;

  const ahoraNo = () => {
    try { localStorage.setItem(OCULTO_KEY, String(Date.now() + SIETE_DIAS)); } catch { /* ignore */ }
    setEstado("nada");
  };

  const ruta = platform === "ios" ? "En tu iPhone: Ajustes > PawPal > Notificaciones." : "En tu teléfono: Ajustes > Aplicaciones > PawPal > Notificaciones.";

  return (
    <div
      role="status"
      data-testid="aviso-notificaciones"
      className={`relative flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 pr-10 text-left ${className}`}
    >
      <div className="mt-0.5 shrink-0 rounded-xl bg-white p-2">
        <BellOff className="h-4 w-4 text-amber-600" />
      </div>
      <div className="min-w-0 space-y-1">
        <p className="text-sm font-semibold text-pp-text">Tenés las notificaciones apagadas</p>
        <p className="text-sm text-pp-muted">{PARA[para]}</p>
        <p className="text-sm text-pp-muted">{ruta}</p>
        <div className="flex flex-wrap gap-2 pt-1">
          <Button size="sm" variant="outline" className="rounded-full bg-white" onClick={() => void revisar(true)}>
            Ya las prendí
          </Button>
          <Button size="sm" variant="ghost" className="rounded-full text-pp-muted" onClick={ahoraNo}>
            Ahora no
          </Button>
        </div>
      </div>
      <button
        type="button"
        aria-label="Cerrar"
        className="absolute right-2 top-2 rounded-full p-1.5 text-pp-muted hover:bg-white"
        onClick={ahoraNo}
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
