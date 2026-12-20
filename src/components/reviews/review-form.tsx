import { useState, ChangeEvent } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Camera, X, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { RatingInput } from "./rating-input";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const reviewSchema = z.object({
  rating: z.number().min(1, "Por favor selecciona una calificación"),
  text: z
    .string()
    .min(20, "La reseña debe tener al menos 20 caracteres")
    .max(500, "La reseña no puede exceder los 500 caracteres"),
});

type ReviewFormValues = z.infer<typeof reviewSchema>;

interface ReviewFormProps {
  onSubmit: (data: ReviewFormValues & { photos: string[] }) => void;
  onSkip?: () => void;
}

export function ReviewForm({ onSubmit, onSkip }: ReviewFormProps) {
  const [photos, setPhotos] = useState<string[]>([]);
  const [isSuccess, setIsSuccess] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ReviewFormValues>({
    resolver: zodResolver(reviewSchema),
    defaultValues: {
      rating: 0,
      text: "",
    },
  });

  const rating = watch("rating");

  const handlePhotoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    // Mock photo upload
    if (e.target.files && e.target.files[0]) {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          setPhotos((prev) => [...prev, event.target!.result as string]);
        }
      };
      reader.readAsDataURL(e.target.files[0]);
    }
  };

  const removePhoto = (index: number) => {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
  };

  const onFormSubmit = async (data: ReviewFormValues) => {
    try {
      // Simulate API call
      await new Promise((resolve) => setTimeout(resolve, 1500));
      onSubmit({ ...data, photos });
      setIsSuccess(true);
      toast.success("¡Reseña publicada con éxito!");
    } catch (error) {
      toast.error("Hubo un error al publicar tu reseña");
    }
  };

  if (isSuccess) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center animate-in zoom-in-95 duration-300">
        <div className="h-20 w-20 bg-emerald-100 rounded-full flex items-center justify-center mb-6">
          <Check className="h-10 w-10 text-emerald-600" />
        </div>
        <h2 className="text-2xl font-bold text-foreground mb-2">¡Gracias por tu reseña!</h2>
        <p className="text-muted-foreground mb-8">
          Tu opinión ayuda a otros dueños de mascotas a encontrar el mejor cuidado.
        </p>
        <Button className="bg-emerald-600 hover:bg-emerald-700 w-full max-w-xs" onClick={() => window.location.href = "/owner/bookings"}>
          Volver a mis reservas
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onFormSubmit)} className="space-y-8">
      <div className="space-y-4">
        <label className="text-sm font-medium text-center block">
          ¿Cómo calificarías el servicio? <span className="text-destructive">*</span>
        </label>
        <RatingInput
          value={rating}
          onChange={(val) => setValue("rating", val, { shouldValidate: true })}
          error={errors.rating?.message}
        />
      </div>

      <div className="space-y-4">
        <div className="flex justify-between items-end">
          <label className="text-sm font-medium">
            Contanos más <span className="text-destructive">*</span>
          </label>
          <span className={cn(
            "text-[10px]",
            watch("text").length > 500 ? "text-destructive" : "text-muted-foreground"
          )}>
            {watch("text").length}/500
          </span>
        </div>
        <Textarea
          {...register("text")}
          placeholder="Contanos sobre tu experiencia..."
          className="min-h-[120px] resize-none focus-visible:ring-emerald-500"
        />
        {errors.text && (
          <p className="text-xs text-destructive">{errors.text.message}</p>
        )}
      </div>

      <div className="space-y-4">
        <label className="text-sm font-medium block">Agregar fotos (opcional)</label>
        <div className="flex flex-wrap gap-3">
          {photos.map((photo, index) => (
            <div key={index} className="relative h-20 w-20 group">
              <img
                src={photo}
                alt="Upload preview"
                className="h-full w-full object-cover rounded-lg border border-border"
              />
              <button
                type="button"
                onClick={() => removePhoto(index)}
                className="absolute -top-2 -right-2 bg-destructive text-destructive-foreground rounded-full p-1 shadow-sm"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
          {photos.length < 4 && (
            <label className="h-20 w-20 flex flex-col items-center justify-center border-2 border-dashed border-muted-foreground/20 rounded-lg cursor-pointer hover:border-emerald-500 hover:bg-emerald-50/50 transition-colors">
              <Camera className="h-6 w-6 text-muted-foreground" />
              <span className="text-[10px] text-muted-foreground mt-1">Subir</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handlePhotoUpload}
              />
            </label>
          )}
        </div>
      </div>

      <div className="bg-muted/30 rounded-xl p-4 space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Ideas para tu reseña:</p>
        <ul className="text-sm space-y-2 text-muted-foreground">
          <li className="flex items-start gap-2 italic">
            <span className="text-emerald-500">•</span>
            "¿El cuidador fue puntual?"
          </li>
          <li className="flex items-start gap-2 italic">
            <span className="text-emerald-500">•</span>
            "¿Cómo trató a tu mascota?"
          </li>
          <li className="flex items-start gap-2 italic">
            <span className="text-emerald-500">•</span>
            "¿Lo recomendarías?"
          </li>
        </ul>
      </div>

      <div className="flex flex-col gap-3 pt-4">
        <Button
          type="submit"
          className="w-full bg-emerald-600 hover:bg-emerald-700 h-12 text-base font-semibold"
          disabled={isSubmitting}
        >
          {isSubmitting ? "Publicando..." : "Publicar reseña"}
        </Button>
        {onSkip && (
          <Button
            type="button"
            variant="ghost"
            className="w-full text-muted-foreground"
            onClick={onSkip}
            disabled={isSubmitting}
          >
            Omitir por ahora
          </Button>
        )}
      </div>
    </form>
  );
}
