import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Star, Loader2, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { DOG_TAG_GROUPS } from "@/lib/dog-tags-config";
import { cn } from "@/lib/utils";
import { tipoMascota, capital } from "@/lib/mascotas";

interface Pet {
  _id: string;
  name: string;
  type: string;
}

interface PetRatingData {
  rating: number;
  tags: string[];
  comment: string;
}

interface RatePetsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pets: Pet[];
  onSubmit: (ratings: Record<string, PetRatingData>) => Promise<void>;
  onSkip: () => Promise<void>;
}

const TAG_COLORS: Record<string, { bg: string; bgActive: string; text: string; textActive: string }> = {
  emerald: { bg: "bg-emerald-50", bgActive: "bg-emerald-100 ring-1 ring-emerald-400", text: "text-emerald-700", textActive: "text-emerald-800" },
  blue: { bg: "bg-blue-50", bgActive: "bg-blue-100 ring-1 ring-blue-400", text: "text-blue-700", textActive: "text-blue-800" },
  amber: { bg: "bg-amber-50", bgActive: "bg-amber-100 ring-1 ring-amber-400", text: "text-amber-700", textActive: "text-amber-800" },
  red: { bg: "bg-red-50", bgActive: "bg-red-100 ring-1 ring-red-400", text: "text-red-700", textActive: "text-red-800" },
};

function StarRating({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [hover, setHover] = useState(0);
  return (
    <div className="flex gap-1">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          className="p-0.5 transition-transform hover:scale-110"
          onMouseEnter={() => setHover(star)}
          onMouseLeave={() => setHover(0)}
          onClick={() => onChange(star)}
        >
          <Star
            className={cn(
              "w-7 h-7 transition-colors",
              (hover || value) >= star
                ? "text-amber-400 fill-amber-400"
                : "text-gray-300"
            )}
          />
        </button>
      ))}
    </div>
  );
}

export function RatePetsDialog({ open, onOpenChange, pets, onSubmit, onSkip }: RatePetsDialogProps) {
  const [ratings, setRatings] = useState<Record<string, PetRatingData>>(() => {
    const init: Record<string, PetRatingData> = {};
    for (const pet of pets) {
      init[pet._id] = { rating: 0, tags: [], comment: "" };
    }
    return init;
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSkipping, setIsSkipping] = useState(false);

  const updateRating = (petId: string, field: Partial<PetRatingData>) => {
    setRatings((prev) => ({ ...prev, [petId]: { ...prev[petId], ...field } }));
  };

  const toggleTag = (petId: string, tag: string) => {
    setRatings((prev) => {
      const current = prev[petId];
      const currentTags = current.tags;

      // Handle mutual exclusivity for necesidades_afuera / necesidades_adentro
      const exclusiveGroup = DOG_TAG_GROUPS.find(
        (g) => g.exclusive?.includes(tag)
      );

      let newTags: string[];
      if (currentTags.includes(tag)) {
        newTags = currentTags.filter((t) => t !== tag);
      } else {
        // Remove the exclusive counterpart if selecting one
        const toRemove = exclusiveGroup
          ? exclusiveGroup.exclusive!.filter((t) => t !== tag)
          : [];
        newTags = [...currentTags.filter((t) => !toRemove.includes(t)), tag];
      }

      return { ...prev, [petId]: { ...current, tags: newTags } };
    });
  };

  const hasAnyRating = Object.values(ratings).some((r) => r.rating > 0);

  const handleSubmit = async () => {
    const toSubmit: Record<string, PetRatingData> = {};
    for (const [petId, data] of Object.entries(ratings)) {
      if (data.rating > 0) toSubmit[petId] = data;
    }
    if (Object.keys(toSubmit).length === 0) return;
    setIsSubmitting(true);
    try {
      await onSubmit(toSubmit);
    } catch (error) {
      console.error("Error al calificar:", error);
      toast.error(error instanceof Error ? error.message : "Error al guardar la calificación. Intentá de nuevo.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSkip = async () => {
    setIsSkipping(true);
    try {
      await onSkip();
    } catch (error) {
      console.error("Error al completar:", error);
      toast.error(error instanceof Error ? error.message : "Error al completar la reserva. Intentá de nuevo.");
    } finally {
      setIsSkipping(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Calificar mascota{pets.length > 1 ? "s" : ""}</DialogTitle>
          <DialogDescription>
            Tu calificación es privada y solo la ven otros cuidadores. El dueño no la ve.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-2">
          {pets.map((pet) => (
            <div key={pet._id} className="space-y-4">
              {pets.length > 1 && (
                <h3 className="font-semibold text-pp-text">{pet.name} ({capital(tipoMascota(pet.type))})</h3>
              )}

              <div className="space-y-2">
                <Label>Calificación general</Label>
                <StarRating
                  value={ratings[pet._id]?.rating || 0}
                  onChange={(v) => updateRating(pet._id, { rating: v })}
                />
              </div>

              {ratings[pet._id]?.rating > 0 && (
                <>
                  <div className="space-y-3">
                    {DOG_TAG_GROUPS.map((group) => {
                      const colors = TAG_COLORS[group.color] || TAG_COLORS.emerald;
                      const isExclusiveGroup = "exclusive" in group;
                      return (
                        <div key={group.label} className="space-y-1.5">
                          <Label className="text-xs text-pp-muted flex items-center gap-1.5">
                            {group.label}
                            {group.label === "Alertas" && <AlertTriangle className="w-3 h-3 text-red-500" />}
                          </Label>
                          {isExclusiveGroup && (
                            <p className="text-[10px] text-pp-muted">Elegí uno u otro</p>
                          )}
                          <div className="flex flex-wrap gap-1.5">
                            {group.tags.map((tag) => {
                              const active = ratings[pet._id]?.tags.includes(tag.id);
                              return (
                                <button
                                  key={tag.id}
                                  type="button"
                                  onClick={() => toggleTag(pet._id, tag.id)}
                                  className={cn(
                                    "px-2.5 py-1 rounded-full text-xs font-medium transition-all",
                                    active
                                      ? `${colors.bgActive} ${colors.textActive}`
                                      : `${colors.bg} ${colors.text} hover:opacity-80`
                                  )}
                                >
                                  {tag.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs text-pp-muted">Comentario (opcional)</Label>
                    <Textarea
                      value={ratings[pet._id]?.comment || ""}
                      onChange={(e) => updateRating(pet._id, { comment: e.target.value })}
                      rows={2}
                      placeholder="Algo que otros cuidadores deban saber..."
                      className="text-sm"
                    />
                  </div>
                </>
              )}
            </div>
          ))}
        </div>

        <DialogFooter className="flex-col sm:flex-row gap-2">
          <Button
            variant="ghost"
            onClick={handleSkip}
            disabled={isSubmitting || isSkipping}
            className="text-pp-muted"
          >
            {isSkipping ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
            Omitir y completar
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={!hasAnyRating || isSubmitting || isSkipping}
            className="bg-pp-green hover:bg-pp-dark text-white"
          >
            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
            Calificar y completar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
