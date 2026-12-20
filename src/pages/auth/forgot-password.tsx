import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Link } from "react-router"
import { Mail, ArrowLeft, CheckCircle2 } from "lucide-react"
import { toast } from "sonner"
import { useAuthActions } from "@convex-dev/auth/react"
import { useAction, useConvex } from "convex/react"
import { api } from "@convex/api"
import { checkEmailAccount } from "@/lib/complete-signup"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { AuthLayout } from "@/components/auth/auth-layout"
import { forgotPasswordSchema } from "@/lib/validations/auth"
import type { z } from "zod"

type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>

export default function ForgotPasswordPage() {
  const { signIn } = useAuthActions()
  const convex = useConvex()
  const prepararContrasenaGoogle = useAction(api.authFunctions.prepararContrasenaGoogle)
  const [isLoading, setIsLoading] = useState(false)
  const [isSent, setIsSent] = useState(false)
  // #89: la cuenta se creó con Google y ahora crea su primera contraseña (para la app de iPhone, que no tiene Google)
  const [esCuentaGoogle, setEsCuentaGoogle] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: {
      email: "",
    },
  })

  async function onSubmit(data: ForgotPasswordValues) {
    setIsLoading(true)
    const email = data.email.trim()
    try {
      const status = await checkEmailAccount((e) => convex.query(api.authFunctions.emailAccountStatus, { email: e }), email)
      if (status === "none") {
        toast.error("No hay ninguna cuenta con ese email. Revisá que esté bien escrito o creá una cuenta nueva.")
        return
      }
      let emailReset = email
      if (status === "google") {
        // #89: antes cortaba acá ("tocá Google"), pero en la app de iPhone no hay botón de Google. Ahora la cuenta
        // crea su contraseña con el mismo mail de siempre; con Google puede seguir entrando igual.
        const r = await prepararContrasenaGoogle({ email })
        if (r.resultado === "no" || !r.email) {
          toast.error("No pudimos preparar tu cuenta. Probá de nuevo en un minuto.")
          return
        }
        emailReset = r.email
        setEsCuentaGoogle(r.resultado === "lista")
      }
      await signIn("password", { email: emailReset, flow: "reset" })
      setIsSent(true)
    } catch (error) {
      toast.error("No pudimos enviar el enlace. Probá de nuevo en un minuto.")
    } finally {
      setIsLoading(false)
    }
  }

  if (isSent) {
    return (
      <AuthLayout title="Revisá tu correo" subtitle={esCuentaGoogle ? "Te mandamos un enlace para crear tu contraseña" : "Te mandamos un enlace para cambiar tu contraseña"}>
        <div className="flex flex-col items-center text-center space-y-6 py-4">
          <div className="bg-emerald-100 p-4 rounded-full">
            <CheckCircle2 className="h-12 w-12 text-emerald-600" />
          </div>
          <p className="text-slate-600">
            Te mandamos un enlace a tu correo. Si no lo ves en unos minutos, revisá la carpeta de spam.
          </p>
          {esCuentaGoogle && (
            <p className="text-slate-600">
              Tu cuenta se creó con Google. Con la contraseña nueva vas a poder entrar con tu correo, también desde la app de iPhone. Con Google podés seguir entrando como siempre.
            </p>
          )}
          <Button asChild className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700">
            <Link to="/login">Volver al inicio de sesión</Link>
          </Button>
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title="Recuperar contraseña" subtitle="Escribí tu email y te mandamos un enlace">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        <div className="space-y-2">
          <Label htmlFor="email">Correo electrónico</Label>
          <div className="relative">
            <Mail className="absolute left-3 top-3 h-5 w-5 text-slate-400" />
            <Input
              id="email"
              type="email"
              placeholder="tu@ejemplo.com"
              className="pl-10 h-12 rounded-xl border-slate-200"
              {...register("email")}
            />
          </div>
          {errors.email && <p className="text-sm text-red-500">{errors.email.message}</p>}
        </div>

        <Button
          type="submit"
          className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold transition-all shadow-lg shadow-emerald-200"
          disabled={isLoading}
        >
          {isLoading ? "Enviando..." : "Enviar enlace"}
        </Button>

        <div className="text-center">
          <Link to="/login" className="inline-flex items-center text-sm font-medium text-emerald-600 hover:text-emerald-500">
            <ArrowLeft className="mr-2 h-4 w-4" /> Volver al inicio de sesión
          </Link>
        </div>
      </form>
    </AuthLayout>
  )
}
