import { useState, useEffect } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Link, useNavigate } from "react-router"
import { ArrowRight, ArrowLeft, Loader2, MapPin } from "lucide-react"
import { toast } from "sonner"
import { useAuthActions } from "@convex-dev/auth/react";
import { useCurrentUser } from "@/hooks/use-current-user";
import { useConvex, useMutation } from "convex/react";
import { api } from "@convex/api";

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Checkbox } from "@/components/ui/checkbox"
import { Slider } from "@/components/ui/slider"
import { AuthLayout } from "@/components/auth/auth-layout"
import { StepIndicator } from "@/components/auth/step-indicator"
import { SocialButtons } from "@/components/auth/social-buttons"
import { Separator } from "@/components/ui/separator"
import { sitterSignupSchema } from "@/lib/validations/auth"
import { SelectorCiudad } from "@/components/shared/selector-ciudad";
import { currencyForCity } from "@/components/shared/currency-toggle"
import { ServicePriceInputs, toServicePrices } from "@/components/auth/service-price-inputs"
import { useCurrency } from "@/lib/currency-context"
import { ExistingAccountNotice } from "@/components/auth/existing-account-notice"
import { SignupPhotoPicker } from "@/components/auth/signup-photo-picker"
import { InfoCuidador } from "@/components/auth/info-cuidador"
import { HojaBarrioCuidador, tieneBarrios } from "@/components/sitter/barrio-cuidador"
import type { Barrio } from "@/lib/barrios"
import { checkEmailAccount, uploadImage, withAuthRetry } from "@/lib/complete-signup"
import type { z } from "zod"

type SitterSignupValues = z.infer<typeof sitterSignupSchema>

const SERVICES = [
  { id: "guarderia", label: "Guardería" },
  { id: "paseo", label: "Paseo" },
  { id: "visita", label: "Alimentación / visita" },
  { id: "entrenamiento", label: "Entrenamiento" },
]

const PET_TYPES = [
  { id: "perros", label: "Perros" },
  { id: "gatos", label: "Gatos" },
  { id: "otros", label: "Otros" },
]

const DOG_SIZES = [
  { id: "pequeno", label: "Pequeño" },
  { id: "mediano", label: "Mediano" },
  { id: "grande", label: "Grande" },
]

const DAYS = [
  { id: "lun", label: "Lun" },
  { id: "mar", label: "Mar" },
  { id: "mie", label: "Mié" },
  { id: "jue", label: "Jue" },
  { id: "vie", label: "Vie" },
  { id: "sab", label: "Sáb" },
  { id: "dom", label: "Dom" },
]

export default function SitterSignupPage() {
  const navigate = useNavigate()
  const { signIn } = useAuthActions();
  const { user, isLoading: userLoading } = useCurrentUser();
  const updateSitterProfile = useMutation(api.authFunctions.addRoleToUser);
  const correctGoogleSignupRole = useMutation(api.authFunctions.correctGoogleSignupRole);
  const [step, setStep] = useState(1)
  const { setCurrency } = useCurrency()
  const [isLoading, setIsLoading] = useState(false)
  const [isRedirecting, setIsRedirecting] = useState(false)
  const [isCheckingEmail, setIsCheckingEmail] = useState(false)
  const [existingAccount, setExistingAccount] = useState<"password" | "google" | null>(null)
  const [photo, setPhoto] = useState<Blob | null>(null)
  const convex = useConvex()
  const emailStatusQuery = (email: string) => convex.query(api.authFunctions.emailAccountStatus, { email })
  const generateUploadUrl = useMutation(api.files.generateUploadUrl)
  const completeSignup = useMutation(api.users.completeSignup)
  const guardarUbicacion = useMutation(api.users.updateUserLocation)
  // Ítem 19 (CUIDADOR-5): barrio elegido en el paso 2; se guarda su centro al crear la cuenta
  const [barrioElegido, setBarrioElegido] = useState<Barrio | null>(null)
  const [hojaBarrio, setHojaBarrio] = useState(false)

  // Redirect if already logged in with a profile. Not while this form is creating the account:
  // onSubmit still has to save services, prices, days and photo, and navigates when it's done.
  useEffect(() => {
    if (user && !isRedirecting && !isLoading) {
      const params = new URLSearchParams(window.location.search);
      const googleRole = params.get("google_role");

      // Google OAuth landed here with wrong role — correct it
      if (googleRole === "sitter" && user.role !== "sitter" && (user as any).authProvider === "google") {
        window.history.replaceState({}, "", window.location.pathname);
        correctGoogleSignupRole({ intendedRole: "sitter" });
        return;
      }

      setIsRedirecting(true);
      const allRoles = (user as any).roles ?? [user.role];
      if (allRoles.includes("sitter")) {
        navigate("/sitter/dashboard", { replace: true });
      } else if (allRoles.includes("owner")) {
        // Already an owner visiting sitter signup → offer become-sitter
        navigate("/become-sitter", { replace: true });
      }
    }
  }, [user, navigate, isRedirecting, isLoading, correctGoogleSignupRole]);

  const {
    register,
    handleSubmit,
    trigger,
    setValue,
    watch,
    formState: { errors },
  } = useForm<SitterSignupValues>({
    resolver: zodResolver(sitterSignupSchema) as any,
    mode: "onChange",
    defaultValues: {
      email: "",
      password: "",
      confirmPassword: "",
      phone: "",
      fullName: "",
      bio: "",
      city: "",
      experience: "",
      services: [],
      petTypes: [],
      dogSizes: [],
      radius: [5],
      prices: {},
      availability: [],
      terms: false,
    },
  })

  const services = watch("services")
  const petTypes = watch("petTypes")
  const dogSizes = watch("dogSizes")
  const availability = watch("availability")
  const radius = watch("radius")
  const prices = watch("prices")
  const city = watch("city")
  const barrio = barrioElegido && barrioElegido.city === city ? barrioElegido : null

  const nextStep = async () => {
    let fieldsToValidate: (keyof SitterSignupValues)[] = []
    if (step === 1) {
      fieldsToValidate = ["email", "password", "confirmPassword", "phone"]
    } else if (step === 2) {
      fieldsToValidate = ["fullName", "bio", "city", "experience"]
    } else if (step === 3) {
      fieldsToValidate = ["services", "petTypes"]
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

  async function onSubmit(data: SitterSignupValues) {
    if (hp) return; // honeypot
    setIsLoading(true)
    try {
      await signIn("password", {
        email: data.email,
        password: data.password,
        flow: "signUp",
        name: data.fullName,
        role: "sitter",
        ...(data.phone ? { phone: data.phone } : {}),
        city: data.city,
        bio: data.bio,
        experienceYears: parseInt(data.experience) || 0,
      });

      // Save sitter profile data collected in steps 2-4 (needs the new session)
      let saved = true
      try {
        await withAuthRetry(() => updateSitterProfile({
          role: "sitter",
          bio: data.bio,
          experienceYears: parseInt(data.experience) || 0,
          services: data.services,
          acceptsDogs: data.petTypes.includes("perros"),
          acceptsCats: data.petTypes.includes("gatos"),
          acceptsOtherPets: data.petTypes.includes("otros"),
          // Sin ningún tamaño marcado ("si aplica") acepta todos
          acceptsSmallDogs: !data.dogSizes?.length || data.dogSizes.includes("pequeno"),
          acceptsMediumDogs: !data.dogSizes?.length || data.dogSizes.includes("mediano"),
          acceptsLargeDogs: !data.dogSizes?.length || data.dogSizes.includes("grande"),
          serviceRadius: data.radius[0],
          servicePrices: toServicePrices(data.services, data.prices),
          availability: data.availability,
        }));
      } catch {
        saved = false
      }
      if (barrio) {
        try {
          await withAuthRetry(() => guardarUbicacion({ latitude: barrio.lat, longitude: barrio.lng, source: "manual" }))
        } catch {
          saved = false
        }
      }
      if (photo) {
        try {
          await withAuthRetry(async () => {
            const avatarStorageId = await uploadImage(generateUploadUrl, photo)
            await completeSignup({ avatarStorageId: avatarStorageId as any })
          })
        } catch {
          saved = false
        }
      }

      if (saved) {
        toast.success("Cuenta creada")
        navigate("/sitter/dashboard", { replace: true })
      } else {
        toast.error("Tu cuenta se creó, pero algunos datos no se guardaron. Completalos en tu perfil.")
        navigate("/sitter/profile", { replace: true })
      }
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
    <AuthLayout title="Registro de Cuidador" subtitle="Ganá plata cuidando mascotas en tu barrio">
      {/* Ítem 13 (CUIDADOR-2): antes de dar sus datos lee cuánto se cobra, la comisión y cómo le pagan */}
      {step === 1 && <InfoCuidador className="mb-6" />}
      <SocialButtons role="sitter" />

      <div className="relative my-6">
        <div className="absolute inset-0 flex items-center">
          <Separator className="w-full" />
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="bg-white px-2 text-slate-500">O registrate con email</span>
        </div>
      </div>

      <StepIndicator currentStep={step} totalSteps={4} />

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        {step === 1 && (
          <div className="space-y-4 animate-in fade-in slide-in-from-right-4 duration-300">
            <div className="space-y-2">
              <Label htmlFor="email">Correo electrónico</Label>
              <Input
                id="email"
                type="email"
                placeholder="tu@ejemplo.com"
                className="h-12 rounded-xl border-slate-200"
                {...register("email")}
              />
              {errors.email && <p className="text-sm text-red-500">{errors.email.message}</p>}
            </div>

            {existingAccount && <ExistingAccountNotice kind={existingAccount} />}

            <div className="space-y-2">
              <Label htmlFor="password">Contraseña</Label>
              <Input
                id="password"
                type="password"
                className="h-12 rounded-xl border-slate-200"
                {...register("password")}
              />
              {errors.password && <p className="text-sm text-red-500">{errors.password.message}</p>}
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Confirmar contraseña</Label>
              <Input
                id="confirmPassword"
                type="password"
                className="h-12 rounded-xl border-slate-200"
                {...register("confirmPassword")}
              />
              {errors.confirmPassword && <p className="text-sm text-red-500">{errors.confirmPassword.message}</p>}
            </div>

            <div className="space-y-2">
              <Label htmlFor="phone">Teléfono (WhatsApp)</Label>
              <Input
                id="phone"
                placeholder="+54 11 1234-5678"
                className="h-12 rounded-xl border-slate-200"
                {...register("phone")}
              />
              {errors.phone && <p className="text-sm text-red-500">{errors.phone.message}</p>}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4 animate-in fade-in slide-in-from-right-4 duration-300">
            <div className="space-y-2">
              <Label htmlFor="fullName">Nombre completo</Label>
              <Input
                id="fullName"
                placeholder="Juan Pérez"
                className="h-12 rounded-xl border-slate-200"
                {...register("fullName")}
              />
              {errors.fullName && <p className="text-sm text-red-500">{errors.fullName.message}</p>}
            </div>

            <div className="space-y-2">
              <Label>Foto de perfil</Label>
              <SignupPhotoPicker value={photo} onChange={setPhoto} />
              <p className="text-xs text-slate-500">Sin foto no aparecés en Explorar. Si no tenés una a mano, la podés subir después desde tu perfil.</p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="bio">Sobre ti / Biografía</Label>
              <Textarea
                id="bio"
                placeholder="Contanos sobre tu experiencia con animales..."
                className="min-h-[100px] rounded-xl border-slate-200"
                {...register("bio")}
              />
              {errors.bio && <p className="text-sm text-red-500">{errors.bio.message}</p>}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="city">Ciudad</Label>
                <SelectorCiudad id="city" value={city} onChange={(val) => { setValue("city", val, { shouldValidate: true }); setCurrency(currencyForCity(val)) }} />
                {errors.city && <p className="text-sm text-red-500">{errors.city.message}</p>}
              </div>
              <div className="space-y-2">
                <Label htmlFor="experience">Años experiencia</Label>
                <Input
                  id="experience"
                  type="number"
                  placeholder="2"
                  className="h-12 rounded-xl border-slate-200"
                  {...register("experience")}
                />
                {errors.experience && <p className="text-sm text-red-500">{errors.experience.message}</p>}
              </div>
            </div>

            {tieneBarrios(city) && (
              <div className="space-y-2">
                <Label htmlFor="barrio">¿En qué barrio estás?</Label>
                <button
                  id="barrio"
                  type="button"
                  onClick={() => setHojaBarrio(true)}
                  className="flex h-12 w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 text-left text-sm"
                >
                  <span className={barrio ? "text-slate-900" : "text-slate-500"}>{barrio ? barrio.name : "Elegí tu barrio"}</span>
                  <MapPin className="h-4 w-4 shrink-0 text-slate-500" />
                </button>
                <p className="text-xs text-slate-500">Así te encuentran los dueños de tu zona. Guardamos el centro del barrio, nunca tu dirección.</p>
              </div>
            )}
            <HojaBarrioCuidador
              abierta={hojaBarrio}
              ciudad={city}
              onElegir={(b) => {
                setBarrioElegido(b)
                if (b.city !== city) {
                  setValue("city", b.city, { shouldValidate: true })
                  setCurrency(currencyForCity(b.city))
                }
                setHojaBarrio(false)
              }}
              onCerrar={() => setHojaBarrio(false)}
            />
          </div>
        )}

        {step === 3 && (
          <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
            <div className="space-y-3">
              <Label className="text-base">Servicios que ofrecés</Label>
              <div className="grid grid-cols-1 gap-2">
                {SERVICES.map((service) => (
                  <div key={service.id} className="flex items-center space-x-3 p-3 rounded-xl border border-slate-100 hover:bg-slate-50 transition-colors">
                    <Checkbox
                      id={service.id}
                      checked={services.includes(service.id)}
                      onCheckedChange={(checked) => {
                        if (checked) setValue("services", [...services, service.id])
                        else setValue("services", services.filter((s) => s !== service.id))
                      }}
                    />
                    <Label htmlFor={service.id} className="flex-1 cursor-pointer font-normal">{service.label}</Label>
                  </div>
                ))}
              </div>
              {errors.services && <p className="text-sm text-red-500">{errors.services.message}</p>}
            </div>

            <div className="space-y-3">
              <Label className="text-base">Mascotas que aceptás</Label>
              <div className="flex flex-wrap gap-4">
                {PET_TYPES.map((type) => (
                  <div key={type.id} className="flex items-center space-x-2">
                    <Checkbox
                      id={type.id}
                      checked={petTypes.includes(type.id)}
                      onCheckedChange={(checked) => {
                        if (checked) setValue("petTypes", [...petTypes, type.id])
                        else setValue("petTypes", petTypes.filter((t) => t !== type.id))
                      }}
                    />
                    <Label htmlFor={type.id} className="font-normal">{type.label}</Label>
                  </div>
                ))}
              </div>
              {errors.petTypes && <p className="text-sm text-red-500">{errors.petTypes.message}</p>}
            </div>

            <div className="space-y-3">
              <Label className="text-base">Tamaño de perros (si aplica)</Label>
              <p className="text-sm text-pp-muted -mt-1">Si no marcás ninguno, aceptás perros de todos los tamaños.</p>
              <div className="flex flex-wrap gap-4">
                {DOG_SIZES.map((size) => (
                  <div key={size.id} className="flex items-center space-x-2">
                    <Checkbox
                      id={size.id}
                      checked={dogSizes?.includes(size.id)}
                      onCheckedChange={(checked) => {
                        const current = dogSizes || []
                        if (checked) setValue("dogSizes", [...current, size.id])
                        else setValue("dogSizes", current.filter((s) => s !== size.id))
                      }}
                    />
                    <Label htmlFor={size.id} className="font-normal">{size.label}</Label>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <Label className="text-base">Radio de servicio</Label>
                <span className="text-emerald-600 font-bold">{radius[0]} km</span>
              </div>
              <Slider
                value={radius}
                onValueChange={(val) => setValue("radius", val)}
                max={20}
                min={1}
                step={1}
                className="py-4"
              />
            </div>

            <ServicePriceInputs
              services={services}
              prices={prices ?? {}}
              onChange={(type, value) => setValue("prices", { ...(prices ?? {}), [type]: value }, { shouldValidate: false })}
              city={city}
              error={(errors.prices as any)?.message}
            />

            <div className="space-y-3">
              <Label className="text-base">Disponibilidad semanal</Label>
              <div className="flex flex-wrap gap-3">
                {DAYS.map((day) => (
                  <button
                    key={day.id}
                    type="button"
                    onClick={() => {
                      if (availability.includes(day.id)) {
                        setValue("availability", availability.filter((d) => d !== day.id))
                      } else {
                        setValue("availability", [...availability, day.id])
                      }
                    }}
                    className={`h-11 w-11 rounded-full text-xs font-bold transition-all border ${
                      availability.includes(day.id)
                        ? "bg-emerald-600 border-emerald-600 text-white shadow-lg shadow-emerald-100"
                        : "bg-white border-slate-200 text-slate-500 hover:border-emerald-200"
                    }`}
                  >
                    {day.label}
                  </button>
                ))}
              </div>
              {errors.availability && <p className="text-sm text-red-500">{errors.availability.message}</p>}
            </div>

            <div className="flex items-start space-x-3 pt-4">
              <Checkbox
                id="terms"
                checked={watch("terms")}
                onCheckedChange={(checked) => setValue("terms", checked === true)}
              />
              <div className="grid gap-1.5 leading-none">
                <Label htmlFor="terms" className="text-sm font-normal text-slate-600">
                  Acepto los términos de servicio y la política de privacidad de PawPal.
                </Label>
                {errors.terms && <p className="text-xs text-red-500">{errors.terms.message}</p>}
              </div>
            </div>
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
          {step < 4 ? (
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
              className="flex-1 h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg shadow-emerald-200"
              disabled={isLoading}
            >
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Creando perfil...
                </>
              ) : (
                "Finalizar registro"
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
