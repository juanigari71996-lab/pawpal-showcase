import { useState, useEffect } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Link, useNavigate } from "react-router"
import { Mail, Lock, User, ArrowRight, ArrowLeft, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { useAuthActions } from "@convex-dev/auth/react";
import { pendingBookingPath } from "@/lib/booking-draft"
import { leerPendiente, pendientePath } from "@/lib/pendiente"
import { AvisoPendiente } from "@/components/auth/aviso-pendiente"
import { useCurrentUser } from "@/hooks/use-current-user";
import { useConvex, useMutation } from "convex/react";
import { api } from "@convex/api";

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { AuthLayout } from "@/components/auth/auth-layout"
import { StepIndicator } from "@/components/auth/step-indicator"
import { SocialButtons } from "@/components/auth/social-buttons"
import { Separator } from "@/components/ui/separator"
import { ownerSignupSchema } from "@/lib/validations/auth"
import { SelectorCiudad } from "@/components/shared/selector-ciudad";
import { CurrencyToggle, currencyForCity } from "@/components/shared/currency-toggle"
import { useCurrency } from "@/lib/currency-context"
import { breedsFor } from "@/lib/breeds"
import { NativeSelect } from "@/components/ui/native-select"
import { ExistingAccountNotice } from "@/components/auth/existing-account-notice"
import { SignupPhotoPicker } from "@/components/auth/signup-photo-picker"
import { checkEmailAccount, uploadImage, withAuthRetry } from "@/lib/complete-signup"
import type { z } from "zod"

type OwnerSignupValues = z.infer<typeof ownerSignupSchema>

export default function OwnerSignupPage() {
  const navigate = useNavigate()
  const { signIn } = useAuthActions();
  const { user, isLoading: userLoading } = useCurrentUser();
  const [step, setStep] = useState(1)
  const { setCurrency } = useCurrency()
  const [isLoading, setIsLoading] = useState(false)
  const [isRedirecting, setIsRedirecting] = useState(false)
  const [isCheckingEmail, setIsCheckingEmail] = useState(false)
  const [existingAccount, setExistingAccount] = useState<"password" | "google" | null>(null)
  const [photo, setPhoto] = useState<Blob | null>(null)
  // Quiso escribirle a un cuidador o guardarlo sin cuenta (23/11, ítem 1)
  const [pendiente] = useState(leerPendiente)
  const convex = useConvex()
  const emailStatusQuery = (email: string) => convex.query(api.authFunctions.emailAccountStatus, { email })
  const generateUploadUrl = useMutation(api.files.generateUploadUrl)
  const completeSignup = useMutation(api.users.completeSignup)

  // Redirect if already logged in with a profile. Not while this form is creating the account:
  // onSubmit still has to save the photo and the first pet, and navigates when it's done.
  useEffect(() => {
    if (user && !isRedirecting && !isLoading) {
      setIsRedirecting(true);
      const allRoles = (user as any).roles ?? [user.role];
      if (allRoles.includes("owner")) {
        navigate(pendingBookingPath() ?? pendientePath() ?? "/owner/dashboard", { replace: true });
      } else if (allRoles.includes("sitter")) {
        // Already a sitter visiting owner signup → offer become-owner
        navigate("/become-owner", { replace: true });
      }
    }
  }, [user, navigate, isRedirecting, isLoading]);

  const {
    register,
    handleSubmit,
    trigger,
    setValue,
    watch,
    formState: { errors },
  } = useForm<OwnerSignupValues>({
    resolver: zodResolver(ownerSignupSchema),
    mode: "onChange",
    defaultValues: {
      email: "",
      password: "",
      confirmPassword: "",
      fullName: "",
      city: "",
      petType: "Perro",
      size: "Mediano",
    },
  })

  const nextStep = async () => {
    let fieldsToValidate: (keyof OwnerSignupValues)[] = []
    if (step === 1) {
      fieldsToValidate = ["email", "password", "confirmPassword"]
    } else if (step === 2) {
      fieldsToValidate = ["fullName", "city"]
    }

    const isValid = await trigger(fieldsToValidate)
    if (!isValid) return

    if (step === 1) {
      setIsCheckingEmail(true)
      const status = await checkEmailAccount(emailStatusQuery, watch("email"))
      setIsCheckingEmail(false)
      if (status === "password" || status === "google") {
        setExistingAccount(status)
        return
      }
    }
    setStep(step + 1)
  }

  const emailValue = watch("email")
  useEffect(() => {
    setExistingAccount(null)
  }, [emailValue])

  const prevStep = () => setStep(step - 1)

  const [hp, setHp] = useState("");

  async function onSubmit(data: OwnerSignupValues) {
    if (hp) return; // honeypot filled by bot
    setIsLoading(true)
    try {
      await signIn("password", {
        email: data.email,
        password: data.password,
        flow: "signUp",
        name: data.fullName,
        role: "owner",
        ...(data.phone ? { phone: data.phone } : {}),
        city: data.city,
      });

      // Photo and first pet need the new session, so they're saved right after
      const petName = data.petName?.trim()
      if (photo || petName) {
        try {
          await withAuthRetry(async () => {
            const avatarStorageId = photo ? await uploadImage(generateUploadUrl, photo) : undefined
            await completeSignup({
              ...(avatarStorageId ? { avatarStorageId: avatarStorageId as any } : {}),
              ...(petName
                ? {
                    pet: {
                      name: petName,
                      type: data.petType === "Gato" ? "cat" : data.petType === "Otro" ? "other" : "dog",
                      size: data.size === "Pequeño" ? "small" : data.size === "Grande" ? "large" : "medium",
                      ...(data.breed ? { breed: data.breed } : {}),
                    } as const,
                  }
                : {}),
            })
          })
        } catch {
          toast.error("Tu cuenta se creó, pero no pudimos guardar la foto o la mascota. Podés agregarlas desde tu perfil.")
        }
      }

      toast.success("Cuenta creada")
      navigate(pendingBookingPath() ?? pendientePath() ?? "/owner/dashboard", { replace: true })
    } catch (error) {
      const status = await checkEmailAccount(emailStatusQuery, data.email)
      if (status === "password" || status === "google") {
        setExistingAccount(status)
        setStep(1)
      } else {
        toast.error("No pudimos crear la cuenta. Revisá tu conexión y probá de nuevo.")
      }
      setIsLoading(false)
    }
  }

  // Show loading while checking auth
  if (userLoading || isRedirecting) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
      </div>
    );
  }

  return (
    <AuthLayout
      title={pendiente ? "Creá tu cuenta gratis" : "Registro de Dueño"}
      subtitle={pendiente ? "Te lleva un minuto." : "Creá una cuenta para tu mascota"}
    >
      {pendiente && <AvisoPendiente pendiente={pendiente} modo="registro" />}
      <SocialButtons role="owner" />

      <div className="relative my-6">
        <div className="absolute inset-0 flex items-center">
          <Separator className="w-full" />
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="bg-white px-2 text-slate-500">O registrate con email</span>
        </div>
      </div>

      <input type="text" name="website" value={hp} onChange={(e) => setHp(e.target.value)} className="absolute opacity-0 h-0 w-0 -z-10" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      <StepIndicator currentStep={step} totalSteps={3} />

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        {step === 1 && (
          <div className="space-y-4 animate-in fade-in slide-in-from-right-4 duration-300">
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

            {existingAccount && <ExistingAccountNotice kind={existingAccount} />}

            <div className="space-y-2">
              <Label htmlFor="password">Contraseña</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-3 h-5 w-5 text-slate-400" />
                <Input
                  id="password"
                  type="password"
                  className="pl-10 h-12 rounded-xl border-slate-200"
                  {...register("password")}
                />
              </div>
              {errors.password && <p className="text-sm text-red-500">{errors.password.message}</p>}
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
              {errors.confirmPassword && (
                <p className="text-sm text-red-500">{errors.confirmPassword.message}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="phone">Teléfono (opcional)</Label>
              <div className="relative">
                <Input
                  id="phone"
                  placeholder="+54 11 1234-5678"
                  className="h-12 rounded-xl border-slate-200"
                  {...register("phone")}
                />
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4 animate-in fade-in slide-in-from-right-4 duration-300">
            <div className="space-y-2">
              <Label htmlFor="fullName">Nombre completo</Label>
              <div className="relative">
                <User className="absolute left-3 top-3 h-5 w-5 text-slate-400" />
                <Input
                  id="fullName"
                  placeholder="Juan Pérez"
                  className="pl-10 h-12 rounded-xl border-slate-200"
                  {...register("fullName")}
                />
              </div>
              {errors.fullName && <p className="text-sm text-red-500">{errors.fullName.message}</p>}
            </div>

            <div className="space-y-2">
              <Label>Foto de perfil</Label>
              <SignupPhotoPicker value={photo} onChange={setPhoto} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="city">Ciudad</Label>
              <SelectorCiudad id="city" value={watch("city")} onChange={(val) => { setValue("city", val, { shouldValidate: true }); setCurrency(currencyForCity(val)) }} />
              {errors.city && <p className="text-sm text-red-500">{errors.city.message}</p>}
            </div>

            <div className="space-y-2">
              <Label>Moneda para ver precios</Label>
              <CurrencyToggle />
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4 animate-in fade-in slide-in-from-right-4 duration-300">
            <p className="text-sm text-slate-500 mb-4">Contanos sobre tu primera mascota (opcional)</p>
            
            <div className="space-y-2">
              <Label htmlFor="petName">Nombre de la mascota</Label>
              <Input
                id="petName"
                placeholder="Rex"
                className="h-12 rounded-xl border-slate-200"
                {...register("petName")}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Tipo</Label>
                <NativeSelect
                  {...register("petType", { onChange: () => setValue("breed", "") })}
                >
                  <option value="Perro">Perro</option>
                  <option value="Gato">Gato</option>
                  <option value="Otro">Otro</option>
                </NativeSelect>
              </div>
              <div className="space-y-2">
                <Label>Tamaño</Label>
                <NativeSelect {...register("size")}>
                  <option value="Pequeño">Pequeño</option>
                  <option value="Mediano">Mediano</option>
                  <option value="Grande">Grande</option>
                </NativeSelect>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="breed">Raza</Label>
              <NativeSelect id="breed" {...register("breed")}>
                <option value="">Elegí una raza</option>
                {breedsFor(watch("petType")).map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </NativeSelect>
            </div>

            <Button
              type="button"
              variant="ghost"
              className="w-full text-slate-500 hover:text-slate-700"
              onClick={() => onSubmit({ ...watch(), petName: "" })}
              disabled={isLoading}
            >
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Creando cuenta...
                </>
              ) : (
                "Agregar mascota después y finalizar"
              )}
            </Button>
          </div>
        )}

        <div className="flex gap-4 pt-4">
          {step > 1 && (
            <Button
              type="button"
              variant="outline"
              className="flex-1 h-12 rounded-xl border-slate-200"
              onClick={prevStep}
              disabled={isLoading}
            >
              <ArrowLeft className="mr-2 h-4 w-4" /> Atrás
            </Button>
          )}
          {step < 3 ? (
            <Button
              key="next"
              type="button"
              className="flex-1 h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white"
              onClick={nextStep}
              disabled={isCheckingEmail}
            >
              {isCheckingEmail ? <Loader2 className="h-4 w-4 animate-spin" /> : <>Siguiente <ArrowRight className="ml-2 h-4 w-4" /></>}
            </Button>
          ) : (
            <Button
              key="submit"
              type="submit"
              className="flex-1 h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white"
              disabled={isLoading}
            >
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Registrando...
                </>
              ) : (
                "Completar registro"
              )}
            </Button>
          )}
        </div>

        <div className="text-center pt-4 border-t border-slate-100">
          <p className="text-sm text-slate-500">
            ¿Ya tenés cuenta?{" "}
            <Link to="/login" className="font-semibold text-emerald-600 hover:text-emerald-500">
              Iniciá sesión
            </Link>
          </p>
        </div>
      </form>
    </AuthLayout>
  )
}
