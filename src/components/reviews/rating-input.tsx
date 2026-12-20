import { useState } from "react";
import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

interface RatingInputProps {
  value: number;
  onChange: (value: number) => void;
  error?: string;
}

const ratingLabels: Record<number, string> = {
  1: "Malo",
  2: "Regular",
  3: "Bueno",
  4: "Muy bueno",
  5: "Excelente",
};

export function RatingInput({ value, onChange, error }: RatingInputProps) {
  const [hover, setHover] = useState(0);

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex gap-2">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            className="transition-transform active:scale-95 focus:outline-none p-0.5"
            onClick={() => onChange(star)}
            onMouseEnter={() => setHover(star)}
            onMouseLeave={() => setHover(0)}
          >
            <Star
              className={cn(
                "h-10 w-10 transition-colors duration-200",
                (hover || value) >= star
                  ? "fill-amber-400 text-amber-400"
                  : "text-muted-foreground/30"
              )}
            />
          </button>
        ))}
      </div>
      <div className="min-h-[1.5rem]">
        {(hover || value) > 0 && (
          <p className="text-lg font-medium text-emerald-600 animate-in fade-in slide-in-from-bottom-1">
            {ratingLabels[hover || value]}
          </p>
        )}
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
