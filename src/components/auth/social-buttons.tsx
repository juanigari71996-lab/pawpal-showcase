import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Loader2 } from "lucide-react"
import { useAuthActions } from "@convex-dev/auth/react"
import { toast } from "sonner"
import { isNative, platform } from "@/lib/capacitor"
import { APP_AUTH_SCHEME } from "@/lib/native-init"

interface SocialButtonsProps {
  role?: "owner" | "sitter";
}

// iPhone (01/12/2026): Google se abre en una hoja segura dentro de la app y está "Continuar con Apple"
// (pauta 4.8 de Apple: si la app ofrece Google, tiene que ofrecer Apple). En Android y en la web, solo Google.
const esIphone = platform === "ios"

/** El mensaje que manda el servidor (ConvexError) si es para la persona; si no, el genérico */
function mensajeDelServidor(error: unknown, generico: string): string {
  const data = (error as { data?: unknown } | null)?.data
  return typeof data === "string" && data.length < 200 ? data : generico
}

export function SocialButtons({ role }: SocialButtonsProps) {
  const { signIn } = useAuthActions()
  const [isLoading, setIsLoading] = useState(false)
  const [cargandoApple, setCargandoApple] = useState(false)

  // iPhone: si la persona cierra la hoja de Google sin entrar, el botón deja de girar
  useEffect(() => {
    if (!esIphone) return
    let quitar: (() => void) | undefined
    let vivo = true
    import("@/lib/pawpal-auth")
      .then(({ PawPalAuth }) => PawPalAuth.addListener("callback", ({ error }) => {
        if (!error) return
        setIsLoading(false)
        if (error !== "cancelado") toast.error("No pudimos abrir Google. Probá de nuevo.")
      }))
      .then((h) => { if (vivo) quitar = () => h.remove(); else h.remove() })
      .catch(() => {})
    return () => { vivo = false; quitar?.() }
  }, [])

  const handleGoogle = async () => {
    setIsLoading(true)
    try {
      const back = `${window.location.pathname}${role ? `?google_role=${role}` : ""}`
      // In the app, Google opens outside the web view (Android: the phone's browser; iPhone: a sheet inside the app),
      // so it has to come back through the app link
      await signIn("google", isNative
        ? { redirectTo: `${APP_AUTH_SCHEME}${back}` }
        : role ? { redirectTo: back } : {})
    } catch (error) {
      const msg = String(error).toLowerCase()
      if (msg.includes("popup") || msg.includes("blocked")) {
        toast.error("Habilitá las ventanas emergentes para continuar con Google")
      } else if (msg.includes("cancel") || msg.includes("closed")) {
        toast.info("Inicio de sesión con Google cancelado")
      } else if (msg.includes("network") || msg.includes("fetch")) {
        toast.error("Error de conexión con Google. Probá de nuevo.")
      } else {
        toast.error("Error al iniciar sesión con Google")
      }
      setIsLoading(false)
    }
  }

  const handleApple = async () => {
    setCargandoApple(true)
    try {
      const { PawPalAuth, crearNonce, fueCancelado } = await import("@/lib/pawpal-auth")
      const nonce = crearNonce()
      let r
      try {
        r = await PawPalAuth.signInWithApple({ nonce })
      } catch (error) {
        if (!fueCancelado(error)) toast.error("No pudimos abrir Apple. Probá de nuevo.")
        setCargandoApple(false)
        return
      }
      const nombre = [r.givenName, r.familyName].filter(Boolean).join(" ").trim()
      await signIn("apple", {
        identityToken: r.identityToken,
        nonce,
        ...(role ? { role } : {}),
        ...(nombre ? { name: nombre } : {}),
      })
      // La pantalla sigue sola cuando la cuenta termina de cargar
    } catch (error) {
      toast.error(mensajeDelServidor(error, "No pudimos iniciar sesión con Apple. Probá de nuevo."))
      setCargandoApple(false)
    }
  }

  const ocupado = isLoading || cargandoApple

  return (
    // Ítem 22 (23/11): sin el botón "Teléfono", que solo decía "Próximamente disponible" (PANTALLAS-5, DUENO-17)
    <div className="grid grid-cols-1 gap-3">
      {esIphone && (
        <Button
          type="button"
          className="h-12 w-full rounded-xl bg-black text-white hover:bg-black/90 transition-colors"
          onClick={handleApple}
          disabled={ocupado}
        >
          {cargandoApple ? (
            <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          ) : (
            <svg className="mr-2 h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M16.37 12.68c-.02-2.25 1.84-3.33 1.92-3.38-1.05-1.53-2.68-1.74-3.26-1.76-1.39-.14-2.71.82-3.42.82-.7 0-1.79-.8-2.94-.78-1.51.02-2.91.88-3.69 2.24-1.57 2.73-.4 6.77 1.13 8.98.75 1.08 1.64 2.3 2.81 2.25 1.13-.04 1.55-.73 2.92-.73 1.36 0 1.75.73 2.94.71 1.21-.02 1.98-1.1 2.72-2.19.86-1.25 1.21-2.47 1.23-2.53-.03-.01-2.35-.9-2.36-3.63zM14.14 6.06c.62-.75 1.04-1.8.93-2.84-.9.04-1.98.6-2.62 1.35-.58.66-1.08 1.72-.94 2.74 1 .08 2.01-.51 2.63-1.25z" />
            </svg>
          )}
          Continuar con Apple
        </Button>
      )}
      <Button
        type="button"
        variant="outline"
        className="h-12 w-full border-slate-200 hover:bg-slate-50 hover:text-slate-900 rounded-xl transition-colors"
        onClick={handleGoogle}
        disabled={ocupado}
      >
        {isLoading ? (
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
        ) : (
          <svg className="mr-2 h-5 w-5" viewBox="0 0 24 24">
            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
            <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05" />
            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
            <path d="M1 1h22v22H1z" fill="none" />
          </svg>
        )}
        Continuar con Google
      </Button>
    </div>
  )
}
