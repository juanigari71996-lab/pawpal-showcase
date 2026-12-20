import { useState, useEffect } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Link, useNavigate, useLocation } from "react-router"
import { Eye, EyeOff, Mail, Lock, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { useAuthActions } from "@convex-dev/auth/react";
import { useConvex } from "convex/react";
import { api } from "@convex/api";
import { pendingBookingPath } from "@/lib/booking-draft";
import { leerPendiente, pendientePath } from "@/lib/pendiente";
import { AvisoPendiente } from "@/components/auth/aviso-pendiente";
import { useCurrentUser } from "@/hooks/use-current-user";

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { AuthLayout } from "@/components/auth/auth-layout"
import { SocialButtons } from "@/components/auth/social-buttons"
import { loginSchema } from "@/lib/validations/auth"
import type { z } from "zod"

type LoginFormValues = z.infer<typeof loginSchema>

export default function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { signIn } = useAuthActions();
  const convex = useConvex();
  const { user, isLoading: userLoading, activeMode } = useCurrentUser();
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [isRedirecting, setIsRedirecting] = useState(false)
  const [loginError, setLoginError] = useState<string | null>(null)
  const [pendiente] = useState(leerPendiente)

  // Get the redirect path from location state or default to dashboard
  // Ítem 24 (23/11): se vuelve con la búsqueda y el ancla (?id= de la reserva, la vuelta de Mercado Pago), no solo la ruta
  const fromLoc = (location.state as any)?.from;
  const from: string | undefined = fromLoc?.pathname ? `${fromLoc.pathname}${fromLoc.search ?? ""}${fromLoc.hash ?? ""}` : undefined;

  // Redirect once user is loaded
  useEffect(() => {
    if (user && !isRedirecting) {
      setIsRedirecting(true);
      if (from && !from.startsWith("/login") && !from.startsWith("/signup")) {
        navigate(from, { replace: true });
        return;
      }
      // Reserva armada sin cuenta (también vuelve por acá después de entrar con Google)
      // o un mensaje / favorito que quedó sin cuenta en el perfil de un cuidador (23/11, ítem 1)
      const reservaPendiente = pendingBookingPath() ?? pendientePath();
      if (reservaPendiente) {
        navigate(reservaPendiente, { replace: true });
        return;
      }
      // Multi-role: go back to the mode the user was last in
      const allRoles = (user as any).roles ?? [user.role];
      if (activeMode === "sitter" && allRoles.includes("sitter")) {
        navigate("/sitter/dashboard", { replace: true });
      } else if (activeMode === "owner" && allRoles.includes("owner")) {
        navigate("/explorar", { replace: true });
      } else if (allRoles.includes("owner")) {
        navigate("/owner/dashboard", { replace: true });
      } else if (allRoles.includes("sitter")) {
        navigate("/sitter/dashboard", { replace: true });
      } else if (allRoles.includes("admin")) {
        navigate("/admin", { replace: true });
      } else {
        navigate("/", { replace: true });
      }
    }
  }, [user, navigate, from, isRedirecting, activeMode]);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  })

  async function onSubmit(data: LoginFormValues) {
    setIsLoading(true)
    try {
      await signIn("password", {
        email: data.email,
        password: data.password,
        flow: "signIn",
      });
      toast.success("¡Bienvenido de vuelta!")
      // Redirect will happen via useEffect when user is populated
    } catch (error) {
      // Production hides the auth error details, so ask the backend how this email can sign in
      let status: "password" | "google" | "none" | null = null;
      try {
        status = await convex.query(api.authFunctions.emailAccountStatus, { email: data.email });
      } catch {}
      if (status === "none") {
        setLoginError("No hay ninguna cuenta registrada con ese correo.");
      } else if (status === "google") {
        setLoginError("Esa cuenta se creó con Google. Entrá con el botón de Google.");
      } else if (status === "password") {
        setLoginError("Contraseña incorrecta.");
      } else if (String(error).includes("InvalidSecret")) {
        setLoginError("Contraseña incorrecta.");
      } else {
        setLoginError("No pudimos conectarnos. Revisá tu conexión e intentá de nuevo.");
      }
      setIsLoading(false)
    }
  }

  // Show loading while checking auth or redirecting
  if (userLoading || isRedirecting) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
      </div>
    );
  }

  return (
    <AuthLayout title="Bienvenido de vuelta" subtitle="Entrá con tu email y tu contraseña">
      {pendiente && <AvisoPendiente pendiente={pendiente} modo="entrar" />}
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="email">Correo electrónico</Label>
          <div className="relative">
            <Mail className="absolute left-3 top-3 h-5 w-5 text-slate-400" />
            <Input
              id="email"
              type="email"
              placeholder="tu@ejemplo.com"
              autoCapitalize="none"
              autoComplete="email"
              className="pl-10 h-12 rounded-xl border-slate-200 focus:ring-emerald-500 focus:border-emerald-500"
              {...register("email")}
            />
          </div>
          {errors.email && <p className="text-base font-medium text-red-600 bg-red-50 rounded-lg px-3 py-2">{errors.email.message}</p>}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Contraseña</Label>
            <Link
              to="/forgot-password"
              className="text-sm font-medium text-emerald-600 hover:text-emerald-500"
            >
              ¿Olvidaste tu contraseña?
            </Link>
          </div>
          <div className="relative">
            <Lock className="absolute left-3 top-3 h-5 w-5 text-slate-400" />
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              className="pl-10 pr-10 h-12 rounded-xl border-slate-200 focus:ring-emerald-500 focus:border-emerald-500"
              {...register("password")}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-3 text-slate-400 hover:text-slate-600"
            >
              {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
            </button>
          </div>
          {errors.password && <p className="text-base font-medium text-red-600 bg-red-50 rounded-lg px-3 py-2">{errors.password.message}</p>}
        </div>

        <Button
          type="submit"
          className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold transition-all shadow-lg shadow-emerald-200"
          disabled={isLoading}
        >
          {isLoading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Iniciando sesión...
            </>
          ) : (
            "Iniciar sesión"
          )}
        </Button>
      </form>

      <div className="mt-8 space-y-6">
        <div className="relative">
          <div className="absolute inset-0 flex items-center">
            <Separator className="w-full" />
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-white px-2 text-slate-500">O continuar con</span>
          </div>
        </div>

        <SocialButtons role="owner" />

        <div className="text-center space-y-4">
          <p className="text-sm text-slate-600">
            ¿No tenés cuenta?
          </p>
          <div className="flex flex-col gap-2">
            <Button variant="outline" asChild className="rounded-xl border-emerald-200 text-emerald-700 hover:bg-emerald-50">
              <Link to="/signup/owner">Registrarme como Dueño</Link>
            </Button>
            <Button variant="outline" asChild className="rounded-xl border-amber-200 text-amber-700 hover:bg-amber-50">
              <Link to="/signup/sitter">Registrarme como Cuidador</Link>
            </Button>
          </div>
        </div>
        
        <div className="pt-2 text-center">
          <Link to="/" className="text-sm text-slate-400 hover:text-slate-600 transition-colors">
            Volver al inicio
          </Link>
        </div>
      </div>

      {/* Login error popup — centered, visible */}
      {loginError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6">
          <div className="bg-white rounded-2xl w-full max-w-sm p-6 text-center space-y-4 border border-pp-border" style={{ boxShadow: "0 8px 30px rgba(0,0,0,0.15)" }}>
            <div className="mx-auto w-12 h-12 rounded-full bg-red-50 flex items-center justify-center">
              <Lock className="h-5 w-5 text-red-500" />
            </div>
            <p className="text-base font-medium text-pp-text leading-relaxed">{loginError}</p>
            <button
              type="button"
              onClick={() => setLoginError(null)}
              className="w-full h-11 rounded-full bg-pp-green text-white font-medium text-sm"
              style={{ fontFamily: "var(--pw-font)" }}
            >
              Intentar de nuevo
            </button>
          </div>
        </div>
      )}
    </AuthLayout>
  )
}
