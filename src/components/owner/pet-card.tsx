import { PawPrint, Edit, Trash2, Info } from "lucide-react";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { tipoMascota, tamanoMascota, capital } from "@/lib/mascotas";

interface Pet {
  id: string;
  name: string;
  type: string;
  breed: string;
  age: number;
  size: string;
  temperament: string;
  photoUrl?: string;
}

interface PetCardProps {
  pet: Pet;
  onEdit?: (pet: Pet) => void;
  onDelete?: (id: string) => void;
}

const PET_COLORS: Record<string, { bg: string; icon: string }> = {
  perro: { bg: "bg-pp-mint", icon: "text-pp-green" },
  dog: { bg: "bg-pp-mint", icon: "text-pp-green" },
  gato: { bg: "bg-amber-50", icon: "text-amber-500" },
  cat: { bg: "bg-amber-50", icon: "text-amber-500" },
};

export function PetCard({ pet, onEdit, onDelete }: PetCardProps) {
  const typeKey = pet.type.toLowerCase();
  const colors = PET_COLORS[typeKey] ?? { bg: "bg-pp-bg", icon: "text-pp-muted" };

  return (
    <Card className="overflow-hidden rounded-2xl border border-pp-border shadow-sm hover:shadow-md transition-shadow">
      <CardContent className="p-5">
        <div className="flex items-start gap-4">
          <div className={cn("flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl overflow-hidden", colors.bg)}>
            {pet.photoUrl ? (
              <img
                src={pet.photoUrl}
                alt={pet.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <PawPrint className={cn("h-7 w-7", colors.icon)} />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-base font-bold text-pp-text leading-tight">{pet.name}</h3>
              <Badge className="bg-pp-bg border border-pp-border text-pp-muted font-semibold text-xs capitalize shrink-0">
                {capital(tamanoMascota(pet.size))}
              </Badge>
            </div>
            <p className="text-sm text-pp-muted mt-0.5">
              {[capital(tipoMascota(pet.type)), pet.breed].filter(Boolean).join(" · ")}
            </p>
            <p className="text-sm text-pp-muted">
              {pet.age} {pet.age === 1 ? "año" : "años"}
            </p>
          </div>
        </div>

        {pet.temperament && (
          <div className="mt-4 flex items-start gap-2 rounded-xl bg-pp-bg border border-pp-border px-3 py-2.5 text-xs text-pp-muted">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-pp-green" />
            <p className="line-clamp-2 leading-relaxed">{pet.temperament}</p>
          </div>
        )}
      </CardContent>

      <CardFooter className="flex justify-end gap-2 border-t border-pp-border bg-pp-bg/60 px-5 py-3">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onEdit?.(pet)}
          className="h-8 gap-1.5 px-3 text-pp-muted hover:text-pp-green hover:bg-pp-mint rounded-full text-xs font-semibold"
        >
          <Edit className="h-3.5 w-3.5" />
          Editar
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onDelete?.(pet.id)}
          className="h-8 gap-1.5 px-3 text-pp-muted hover:text-rose-600 hover:bg-rose-50 rounded-full text-xs font-semibold"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Eliminar
        </Button>
      </CardFooter>
    </Card>
  );
}
