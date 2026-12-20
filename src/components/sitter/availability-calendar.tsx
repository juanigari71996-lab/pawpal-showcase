import { Check, X } from "lucide-react";

interface AvailabilityCalendarProps {
  availability: Record<string, string[]>;
}

const DAYS_MAP: Record<string, string> = {
  monday: "Lun",
  tuesday: "Mar",
  wednesday: "Mie",
  thursday: "Jue",
  friday: "Vie",
  saturday: "Sab",
  sunday: "Dom",
};

const ORDERED_DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

export function AvailabilityCalendar({ availability }: AvailabilityCalendarProps) {
  return (
    <div className="grid grid-cols-7 gap-2">
      {ORDERED_DAYS.map((day) => {
        const slots = availability[day];
        const isAvailable = slots && slots.length > 0;
        return (
          <div key={day} className="flex flex-col items-center gap-1.5">
            <span className="text-[11px] font-bold text-pp-muted uppercase tracking-wider">
              {DAYS_MAP[day]}
            </span>
            <div
              className={`w-full aspect-square rounded-xl flex items-center justify-center transition-colors ${
                isAvailable
                  ? "bg-pp-green/10 border border-pp-green/20"
                  : "bg-gray-50 border border-pp-border/40"
              }`}
            >
              {isAvailable ? (
                <Check className="w-4 h-4 text-pp-green" />
              ) : (
                <X className="w-3.5 h-3.5 text-gray-300" />
              )}
            </div>
            {isAvailable && (
              <span className="text-[10px] text-pp-green font-semibold">
                {slots[0].split("-")[0]}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
