import { SitterDashboardLayout } from "@/components/sitter/dashboard-layout";
import { AvailabilityEditor } from "@/components/sitter/availability-editor";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Calendar } from "@/components/ui/calendar";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Save, Info, Plus, X, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useQuery, useMutation } from "convex/react";
import { api } from "@convex/api";
import { useAuthenticatedUser } from "@/lib/mock-user";
import { useState, useEffect, useRef } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import { Id } from "@convex/dataModel";

export default function SitterAvailabilityPage() {
  const { userId, isLoading: userLoading } = useAuthenticatedUser();
  const sitterData = useQuery(
    api.sitters.getSitterProfile, 
    userId ? { userId } : "skip"
  );
  const updateAvailability = useMutation(api.sitters.updateAvailability);
  const addBlockedDate = useMutation(api.sitters.addBlockedDate);
  const removeBlockedDate = useMutation(api.sitters.removeBlockedDate);
  const blockedDates = useQuery(
    api.sitters.getBlockedDates,
    userId ? { sitterId: userId } : "skip"
  );

  const [availability, setAvailability] = useState<any>(null);
  const [isSuggested, setIsSuggested] = useState(false);
  const [applyAll, setApplyAll] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined);
  const [isBlockingDate, setIsBlockingDate] = useState(false);
  const ultimosSemanales = useRef<string | null>(null);

  useEffect(() => {
    if (sitterData?.availability) {
      const formatted: Record<string, any> = {
        monday: { enabled: false, slots: [] },
        tuesday: { enabled: false, slots: [] },
        wednesday: { enabled: false, slots: [] },
        thursday: { enabled: false, slots: [] },
        friday: { enabled: false, slots: [] },
        saturday: { enabled: false, slots: [] },
        sunday: { enabled: false, slots: [] },
      };

      const dayMap: Record<number, string> = {
        1: "monday", 2: "tuesday", 3: "wednesday", 4: "thursday", 5: "friday", 6: "saturday", 0: "sunday"
      };

      // Solo los horarios semanales: las fechas bloqueadas (00:00-23:59, isAvailable false) van aparte.
      // Antes entraban acá y al guardar se volvían horarios de todo el día (#85).
      const semanales = sitterData.availability.filter(
        (slot: any) => slot.isRecurring !== false && slot.isAvailable !== false
      );
      // #86: bloquear o desbloquear una fecha guarda al instante y cambia sitterData. Eso volvía a cargar los horarios
      // semanales desde el servidor y borraba lo que el cuidador había cambiado sin guardar. Ahora solo se recargan
      // si cambiaron los horarios semanales guardados (la primera vez o después de "Guardar cambios").
      const clave = JSON.stringify(semanales.map((s: any) => [s.dayOfWeek, s.startTime, s.endTime]).sort());
      if (ultimosSemanales.current === clave) return;
      ultimosSemanales.current = clave;
      semanales.forEach((slot: any) => {
        const dayKey = dayMap[slot.dayOfWeek];
        if (dayKey) {
          formatted[dayKey].enabled = true;
          formatted[dayKey].slots.push({ start: slot.startTime, end: slot.endTime });
        }
      });

      // No schedule saved yet: suggest every day 9 to 18 so the page matches "Disponible"
      const noSchedule = semanales.length === 0;
      if (noSchedule) {
        for (const key of Object.keys(formatted)) {
          formatted[key] = { enabled: true, slots: [{ start: "09:00", end: "18:00" }] };
        }
      }
      setIsSuggested(noSchedule);
      setAvailability(formatted);
    }
  }, [sitterData]);

  const handleSave = async () => {
    if (!availability || !userId) return;
    setIsSaving(true);
    try {
      const dayMap: Record<string, number> = {
        monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6, sunday: 0
      };

      const flatAvailability: { dayOfWeek: number; startTime: string; endTime: string }[] = [];
      Object.entries(availability as Record<string, { enabled: boolean; slots: { start: string; end: string }[] }>).forEach(([day, data]) => {
        if (data.enabled) {
          data.slots.forEach((slot) => {
            flatAvailability.push({
              dayOfWeek: dayMap[day],
              startTime: slot.start,
              endTime: slot.end
            });
          });
        }
      });

      await updateAvailability({
        sitterId: userId,
        availability: flatAvailability
      });
      setIsSuggested(false);
      toast.success("Disponibilidad guardada correctamente");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error al guardar la disponibilidad");
    } finally {
      setIsSaving(false);
    }
  };

  if (userLoading || sitterData === undefined || !availability) {
    return (
      <SitterDashboardLayout>
        <div className="space-y-6">
          <Skeleton className="h-10 w-48" />
          <div className="grid gap-8 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <Skeleton className="h-[600px] w-full" />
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
          <p className="text-pp-muted">Por favor inicia sesión para ver tu disponibilidad.</p>
        </div>
      </SitterDashboardLayout>
    );
  }

  return (
    <SitterDashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-pp-text">Mi Disponibilidad</h1>
            <p className="text-pp-muted">Configurá tus horarios semanales y las fechas bloqueadas.</p>
          </div>
          <Button onClick={handleSave} disabled={isSaving} className="bg-pp-green hover:bg-pp-dark text-white rounded-full font-semibold gap-2">
            {isSaving ? <><Loader2 className="h-4 w-4 animate-spin" /> Guardando...</> : <><Save className="w-4 h-4 mr-2" /> Guardar cambios</>}
          </Button>
        </div>

        <div className="grid gap-8 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-8">
            <Card>
              <CardHeader>
                <CardTitle>Horarios semanales</CardTitle>
                <CardDescription>Definí en qué momentos estás disponible para recibir reservas.</CardDescription>
              </CardHeader>
              <CardContent>
                {isSuggested && (
                  <div className="mb-6 rounded-xl border border-pp-border bg-[#E6F1ED] p-4 text-sm text-pp-text">
                    Todavía no guardaste tus horarios, así que nadie puede reservarte. Te sugerimos todos los días de 9 a 18: ajustalos si querés y tocá <span className="font-medium">Guardar cambios</span>.
                  </div>
                )}
                <AvailabilityEditor value={availability} onChange={setAvailability} />
                <div className="mt-8 flex items-center space-x-2 p-4 bg-pp-mint rounded-xl border border-pp-border">
                  <Checkbox id="apply-all" checked={applyAll} onCheckedChange={(v) => setApplyAll(!!v)} />
                  <Label htmlFor="apply-all" className="text-sm font-semibold text-pp-text leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                    Aplicar estos horarios a todas las semanas
                  </Label>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="space-y-8">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Fechas bloqueadas</CardTitle>
                <CardDescription>Días específicos en los que no estarás disponible (vacaciones, etc.)</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Calendar
                  mode="single"
                  selected={selectedDate}
                  onSelect={setSelectedDate}
                  disabled={(date) => date < new Date(new Date().setHours(0,0,0,0))}
                  className="rounded-xl border border-pp-border p-2 w-full"
                />
                <Button
                  onClick={async () => {
                    if (!selectedDate || !userId) return;
                    setIsBlockingDate(true);
                    try {
                      const dateStr = format(selectedDate, "yyyy-MM-dd");
                      await addBlockedDate({ sitterId: userId, date: dateStr });
                      toast.success("Fecha bloqueada correctamente");
                      setSelectedDate(undefined);
                    } catch (error) {
                      toast.error(error instanceof Error ? error.message : "Error al bloquear la fecha");
                    } finally {
                      setIsBlockingDate(false);
                    }
                  }}
                  disabled={!selectedDate || isBlockingDate}
                  className="w-full bg-pp-green hover:bg-pp-dark text-white rounded-xl font-semibold"
                >
                  {isBlockingDate ? (
                    <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Bloqueando...</>
                  ) : (
                    <><Plus className="w-4 h-4 mr-2" /> Bloquear {selectedDate ? format(selectedDate, "d 'de' MMMM", { locale: es }) : "fecha seleccionada"}</>
                  )}
                </Button>

                {/* List of blocked dates */}
                {blockedDates && blockedDates.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-pp-border">
                    <p className="text-xs font-semibold text-pp-muted">Fechas bloqueadas:</p>
                    {blockedDates
                      .sort((a, b) => a.date.localeCompare(b.date))
                      .map((bd) => (
                        <div key={bd._id} className="flex items-center justify-between bg-pp-bg rounded-lg px-3 py-2">
                          <span className="text-sm font-medium text-pp-text">
                            {format(parseISO(bd.date), "d 'de' MMMM yyyy", { locale: es })}
                          </span>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 text-pp-muted hover:text-red-500 rounded-full"
                            onClick={async () => {
                              try {
                                await removeBlockedDate({ slotId: bd._id as Id<"sitterAvailability"> });
                                toast.success("Fecha desbloqueada");
                              } catch {
                                toast.error("Error al desbloquear la fecha");
                              }
                            }}
                          >
                            <X className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <div className="p-4 bg-amber-50 rounded-xl border border-amber-100 flex gap-3">
              <Info className="w-5 h-5 text-amber-600 shrink-0" />
              <div className="text-sm text-amber-900">
                <p className="font-bold">Nota importante</p>
                <p className="mt-1">Las reservas confirmadas no cambian si cambiás tu disponibilidad. Si ya no podés cumplir alguna, tenés que cancelarla a mano.</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </SitterDashboardLayout>
  );
}

