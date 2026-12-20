import { useState } from "react";
import { useNavigate } from "react-router";
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/api";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Checkbox } from "@/components/ui/checkbox";
import { ChevronLeft, ChevronRight, CheckCircle2, Plus, Trash2, Store, Clock } from "lucide-react";
import { PawLogo } from "@/components/shared/paw-logo";
import { Link } from "react-router";
import { SelectorCiudad } from "@/components/shared/selector-ciudad";
import { useCurrency } from "@/lib/currency-context";

// Tienda fase 1 (23/11): "Pet shop" (vende productos; los servicios son opcionales)
const BUSINESS_TYPES = [
  { value: "petshop", label: "Pet shop" },
  { value: "hotel", label: "Hotel canino" },
  { value: "kennel", label: "Guardería" },
  { value: "trainer", label: "Entrenador" },
  { value: "groomer", label: "Peluquería" },
  { value: "daycare", label: "Centro de día" },
  { value: "vet", label: "Veterinaria" },
  { value: "other", label: "Otro" },
];

const STEPS = ["Datos del negocio", "Contacto y redes", "Servicios", "Revisión"];

interface Service {
  name: string;
  price: string;
  description: string;
}

export default function BecomeBusiness() {
  const navigate = useNavigate();
  const { formatPrice } = useCurrency();
  const submitApplication = useMutation(api.businesses.submitBusinessApplication);
  const pendingApp = useQuery(api.businesses.getMyPendingApplication);
  const withdrawApp = useMutation(api.businesses.withdrawApplication);
  const [withdrawing, setWithdrawing] = useState(false);

  const [step, setStep] = useState(0);
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [agreed, setAgreed] = useState(false);

  // Step 1
  const [businessName, setBusinessName] = useState("");
  const [businessType, setBusinessType] = useState("");
  const [description, setDescription] = useState("");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");

  // Step 2
  const [phone, setPhone] = useState("");
  const [website, setWebsite] = useState("");
  const [instagram, setInstagram] = useState("");

  // Step 3
  const [services, setServices] = useState<Service[]>([
    { name: "", price: "", description: "" },
  ]);

  const addService = () => {
    setServices([...services, { name: "", price: "", description: "" }]);
  };
  const removeService = (i: number) => {
    setServices(services.filter((_, idx) => idx !== i));
  };
  const updateService = (i: number, field: keyof Service, value: string) => {
    const updated = [...services];
    updated[i] = { ...updated[i], [field]: value };
    setServices(updated);
  };

  const canGoNext = () => {
    if (step === 0) return businessName && businessType && description.length >= 50 && city;
    if (step === 1) return !!phone;
    // Un pet shop puede no tener servicios: sus productos los carga después de la aprobación
    if (step === 2) return businessType === "petshop" || services.some((s) => s.name && s.price);
    return agreed;
  };

  const handleNext = () => {
    if (step < 3) setStep(step + 1);
  };
  const handleBack = () => {
    if (step > 0) setStep(step - 1);
  };

  const handleSubmit = async () => {
    if (!agreed) return;
    setLoading(true);
    try {
      const validServices = services
        .filter((s) => s.name && s.price)
        .map((s) => ({
          name: s.name,
          price: parseFloat(s.price),
          description: s.description || undefined,
        }));

      await submitApplication({
        businessName,
        businessType,
        description,
        city,
        address: address || undefined,
        contactPhone: phone,
        website: website || undefined,
        instagram: instagram || undefined,
        services: validServices,
      });
      setSubmitted(true);
    } catch (err: any) {
      toast.error(err.message ?? "Error al enviar la solicitud");
    } finally {
      setLoading(false);
    }
  };

  if (submitted) {
    return (
      <div className="min-h-screen bg-pp-bg flex flex-col items-center justify-center px-4 py-16 text-center">
        <div className="bg-white rounded-3xl shadow-lg p-10 max-w-md w-full">
          <div className="flex justify-center mb-6">
            <div className="bg-pp-mint rounded-full p-5">
              <CheckCircle2 className="h-12 w-12 text-pp-green" />
            </div>
          </div>
          <h1 className="text-2xl font-black text-pp-text mb-3">¡Solicitud enviada!</h1>
          <p className="text-pp-muted text-sm leading-relaxed mb-8">
            Tu solicitud fue enviada correctamente. Te contactamos cuando revisemos tu solicitud.
          </p>
          <Button
            className="w-full rounded-full bg-pp-green hover:bg-pp-greenHover text-white font-bold"
            onClick={() => navigate("/")}
          >
            Volver al inicio
          </Button>
        </div>
      </div>
    );
  }

  // Show pending application with withdraw option
  // PANTALLAS-2 (revisión 23/11): decía `success`, que no existe, y la pantalla se rompía con una solicitud pendiente
  if (pendingApp && !submitted) {
    return (
      <div className="min-h-screen bg-pp-bg flex items-center justify-center p-6">
        <div className="max-w-md w-full text-center space-y-6">
          <div className="bg-amber-100 rounded-full p-5 w-fit mx-auto">
            <Clock className="h-10 w-10 text-amber-600" />
          </div>
          <h1 className="text-2xl font-medium tracking-tight text-pp-text">Solicitud pendiente</h1>
          <p className="text-pp-muted text-sm">
            Tu solicitud para <b>{pendingApp.businessName}</b> está en revisión.
            Te contactamos cuando la revisemos.
          </p>
          <div className="flex flex-col gap-3">
            <Button
              variant="outline"
              className="w-full rounded-full border-rose-300 text-rose-600 hover:bg-rose-50 font-medium"
              onClick={async () => {
                setWithdrawing(true);
                try {
                  await withdrawApp();
                  toast.success("Solicitud retirada");
                } catch (err: any) {
                  toast.error(err?.message ?? "Error al retirar la solicitud");
                } finally {
                  setWithdrawing(false);
                }
              }}
              disabled={withdrawing}
            >
              {withdrawing ? "Retirando..." : "Retirar solicitud"}
            </Button>
            <Button
              variant="ghost"
              className="w-full rounded-full text-pp-muted"
              onClick={() => navigate("/")}
            >
              Volver al inicio
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-pp-bg">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-white border-b border-pp-border">
        <div className="container mx-auto px-4 py-4 flex items-center gap-3">
          <PawLogo size="sm" linkTo="/" className="text-pp-text" />
          <span className="text-pp-muted">/</span>
          <span className="text-sm font-semibold text-pp-text">Registrar negocio</span>
        </div>
      </header>

      <div className="container mx-auto px-4 py-8 max-w-2xl">
        {/* Step indicator */}
        <div className="mb-8">
          <div className="flex items-center gap-2 mb-3">
            {STEPS.map((label, i) => (
              <div key={i} className="flex items-center gap-2 flex-1 last:flex-none">
                <div className="flex flex-col items-center gap-1 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold transition-colors shrink-0 ${
                      i < step
                        ? "bg-pp-green text-white"
                        : i === step
                        ? "bg-pp-green text-white ring-4 ring-pp-mint"
                        : "bg-pp-border text-pp-muted"
                    }`}
                  >
                    {i < step ? <CheckCircle2 className="h-4 w-4" /> : i + 1}
                  </div>
                  <span
                    className={`text-xs font-semibold hidden sm:block ${
                      i === step ? "text-pp-green" : "text-pp-muted"
                    }`}
                  >
                    {label}
                  </span>
                </div>
                {i < STEPS.length - 1 && (
                  <div
                    className={`flex-1 h-0.5 mt-[-14px] mx-1 rounded-full transition-colors ${
                      i < step ? "bg-pp-green" : "bg-pp-border"
                    }`}
                  />
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Card */}
        <div className="bg-white rounded-3xl shadow-sm border border-pp-border p-6 md:p-8">
          {/* Step 1 */}
          {step === 0 && (
            <div className="space-y-5">
              <div className="flex items-center gap-3 mb-2">
                <div className="bg-pp-mint p-2 rounded-xl">
                  <Store className="h-5 w-5 text-pp-green" />
                </div>
                <div>
                  <h2 className="text-xl font-black text-pp-text">Datos del negocio</h2>
                  <p className="text-xs text-pp-muted">Información principal</p>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="bname">Nombre del negocio *</Label>
                <Input
                  id="bname"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="Ej: Hotel Canino Las Palmas"
                  className="rounded-xl"
                />
              </div>

              <div className="space-y-2">
                <Label>Tipo de negocio *</Label>
                {/* Select nativo: el de Radix puede ignorar el toque dentro de la app (ver native-select.tsx) */}
                <NativeSelect value={businessType} onChange={(e) => setBusinessType(e.target.value)} aria-label="Tipo de negocio">
                  <option value="" disabled>Seleccioná el tipo</option>
                  {BUSINESS_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </NativeSelect>
              </div>

              <div className="space-y-2">
                <Label htmlFor="desc">
                  Descripción *{" "}
                  <span className={`text-xs ${description.length >= 50 ? "text-pp-green" : "text-pp-muted"}`}>
                    ({description.length}/50 min)
                  </span>
                </Label>
                <Textarea
                  id="desc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Contá quiénes son, qué servicios ofrecen, qué los hace especiales…"
                  rows={4}
                  className="rounded-xl"
                />
              </div>

              <div className="space-y-2">
                <Label>Ciudad *</Label>
                <SelectorCiudad value={city} onChange={setCity} />
              </div>

              <div className="space-y-2">
                <Label htmlFor="addr">Dirección (opcional)</Label>
                <Input
                  id="addr"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Ej: Av. Corrientes 1234"
                  className="rounded-xl"
                />
              </div>
            </div>
          )}

          {/* Step 2 */}
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-xl font-black text-pp-text mb-1">Contacto y redes</h2>
                <p className="text-xs text-pp-muted">Cómo te van a encontrar los clientes</p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="phone">Teléfono de contacto *</Label>
                <Input
                  id="phone"
                  type="tel"
                  inputMode="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+54 11 1234-5678"
                  className="rounded-xl"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="web">Sitio web (opcional)</Label>
                <Input
                  id="web"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="https://minegocio.com.ar"
                  className="rounded-xl"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="ig">Instagram (opcional)</Label>
                <div className="flex items-center gap-2">
                  <span className="text-pp-muted text-sm font-semibold">@</span>
                  <Input
                    id="ig"
                    value={instagram}
                    onChange={(e) => setInstagram(e.target.value.replace("@", ""))}
                    placeholder="minegocio"
                    className="rounded-xl"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Step 3 */}
          {step === 2 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-xl font-black text-pp-text mb-1">Servicios</h2>
                <p className="text-xs text-pp-muted">
                  {businessType === "petshop"
                    ? "Opcional: si además ofrecés servicios (baño, peluquería), cargalos con precio en ARS. Tus productos los cargás en \"Mis productos\" cuando aprobemos tu negocio."
                    : "Agregá al menos un servicio con precio en ARS"}
                </p>
              </div>

              {services.map((svc, i) => (
                <div
                  key={i}
                  className="bg-pp-bg rounded-2xl p-4 space-y-3 border border-pp-border"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-pp-text">Servicio {i + 1}</span>
                    {services.length > 1 && (
                      <button
                        onClick={() => removeService(i)}
                        className="text-pp-muted hover:text-rose-500 transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label>Nombre *</Label>
                    <Input
                      value={svc.name}
                      onChange={(e) => updateService(i, "name", e.target.value)}
                      placeholder="Ej: Baño y corte"
                      className="rounded-xl"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Precio (ARS) *</Label>
                    <Input
                      type="number"
                      inputMode="numeric"
                      value={svc.price}
                      onChange={(e) => updateService(i, "price", e.target.value)}
                      placeholder="5000"
                      className="rounded-xl"
                    />
                    {svc.price && !isNaN(parseFloat(svc.price)) && (
                      <p className="text-xs text-pp-muted">
                        Equivale a {formatPrice(parseFloat(svc.price))}
                      </p>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label>Descripción (opcional)</Label>
                    <Input
                      value={svc.description}
                      onChange={(e) => updateService(i, "description", e.target.value)}
                      placeholder="Ej: Incluye baño, secado y corte de uñas"
                      className="rounded-xl"
                    />
                  </div>
                </div>
              ))}

              <Button
                type="button"
                variant="outline"
                onClick={addService}
                className="w-full rounded-xl border-dashed gap-2 text-pp-muted hover:text-pp-green hover:border-pp-green"
              >
                <Plus className="h-4 w-4" />
                Agregar otro servicio
              </Button>
            </div>
          )}

          {/* Step 4 — Review */}
          {step === 3 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-xl font-black text-pp-text mb-1">Revisión</h2>
                <p className="text-xs text-pp-muted">Revisá todo antes de enviar</p>
              </div>

              <div className="space-y-3">
                <ReviewRow label="Nombre" value={businessName} />
                <ReviewRow
                  label="Tipo"
                  value={BUSINESS_TYPES.find((t) => t.value === businessType)?.label ?? businessType}
                />
                <ReviewRow label="Ciudad" value={city} />
                {address && <ReviewRow label="Dirección" value={address} />}
                <ReviewRow label="Descripción" value={description} multiline />
                <ReviewRow label="Teléfono" value={phone} />
                {website && <ReviewRow label="Sitio web" value={website} />}
                {instagram && <ReviewRow label="Instagram" value={`@${instagram}`} />}
              </div>

              <div>
                <p className="text-xs font-bold text-pp-muted uppercase tracking-wide mb-2">
                  Servicios ({services.filter((s) => s.name && s.price).length})
                </p>
                <div className="space-y-2">
                  {services
                    .filter((s) => s.name && s.price)
                    .map((s, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between bg-pp-bg rounded-xl px-4 py-2.5 border border-pp-border"
                      >
                        <span className="text-sm font-semibold text-pp-text">{s.name}</span>
                        <span className="text-sm font-bold text-pp-green">
                          {formatPrice(parseFloat(s.price))}
                        </span>
                      </div>
                    ))}
                </div>
              </div>

              <div className="flex items-start gap-3 bg-pp-mint/30 rounded-2xl p-4">
                <Checkbox
                  id="agree"
                  checked={agreed}
                  onCheckedChange={(v) => setAgreed(!!v)}
                  className="mt-0.5"
                />
                <label htmlFor="agree" className="text-sm text-pp-text leading-relaxed cursor-pointer">
                  Acepto los{" "}
                  <Link to="/terms" className="text-pp-green underline underline-offset-2 font-semibold">
                    términos y condiciones
                  </Link>{" "}
                  de PawPal para negocios y confirmo que la información provista es correcta.
                </label>
              </div>
            </div>
          )}

          {/* Navigation */}
          <div className="flex items-center justify-between mt-8 pt-5 border-t border-pp-border">
            {step > 0 ? (
              <Button
                variant="ghost"
                onClick={handleBack}
                className="gap-1 text-pp-muted rounded-full"
              >
                <ChevronLeft className="h-4 w-4" />
                Anterior
              </Button>
            ) : (
              <div />
            )}

            {step < 3 ? (
              <Button
                onClick={handleNext}
                disabled={!canGoNext()}
                className="gap-1 rounded-full bg-pp-green hover:bg-pp-greenHover text-white font-bold px-6"
              >
                Siguiente
                <ChevronRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button
                onClick={handleSubmit}
                disabled={!agreed || loading}
                className="rounded-full bg-pp-green hover:bg-pp-greenHover text-white font-bold px-8"
              >
                {loading ? "Enviando…" : "Enviar solicitud"}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function ReviewRow({
  label,
  value,
  multiline,
}: {
  label: string;
  value: string;
  multiline?: boolean;
}) {
  return (
    <div className="flex gap-3 text-sm">
      <span className="text-pp-muted font-semibold w-28 shrink-0">{label}</span>
      <span className={`text-pp-text font-medium ${multiline ? "whitespace-pre-wrap" : "truncate"}`}>
        {value}
      </span>
    </div>
  );
}
