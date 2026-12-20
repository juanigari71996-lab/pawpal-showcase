import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

export interface FilterValues {
  services: string[];
  pets: string[];
  sizes: string[];
  priceRange: [number, number];
  minRating: number | null;
  maxDistance: number;
  badges: string[];
}

export const DEFAULT_FILTERS: FilterValues = {
  services: [],
  pets: [],
  sizes: [],
  priceRange: [0, 10000],
  minRating: null,
  maxDistance: 20,
  badges: [],
};

interface SearchFiltersProps {
  /** Current filter values (controlled) */
  filters: FilterValues;
  /** Called on every filter change */
  onChange: (filters: FilterValues) => void;
}

export function SearchFilters({ filters, onChange }: SearchFiltersProps) {
  const toggleItem = (key: keyof Pick<FilterValues, 'services' | 'pets' | 'sizes' | 'badges'>, value: string) => {
    const updated = {
      ...filters,
      [key]: filters[key].includes(value)
        ? filters[key].filter(v => v !== value)
        : [...filters[key], value],
    };
    onChange(updated);
  };

  const handleClear = () => onChange(DEFAULT_FILTERS);

  return (
    <div className="space-y-8">
      <div>
        <h3 className="font-medium tracking-tight text-pp-text mb-4">Servicios</h3>
        <div className="space-y-3">
          {["Guardería", "Paseo", "Alimentación / visita", "Entrenamiento"].map((service) => (
            <div key={service} className="flex items-center space-x-2">
              <Checkbox
                id={`service-${service}`}
                checked={filters.services.includes(service)}
                onCheckedChange={() => toggleItem('services', service)}
              />
              <Label htmlFor={`service-${service}`} className="text-sm font-medium leading-none cursor-pointer">
                {service}
              </Label>
            </div>
          ))}
        </div>
      </div>

      <div>
        <h3 className="font-medium tracking-tight text-pp-text mb-4">Mascotas</h3>
        <div className="space-y-3">
          {["Perros", "Gatos", "Otros"].map((pet) => (
            <div key={pet} className="flex items-center space-x-2">
              <Checkbox
                id={`pet-${pet}`}
                checked={filters.pets.includes(pet)}
                onCheckedChange={() => toggleItem('pets', pet)}
              />
              <Label htmlFor={`pet-${pet}`} className="text-sm font-medium leading-none cursor-pointer">
                {pet}
              </Label>
            </div>
          ))}
        </div>
      </div>

      <div>
        <h3 className="font-medium tracking-tight text-pp-text mb-4">Tamaño del perro</h3>
        <div className="space-y-3">
          {["Pequeño", "Mediano", "Grande"].map((size) => (
            <div key={size} className="flex items-center space-x-2">
              <Checkbox
                id={`size-${size}`}
                checked={filters.sizes.includes(size)}
                onCheckedChange={() => toggleItem('sizes', size)}
              />
              <Label htmlFor={`size-${size}`} className="text-sm font-medium leading-none cursor-pointer">
                {size}
              </Label>
            </div>
          ))}
        </div>
      </div>

      <div>
        <div className="flex justify-between items-center mb-4">
          <h3 className="font-medium tracking-tight text-pp-text">Rango de precio</h3>
          <span className="text-sm font-medium text-pp-green">
            ARS {filters.priceRange[0].toLocaleString("es-AR")} - {filters.priceRange[1].toLocaleString("es-AR")}
          </span>
        </div>
        <Slider
          value={filters.priceRange}
          onValueChange={(v) => onChange({ ...filters, priceRange: v as [number, number] })}
          max={10000}
          step={100}
          className="mt-6"
        />
      </div>

      <div>
        <h3 className="font-medium tracking-tight text-pp-text mb-4">Calificación mínima</h3>
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((rating) => (
            <Button
              key={rating}
              variant="outline"
              size="sm"
              className={cn(
                "flex-1 h-10 border-pp-border hover:border-pp-green hover:bg-pp-mint hover:text-pp-green",
                filters.minRating === rating && "border-pp-green bg-pp-mint text-pp-green"
              )}
              onClick={() => onChange({ ...filters, minRating: filters.minRating === rating ? null : rating })}
            >
              {rating} <Star className="w-3 h-3 ml-1 fill-current" />
            </Button>
          ))}
        </div>
      </div>

      <div>
        <div className="flex justify-between items-center mb-4">
          <h3 className="font-medium tracking-tight text-pp-text">Distancia máxima</h3>
          <span className="text-sm font-medium text-pp-green">{filters.maxDistance} km</span>
        </div>
        <Slider
          value={[filters.maxDistance]}
          onValueChange={([v]) => onChange({ ...filters, maxDistance: v })}
          max={20}
          min={1}
          step={1}
          className="mt-6"
        />
        <div className="flex justify-between mt-2">
          <span className="text-xs text-pp-muted">1 km</span>
          <span className="text-xs text-pp-muted">20 km</span>
        </div>
      </div>

      <div>
        <h3 className="font-medium tracking-tight text-pp-text mb-4">Insignias</h3>
        <div className="space-y-3">
          {["Verificado", "Con experiencia", "Más valorado"].map((badge) => (
            <div key={badge} className="flex items-center space-x-2">
              <Checkbox
                id={`badge-${badge}`}
                checked={filters.badges.includes(badge)}
                onCheckedChange={() => toggleItem('badges', badge)}
              />
              <Label htmlFor={`badge-${badge}`} className="text-sm font-medium leading-none cursor-pointer">
                {badge}
              </Label>
            </div>
          ))}
        </div>
      </div>

      <div className="pt-4">
        <Button variant="link" className="w-full text-pp-muted font-normal" onClick={handleClear}>
          Limpiar filtros
        </Button>
      </div>
    </div>
  );
}
