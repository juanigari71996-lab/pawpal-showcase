import { SitterDashboardLayout } from "@/components/sitter/dashboard-layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Checkbox } from "@/components/ui/checkbox";
import { Save, Info, Dog, Cat, Bird, Loader2, TrendingUp, Sparkles, Plus, PawPrint } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { SERVICE_TYPES, DURATION_OPTIONS, effectiveDogSizes } from "@/lib/services-config";
import { currencyForCity } from "@/lib/cities";
import { NativeSelect } from "@/components/ui/native-select";
import { useFormatPriceIn } from "@/lib/currency-context";
import { toast } from "sonner";
import { useState, useEffect } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@convex/api";
import { useAuthenticatedUser } from "@/lib/mock-user";
import { Id } from "@convex/dataModel";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

// ─── MARKET DATA ─────────────────────────────────────────────────────────────

const MARKET_DATA: Record<string, Record<string, {
  avg: number; min: number; max: number; sweetMin: number; sweetMax: number;
  points: { price: number; label: string; volume: number }[];
}>> = {
  "Buenos Aires": {
    guarderia: { avg: 20000, min: 15000, max: 25000, sweetMin: 16000, sweetMax: 21000,
      points: [
        { price: 13000, label: "$13k", volume: 90 },
        { price: 17000, label: "$17k", volume: 78 },
        { price: 20000, label: "$20k", volume: 60 },
        { price: 23000, label: "$23k", volume: 38 },
        { price: 27000, label: "$27k", volume: 18 },
      ] },
    paseo: { avg: 10000, min: 8000, max: 12000, sweetMin: 9000, sweetMax: 11000,
      points: [
        { price: 7000, label: "$7k", volume: 92 },
        { price: 9000, label: "$9k", volume: 80 },
        { price: 10500, label: "$10.5k", volume: 62 },
        { price: 12000, label: "$12k", volume: 35 },
        { price: 14000, label: "$14k", volume: 14 },
      ] },
    visita: { avg: 8000, min: 6000, max: 10000, sweetMin: 7000, sweetMax: 9000,
      points: [
        { price: 5500, label: "$5.5k", volume: 89 },
        { price: 7000, label: "$7k", volume: 76 },
        { price: 8500, label: "$8.5k", volume: 57 },
        { price: 10000, label: "$10k", volume: 33 },
        { price: 12000, label: "$12k", volume: 12 },
      ] },
    entrenamiento: { avg: 14000, min: 10000, max: 18000, sweetMin: 12000, sweetMax: 16000,
      points: [
        { price: 9000, label: "$9k", volume: 88 },
        { price: 12000, label: "$12k", volume: 75 },
        { price: 14000, label: "$14k", volume: 58 },
        { price: 16000, label: "$16k", volume: 36 },
        { price: 19000, label: "$19k", volume: 15 },
      ] },
  },
  "Montevideo": {
    guarderia: { avg: 550, min: 400, max: 700, sweetMin: 480, sweetMax: 610,
      points: [
        { price: 370, label: "$U370", volume: 90 },
        { price: 480, label: "$U480", volume: 76 },
        { price: 560, label: "$U560", volume: 57 },
        { price: 650, label: "$U650", volume: 33 },
        { price: 750, label: "$U750", volume: 14 },
      ] },
    paseo: { avg: 325, min: 250, max: 400, sweetMin: 290, sweetMax: 360,
      points: [
        { price: 230, label: "$U230", volume: 91 },
        { price: 290, label: "$U290", volume: 78 },
        { price: 330, label: "$U330", volume: 60 },
        { price: 380, label: "$U380", volume: 35 },
        { price: 440, label: "$U440", volume: 13 },
      ] },
    visita: { avg: 275, min: 200, max: 350, sweetMin: 240, sweetMax: 310,
      points: [
        { price: 190, label: "$U190", volume: 90 },
        { price: 240, label: "$U240", volume: 77 },
        { price: 280, label: "$U280", volume: 58 },
        { price: 320, label: "$U320", volume: 34 },
        { price: 370, label: "$U370", volume: 13 },
      ] },
    entrenamiento: { avg: 400, min: 300, max: 500, sweetMin: 340, sweetMax: 450,
      points: [
        { price: 270, label: "$U270", volume: 88 },
        { price: 340, label: "$U340", volume: 74 },
        { price: 400, label: "$U400", volume: 55 },
        { price: 460, label: "$U460", volume: 32 },
        { price: 540, label: "$U540", volume: 13 },
      ] },
  },
}

// ─── COMPONENT ───────────────────────────────────────────────────────────────

export default function SitterServicesPage() {
  const { userId, isLoading: userLoading } = useAuthenticatedUser();
  const servicesData = useQuery(
    api.services.getServicesBySitter,
    userId ? { sitterId: userId } : "skip"
  );
  const sitterProfileData = useQuery(
    api.sitters.getSitterProfile,
    userId ? { userId } : "skip"
  );

  const updateServiceMutation = useMutation(api.services.updateService);
  const createServiceMutation = useMutation(api.services.createService);
  const updateProfileMutation = useMutation(api.sitters.updateSitterProfile);

  const [localServices, setLocalServices] = useState<any[]>([]);
  const [localProfile, setLocalProfile] = useState<any>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [selectedInsightType, setSelectedInsightType] = useState("");
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [newServiceType, setNewServiceType] = useState("");
  const [newServiceName, setNewServiceName] = useState("");
  const [newServiceDescription, setNewServiceDescription] = useState("");
  const [newServicePrice, setNewServicePrice] = useState(0);
  const [newServiceAdditionalPetPrice, setNewServiceAdditionalPetPrice] = useState(500);
  const [newServiceDuration, setNewServiceDuration] = useState("");
  // Prices (and the market reference below) are in the sitter's local currency
  const formatPrice = useFormatPriceIn(currencyForCity((sitterProfileData as any)?.user?.city));

  useEffect(() => {
    if (servicesData) {
      setLocalServices(servicesData);
    }
  }, [servicesData]);

  useEffect(() => {
    if (sitterProfileData) {
      // Sin ningún tamaño marcado cuenta como todos: se muestran prendidos
      setLocalProfile({ ...sitterProfileData.profile, ...effectiveDogSizes(sitterProfileData.profile) });
    }
  }, [sitterProfileData]);

  if (userLoading || servicesData === undefined || sitterProfileData === undefined || !localProfile) {
    return (
      <SitterDashboardLayout>
        <div className="space-y-6">
          <Skeleton className="h-10 w-48" />
          <div className="grid gap-8 lg:grid-cols-3">
            <div className="lg:col-span-2 space-y-4">
              <Skeleton className="h-32 w-full" />
              <Skeleton className="h-32 w-full" />
            </div>
            <Skeleton className="h-96 w-full" />
          </div>
        </div>
      </SitterDashboardLayout>
    );
  }

  if (!userId) {
    return (
      <SitterDashboardLayout>
        <div className="text-center py-12">
          <p className="text-pp-muted">Por favor inicia sesión para ver tus servicios.</p>
        </div>
      </SitterDashboardLayout>
    );
  }

  // Determine currency from sitter's city
  const sitterCity = (sitterProfileData as any)?.user?.city ?? ""
  const isUruguay = currencyForCity(sitterCity) === "UYU"
  const currencyLabel = isUruguay ? "UYU" : "ARS"

  const handleSave = async () => {
    if (!userId) return;
    setIsSaving(true);
    try {
      // Save all changed services
      for (const service of localServices) {
        const original = servicesData?.find(s => s._id === service._id);
        if (original && ((original.price ?? original.basePrice) !== (service.price ?? service.basePrice) || original.isEnabled !== service.isEnabled)) {
          await updateServiceMutation({
            serviceId: service._id,
            basePrice: service.price ?? service.basePrice,
            additionalPetPrice: (service as any).additionalPetPrice,
            isEnabled: service.isEnabled
          });
        }
      }

      // Save profile preferences
      await updateProfileMutation({
        userId,
        serviceRadius: localProfile.serviceRadius,
        acceptsDogs: localProfile.acceptsDogs,
        acceptsCats: localProfile.acceptsCats,
        acceptsOtherPets: localProfile.acceptsOtherPets,
        acceptsSmallDogs: localProfile.acceptsSmallDogs,
        acceptsMediumDogs: localProfile.acceptsMediumDogs,
        acceptsLargeDogs: localProfile.acceptsLargeDogs,
      });

      toast.success("Cambios guardados correctamente");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error al guardar los cambios");
    } finally {
      setIsSaving(false);
    }
  };

  // Una modalidad es tipo + duración (en guardería, la duración es la modalidad: por día, por noche...)
  const offered = new Set(
    localServices.map((s: any) =>
      s.type === "guarderia" && s.subcategory
        ? `guarderia|${(DURATION_OPTIONS.guarderia ?? []).find((o) => o.subcategory === s.subcategory)?.label ?? s.duration}`
        : `${s.type}|${s.duration}`
    )
  );
  const freeOptions = (slug: string) => (DURATION_OPTIONS[slug] ?? []).filter((o) => !offered.has(`${slug}|${o.label}`));
  const availableTypes = Object.entries(SERVICE_TYPES).filter(([slug]) => freeOptions(slug).length > 0);

  const openCreateDialog = () => {
    const first = availableTypes[0];
    if (first) {
      setNewServiceType(first[0]);
      setNewServiceDuration(freeOptions(first[0])[0]?.label ?? "");
      setNewServiceName(first[1].name);
      setNewServiceDescription(first[1].description);
    } else {
      setNewServiceType("");
      setNewServiceName("");
      setNewServiceDescription("");
    }
    setNewServicePrice(0);
    setNewServiceAdditionalPetPrice(500);
    setShowCreateDialog(true);
  };

  const handleSelectType = (slug: string) => {
    setNewServiceType(slug);
    setNewServiceDuration(freeOptions(slug)[0]?.label ?? "");
    const config = SERVICE_TYPES[slug];
    if (config) {
      setNewServiceName(config.name);
      setNewServiceDescription(config.description);
    }
  };

  const handleCreateService = async () => {
    if (!userId || !newServiceType || !newServiceName || newServicePrice <= 0) return;
    setIsCreating(true);
    const durationChoice = (DURATION_OPTIONS[newServiceType] ?? []).find((o) => o.label === newServiceDuration);
    try {
      await createServiceMutation({
        sitterId: userId,
        type: newServiceType as any,
        ...(durationChoice?.subcategory ? { subcategory: durationChoice.subcategory } : {}),
        name: newServiceName,
        description: newServiceDescription || undefined,
        basePrice: newServicePrice,
        additionalPetPrice: newServiceAdditionalPetPrice,
        duration: newServiceDuration || "1 hora",
      });
      toast.success("Servicio creado");
      setShowCreateDialog(false);
    } catch (error) {
      toast.error("No pudimos crear el servicio. Probá de nuevo.");
    } finally {
      setIsCreating(false);
    }
  };

  const updateLocalServicePrice = (id: Id<"services">, price: number) => {
    setLocalServices(localServices.map(s => s._id === id ? { ...s, price } : s));
  };

  const toggleLocalService = (id: Id<"services">) => {
    setLocalServices(localServices.map(s => s._id === id ? { ...s, isEnabled: !s.isEnabled } : s));
  };

  const updateLocalProfile = (field: string, value: any) => {
    setLocalProfile({ ...localProfile, [field]: value });
  };

  return (
    <SitterDashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-pp-text">Mis Servicios</h1>
            <p className="text-pp-muted">Configurá los servicios que ofrecés y tus tarifas.</p>
          </div>
          <div className="flex gap-2">
            <Button onClick={openCreateDialog} disabled={availableTypes.length === 0} variant="outline" className="rounded-full font-semibold gap-2 border-pp-green text-pp-green hover:bg-pp-mint">
              <Plus className="w-4 h-4" /> Agregar servicio
            </Button>
            {localServices.length > 0 && (
              <Button onClick={handleSave} disabled={isSaving} className="bg-pp-green hover:bg-pp-dark text-white rounded-full font-semibold gap-2">
                {isSaving ? <><Loader2 className="h-4 w-4 animate-spin" /> Guardando...</> : <><Save className="w-4 h-4 mr-2" /> Guardar cambios</>}
              </Button>
            )}
          </div>
        </div>

        {localServices.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
            <div className="w-16 h-16 rounded-full bg-pp-mint flex items-center justify-center mb-4">
              <PawPrint className="w-8 h-8 text-pp-green" />
            </div>
            <h2 className="text-xl font-bold text-pp-text mb-2">Todavía no tenés servicios</h2>
            <p className="text-pp-muted mb-6 max-w-md">Agregá tu primer servicio para aparecer en las búsquedas y empezar a recibir reservas.</p>
            <Button onClick={openCreateDialog} className="bg-pp-green hover:bg-pp-dark text-white rounded-full font-semibold gap-2">
              <Plus className="w-4 h-4" /> Agregar mi primer servicio
            </Button>
          </div>
        ) : (
        <div className="grid gap-8 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-6">
            <div className="grid gap-4">
              {localServices.map((service) => (
                <Card key={service._id} className={!service.isEnabled ? "opacity-60 rounded-2xl border border-pp-border shadow-sm" : "rounded-2xl border border-pp-border shadow-sm"}>
                  <CardContent className="p-6">
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                      <div className="flex-1 space-y-1">
                        <div className="flex items-center gap-3">
                          <Switch
                            checked={service.isEnabled}
                            onCheckedChange={() => toggleLocalService(service._id)}
                          />
                          <h3 className="font-bold text-lg">{service.name}</h3>
                        </div>
                        <p className="text-sm text-pp-muted">{service.description}</p>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="space-y-1.5 flex-1 min-w-[120px]">
                          <Label className="text-xs">Precio ({currencyLabel})</Label>
                          <div className="relative">
                            <span className="absolute left-3 top-2 text-sm text-pp-muted">{currencyLabel}</span>
                            <Input
                              type="number"
                              value={(service.price ?? service.basePrice) || 0}
                              className="pl-12 h-9"
                              onChange={(e) => {
                                const val = parseInt(e.target.value);
                                if (!isNaN(val)) updateLocalServicePrice(service._id, val);
                              }}
                            />
                          </div>
                        </div>
                        <div className="space-y-1.5 flex-1 min-w-[100px]">
                          <Label className="text-xs">Mascota extra</Label>
                          <div className="relative">
                            <span className="absolute left-3 top-2 text-sm text-pp-muted">{currencyLabel}</span>
                            <Input
                              type="number"
                              value={(service as any).additionalPetPrice ?? 500}
                              className="pl-12 h-9"
                              placeholder="500"
                              onChange={(e) => {
                                const val = parseInt(e.target.value);
                                if (!isNaN(val)) {
                                  setLocalServices((prev) =>
                                    prev.map((s) => s._id === service._id ? { ...s, additionalPetPrice: val } : s)
                                  );
                                }
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>

          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Preferencias de mascotas</CardTitle>
                <CardDescription>¿Qué tipo de animales estás dispuesto a cuidar?</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="space-y-4">
                  <Label className="text-sm font-bold">Tipos de animales</Label>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="dogs"
                        checked={localProfile.acceptsDogs}
                        onCheckedChange={(checked) => updateLocalProfile("acceptsDogs", !!checked)}
                      />
                      <Label htmlFor="dogs" className="flex items-center gap-2 text-sm">
                        <Dog className="w-4 h-4" /> Perros
                      </Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="cats"
                        checked={localProfile.acceptsCats}
                        onCheckedChange={(checked) => updateLocalProfile("acceptsCats", !!checked)}
                      />
                      <Label htmlFor="cats" className="flex items-center gap-2 text-sm">
                        <Cat className="w-4 h-4" /> Gatos
                      </Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="other"
                        checked={localProfile.acceptsOtherPets}
                        onCheckedChange={(checked) => updateLocalProfile("acceptsOtherPets", !!checked)}
                      />
                      <Label htmlFor="other" className="flex items-center gap-2 text-sm">
                        <Bird className="w-4 h-4" /> Otros
                      </Label>
                    </div>
                  </div>
                </div>

                <div className="space-y-4 pt-4 border-t">
                  <Label className="text-sm font-bold">Tamaño de perros</Label>
                  <div className="space-y-3">
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="size-s"
                        checked={localProfile.acceptsSmallDogs}
                        onCheckedChange={(checked) => updateLocalProfile("acceptsSmallDogs", !!checked)}
                      />
                      <Label htmlFor="size-s" className="text-sm">Pequeño (0-7kg)</Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="size-m"
                        checked={localProfile.acceptsMediumDogs}
                        onCheckedChange={(checked) => updateLocalProfile("acceptsMediumDogs", !!checked)}
                      />
                      <Label htmlFor="size-m" className="text-sm">Mediano (7-18kg)</Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="size-l"
                        checked={localProfile.acceptsLargeDogs}
                        onCheckedChange={(checked) => updateLocalProfile("acceptsLargeDogs", !!checked)}
                      />
                      <Label htmlFor="size-l" className="text-sm">Grande (18-45kg)</Label>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Radio de servicio</CardTitle>
                <CardDescription>¿Hasta qué distancia estás dispuesto a desplazarte?</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="space-y-4">
                  <div className="flex justify-between">
                    <span className="text-sm font-medium">{localProfile.serviceRadius} km</span>
                    <span className="text-xs text-pp-muted">Máx. 50 km</span>
                  </div>
                  <Slider
                    value={[localProfile.serviceRadius]}
                    onValueChange={(val) => updateLocalProfile("serviceRadius", val[0])}
                    max={50}
                    step={1}
                    className="[&_[role=slider]]:bg-pp-green"
                  />
                </div>
                <div className="flex gap-2 p-3 rounded-xl bg-pp-mint border border-pp-border text-xs text-pp-text">
                  <Info className="w-4 h-4 shrink-0" />
                  <p>Un radio mayor te dará más visibilidad pero implicará más tiempo de viaje.</p>
                </div>
              </CardContent>
            </Card>

            {/* Market rate insights */}
            {(() => {
              const city = (sitterProfileData as any)?.user?.city ?? "Buenos Aires"
              // Reference data exists for one city per country; pick it by currency so other Uruguayan cities get $U data
              const cityKey = currencyForCity(city) === "UYU" ? "Montevideo" : "Buenos Aires"
              const cityData = MARKET_DATA[cityKey]
              const serviceTypes = localServices.map((s: any) => s.type).filter(Boolean)
              const activeType = selectedInsightType || serviceTypes[0] || "guarderia"
              const data = cityData?.[activeType]

              return (
                <Card className="rounded-2xl border border-pp-border shadow-sm">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base flex items-center gap-2">
                      <TrendingUp className="w-4 h-4 text-pp-green" />
                      Precios de referencia
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Precios orientativos para {cityKey}, armados por PawPal. No salen de reservas de la app.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {/* Service type selector */}
                    <div className="flex flex-wrap gap-1.5">
                      {localServices.filter((s: any) => cityData?.[s.type]).map((s: any) => (
                        <button
                          key={s._id}
                          onClick={() => setSelectedInsightType(s.type)}
                          className={cn(
                            "text-xs px-2.5 py-1 rounded-full font-semibold transition-colors",
                            (activeType === s.type)
                              ? "bg-pp-green text-white"
                              : "bg-pp-bg text-pp-muted hover:bg-pp-mint hover:text-pp-green"
                          )}
                        >
                          {s.name}
                        </button>
                      ))}
                    </div>

                    {data ? (
                      <>
                        {/* Min / Avg / Max */}
                        <div className="grid grid-cols-3 gap-1 text-center">
                          <div className="bg-pp-bg rounded-xl p-2">
                            <p className="text-[10px] text-pp-muted">Mínimo</p>
                            <p className="font-bold text-xs text-pp-text">
                              {formatPrice(data.min)}
                            </p>
                          </div>
                          <div className="bg-pp-mint rounded-xl p-2 border border-emerald-200">
                            <p className="text-[10px] text-pp-green font-semibold">Promedio</p>
                            <p className="font-bold text-xs text-pp-green">
                              {formatPrice(data.avg)}
                            </p>
                          </div>
                          <div className="bg-pp-bg rounded-xl p-2">
                            <p className="text-[10px] text-pp-muted">Máximo</p>
                            <p className="font-bold text-xs text-pp-text">
                              {formatPrice(data.max)}
                            </p>
                          </div>
                        </div>

                        {/* Sweet spot */}
                        <div className="rounded-xl bg-pp-mint border border-emerald-200 p-3 space-y-1">
                          <p className="text-xs font-bold text-pp-green flex items-center gap-1.5">
                            <Sparkles className="w-3 h-3" />
                            Rango sugerido
                          </p>
                          <p className="text-xs font-semibold text-pp-text">
                            {formatPrice(data.sweetMin)} — {formatPrice(data.sweetMax)}
                          </p>
                        </div>
                      </>
                    ) : (
                      <p className="text-xs text-pp-muted text-center py-4">
                        No hay datos disponibles para este servicio.
                      </p>
                    )}
                  </CardContent>
                </Card>
              )
            })()}
          </div>
        </div>
        )}

        {/* Create service dialog */}
        <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Agregar servicio</DialogTitle>
              <DialogDescription>Elegí el tipo de servicio, ponele un nombre y un precio.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div className="space-y-2">
                <Label>Tipo de servicio</Label>
                <Select value={newServiceType} onValueChange={handleSelectType}>
                  <SelectTrigger>
                    <SelectValue placeholder="Seleccioná un tipo" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableTypes.map(([slug, config]) => (
                      <SelectItem key={slug} value={slug}>{config.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Nombre</Label>
                <Input value={newServiceName} onChange={(e) => setNewServiceName(e.target.value)} placeholder="Ej: Paseo matutino" />
              </div>
              <div className="space-y-2">
                <Label>Descripción</Label>
                <Textarea value={newServiceDescription} onChange={(e) => setNewServiceDescription(e.target.value)} rows={2} placeholder="Describí brevemente el servicio" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Precio ({isUruguay ? "UYU" : "ARS"})</Label>
                  <div className="relative">
                    <span className="absolute left-3 top-2 text-sm text-pp-muted">{isUruguay ? "UYU" : "ARS"}</span>
                    <Input type="number" className="pl-12" value={newServicePrice || ""} onChange={(e) => setNewServicePrice(parseInt(e.target.value) || 0)} placeholder="1000" />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Mascota extra</Label>
                  <div className="relative">
                    <span className="absolute left-3 top-2 text-sm text-pp-muted">{isUruguay ? "UYU" : "ARS"}</span>
                    <Input type="number" className="pl-12" value={newServiceAdditionalPetPrice || ""} onChange={(e) => setNewServiceAdditionalPetPrice(parseInt(e.target.value) || 0)} placeholder="500" />
                  </div>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Duración</Label>
                <NativeSelect
                  className="h-10 rounded-md border-input text-sm"
                  value={newServiceDuration}
                  onChange={(e) => setNewServiceDuration(e.target.value)}
                >
                  {freeOptions(newServiceType).map((o) => (
                    <option key={o.label} value={o.label}>{o.label}</option>
                  ))}
                </NativeSelect>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowCreateDialog(false)}>Cancelar</Button>
              <Button onClick={handleCreateService} disabled={isCreating || !newServiceType || !newServiceName || newServicePrice <= 0} className="bg-pp-green hover:bg-pp-dark text-white">
                {isCreating ? <><Loader2 className="h-4 w-4 animate-spin mr-2" /> Creando...</> : "Crear servicio"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </SitterDashboardLayout>
  );
}
