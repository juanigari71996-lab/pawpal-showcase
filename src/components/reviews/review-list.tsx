import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Star, ThumbsUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { Id } from "@convex/dataModel";

interface Review {
  id: string | Id<"reviews">;
  author: { name: string; photo: string | null };
  rating: number;
  date: string;
  service: string;
  pet: { name: string; type: string };
  text: string;
  photos: string[];
  helpful: number;
}

interface ReviewListProps {
  reviews: Review[];
  onHelpful?: (reviewId: Id<"reviews">) => void;
}

export function ReviewList({ reviews, onHelpful }: ReviewListProps) {
  if (reviews.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <div className="rounded-full bg-muted p-4 mb-4">
          <Star className="h-8 w-8 text-muted-foreground" />
        </div>
        <p className="text-lg font-medium">Este cuidador aún no tiene reseñas</p>
        <p className="text-muted-foreground text-sm">¡Sé el primero en dejar una!</p>
      </div>
    );
  }

  return (
    <div className="divide-y divide-border">
      {reviews.map((review) => (
        <div key={String(review.id)} className="py-6 first:pt-0 last:pb-0">
          <div className="flex items-start justify-between mb-4">
            <div className="flex items-center gap-3">
              <Avatar className="h-10 w-10">
                <AvatarImage src={review.author.photo || ""} alt={review.author.name} />
                <AvatarFallback>{review.author.name.charAt(0)}</AvatarFallback>
              </Avatar>
              <div>
                <p className="font-semibold text-sm">{review.author.name}</p>
                <div className="flex items-center gap-1 mt-0.5">
                  <div className="flex items-center">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        className={cn(
                          "h-3 w-3",
                          star <= review.rating
                            ? "fill-amber-400 text-amber-400"
                            : "text-muted-foreground/30"
                        )}
                      />
                    ))}
                  </div>
                  <span className="text-xs text-muted-foreground ml-1">
                    • {review.date}
                  </span>
                </div>
              </div>
            </div>
            <Badge variant="secondary" className="text-xs font-normal">
              {review.service}
            </Badge>
          </div>

          <div className="mb-3">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-xs font-medium px-2 py-0.5 bg-emerald-50 text-emerald-700 rounded-full border border-emerald-100">
                {review.pet.type === "dog" ? "🐶" : "🐱"} {review.pet.name}
              </span>
            </div>
            <p className="text-sm text-foreground/90 leading-relaxed">
              {review.text}
            </p>
          </div>

          {review.photos.length > 0 && (
            <div className="flex gap-2 mb-4 overflow-x-auto pb-2 scrollbar-hide">
              {review.photos.map((photo, i) => (
                <img
                  key={i}
                  src={photo}
                  alt="Review"
                  className="h-20 w-20 object-cover rounded-lg border border-border"
                />
              ))}
            </div>
          )}

          <div className="flex items-center justify-between">
            <Button
              variant="ghost"
              size="sm"
              className="h-8 text-xs text-muted-foreground hover:text-emerald-600 hover:bg-emerald-50"
              onClick={() => onHelpful?.(review.id as Id<"reviews">)}
            >
              <ThumbsUp className="h-3.5 w-3.5 mr-1.5" />
              ¿Te fue útil? ({review.helpful})
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}
