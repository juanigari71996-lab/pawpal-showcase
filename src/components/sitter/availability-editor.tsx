import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Plus, Trash2, Clock } from "lucide-react";
import { cn } from "@/lib/utils";

interface TimeSlot {
  start: string;
  end: string;
}

interface DayAvailability {
  enabled: boolean;
  slots: TimeSlot[];
}

const DAYS = [
  { id: "monday", label: "Lunes", dayOfWeek: 1 },
  { id: "tuesday", label: "Martes", dayOfWeek: 2 },
  { id: "wednesday", label: "Miércoles", dayOfWeek: 3 },
  { id: "thursday", label: "Jueves", dayOfWeek: 4 },
  { id: "friday", label: "Viernes", dayOfWeek: 5 },
  { id: "saturday", label: "Sábado", dayOfWeek: 6 },
  { id: "sunday", label: "Domingo", dayOfWeek: 0 },
];

interface AvailabilityEditorProps {
  value?: Record<string, DayAvailability>;
  onChange?: (value: Record<string, DayAvailability>) => void;
}

export function AvailabilityEditor({ value, onChange }: AvailabilityEditorProps) {
  const [internalAvailability, setInternalAvailability] = useState<Record<string, DayAvailability>>(value || {
    monday: { enabled: true, slots: [{ start: "09:00", end: "18:00" }] },
    tuesday: { enabled: true, slots: [{ start: "09:00", end: "18:00" }] },
    wednesday: { enabled: true, slots: [{ start: "09:00", end: "18:00" }] },
    thursday: { enabled: true, slots: [{ start: "09:00", end: "18:00" }] },
    friday: { enabled: true, slots: [{ start: "09:00", end: "18:00" }] },
    saturday: { enabled: true, slots: [{ start: "10:00", end: "14:00" }] },
    sunday: { enabled: false, slots: [] },
  });

  const availability = value || internalAvailability;

  const handleChange = (newVal: Record<string, DayAvailability>) => {
    if (onChange) {
      onChange(newVal);
    } else {
      setInternalAvailability(newVal);
    }
  };

  const toggleDay = (dayId: string) => {
    const newVal = {
      ...availability,
      [dayId]: {
        ...availability[dayId],
        enabled: !availability[dayId].enabled,
        slots: !availability[dayId].enabled && availability[dayId].slots.length === 0 
          ? [{ start: "09:00", end: "18:00" }] 
          : availability[dayId].slots
      },
    };
    handleChange(newVal);
  };

  const addSlot = (dayId: string) => {
    const newVal = {
      ...availability,
      [dayId]: {
        ...availability[dayId],
        slots: [...availability[dayId].slots, { start: "09:00", end: "18:00" }],
      },
    };
    handleChange(newVal);
  };

  const removeSlot = (dayId: string, index: number) => {
    const newVal = {
      ...availability,
      [dayId]: {
        ...availability[dayId],
        slots: availability[dayId].slots.filter((_, i) => i !== index),
      },
    };
    handleChange(newVal);
  };

  const updateSlot = (dayId: string, index: number, field: keyof TimeSlot, slotValue: string) => {
    const newSlots = [...availability[dayId].slots];
    newSlots[index] = { ...newSlots[index], [field]: slotValue };
    const newVal = {
      ...availability,
      [dayId]: { ...availability[dayId], slots: newSlots },
    };
    handleChange(newVal);
  };

  return (
    <div className="space-y-6">
      {DAYS.map((day) => (
        <div key={day.id} className="flex flex-col md:flex-row md:items-start gap-4 p-4 border rounded-xl bg-card">
          <div className="flex items-center gap-4 w-full md:w-48 pt-2">
            <Switch
              id={`toggle-${day.id}`}
              checked={availability[day.id].enabled}
              onCheckedChange={() => toggleDay(day.id)}
            />
            <Label
              htmlFor={`toggle-${day.id}`}
              className={cn(
                "font-semibold text-base",
                !availability[day.id].enabled && "text-muted-foreground"
              )}
            >
              {day.label}
            </Label>
          </div>

          <div className="flex-1 space-y-3">
            {!availability[day.id].enabled ? (
              <p className="text-sm text-muted-foreground pt-2 italic">No disponible este día</p>
            ) : (
              <>
                {availability[day.id].slots.map((slot, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <div className="relative flex-1 max-w-[120px]">
                      <Clock className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                      <input
                        type="time"
                        value={slot.start}
                        onChange={(e) => updateSlot(day.id, index, "start", e.target.value)}
                        className="w-full pl-8 pr-2 py-2 text-sm border rounded-md bg-background focus:ring-2 focus:ring-emerald-500 outline-none"
                      />
                    </div>
                    <span className="text-muted-foreground">—</span>
                    <div className="relative flex-1 max-w-[120px]">
                      <Clock className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                      <input
                        type="time"
                        value={slot.end}
                        onChange={(e) => updateSlot(day.id, index, "end", e.target.value)}
                        className="w-full pl-8 pr-2 py-2 text-sm border rounded-md bg-background focus:ring-2 focus:ring-emerald-500 outline-none"
                      />
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-muted-foreground hover:text-red-500"
                      onClick={() => removeSlot(day.id, index)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 h-8 px-2"
                  onClick={() => addSlot(day.id)}
                >
                  <Plus className="h-4 w-4 mr-1" />
                  Agregar horario
                </Button>
              </>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
