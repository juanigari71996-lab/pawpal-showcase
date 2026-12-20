import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useNavigate, useSearchParams } from "react-router"
import { Lock, Eye, EyeOff } from "lucide-react"
import { toast } from "sonner"
import { useAuthActions } from "@convex-dev/auth/react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { AuthLayout } from "@/components/auth/auth-layout"
import { resetPasswordSchema } from "@/lib/validations/auth"
import type { z } from "zod"

type ResetPasswordValues = z.infer<typeof resetPasswordSchema>

export default function ResetPasswordPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { signIn } = useAuthActions()
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: {
      password: "",
      confirmPassword: "",
    },
  })

  const password = watch("password")

  const getStrength = (pass: string) => {
    if (!pass) return 0
    let strength = 0
    if (pass.length >= 8) strength += 25
    if (/[A-Z]/.test(pass)) strength += 25
    if (/[0-9]/.test(pass)) strength += 25
    if (/[^A-Za-z0-9]/.test(pass)) strength += 25
    return strength
  }

  const strength = getStrength(password)

  async function onSubmit(data: ResetPasswordValues) {
    const code = searchParams.get("code") ?? ""
    const email = searchParams.get("email") ?? ""
    if (!code || !email) {
      toast.error("Enlace de restablecimiento inválido o expirado")
      return
    }
    setIsLoading(true)
    try {
      await signIn("password", {
        flow: "reset-verification",
        email,
        code,
        newPassword: data.password,
      })
      toast.success("Contraseña actualizada correctamente")
      navigate("/login")
    } catch (error) {
      toast.error("El enlace venció o ya se usó. Pedí uno nuevo desde Recuperar contraseña.")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <AuthLayout title="Nueva contraseña" subtitle="Creá una contraseña segura para tu cuenta">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        <div className="space-y-2">
          <Label htmlFor="password">Nueva contraseña</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-3 h-5 w-5 text-slate-400" />
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              className="pl-10 pr-10 h-12 rounded-xl border-slate-200"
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
          {errors.password && <p className="text-sm text-red-500">{errors.password.message}</p>}
          
          <div className="pt-1">
            <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
              <div 
                className={`h-full transition-all duration-500 ${
                  strength <= 25 ? "bg-red-500 w-1/4" : 
                  strength <= 50 ? "bg-amber-500 w-1/2" : 
                  strength <= 75 ? "bg-blue-500 w-3/4" : "bg-emerald-500 w-full"
                }`}
              />
            </div>
            <p className="text-[10px] text-slate-400 mt-1 uppercase tracking-wider font-bold">
              Seguridad: {strength <= 25 ? "Débil" : strength <= 50 ? "Media" : strength <= 75 ? "Fuerte" : "Muy fuerte"}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="confirmPassword">Confirmar contraseña</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-3 h-5 w-5 text-slate-400" />
            <Input
              id="confirmPassword"
              type="password"
              className="pl-10 h-12 rounded-xl border-slate-200"
              {...register("confirmPassword")}
            />
          </div>
          {errors.confirmPassword && <p className="text-sm text-red-500">{errors.confirmPassword.message}</p>}
        </div>

        <Button
          type="submit"
          className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold transition-all shadow-lg shadow-emerald-200"
          disabled={isLoading}
        >
          {isLoading ? "Actualizando..." : "Actualizar contraseña"}
        </Button>
      </form>
    </AuthLayout>
  )
}
