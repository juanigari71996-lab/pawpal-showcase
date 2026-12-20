import { useEffect, useState } from "react";
import { ModeLayout } from "@/components/shared/mode-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { LogOut, Settings, ShieldCheck, Loader2, User, ExternalLink, Bell, Lock, Share2, Copy, Check } from "lucide-react";
import { RoleSwitcher } from "@/components/shared/role-switcher";
import { PhotoUpload } from "@/components/ui/photo-upload";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SelectorCiudad } from "@/components/shared/selector-ciudad";
import { toast } from "sonner";
import { useQuery, useMutation } from "convex/react";
import { api } from "@convex/api";
import { useAuthenticatedUser } from "@/lib/mock-user";
import { useCurrentUser } from "@/hooks/use-current-user";
import { Skeleton } from "@/components/ui/skeleton";
import { Navigate, Link, useNavigate } from "react-router";
import { useAuthActions } from "@convex-dev/auth/react";
import { DeleteAccountCard } from "@/components/shared/delete-account-card";

export default function OwnerProfilePage() {
  const { userId, user, isLoading: authLoading, isSitter } = useAuthenticatedUser();
  const { isAdmin, activeMode } = useCurrentUser();
  const ownerProfile = useQuery(
    api.users.getOwnerProfile,
    userId ? { userId } : "skip"
  );
  const sitterData = useQuery(
    api.sitters.getSitterProfile,
    userId && isSitter ? { userId } : "skip"
  );
  const updateUser = useMutation(api.users.updateUser);
  const updateOwnerProfile = useMutation(api.users.updateOwnerProfile);
  const { signOut } = useAuthActions();
  const navigate = useNavigate();

  const [isSaving, setIsSaving] = useState(false);
  // Perfil hub links here with ?abrir=notificaciones to open the settings dialog directly
  const [showSettings, setShowSettings] = useState(
    () => new URLSearchParams(window.location.search).get("abrir") === "notificaciones"
  );
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    phone: "",
    city: "",
    address: "",
    emergencyContactName: "",
    emergencyContactPhone: "",
  });
  useEffect(() => {
    if (user) {
      setFormData((prev) => ({
        ...prev,
        name: user.name ?? "",
        phone: user.phone ?? "",
        city: user.city ?? "",
        address: user.address ?? "",
      }));
    }
  }, [user]);

  useEffect(() => {
    if (ownerProfile) {
      setFormData((prev) => ({
        ...prev,
        emergencyContactName: ownerProfile.emergencyContactName ?? "",
        emergencyContactPhone: ownerProfile.emergencyContactPhone ?? "",
      }));
    }
  }, [ownerProfile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return;
    setIsSaving(true);
    try {
      await updateUser({
        userId,
        name: formData.name || undefined,
        phone: formData.phone || undefined,
        city: formData.city || undefined,
        address: formData.address || undefined,
      });
      await updateOwnerProfile({
        userId,
        emergencyContactName: formData.emergencyContactName || undefined,
        emergencyContactPhone: formData.emergencyContactPhone || undefined,
      });
      toast.success("Perfil actualizado correctamente");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error al actualizar el perfil");
    } finally {
      setIsSaving(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut();
      toast.success("Sesión cerrada");
    } catch {
      toast.error("Error al cerrar sesión");
    }
  };

  if (authLoading) {
    return (
      <ModeLayout>
        <div className="w-full max-w-4xl mx-auto space-y-8 overflow-x-hidden">
          <Skeleton className="h-12 w-48 rounded-xl" />
          <div className="grid gap-8 md:grid-cols-3">
            <Skeleton className="h-64 rounded-2xl" />
            <div className="md:col-span-2 space-y-5">
              <Skeleton className="h-96 rounded-2xl" />
            </div>
          </div>
        </div>
      </ModeLayout>
    );
  }

  if (!userId || !user) return <Navigate to="/login" />;

  const initials = user.name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  return (
    <ModeLayout>
      <div className="w-full max-w-4xl mx-auto space-y-8 overflow-x-hidden">
        {/* Page header */}
        <div>
          <h1 className="text-3xl font-medium tracking-tight text-pp-text">Mi Perfil</h1>
          <p className="text-pp-muted mt-1">Gestioná tu información personal y configuración</p>
        </div>

        <div className="grid gap-8 md:grid-cols-3">
          {/* Left column */}
          <div className="space-y-5">
            {/* Avatar card */}
            <Card className="rounded-2xl border border-pp-border">
              <CardContent className="pt-6 pb-5">
                <div className="flex flex-col items-center gap-4">
                  <PhotoUpload
                    variant="avatar"
                    currentUrl={user.avatarUrl}
                    fallback={initials}
                    onUploadComplete={async ({ url }) => {
                      await updateUser({ userId, avatarUrl: url });
                    }}
                  />
                  <div className="text-center">
                    <h3 className="font-bold text-pp-text text-base">{user.name}</h3>
                    <p className="text-sm text-pp-muted">Dueño de mascotas</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Role switcher */}
            <RoleSwitcher currentMode={activeMode === "sitter" ? "sitter" : "owner"} />

            {/* Quick links */}
            <Card className="rounded-2xl border border-pp-border">
              <CardContent className="p-3 space-y-1">
                <Button
                  variant="ghost"
                  className="w-full justify-start gap-3 text-pp-muted hover:text-pp-text hover:bg-pp-bg rounded-xl font-semibold text-sm"
                  onClick={() => setShowSettings(true)}
                >
                  <div className="bg-pp-bg rounded-lg p-1.5">
                    <Settings className="h-4 w-4" />
                  </div>
                  Configuración
                </Button>
                <Button
                  variant="ghost"
                  className="w-full justify-start gap-3 text-pp-muted hover:text-pp-text hover:bg-pp-bg rounded-xl font-semibold text-sm"
                  onClick={() => setShowPrivacy(true)}
                >
                  <div className="bg-pp-bg rounded-lg p-1.5">
                    <ShieldCheck className="h-4 w-4" />
                  </div>
                  Privacidad
                </Button>
                {isAdmin && (
                  <>
                    <div className="border-t border-pp-border my-1" />
                    <Button
                      variant="ghost"
                      className="w-full justify-start gap-3 text-purple-600 hover:text-purple-700 hover:bg-purple-50 rounded-xl font-semibold text-sm"
                      onClick={() => navigate("/admin")}
                    >
                      <div className="bg-purple-100 rounded-lg p-1.5">
                        <ShieldCheck className="h-4 w-4" />
                      </div>
                      Panel de Administración
                    </Button>
                  </>
                )}
                <div className="border-t border-pp-border my-1" />
                <Button
                  variant="ghost"
                  className="w-full justify-start gap-3 text-rose-500 hover:text-rose-600 hover:bg-rose-50 rounded-xl font-semibold text-sm"
                  onClick={handleSignOut}
                >
                  <div className="bg-rose-50 rounded-lg p-1.5">
                    <LogOut className="h-4 w-4" />
                  </div>
                  Cerrar sesión
                </Button>
              </CardContent>
            </Card>
          </div>

          {/* Right column */}
          <div className="md:col-span-2 space-y-6">
            {/* Personal info card */}
            <Card className="rounded-2xl border border-pp-border">
              <CardHeader className="pb-4">
                <div className="flex items-center gap-3">
                  <div className="bg-pp-mint rounded-xl p-2">
                    <User className="h-4 w-4 text-pp-green" />
                  </div>
                  <div>
                    <CardTitle className="text-pp-text text-base font-bold">Información Personal</CardTitle>
                    <CardDescription className="text-pp-muted text-sm">Actualizá tus datos de contacto</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSave} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="name" className="text-pp-text font-semibold text-sm">Nombre completo</Label>
                      <Input
                        id="name"
                        value={formData.name}
                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                        className="border-pp-border rounded-xl focus-visible:ring-pp-green/30 focus-visible:border-pp-green"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="email" className="text-pp-text font-semibold text-sm">Email</Label>
                      <Input
                        id="email"
                        value={user.email}
                        readOnly
                        className="border-pp-border rounded-xl bg-pp-bg text-pp-muted cursor-not-allowed"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="phone" className="text-pp-text font-semibold text-sm">Teléfono</Label>
                      <Input
                        id="phone"
                        value={formData.phone}
                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                        placeholder="+54 11 1234-5678"
                        className="border-pp-border rounded-xl focus-visible:ring-pp-green/30 focus-visible:border-pp-green"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="city" className="text-pp-text font-semibold text-sm">Ciudad</Label>
                      <SelectorCiudad id="city" value={formData.city} onChange={(val) => setFormData({ ...formData, city: val })} />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="address" className="text-pp-text font-semibold text-sm">Dirección</Label>
                    <Input
                      id="address"
                      value={formData.address}
                      onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                      placeholder="Tu dirección completa"
                      className="border-pp-border rounded-xl focus-visible:ring-pp-green/30 focus-visible:border-pp-green"
                    />
                  </div>

                  {/* Emergency contact */}
                  <div className="pt-4 border-t border-pp-border">
                    <h4 className="font-bold text-pp-text text-sm mb-3">Contacto de Emergencia</h4>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="emergency-name" className="text-pp-text font-semibold text-sm">Nombre</Label>
                        <Input
                          id="emergency-name"
                          value={formData.emergencyContactName}
                          onChange={(e) => setFormData({ ...formData, emergencyContactName: e.target.value })}
                          placeholder="Nombre del contacto"
                          className="border-pp-border rounded-xl focus-visible:ring-pp-green/30 focus-visible:border-pp-green"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="emergency-phone" className="text-pp-text font-semibold text-sm">Teléfono</Label>
                        <Input
                          id="emergency-phone"
                          value={formData.emergencyContactPhone}
                          onChange={(e) => setFormData({ ...formData, emergencyContactPhone: e.target.value })}
                          placeholder="Teléfono del contacto"
                          className="border-pp-border rounded-xl focus-visible:ring-pp-green/30 focus-visible:border-pp-green"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-end pt-2">
                    <Button
                      type="submit"
                      disabled={isSaving}
                      className="bg-pp-green hover:bg-pp-dark text-white rounded-full px-7 font-semibold gap-2"
                    >
                      {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                      Guardar cambios
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>

            {/* Sitter profile section — shown when the user also has sitter role */}
            {isSitter && (
              <Card className="rounded-2xl border border-pp-border">
                <CardHeader className="pb-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="bg-pp-mint rounded-xl p-2">
                        <ShieldCheck className="h-4 w-4 text-pp-green" />
                      </div>
                      <div>
                        <CardTitle className="text-pp-text text-base font-bold">Perfil de Cuidador</CardTitle>
                        <CardDescription className="text-pp-muted text-sm">
                          {sitterData
                            ? `${sitterData.profile?.reviewCount ?? 0} reseñas · Rating ${sitterData.profile?.rating?.toFixed(1) ?? "–"}`
                            : "Cargando..."}
                        </CardDescription>
                      </div>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      className="border-pp-border rounded-full gap-2 text-sm font-semibold"
                      asChild
                    >
                      <Link to="/sitter/profile">
                        Editar perfil <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  {sitterData === undefined ? (
                    <div className="space-y-2">
                      <Skeleton className="h-4 w-full rounded" />
                      <Skeleton className="h-4 w-3/4 rounded" />
                    </div>
                  ) : sitterData === null ? (
                    <p className="text-sm text-pp-muted">
                      No se encontró tu perfil de cuidador.{" "}
                      <Link to="/sitter/profile" className="text-pp-green font-semibold underline">Completá tu perfil</Link>.
                    </p>
                  ) : (
                    <>
                      <p className="text-sm text-pp-muted">
                        {sitterData.profile?.bio || "Sin descripción aún. Editá tu perfil de cuidador para agregar una bio."}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {sitterData.services.slice(0, 4).map((s: any) => (
                          <span
                            key={s._id}
                            className="text-xs bg-pp-mint text-pp-green border border-emerald-200 px-2.5 py-1 rounded-full font-semibold"
                          >
                            {s.name}
                          </span>
                        ))}
                        {sitterData.services.length === 0 && (
                          <span className="text-xs text-pp-muted">Sin servicios configurados aún.</span>
                        )}
                      </div>
                      <div className="flex gap-3 pt-1">
                        <Button size="sm" variant="outline" className="rounded-full border-pp-border text-sm font-semibold" asChild>
                          <Link to="/sitter/services">Gestionar servicios</Link>
                        </Button>
                        <Button size="sm" variant="outline" className="rounded-full border-pp-border text-sm font-semibold" asChild>
                          <Link to="/sitter/availability">Disponibilidad</Link>
                        </Button>
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Invite friends */}
            <InviteCard userId={userId} />

            {/* Auth Method */}
            <Card className="rounded-2xl border border-pp-border">
              <CardHeader>
                <CardTitle className="text-base">Método de acceso</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-2">
                  {(user as any)?.authProvider === "google" ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-pp-bg text-pp-green text-xs font-medium">
                      <svg className="h-3.5 w-3.5" viewBox="0 0 24 24">
                        <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                        <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                        <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05" />
                        <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                      </svg>
                      Conectado con Google
                    </span>
                  ) : (user as any)?.authProvider === "both" ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-pp-bg text-pp-dark text-xs font-medium">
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
              </CardContent>
            </Card>

            {/* Danger zone */}
            <DeleteAccountCard />
          </div>
        </div>
      </div>

      {/* Avisos: lo que de verdad manda PawPal hoy. Antes eran interruptores que no guardaban nada (hallazgo #52). */}
      <Dialog open={showSettings} onOpenChange={setShowSettings}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-pp-text">
              <Bell className="h-5 w-5 text-pp-green" />
              Cómo te avisamos
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2 text-sm text-pp-text">
            <div>
              <p className="font-semibold">Por mail</p>
              <p className="text-pp-muted">Cuando mandás una solicitud y cuando el cuidador la acepta.</p>
            </div>
            <div>
              <p className="font-semibold">En el chat de cada reserva</p>
              <p className="text-pp-muted">Cuando el cuidador la acepta, la rechaza, empieza o termina el servicio, o alguien la cancela.</p>
            </div>
            <div>
              <p className="font-semibold">En la campanita</p>
              <p className="text-pp-muted">Cancelaciones, servicios terminados y lo que tenés que confirmar.</p>
            </div>
            <div className="bg-pp-bg rounded-xl border border-pp-border p-3">
              <p className="text-xs text-pp-muted leading-relaxed">
                Por ahora estos avisos no se pueden apagar uno por uno. Si no querés recibir más mails, escribinos a soporte@pawpal.lat.
              </p>
            </div>
            <Button
              className="w-full bg-pp-green hover:bg-pp-dark text-white rounded-full font-semibold"
              onClick={() => setShowSettings(false)}
            >
              Entendido
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Privacidad: qué ve un cuidador, sin interruptores que no hacían nada (hallazgo #52). */}
      <Dialog open={showPrivacy} onOpenChange={setShowPrivacy}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-pp-text">
              <Lock className="h-5 w-5 text-pp-green" />
              Qué ve un cuidador de vos
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2 text-sm text-pp-text">
            <div>
              <p className="font-semibold">Ve</p>
              <p className="text-pp-muted">Tu nombre, tu foto, tu ciudad y los datos de las mascotas de la reserva.</p>
            </div>
            <div>
              <p className="font-semibold">No ve</p>
              <p className="text-pp-muted">Tu mail, tu teléfono ni tu dirección. Si el servicio es en tu casa, se la pasás por el chat de la reserva.</p>
            </div>
            <div>
              <p className="font-semibold">Tu perfil de dueño</p>
              <p className="text-pp-muted">No aparece en Explorar ni en buscadores.</p>
            </div>
            <div className="bg-pp-bg rounded-xl border border-pp-border p-3">
              <p className="text-xs text-pp-muted leading-relaxed">
                No vendemos tus datos. Solo los usamos para que funcione el servicio. El detalle está en la{" "}
                <Link to="/privacy" className="text-pp-green font-semibold underline">política de privacidad</Link>.
              </p>
            </div>
            <Button
              className="w-full bg-pp-green hover:bg-pp-dark text-white rounded-full font-semibold"
              onClick={() => setShowPrivacy(false)}
            >
              Entendido
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </ModeLayout>
  );
}

function InviteCard({ userId }: { userId: string }) {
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
