import { useState, useEffect, useRef } from "react";
import { useNavigate, Link } from "react-router";
import { useCurrentUser, saveDeviceMode } from "@/hooks/use-current-user";
import { useCargandoSesion } from "@/hooks/use-cargando-sesion";
import { InfoCuidador } from "@/components/auth/info-cuidador";
import { useMutation } from "convex/react";
import { api } from "@convex/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { PawPrint, ArrowRight, ArrowLeft, Loader2, CheckCircle2 } from "lucide-react";
import { PawLogo } from "@/components/shared/paw-logo";
import { toast } from "sonner";
import { ServicePriceInputs, allServicesPriced, toServicePrices } from "@/components/auth/service-price-inputs";

const SERVICES = [
  { id: "guarderia", label: "Guardería" },
  { id: "paseo", label: "Paseo" },
  { id: "visita", label: "Alimentación / visita" },
  { id: "entrenamiento", label: "Entrenamiento" },
];

export default function BecomeSitterPage() {
  const navigate = useNavigate();
  const { user, isLoading, allRoles } = useCurrentUser();
  // Al abrir la app, user puede llegar en null un instante aunque haya sesión: se espera a que se aplique el login
  const cargando = useCargandoSesion(!!user, isLoading);
  const addRoleToUser = useMutation(api.authFunctions.addRoleToUser);
  const switchActiveMode = useMutation(api.users.switchActiveMode);

  const [step, setStep] = useState(1); // 1 = perfil, 2 = servicios, 3 = éxito
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    bio: "",
    experience: "",
    services: [] as string[],
    prices: {} as Record<string, string>,
    terms: false,
  });

  // Recién activado acá: mostrar la pantalla de éxito en vez de saltar directo al panel
  const justActivated = useRef(false);
  // Already a sitter → redirect
  useEffect(() => {
    if (!isLoading && user && allRoles.includes("sitter") && !justActivated.current) {
      navigate("/sitter/dashboard", { replace: true });
    }
  }, [user, isLoading, allRoles, navigate]);

  // Sin cuenta → registro de cuidador, no el login (ítem 12 · CUIDADOR-1): "Quiero ser cuidador" y /convertite-en-cuidador
  useEffect(() => {
    if (!cargando && !user) {
      navigate("/signup/sitter", { replace: true });
    }
  }, [user, cargando, navigate]);

  const toggleService = (id: string) => {
    setFormData((prev) => ({
      ...prev,
      services: prev.services.includes(id)
        ? prev.services.filter((s) => s !== id)
        : [...prev.services, id],
    }));
  };

  const handleNext = () => {
    if (!formData.bio || formData.bio.length < 20) {
      toast.error("Contanos un poco más sobre vos (mínimo 20 caracteres)");
      return;
    }
    if (!formData.experience) {
      toast.error("Indicá tus años de experiencia");
      return;
    }
    setStep(2);
  };

  const handleSubmit = async () => {
    if (formData.services.length === 0) {
      toast.error("Seleccioná al menos un servicio");
      return;
    }
    if (!allServicesPriced(formData.services, formData.prices)) {
      toast.error("Poné un precio para cada servicio que ofrecés");
      return;
    }
    if (!formData.terms) {
      toast.error("Debés aceptar los términos para continuar");
      return;
    }
    setIsSubmitting(true);
    justActivated.current = true;
    try {
      await addRoleToUser({
        role: "sitter",
        bio: formData.bio,
        experienceYears: parseInt(formData.experience) || 0,
        services: formData.services,
        servicePrices: toServicePrices(formData.services, formData.prices),
      });
      // Recién activado: la cuenta pasa a modo cuidador en este dispositivo (y el servidor también lo guarda, #56)
      if (user) saveDeviceMode(String(user._id), "sitter");
      await switchActiveMode({ mode: "sitter" }).catch(() => {});
      setStep(3); // show success screen
    } catch (error) {
      justActivated.current = false;
      toast.error(error instanceof Error ? error.message : "Error al crear el perfil");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (cargando || !user) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-pp-bg">
        <Loader2 className="h-8 w-8 animate-spin text-pp-green" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-pp-bg">
      {/* Navbar */}
      <nav className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-pp-border">
        <div className="mx-auto max-w-[1200px] px-6 h-16 flex items-center justify-between">
          <PawLogo size="sm" linkTo="/" className="text-pp-text" />
          <Button variant="ghost" size="sm" asChild className="text-pp-muted hover:text-pp-green rounded-full">
            <Link to="/">← Volver al dashboard</Link>
          </Button>
        </div>
      </nav>

      <main className="mx-auto max-w-2xl px-6 py-12">
        {/* Hero */}
        <div className="text-center mb-10">
          <div className="inline-flex items-center justify-center bg-pp-mint rounded-2xl p-4 mb-5">
            <PawPrint className="h-10 w-10 text-pp-green" />
          </div>
          <h1 className="text-3xl font-extrabold text-pp-text mb-3">
            Convertite en Cuidador
          </h1>
          <p className="text-pp-muted text-lg max-w-lg mx-auto">
            Tu cuenta actual se mantiene. Solo estamos agregando el modo Cuidador a tu perfil existente.
          </p>
        </div>

        {/* Ítem 13 (CUIDADOR-2): cuánto se cobra, sin comisión, cómo le pagan y qué necesita para aparecer */}
        {step < 3 && <InfoCuidador className="mb-10" />}

        {/* Step indicator — hidden on success screen */}
        {step < 3 && (
          <div className="flex items-center gap-3 mb-8">
            {[1, 2].map((s) => (
              <div key={s} className="flex items-center gap-3">
                <div
                  className={`h-8 w-8 rounded-full flex items-center justify-center text-sm font-bold transition-colors ${
                    s <= step ? "bg-pp-green text-white" : "bg-pp-border text-pp-muted"
                  }`}
                >
                  {s}
                </div>
                {s < 2 && <div className={`flex-1 h-0.5 w-16 ${step > s ? "bg-pp-green" : "bg-pp-border"}`} />}
              </div>
            ))}
            <span className="text-sm text-pp-muted ml-2">
              {step === 1 ? "Tu perfil" : "Servicios"}
            </span>
          </div>
        )}

        {/* Form card */}
        <div className="bg-white rounded-2xl border border-pp-border shadow-sm p-8">
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-xl font-bold text-pp-text mb-1">Sobre vos</h2>
                <p className="text-sm text-pp-muted">Contale a los dueños quién sos y por qué cuidás mascotas.</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bio" className="text-pp-text font-semibold text-sm">
                  Biografía <span className="text-rose-500">*</span>
                </Label>
                <Textarea
                  id="bio"
                  placeholder="Soy amante de los animales hace más de 5 años. Tengo perros propios y sé cómo manejar distintas razas y temperamentos..."
                  className="min-h-[120px] rounded-xl border-pp-border focus-visible:ring-pp-green/30 focus-visible:border-pp-green resize-none"
                  value={formData.bio}
                  onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
                />
                <p className="text-xs text-pp-muted">{formData.bio.length}/500 caracteres</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="experience" className="text-pp-text font-semibold text-sm">
                  Años de experiencia <span className="text-rose-500">*</span>
                </Label>
                <Input
                  id="experience"
                  type="number"
                  min="0"
                  max="50"
                  placeholder="Ej: 3"
                  className="rounded-xl border-pp-border focus-visible:ring-pp-green/30 focus-visible:border-pp-green"
                  value={formData.experience}
                  onChange={(e) => setFormData({ ...formData, experience: e.target.value })}
                />
              </div>
              <Button
                className="w-full bg-pp-green hover:bg-pp-dark text-white rounded-full h-12 font-semibold gap-2"
                onClick={handleNext}
              >
                Siguiente <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          )}

          {step === 3 && (
            <div className="flex flex-col items-center text-center py-6 space-y-5">
              <div className="bg-pp-mint rounded-full p-5">
                <CheckCircle2 className="h-12 w-12 text-pp-green" />
              </div>
              <div>
                <h2 className="text-2xl font-extrabold text-pp-text mb-2">¡Ya sos Cuidador!</h2>
                <p className="text-pp-muted max-w-sm mx-auto">
                  Tu perfil de cuidador fue creado exitosamente. Completá tus servicios y disponibilidad para empezar a recibir reservas.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3 w-full pt-2">
                <Button
                  variant="outline"
                  className="border-pp-border rounded-full font-semibold"
                  onClick={() => navigate("/sitter/services")}
                >
                  Configurar servicios
                </Button>
                <Button
                  className="bg-pp-green hover:bg-pp-dark text-white rounded-full font-semibold gap-2"
                  onClick={() => navigate("/sitter/dashboard", { replace: true })}
                >
                  Ir al panel <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-xl font-bold text-pp-text mb-1">¿Qué servicios ofrecés?</h2>
                <p className="text-sm text-pp-muted">Podés cambiar esto en cualquier momento desde tu perfil de cuidador.</p>
              </div>
              <div className="space-y-2">
                {SERVICES.map((service) => (
                  <label
                    key={service.id}
                    className={`flex items-center gap-3 p-4 rounded-xl border-2 cursor-pointer transition-all ${
                      formData.services.includes(service.id)
                        ? "border-pp-green bg-pp-mint/50"
                        : "border-pp-border bg-white hover:border-pp-green/50"
                    }`}
                  >
                    <Checkbox
                      checked={formData.services.includes(service.id)}
                      onCheckedChange={() => toggleService(service.id)}
                      className="data-[state=checked]:bg-pp-green data-[state=checked]:border-pp-green"
                    />
                    <span className="font-semibold text-sm text-pp-text">{service.label}</span>
                  </label>
                ))}
              </div>
              <ServicePriceInputs
                services={formData.services}
                prices={formData.prices}
                onChange={(type, value) => setFormData((prev) => ({ ...prev, prices: { ...prev.prices, [type]: value } }))}
                city={(user as any)?.city}
              />
              <label className="flex items-start gap-3 p-4 rounded-xl border border-pp-border cursor-pointer">
                <Checkbox
                  checked={formData.terms}
                  onCheckedChange={(checked) => setFormData({ ...formData, terms: checked === true })}
                  className="mt-0.5 data-[state=checked]:bg-pp-green data-[state=checked]:border-pp-green"
                />
                <span className="text-sm text-pp-muted">
                  Acepto los <span className="text-pp-green font-semibold">términos de servicio</span> y la <span className="text-pp-green font-semibold">política de privacidad</span> de PawPal para cuidadores.
                </span>
              </label>
              <div className="flex gap-3">
                <Button
                  variant="outline"
                  className="flex-1 border-pp-border rounded-full font-semibold"
                  onClick={() => setStep(1)}
                  disabled={isSubmitting}
                >
                  <ArrowLeft className="h-4 w-4 mr-2" /> Atrás
                </Button>
                <Button
                  className="flex-1 bg-pp-green hover:bg-pp-dark text-white rounded-full h-12 font-semibold gap-2"
                  onClick={handleSubmit}
                  disabled={isSubmitting}
                >
                  {isSubmitting ? (
                    <><Loader2 className="h-4 w-4 animate-spin" /> Creando perfil...</>
                  ) : (
                    "Activar modo Cuidador"
                  )}
                </Button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
