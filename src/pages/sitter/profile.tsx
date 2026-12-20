import { SitterDashboardLayout } from "@/components/sitter/dashboard-layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Shield,
  CheckCircle2,
  LogOut,
  Save,
  Phone,
  Mail,
  MapPin,
  Lock,
  X,
  Loader2,
  Camera,
  Share2,
  Copy,
  Check,
  Home,
  PawPrint,
  Palmtree,
  CreditCard,
  Navigation,
} from "lucide-react";
import { VerificationSection } from "@/components/sitter/verification-section";
import { VacacionesControl } from "@/components/sitter/vacaciones-control";
import { LocationPicker } from "@/components/sitter/location-picker";
import { Switch } from "@/components/ui/switch";
import { PhotoUpload } from "@/components/ui/photo-upload";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SelectorCiudad } from "@/components/shared/selector-ciudad";
import { effectiveDogSizes } from "@/lib/services-config";
import { toast } from "sonner";
import { Link } from "react-router";
import { useQuery, useMutation } from "convex/react";
import { api } from "@convex/api";
import { useAuthenticatedUser } from "@/lib/mock-user";
import { useState, useEffect, useRef } from "react";
import { useAuthActions } from "@convex-dev/auth/react";
import { DeleteAccountCard } from "@/components/shared/delete-account-card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { ComingSoonBadge } from "@/components/ui/coming-soon-badge";
import { ACCEPT_FOTOS, mensajeDeFoto, prepararFoto } from "@/lib/foto-celular";

export default function SitterProfilePage() {
  const { userId, isLoading: userLoading } = useAuthenticatedUser();
  const { signOut } = useAuthActions();
  const sitterData = useQuery(
    api.sitters.getSitterProfile,
    userId ? { userId } : "skip"
  );
  const updateUser = useMutation(api.users.updateUser);
  const updateSitterProfile = useMutation(api.sitters.updateSitterProfile);
  const generateUploadUrl = useMutation(api.files.generateUploadUrl);
  const getStorageUrl = useMutation(api.files.getStorageUrl);

  const galleryInputRef = useRef<HTMLInputElement>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingGallery, setIsUploadingGallery] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    city: "",
    bio: "",
    latitude: "",
    longitude: "",
    experienceYears: 0,
    acceptsDogs: true,
    acceptsCats: true,
    acceptsOtherPets: false,
    acceptsSmallDogs: true,
    acceptsMediumDogs: true,
    acceptsLargeDogs: true,
    hasYard: false,
    // Sin elegir hasta que el cuidador lo elija: antes se guardaba "Departamento" por defecto y el perfil público lo mostraba
    homeType: "" as "" | "apartment" | "house",
    paymentSplitUpfront: 50,
    isOnVacation: false,
  });

  // 26/11 (#84): subir la foto, la galería o el DNI cambia sitterData al instante. Antes eso volvía a cargar TODO el
  // formulario desde el servidor y borraba lo que el cuidador había escrito sin guardar (la descripción quedaba vacía
  // y "Guardar cambios" la guardaba así). Ahora solo se pisan los campos que no tocó desde la última carga.
  const ultimoServidor = useRef<typeof formData | null>(null);
  useEffect(() => {
    if (sitterData) {
      const p = sitterData.profile as any;
      const servidor: typeof formData = {
        name: sitterData.user.name,
        email: sitterData.user.email,
        phone: sitterData.user.phone || "",
        city: sitterData.user.city || "",
        bio: p.bio || "",
        latitude: sitterData.user.latitude != null ? String(sitterData.user.latitude) : "",
        longitude: sitterData.user.longitude != null ? String(sitterData.user.longitude) : "",
        experienceYears: p.experienceYears ?? 0,
        acceptsDogs: p.acceptsDogs ?? true,
        acceptsCats: p.acceptsCats ?? true,
        acceptsOtherPets: p.acceptsOtherPets ?? false,
        ...effectiveDogSizes(p),
        hasYard: p.hasYard ?? false,
        homeType: p.homeType ?? "",
        paymentSplitUpfront: (p as any).paymentSplitUpfront ?? 50,
        isOnVacation: p.isOnVacation ?? false,
      };
      const antes = ultimoServidor.current;
      ultimoServidor.current = servidor;
      setFormData((prev) => {
        if (!antes) return servidor;
        const next: any = { ...servidor };
        for (const k of Object.keys(servidor) as (keyof typeof servidor)[]) {
          if (prev[k] !== antes[k]) next[k] = prev[k];
        }
        return next;
      });
    }
  }, [sitterData]);

  const handleGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !userId || !sitterData) return;

    // Ítem 16 (#76): fotos grandes del celu y HEIC; se achican acá (2048 px, JPEG) antes de subirlas
    setIsUploadingGallery(true);
    let foto: Blob;
    try {
      foto = (await prepararFoto(file)).blob;
    } catch (err) {
      toast.error(mensajeDeFoto(err), { duration: 10000 });
      setIsUploadingGallery(false);
      if (galleryInputRef.current) galleryInputRef.current.value = "";
      return;
    }
    try {
      const uploadUrl = await generateUploadUrl();
      const res = await fetch(uploadUrl, {
        method: "POST",
        headers: { "Content-Type": foto.type || "image/jpeg" },
        body: foto,
      });
      if (!res.ok) throw new Error(`Error al subir la imagen al servidor (${res.status})`);
      const body = await res.json() as { storageId?: string };
      const storageId = body.storageId;
      if (!storageId) throw new Error("No se recibió storageId del servidor");
      const url = await getStorageUrl({ storageId });
      if (!url) throw new Error("No se pudo obtener la URL de la imagen");

      const currentGallery: string[] = sitterData.profile.galleryUrls ?? [];
      await updateSitterProfile({
        userId,
        galleryUrls: [...currentGallery, url],
      });
      toast.success("Foto agregada a la galería");
    } catch (err) {
      console.error("[gallery upload error]", err);
      toast.error(err instanceof Error ? err.message : "Error al subir la foto");
    } finally {
      setIsUploadingGallery(false);
      if (galleryInputRef.current) galleryInputRef.current.value = "";
    }
  };

  const handleRemoveGalleryPhoto = async (url: string) => {
    if (!userId || !sitterData) return;
    const currentGallery = sitterData.profile.galleryUrls ?? [];
    try {
      await updateSitterProfile({
        userId,
        galleryUrls: currentGallery.filter((u: string) => u !== url),
      });
      toast.success("Foto eliminada");
    } catch {
      toast.error("Error al eliminar la foto");
    }
  };

  const handleSave = async () => {
    if (!userId) return;
    setIsSaving(true);
    const lat = parseFloat(formData.latitude);
    const lng = parseFloat(formData.longitude);
    try {
      await updateUser({
        userId,
        name: formData.name,
        phone: formData.phone,
        city: formData.city,
        latitude: !isNaN(lat) ? lat : undefined,
        longitude: !isNaN(lng) ? lng : undefined,
      });

      await updateSitterProfile({
        userId,
        bio: formData.bio,
        experienceYears: formData.experienceYears,
        acceptsDogs: formData.acceptsDogs,
        acceptsCats: formData.acceptsCats,
        acceptsOtherPets: formData.acceptsOtherPets,
        acceptsSmallDogs: formData.acceptsSmallDogs,
        acceptsMediumDogs: formData.acceptsMediumDogs,
        acceptsLargeDogs: formData.acceptsLargeDogs,
        hasYard: formData.hasYard,
        // Vacío = no se manda (updateSitterProfile descarta los undefined): no se pisa ni se inventa un valor
        homeType: formData.homeType || undefined,
        paymentSplitUpfront: (formData as any).paymentSplitUpfront ?? 50,
        // Las vacaciones ya no se guardan con "Guardar cambios": tienen su propio control con fechas (ítem 15)
      });

      toast.success("Perfil actualizado correctamente");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error al actualizar el perfil");
    } finally {
      setIsSaving(false);
    }
  };

  if (userLoading || sitterData === undefined) {
    return (
      <SitterDashboardLayout>
        <div className="space-y-6">
          <Skeleton className="h-10 w-48" />
          <div className="grid gap-8 lg:grid-cols-3">
            <div className="lg:col-span-2 space-y-8">
              <Skeleton className="h-96 w-full" />
              <Skeleton className="h-64 w-full" />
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
          <p className="text-pp-muted">Por favor inicia sesión para ver tu perfil.</p>
        </div>
      </SitterDashboardLayout>
    );
  }

  if (!sitterData) return (
    <SitterDashboardLayout>
      <div className="text-center py-12">
        <p className="text-pp-muted">No se encontró tu perfil. Por favor recarga la página.</p>
      </div>
    </SitterDashboardLayout>
  );

  const { user, profile } = sitterData;

  return (
    <SitterDashboardLayout>
      <div className="space-y-6 overflow-x-hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-medium tracking-tight text-pp-text">Mi Perfil</h1>
            <p className="text-pp-muted">Gestioná tu información pública y la configuración de tu cuenta.</p>
          </div>
          <Button onClick={handleSave} disabled={isSaving} className="bg-pp-green hover:bg-pp-dark text-white rounded-full font-semibold gap-2">
            {isSaving ? <><Loader2 className="h-4 w-4 animate-spin" /> Guardando...</> : <><Save className="w-4 h-4 mr-2" /> Guardar cambios</>}
          </Button>
        </div>

        <div className="grid gap-8 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-8">
            {/* Basic Info */}
            <Card className="rounded-2xl border border-pp-border">
              <CardHeader>
                <CardTitle>Información básica</CardTitle>
                <CardDescription>Esta información será visible para los dueños de mascotas.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="flex flex-col sm:flex-row items-center gap-6 pb-6 border-b">
                  <PhotoUpload
                    variant="avatar"
                    botonConTexto
                    ayuda="Esta foto sale arriba en tu perfil (se toca para verla en grande) y en tu tarjeta de Explorar."
                    currentUrl={user.avatarUrl}
                    fallback={user.name.split(" ").map((n: string) => n[0]).join("")}
                    onUploadComplete={async ({ url }) => {
                      await updateUser({ userId: userId!, avatarUrl: url });
                    }}
                  />
                  <div className="flex-1 space-y-1 text-center sm:text-left">
                    <h3 className="text-xl font-bold">{user.name}</h3>
                    <p className="text-sm text-pp-muted">
                      Cuidador PawPal{user.city ? ` • ${user.city}` : ""}
                    </p>
                    <div className="flex flex-wrap justify-center sm:justify-start gap-2 mt-2">
                      {(profile as any).isVerified && <Badge variant="secondary" className="bg-pp-mint text-pp-green">Identidad Verificada</Badge>}
                      <Badge variant="secondary" className="bg-blue-100 text-blue-700">Sitter PawPal</Badge>
                    </div>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="name">Nombre completo</Label>
                    <Input
                      id="name"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="email">Email</Label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-2.5 h-4 w-4 text-pp-muted" />
                      <Input id="email" value={formData.email} className="pl-10" disabled />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="phone">Teléfono</Label>
                    <div className="relative">
                      <Phone className="absolute left-3 top-2.5 h-4 w-4 text-pp-muted" />
                      <Input
                        id="phone"
                        value={formData.phone}
                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                        className="pl-10"
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="city">Ciudad</Label>
                    <SelectorCiudad id="city" value={formData.city} onChange={(val) => setFormData({ ...formData, city: val })} />
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t">
                  <Label className="text-sm font-semibold flex items-center gap-1.5">
                    <MapPin className="h-4 w-4 text-pp-green" />
                    Ubicación exacta en el mapa
                  </Label>
                  <p className="text-xs text-pp-muted">
                    Tocá el mapa donde querés aparecer, o arrastrá el pin. Los clientes ven ese punto en el mapa de Explorar. Si no querés mostrar tu dirección exacta, ponelo en una esquina cerca.
                  </p>
                  <LocationPicker
                    city={formData.city || "Buenos Aires"}
                    lat={formData.latitude !== "" && !isNaN(parseFloat(formData.latitude)) ? parseFloat(formData.latitude) : null}
                    lng={formData.longitude !== "" && !isNaN(parseFloat(formData.longitude)) ? parseFloat(formData.longitude) : null}
                    onChange={(lat, lng) => setFormData((prev: any) => ({ ...prev, latitude: lat.toFixed(6), longitude: lng.toFixed(6) }))}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full rounded-xl border-pp-green text-pp-green hover:bg-pp-mint gap-2"
                    onClick={async () => {
                      const { requestUserLocation, detectCityFromCoords } = await import("@/lib/geolocation");
                      const coords = await requestUserLocation();
                      if (coords) {
                        const city = detectCityFromCoords(coords.lat, coords.lng);
                        setFormData((prev: any) => ({ ...prev, ...(city ? { city } : {}), latitude: coords.lat.toFixed(6), longitude: coords.lng.toFixed(6) }));
                        toast.success("Ubicación detectada. Tocá Guardar para que aparezca en el mapa.");
                      } else {
                        toast.error("No pudimos obtener tu ubicación. Marcala tocando el mapa.");
                      }
                    }}
                  >
                    <Navigation className="w-4 h-4" /> Usar mi ubicación actual
                  </Button>
                  {formData.latitude === "" && (
                    <p className="text-xs font-medium text-amber-700">Todavía no marcaste tu ubicación, así que no aparecés en el mapa.</p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="bio">Sobre mí</Label>
                  <Textarea
                    id="bio"
                    rows={4}
                    value={formData.bio}
                    onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
                  />
                  <p className="text-xs text-pp-muted text-right">{formData.bio.length}/500 caracteres</p>
                </div>
              </CardContent>
            </Card>

            {/* Service Preferences */}
            <Card className="rounded-2xl border border-pp-border">
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><PawPrint className="w-5 h-5 text-pp-green" /> Preferencias de servicio</CardTitle>
                <CardDescription>Configurá qué mascotas aceptás y cómo trabajás.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Experience */}
                <div className="space-y-2">
                  <Label htmlFor="experienceYears">Años de experiencia</Label>
                  <Select
                    value={String(formData.experienceYears)}
                    onValueChange={(v) => setFormData({ ...formData, experienceYears: parseInt(v) })}
                  >
                    <SelectTrigger id="experienceYears">
                      <SelectValue placeholder="Seleccioná" />
                    </SelectTrigger>
                    <SelectContent>
                      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                        <SelectItem key={n} value={String(n)}>
                          {n === 0 ? "Menos de 1 año" : n === 10 ? "10+ años" : `${n} año${n !== 1 ? "s" : ""}`}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Pet types */}
                <div className="space-y-3">
                  <Label className="text-sm font-semibold">Tipos de mascota que aceptás</Label>
                  <div className="space-y-2">
                    {([
                      { key: "acceptsDogs", label: "Perros" },
                      { key: "acceptsCats", label: "Gatos" },
                      { key: "acceptsOtherPets", label: "Otras mascotas (aves, roedores, etc.)" },
                    ] as const).map(({ key, label }) => (
                      <div key={key} className="flex items-center justify-between py-1">
                        <Label htmlFor={key} className="font-normal cursor-pointer">{label}</Label>
                        <Switch
                          id={key}
                          checked={formData[key]}
                          onCheckedChange={(v) => setFormData({ ...formData, [key]: v })}
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Dog sizes */}
                {formData.acceptsDogs && (
                  <div className="space-y-3 pl-4 border-l-2 border-pp-border">
                    <Label className="text-sm font-semibold">Tamaños de perro que aceptás</Label>
                    <div className="space-y-2">
                      {([
                        { key: "acceptsSmallDogs", label: "Pequeños (hasta 10 kg)" },
                        { key: "acceptsMediumDogs", label: "Medianos (10–25 kg)" },
                        { key: "acceptsLargeDogs", label: "Grandes (más de 25 kg)" },
                      ] as const).map(({ key, label }) => (
                        <div key={key} className="flex items-center justify-between py-1">
                          <Label htmlFor={key} className="font-normal cursor-pointer">{label}</Label>
                          <Switch
                            id={key}
                            checked={formData[key]}
                            onCheckedChange={(v) => setFormData({ ...formData, [key]: v })}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Home info */}
                <div className="space-y-3 pt-2 border-t">
                  <Label className="text-sm font-semibold flex items-center gap-1.5">
                    <Home className="w-4 h-4 text-pp-green" /> Tu hogar
                  </Label>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label className="text-xs text-pp-muted">Tipo de vivienda</Label>
                      <Select
                        value={formData.homeType}
                        onValueChange={(v: "apartment" | "house") => setFormData({ ...formData, homeType: v })}
                      >
                        <SelectTrigger aria-label="Tipo de vivienda">
                          <SelectValue placeholder="Elegí una opción" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="apartment">Departamento</SelectItem>
                          <SelectItem value="house">Casa</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="flex items-center justify-between p-3 rounded-xl border border-pp-border">
                      <Label htmlFor="hasYard" className="font-normal cursor-pointer text-sm">Tengo patio / jardín</Label>
                      <Switch
                        id="hasYard"
                        checked={formData.hasYard}
                        onCheckedChange={(v) => setFormData({ ...formData, hasYard: v })}
                      />
                    </div>
                  </div>
                </div>

                {/* Payment split */}
                <div className="space-y-3 pb-4 border-b border-pp-border/40">
                  <div className="flex items-center gap-3">
                    <CreditCard className="w-5 h-5 text-pp-green shrink-0" />
                    <div>
                      <p className="font-semibold text-sm">Cobro del servicio</p>
                      <p className="text-xs text-pp-muted">Definí qué porcentaje cobra el cliente al reservar vs al completar</p>
                    </div>
                  </div>
                  <div className="px-2">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={10}
                      value={(formData as any).paymentSplitUpfront ?? 50}
                      onChange={(e) => setFormData({ ...formData, paymentSplitUpfront: Number(e.target.value) } as any)}
                      className="w-full accent-pp-green"
                    />
                    <div className="flex justify-between text-xs text-pp-muted mt-1">
                      <span>{(formData as any).paymentSplitUpfront ?? 50}% al reservar</span>
                      <span>{100 - ((formData as any).paymentSplitUpfront ?? 50)}% al completar</span>
                    </div>
                  </div>
                </div>

                {/* Modo vacaciones (ítem 15 · CUIDADOR-17): con fechas y confirmación, se guarda al confirmar */}
                <div className="space-y-2">
                  <div className="flex items-center gap-3">
                    <Palmtree className="w-5 h-5 text-amber-500 shrink-0" />
                    <div>
                      <p className="font-semibold text-sm">Modo vacaciones</p>
                      <p className="text-xs text-pp-muted">Elegí los días que no vas a trabajar: en esas fechas no aparecés en Explorar y nadie te puede reservar. Tus reservas confirmadas no se cancelan, y se apagan solas cuando terminan.</p>
                    </div>
                  </div>
                  <VacacionesControl perfil={sitterData.profile as any} />
                </div>
              </CardContent>
            </Card>

            {/* Identity verification */}
            <VerificationSection />

            {/* Gallery */}
            <Card className="rounded-2xl border border-pp-border">
              <CardHeader>
                <CardTitle>Galería de fotos</CardTitle>
                <CardDescription>Muestra tu espacio y tu experiencia con animales.</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  {profile.galleryUrls.map((url: string, i: number) => (
                    <div key={i} className="aspect-square rounded-lg overflow-hidden relative group">
                      <img
                        src={url}
                        alt="Gallery"
                        className="object-cover w-full h-full transition-transform group-hover:scale-110"
                      />
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-white hover:text-red-400"
                          onClick={() => handleRemoveGalleryPhoto(url)}
                        >
                          <X className="w-5 h-5" />
                        </Button>
                      </div>
                    </div>
                  ))}
                  <label
                    className={`aspect-square rounded-lg border-2 border-dashed border-pp-muted/25 flex flex-col items-center justify-center hover:bg-pp-bg transition-colors ${isUploadingGallery ? "opacity-50 cursor-not-allowed pointer-events-none" : "cursor-pointer"}`}
                  >
                    {isUploadingGallery ? (
                      <Loader2 className="w-6 h-6 text-pp-muted animate-spin" />
                    ) : (
                      <>
                        <Camera className="w-6 h-6 text-pp-muted" />
                        <span className="text-xs text-pp-muted mt-2">Agregar</span>
                      </>
                    )}
                    <input
                      ref={galleryInputRef}
                      type="file"
                      accept={ACCEPT_FOTOS}
                      className="sr-only"
                      disabled={isUploadingGallery}
                      onChange={handleGalleryUpload}
                    />
                  </label>
                </div>
              </CardContent>
            </Card>

            {/* Security */}
            <Card className="rounded-2xl border border-pp-border">
              <CardHeader>
                <CardTitle>Seguridad</CardTitle>
                <CardDescription>Actualizá tu contraseña.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Auth provider badge */}
                <div className="flex items-center gap-2 pb-3 border-b border-pp-border">
                  {(user as any)?.authProvider === "google" ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-medium">
                      <svg className="h-3.5 w-3.5" viewBox="0 0 24 24">
                        <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                        <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                        <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05" />
                        <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                      </svg>
                      Conectado con Google
                    </span>
                  ) : (user as any)?.authProvider === "both" ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-pp-mint text-pp-dark text-xs font-medium">
                      <svg className="h-3.5 w-3.5" viewBox="0 0 24 24">
                        <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                        <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                        <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05" />
                        <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                      </svg>
                      Google + Contraseña
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-600 text-xs font-medium">
                      <Lock className="h-3.5 w-3.5" />
                      Email y contraseña
                    </span>
                  )}
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="current-pass">Contraseña actual</Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-2.5 h-4 w-4 text-pp-muted" />
                      <Input id="current-pass" type="password" placeholder="••••••••" className="pl-10" disabled />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="new-pass">Nueva contraseña</Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-2.5 h-4 w-4 text-pp-muted" />
                      <Input id="new-pass" type="password" placeholder="••••••••" className="pl-10" disabled />
                    </div>
                  </div>
                </div>
                <Button variant="outline" size="sm" disabled className="gap-2">
                  Cambiar contraseña <ComingSoonBadge />
                </Button>
              </CardContent>
            </Card>
          </div>

          <div className="space-y-8">
            {/* Verification Status */}
            <Card className="rounded-2xl border border-pp-border">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Shield className="w-5 h-5 text-pp-green" /> Verificaciones
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-pp-green" />
                    <span className="text-sm">Identidad (DNI)</span>
                  </div>
                  <Badge className={cn("border-none", (profile as any).isIdVerified ? "bg-pp-mint text-pp-green" : "bg-amber-100 text-amber-700")}>
                    {(profile as any).isIdVerified ? "Listo" : "Pendiente"}
                  </Badge>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-pp-green" />
                    <span className="text-sm">Teléfono</span>
                  </div>
                  <Badge className={cn("border-none", (profile as any).isPhoneVerified ? "bg-pp-mint text-pp-green" : "bg-amber-100 text-amber-700")}>
                    {(profile as any).isPhoneVerified ? "Listo" : "Pendiente"}
                  </Badge>
                </div>
              </CardContent>
            </Card>

            <Button
              variant="outline"
              className="w-full text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700"
              onClick={async () => {
                try {
                  await signOut();
                  toast.success("Sesión cerrada");
                } catch {
                  toast.error("Error al cerrar sesión");
                }
              }}
            >
              <LogOut className="w-4 h-4 mr-2" />
              Cerrar sesión
            </Button>

            {/* Invite friends */}
            <SitterInviteCard userId={userId!} />

            {/* Danger zone: un cuidador (también solo cuidador) puede borrar su cuenta */}
            <DeleteAccountCard />

            <div className="p-4 bg-pp-bg rounded-xl border border-pp-border space-y-3">
              {/* Ítem 22 (23/11): sin "24/7" y sin el botón que no hacía nada; lleva a Ayuda, donde se crea la consulta */}
              <h4 className="font-bold text-sm">¿Necesitás ayuda?</h4>
              <p className="text-xs text-pp-muted">Escribinos desde Ayuda: te respondemos en el día.</p>
              <Button variant="link" className="h-auto p-0 text-xs text-pp-green font-bold" asChild>
                <Link to="/owner/support">Escribir a Ayuda</Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </SitterDashboardLayout>
  );
}

function SitterInviteCard({ userId }: { userId: string }) {
  const [copied, setCopied] = useState(false);
  const referralLink = `${window.location.origin}/ref/${userId}`;

  const handleCopy = () => {
    navigator.clipboard.writeText(referralLink).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const handleWhatsApp = () => {
    const text = encodeURIComponent(
      `¡Probá PawPal para cuidar a tus mascotas! Registrate con mi link: ${referralLink}`
    );
    window.open(`https://wa.me/?text=${text}`, "_blank");
  };

  return (
    <Card className="rounded-2xl border border-pp-border">
      <CardHeader className="pb-3">
        <div className="flex items-center gap-3">
          <div className="bg-pp-mint rounded-xl p-2">
            <Share2 className="h-4 w-4 text-pp-green" />
          </div>
          <div>
            <CardTitle className="text-pp-text text-base font-bold">Invitá amigos</CardTitle>
            <CardDescription className="text-pp-muted text-sm">
              Compartí tu link y crecemos juntos
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex gap-2 min-w-0">
          <Input
            readOnly
            value={referralLink}
            className="border-pp-border rounded-xl bg-pp-bg text-pp-muted text-xs min-w-0 flex-1"
          />
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="shrink-0 border-pp-border rounded-xl hover:bg-pp-mint hover:border-pp-green"
            onClick={handleCopy}
          >
            {copied ? <Check className="h-4 w-4 text-pp-green" /> : <Copy className="h-4 w-4" />}
          </Button>
        </div>
        <Button
          type="button"
          className="w-full bg-[#25D366] hover:bg-[#1ebe5d] text-white rounded-full font-semibold gap-2"
          onClick={handleWhatsApp}
        >
          <Share2 className="h-4 w-4" />
          Compartir por WhatsApp
        </Button>
      </CardContent>
    </Card>
  );
}
