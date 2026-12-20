import { useFormatPriceIn } from "@/lib/currency-context";
import { MapPin, Home, Clock, Moon, CalendarCheck } from "lucide-react";

const SERVICE_ICONS: Record<string, any> = {
  walking: MapPin,
  visit: Clock,
  daycare: Home,
  overnight: Moon,
  boarding: CalendarCheck,
};

const SERVICE_COLORS: Record<string, string> = {
  walking: "bg-emerald-50 text-emerald-600",
  visit: "bg-blue-50 text-blue-600",
  daycare: "bg-amber-50 text-amber-600",
  overnight: "bg-indigo-50 text-indigo-600",
  boarding: "bg-violet-50 text-violet-600",
};

interface ServiceCardProps {
  name: string;
  price?: number;
  basePrice?: number;
  duration: string;
  type?: string;
  description?: string;
  /** Currency the sitter charges in (ARS or UYU) */
  currency?: string;
}

export function ServiceCard({ name, price, basePrice, duration, type, currency }: ServiceCardProps) {
  const formatPrice = useFormatPriceIn(currency);
  const displayPrice = basePrice ?? price ?? 0;
  const Icon = (type && SERVICE_ICONS[type]) || CalendarCheck;
  const colorCls = (type && SERVICE_COLORS[type]) || "bg-pp-bg text-pp-green";

  return (
    <div className="flex items-center gap-4 p-4 rounded-2xl bg-pp-bg border border-pp-border/40 hover:border-pp-green/30 transition-colors">
      <div className={`shrink-0 rounded-xl p-3 ${colorCls}`}>
        <Icon className="w-5 h-5" />
      </div>
      <div className="flex-1 min-w-0">
        <h4 className="font-bold text-pp-text text-[15px]">{name}</h4>
        <p className="text-xs text-pp-muted mt-0.5">{/^por /i.test(duration) ? duration : `Por ${duration}`}</p>
      </div>
      <div className="text-right shrink-0">
        <p className="text-lg font-black text-pp-green">{formatPrice(displayPrice)}</p>
      </div>
    </div>
  );
}
