import { Search, MapPin, Calendar, Dog } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { useState } from "react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import type { DateRange } from "react-day-picker";
import { cn } from "@/lib/utils";
import { useNavigate } from "react-router";
import { SelectorCiudad } from "@/components/shared/selector-ciudad";

export function SearchBar() {
  const [city, setCity] = useState("");
  const [dateRange, setDateRange] = useState<DateRange | undefined>();
  const navigate = useNavigate();

  const handleSearch = () => {
    const params = new URLSearchParams();
    if (city) params.set("city", city);
    if (dateRange?.from) params.set("from", format(dateRange.from, "yyyy-MM-dd"));
    if (dateRange?.to) params.set("to", format(dateRange.to, "yyyy-MM-dd"));
    navigate(`/search?${params}`);
  };

  const dateLabel = dateRange?.from
    ? dateRange.to
      ? `${format(dateRange.from, "d MMM", { locale: es })} – ${format(dateRange.to, "d MMM", { locale: es })}`
      : `${format(dateRange.from, "d MMM", { locale: es })} – ...`
    : null;

  return (
    <div className="w-full max-w-5xl bg-white p-4 md:p-2 rounded-2xl md:rounded-full shadow-xl border border-emerald-100 flex flex-col md:flex-row items-stretch md:items-center gap-2">
      <div className="flex-1 flex items-center px-4 gap-2 border-b md:border-b-0 md:border-r border-gray-100 py-2 md:py-0">
        <MapPin className="text-emerald-500 w-5 h-5 flex-shrink-0" />
        <div className="w-full py-1"><SelectorCiudad value={city} onChange={setCity} compacto /></div>
      </div>

      <div className="flex-1 flex items-center px-4 gap-2 border-b md:border-b-0 md:border-r border-gray-100 py-2 md:py-0">
        <Dog className="text-emerald-500 w-5 h-5 flex-shrink-0" />
        <Select>
          <SelectTrigger className="border-0 focus:ring-0 p-0 h-10 shadow-none">
            <SelectValue placeholder="Servicio" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="paseo">Paseo</SelectItem>
            <SelectItem value="alimentacion">Alimentación</SelectItem>
            <SelectItem value="visita">Visita a domicilio</SelectItem>
            <SelectItem value="cuidado">Cuidado a domicilio</SelectItem>
            <SelectItem value="guarderia">Guardería de día</SelectItem>
            <SelectItem value="todo-el-dia">Cuidado todo el día</SelectItem>
            <SelectItem value="hospedaje">Hospedaje</SelectItem>
            <SelectItem value="entrenamiento">Entrenamiento</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="flex-1 flex items-center px-4 gap-2 py-2 md:py-0">
        <Calendar className="text-emerald-500 w-5 h-5 flex-shrink-0" />
        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant="ghost"
              className={cn(
                "w-full justify-start text-left font-normal p-0 hover:bg-transparent h-10 text-sm",
                !dateRange && "text-gray-400"
              )}
            >
              {dateLabel ?? <span>¿Cuándo?</span>}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <CalendarComponent
              mode="range"
              selected={dateRange}
              onSelect={(range) => {
                // Prevent end date before start date (picker handles this, but guard just in case)
                if (range?.from && range?.to && range.to < range.from) {
                  setDateRange({ from: range.from, to: undefined });
                } else {
                  setDateRange(range);
                }
              }}
              disabled={{ before: new Date() }}
              numberOfMonths={1}
              initialFocus
            />
            {dateRange?.from && (
              <div className="p-3 border-t flex justify-between items-center">
                <span className="text-xs text-gray-500">
                  {dateLabel}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-xs h-7 text-gray-400"
                  onClick={() => setDateRange(undefined)}
                >
                  Limpiar
                </Button>
              </div>
            )}
          </PopoverContent>
        </Popover>
      </div>

      <Button
        className="bg-emerald-500 hover:bg-emerald-600 text-white rounded-full px-8 h-12 md:h-14 text-lg font-semibold shadow-lg shadow-emerald-200 transition-all hover:scale-105 active:scale-95"
        onClick={handleSearch}
      >
        <Search className="mr-2 w-5 h-5" />
        Buscar cuidadores
      </Button>
    </div>
  );
}
