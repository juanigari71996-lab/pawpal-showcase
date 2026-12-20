import { useState, useEffect, useRef } from "react";
import { Link, useLocation } from "react-router";
import { useQuery, useMutation } from "convex/react";
import { api } from "@convex/api";
import { useCurrentUser } from "@/hooks/use-current-user";
import { BusinessDashboardLayout } from "@/components/business/dashboard-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Save, Camera, ImagePlus, X, Loader2, Star, ArrowRight } from "lucide-react";
import { PhotoUpload } from "@/components/ui/photo-upload";
import type { UploadResult } from "@/components/ui/photo-upload";
import { SelectorCiudad } from "@/components/shared/selector-ciudad";
import { useCurrency } from "@/lib/currency-context";
import { CargandoNegocio, SinNegocio } from "@/components/business/sin-negocio";
import { opcionDeValor, tipoDeServicioNegocio, valorTipo } from "@/lib/servicios-negocio";
import { ACCEPT_FOTOS, mensajeDeFoto, prepararFoto } from "@/lib/foto-celular";

const DAYS = [
  { key: "monday", label: "Lunes" },
  { key: "tuesday", label: "Martes" },
  { key: "wednesday", label: "Miércoles" },
  { key: "thursday", label: "Jueves" },
  { key: "friday", label: "Viernes" },
  { key: "saturday", label: "Sábado" },
  { key: "sunday", label: "Domingo" },
] as const;

type DayKey = (typeof DAYS)[number]["key"];

const defaultHours = { open: "09:00", close: "18:00", closed: false };

export default function BusinessProfile() {
  const { user } = useCurrentUser();
  const { formatPrice } = useCurrency();
  const business = useQuery(
    api.businesses.getBusinessByUserId,
    user ? { userId: user._id } : "skip"
  );
  const updateProfile = useMutation(api.businesses.updateBusinessProfile);
  const uploadLogo = useMutation(api.businesses.uploadBusinessLogo);
  const updateGallery = useMutation(api.businesses.updateBusinessGallery);
  const generateUploadUrl = useMutation(api.files.generateUploadUrl);
  const getStorageUrl = useMutation(api.files.getStorageUrl);

  const [saving, setSaving] = useState(false);

  // Form state
  const [businessName, setBusinessName] = useState("");
  const [description, setDescription] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [website, setWebsite] = useState("");
  const [instagram, setInstagram] = useState("");
  const [capacity, setCapacity] = useState("");
  const [hours, setHours] = useState<Record<DayKey, { open: string; close: string; closed: boolean }>>(
    Object.fromEntries(DAYS.map((d) => [d.key, { ...defaultHours }])) as any
  );
  const [galleryUrls, setGalleryUrls] = useState<string[]>([]);
  const [galleryUploading, setGalleryUploading] = useState(false);

  // Los pasos del panel (ProgresoNegocio) traen #fotos, #servicios…: una vez cargado el negocio, bajar a esa sección
  const { hash } = useLocation();
  const bajado = useRef("");
  useEffect(() => {
    if (!business || !hash || bajado.current === hash) return;
    bajado.current = hash;
    requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }, [business, hash]);

  useEffect(() => {
    if (!business) return;
    setBusinessName(business.businessName);
    setDescription(business.description);
    setPhone(business.phone);
    setCity(business.city);
    setAddress(business.address ?? "");
    setWebsite(business.website ?? "");
    setInstagram(business.instagram ?? "");
    setCapacity(business.capacity ? String(business.capacity) : "");
    if (business.operatingHours) {
      setHours(business.operatingHours as any);
    }
    setGalleryUrls((business as any).galleryUrls ?? []);
  }, [business]);

  const handleSave = async () => {
    if (!business) return;
    setSaving(true);
    try {
      await updateProfile({
        businessId: business._id,
        businessName: businessName || undefined,
        description: description || undefined,
        phone: phone || undefined,
        city: city || undefined,
        address: address || undefined,
        website: website || undefined,
        instagram: instagram || undefined,
        capacity: capacity ? parseInt(capacity) : undefined,
        operatingHours: hours as any,
      });
      toast.success("Perfil actualizado");
    } catch (err: any) {
      toast.error(err.message ?? "Error al guardar");
    } finally {
      setSaving(false);
    }
  };

  const updateHour = (day: DayKey, field: string, value: string | boolean) => {
    setHours((prev) => ({
      ...prev,
      [day]: { ...prev[day], [field]: value },
    }));
  };

  if (!business) {
    // Ítem 25 (23/11, PANTALLAS-3): con null se quedaba en "Cargando perfil…" para siempre
    return (
      <BusinessDashboardLayout>
        {business === undefined ? <CargandoNegocio /> : <SinNegocio />}
      </BusinessDashboardLayout>
    );
  }

  return (
    <BusinessDashboardLayout>
      <div className="p-4 md:p-8 max-w-2xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-black text-pp-text">Editar perfil</h1>
          <Button
            onClick={handleSave}
            disabled={saving}
            className="gap-2 rounded-full bg-pp-green hover:bg-pp-greenHover text-white font-bold"
          >
            <Save className="h-4 w-4" />
            {saving ? "Guardando…" : "Guardar"}
          </Button>
        </div>

        {/* Logo */}
        <Section id="logo" title="Logo del negocio">
          <PhotoUpload
            currentUrl={(business as any).logoUrl}
            fallback={businessName?.[0] ?? "N"}
            variant="square"
            onUploadComplete={async (result: UploadResult) => {
              await uploadLogo({ businessId: business._id, storageId: result.storageId });
            }}
          />
        </Section>

        {/* Gallery */}
        <Section id="fotos" title="Galería de fotos">
          <p className="text-xs text-pp-muted mb-3">
            Hasta 6 fotos. Mostrá tu local, tus instalaciones y tu equipo. La primera es la portada de tu tarjeta en
            Explorar: los negocios con fotos aparecen primero.
          </p>
          <div className="grid grid-cols-3 gap-2">
            {galleryUrls.map((url, i) => (
              <div key={i} className="relative aspect-square rounded-xl overflow-hidden border border-pp-border group">
                <img src={url} alt={`Foto ${i + 1}`} className="w-full h-full object-cover" />
                {i === 0 ? (
                  <span className="absolute bottom-1.5 left-1.5 rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-bold text-pp-text">Portada</span>
                ) : (
                  <button
                    type="button"
                    aria-label={`Usar la foto ${i + 1} de portada`}
                    onClick={async () => {
                      const updated = [url, ...galleryUrls.filter((_, idx) => idx !== i)];
                      setGalleryUrls(updated);
                      await updateGallery({ businessId: business._id, galleryUrls: updated });
                      toast.success("Portada cambiada");
                    }}
                    className="absolute bottom-1.5 left-1.5 flex h-7 items-center gap-1 rounded-full bg-black/60 px-2 text-[10px] font-bold text-white"
                  >
                    <Star size={11} /> Portada
                  </button>
                )}
                <button
                  type="button"
                  aria-label={`Borrar la foto ${i + 1}`}
                  onClick={async () => {
                    const updated = galleryUrls.filter((_, idx) => idx !== i);
                    setGalleryUrls(updated);
                    await updateGallery({ businessId: business._id, galleryUrls: updated });
                    toast.success("Foto eliminada");
                  }}
                  className="absolute top-1.5 right-1.5 bg-black/60 text-white rounded-full p-1.5 md:opacity-0 md:group-hover:opacity-100 transition-opacity"
                >
                  <X size={14} />
                </button>
              </div>
            ))}
            {galleryUrls.length < 6 && (
              <label className="aspect-square rounded-xl border-2 border-dashed border-pp-border flex flex-col items-center justify-center cursor-pointer hover:border-pp-green/40 hover:bg-pp-bg transition-colors">
                {galleryUploading ? (
                  <Loader2 size={20} className="text-pp-muted animate-spin" />
                ) : (
                  <>
                    <ImagePlus size={20} className="text-pp-muted mb-1" />
                    <span className="text-[10px] text-pp-muted">Agregar</span>
                  </>
                )}
                <input
                  type="file"
                  accept={ACCEPT_FOTOS}
                  className="hidden"
                  disabled={galleryUploading}
                  data-testid="galeria-negocio-input"
                  onChange={async (e) => {
                    const input = e.target;
                    const file = input.files?.[0];
                    if (!file) return;
                    setGalleryUploading(true);
                    try {
                      // Una foto común del celu (6 MB, 4000 px) se achica antes de subir, como en el perfil del cuidador
                      let blob: Blob;
                      try {
                        blob = (await prepararFoto(file)).blob;
                      } catch (err) {
                        toast.error(mensajeDeFoto(err));
                        return;
                      }
                      const uploadUrl = await generateUploadUrl();
                      const res = await fetch(uploadUrl, { method: "POST", headers: { "Content-Type": blob.type || "image/jpeg" }, body: blob });
                      if (!res.ok) throw new Error("Error al subir");
                      const { storageId } = await res.json();
                      const url = await getStorageUrl({ storageId });
                      const updated = [...galleryUrls, url];
                      setGalleryUrls(updated);
                      await updateGallery({ businessId: business._id, galleryUrls: updated });
                      toast.success("Foto agregada");
                    } catch { toast.error("Error al subir la foto"); }
                    finally { setGalleryUploading(false); input.value = ""; }
                  }}
                />
              </label>
            )}
          </div>
        </Section>

        {/* Basic info */}
        <Section id="info" title="Información básica">
          <div className="space-y-2">
            <Label>Nombre del negocio</Label>
            <Input
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              className="rounded-xl"
            />
          </div>
          <div className="space-y-2">
            <Label>Descripción</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={4}
              className="rounded-xl"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Teléfono</Label>
              <Input
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="rounded-xl"
              />
            </div>
            <div className="space-y-2">
              <Label>Capacidad</Label>
              <Input
                type="number"
                inputMode="numeric"
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                placeholder="Ej: 20"
                className="rounded-xl"
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Ciudad</Label>
            <SelectorCiudad value={city} onChange={setCity} />
          </div>
          <div className="space-y-2">
            <Label>Dirección (opcional)</Label>
            <Input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="rounded-xl"
            />
          </div>
        </Section>

        {/* Social */}
        <Section id="redes" title="Web y redes">
          <div className="space-y-2">
            <Label>Sitio web</Label>
            <Input
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              placeholder="https://minegocio.com"
              className="rounded-xl"
            />
          </div>
          <div className="space-y-2">
            <Label>Instagram</Label>
            <div className="flex items-center gap-2">
              <span className="text-pp-muted font-semibold text-sm">@</span>
              <Input
                value={instagram}
                onChange={(e) => setInstagram(e.target.value.replace("@", ""))}
                placeholder="minegocio"
                className="rounded-xl"
              />
            </div>
          </div>
        </Section>

        {/* Services */}
        {/* Los servicios se publican y editan en "Mis publicaciones" (PM 18/11, parte 3); acá, solo el resumen */}
        <Section id="servicios" title="Servicios">
          {business.services.length === 0 ? (
            <p className="text-sm text-pp-muted">Todavía no publicaste servicios.</p>
          ) : (
            <ul className="divide-y divide-pp-border" data-testid="resumen-servicios">
              {business.services.map((s, i) => {
                const t = tipoDeServicioNegocio(s, business.businessType);
                return (
                  <li key={i} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-pp-text break-words">{s.name}</span>
                      <span className="block text-xs text-pp-muted">{opcionDeValor(valorTipo(t.tipo, t.modalidad)).label}</span>
                    </span>
                    <span className="text-sm font-bold text-pp-green shrink-0">{formatPrice(s.price)}</span>
                  </li>
                );
              })}
            </ul>
          )}
          <Button asChild variant="outline" className="w-full rounded-xl gap-2 border-pp-green/40 text-pp-green font-semibold">
            <Link to="/business/publicaciones">
              {business.services.length === 0 ? "Publicar un servicio" : "Editar o sumar servicios"}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        </Section>

        {/* Operating hours */}
        <Section id="horarios" title="Horarios de atención">
          <div className="space-y-3">
            {DAYS.map(({ key, label }) => (
              <div key={key} className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <span className="text-sm font-semibold text-pp-text w-20 sm:w-24 shrink-0">{label}</span>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hours[key]?.closed ?? false}
                    onChange={(e) => updateHour(key, "closed", e.target.checked)}
                    className="rounded"
                  />
                  <span className="text-xs text-pp-muted">Cerrado</span>
                </label>
                {!hours[key]?.closed && (
                  <div className="flex items-center gap-2 w-full sm:w-auto sm:flex-1">
                    <Input
                      type="time"
                      value={hours[key]?.open ?? "09:00"}
                      onChange={(e) => updateHour(key, "open", e.target.value)}
                      className="rounded-xl text-sm h-8 w-24"
                    />
                    <span className="text-pp-muted text-xs">–</span>
                    <Input
                      type="time"
                      value={hours[key]?.close ?? "18:00"}
                      onChange={(e) => updateHour(key, "close", e.target.value)}
                      className="rounded-xl text-sm h-8 w-24"
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        </Section>

        <div className="pb-8">
          <Button
            onClick={handleSave}
            disabled={saving}
            className="w-full gap-2 rounded-full bg-pp-green hover:bg-pp-greenHover text-white font-bold py-3"
          >
            <Save className="h-4 w-4" />
            {saving ? "Guardando…" : "Guardar cambios"}
          </Button>
        </div>
      </div>
    </BusinessDashboardLayout>
  );
}

function Section({ id, title, children }: { id?: string; title: string; children: React.ReactNode }) {
  return (
    <div id={id} className="bg-white rounded-3xl border border-pp-border p-6 space-y-4 scroll-mt-20">
      <h3 className="text-base font-black text-pp-text border-b border-pp-border pb-3">{title}</h3>
      {children}
    </div>
  );
}
