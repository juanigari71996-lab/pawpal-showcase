import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { toast } from "sonner";
import { Save, Shield, Bell, CreditCard, Globe, Loader2 } from "lucide-react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@convex/api";

export default function AdminSettingsPage() {
  const settings = useQuery(api.admin.getSettings, {});
  const updateSettings = useMutation(api.admin.updateSettings);
  
  const [formData, setFormData] = useState({
    platformFeePercent: 10,
    minBookingAmount: 1000,
    maxServiceRadius: 50,
    additionalPetFeeDefault: 500,
  });
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (settings) {
      setFormData({
        platformFeePercent: settings.platformFeePercent,
        minBookingAmount: settings.minBookingAmount,
        maxServiceRadius: settings.maxServiceRadius,
        additionalPetFeeDefault: settings.additionalPetFeeDefault,
      });
    }
  }, [settings]);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await updateSettings({
        platformFeePercent: formData.platformFeePercent,
        minBookingAmount: Number(formData.minBookingAmount),
        maxServiceRadius: Number(formData.maxServiceRadius),
        additionalPetFeeDefault: Number(formData.additionalPetFeeDefault),
      });
      toast.success("Configuración guardada correctamente");
    } catch (error) {
      toast.error("Error al guardar la configuración");
    } finally {
      setIsSaving(false);
    }
  };

  if (settings === undefined) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Configuración de la Plataforma</h1>
        <p className="text-muted-foreground mt-1">Ajusta los parámetros globales y políticas de PawPal.</p>
      </div>

      <div className="grid gap-6">
        {/* General Settings */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Globe className="h-5 w-5 text-emerald-600" />
              <CardTitle className="text-lg">General</CardTitle>
            </div>
            <CardDescription>Configuración básica del sitio y parámetros de servicio.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid gap-2">
              <Label htmlFor="platform-name">Nombre de la Plataforma</Label>
              <Input id="platform-name" defaultValue="PawPal" readOnly />
            </div>
            
            <div className="space-y-4">
              <div className="flex justify-between">
                <Label>Comisión de la Plataforma (%)</Label>
                <span className="text-sm font-bold text-emerald-600">{formData.platformFeePercent}%</span>
              </div>
              <Slider 
                value={[formData.platformFeePercent]} 
                onValueChange={(val) => setFormData({ ...formData, platformFeePercent: val[0] })}
                max={30} 
                step={1} 
              />
              <p className="text-xs text-muted-foreground">Porcentaje que la plataforma retiene de cada reserva.</p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="min-booking">Monto Mínimo (en pesos)</Label>
                <Input 
                  id="min-booking" 
                  type="number" 
                  value={formData.minBookingAmount} 
                  onChange={(e) => setFormData({ ...formData, minBookingAmount: Number(e.target.value) })}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="max-radius">Radio Máximo (km)</Label>
                <Input 
                  id="max-radius" 
                  type="number" 
                  value={formData.maxServiceRadius} 
                  onChange={(e) => setFormData({ ...formData, maxServiceRadius: Number(e.target.value) })}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Payment Settings */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-emerald-600" />
              <CardTitle className="text-lg">Pagos y Cobros</CardTitle>
            </div>
            <CardDescription>Gestioná los métodos de pago y calendarios de retiro.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between p-3 border rounded-lg">
              <div className="space-y-0.5">
                <Label>Mercado Pago</Label>
                <p className="text-xs text-muted-foreground">Pagos vía Mercado Pago están siempre activos.</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-emerald-600 font-semibold">Activo</span>
                <Switch checked disabled className="opacity-60" />
              </div>
            </div>
            <div className="flex items-center justify-between p-3 border rounded-lg opacity-50">
              <div className="space-y-0.5">
                <Label>Stripe</Label>
                <p className="text-xs text-muted-foreground">Habilitar pagos internacionales con tarjeta. (Próximamente)</p>
              </div>
              <Switch disabled />
            </div>
          </CardContent>
        </Card>

        {/* Notifications */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Bell className="h-5 w-5 text-emerald-600" />
              <CardTitle className="text-lg">Notificaciones</CardTitle>
            </div>
            <CardDescription>Configurá las alertas y correos del sistema.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between p-3 border rounded-lg">
              <div className="space-y-0.5">
                <Label>Correos de Bienvenida</Label>
                <p className="text-xs text-muted-foreground">Un mail automático a cada cuenta nueva, unos 15 minutos después del alta.</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-emerald-600 font-semibold">Activo</span>
                <Switch checked disabled className="opacity-60" />
              </div>
            </div>
            <div className="flex items-center justify-between p-3 border rounded-lg">
              <div className="space-y-0.5">
                <Label>Alertas de Moderación</Label>
                <p className="text-xs text-muted-foreground">Notificaciones de reseñas reportadas. Siempre activas.</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-emerald-600 font-semibold">Activo</span>
                <Switch checked disabled className="opacity-60" />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Security & Content */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-emerald-600" />
              <CardTitle className="text-lg">Seguridad y Contenido</CardTitle>
            </div>
            <CardDescription>Enlaces legales y políticas de privacidad.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-2">
              <Label htmlFor="support-email">Email de Soporte</Label>
              <Input id="support-email" type="email" defaultValue="soporte@pawpal.lat" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="tos-link">Términos y Condiciones</Label>
                <Input id="tos-link" defaultValue="https://pawpal.lat/terms" />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="privacy-link">Política de Privacidad</Label>
                <Input id="privacy-link" defaultValue="https://pawpal.lat/privacy" />
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end pt-4">
          <Button 
            className="bg-emerald-600 hover:bg-emerald-700 h-11 px-8 gap-2" 
            onClick={handleSave}
            disabled={isSaving}
          >
            {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Guardar Cambios
          </Button>
        </div>
      </div>
    </div>
  );
}
