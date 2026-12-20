import { useState } from "react";
import { useVolver } from "@/lib/volver";
import { useNavigate, useParams } from "react-router";
import { useQuery, useMutation } from "convex/react";
import { api } from "@convex/api";
import { Id } from "@convex/dataModel";
import { toast } from "sonner";
import { ChevronLeft, Star, ArrowUpDown, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { RatingBreakdown } from "@/components/reviews/rating-breakdown";
import { ReviewList } from "@/components/reviews/review-list";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

function LoadingState() {
  return (
    <div className="min-h-screen bg-pp-bg flex items-center justify-center">
      <Loader2 className="h-8 w-8 animate-spin text-pp-green" />
    </div>
  );
}

export default function SitterReviewsPage() {
  const navigate = useNavigate();
  const { id: sitterId } = useParams();
  const volver = useVolver(sitterId ? `/sitter/${sitterId}` : "/explorar");
  const [sortBy, setSortBy] = useState("recent");

  const reviewData = useQuery(
    api.reviews.getReviewsForSitter,
    sitterId ? { sitterId: sitterId as Id<"users"> } : "skip"
  );
  const sitter = useQuery(
    api.sitters.getSitterProfile,
    sitterId ? { userId: sitterId as Id<"users"> } : "skip"
  );
  const markHelpful = useMutation(api.reviews.markHelpful);

  if (reviewData === undefined || sitter === undefined) {
    return <LoadingState />;
  }

  if (!sitter) {
    return (
      <div className="min-h-screen bg-pp-bg flex flex-col items-center justify-center p-4">
        <p className="text-lg font-medium">Cuidador no encontrado</p>
        <Button onClick={() => volver()} className="mt-4">
          Volver
        </Button>
      </div>
    );
  }

  const handleHelpful = async (reviewId: Id<"reviews">) => {
    try {
      await markHelpful({ reviewId });
      toast.success("¡Gracias por tu feedback!");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Error al marcar como útil"
      );
    }
  };

  // Sort reviews based on selection
  const sortedReviews = [...reviewData.reviews].sort((a, b) => {
    switch (sortBy) {
      case "best":
        return b.rating - a.rating;
      case "worst":
        return a.rating - b.rating;
      case "recent":
      default:
        return b.createdAt - a.createdAt;
    }
  });

  // Transform reviews to the format expected by ReviewList
  const transformedReviews = sortedReviews.map((review) => ({
    id: review._id,
    author: {
      name: review.reviewer.name,
      photo: review.reviewer.avatarUrl || null,
    },
    rating: review.rating,
    date: formatRelativeDate(review.createdAt),
    service: review.booking.serviceName,
    pet: { name: review.booking.petName, type: "dog" as const },
    text: review.text,
    photos: review.photoUrls,
    helpful: review.helpfulCount,
  }));

  return (
    <div className="min-h-screen bg-pp-bg pb-20" style={{ fontFamily: "'Satoshi', sans-serif" }}>
      {/* Header */}
      <header className="sticky top-0 z-10 flex items-center h-16 px-4 bg-pp-bg border-b border-pp-border" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => volver()}
          className="mr-2"
        >
          <ChevronLeft className="h-6 w-6" />
        </Button>
        <h1 className="text-xl font-medium tracking-tight flex-1">Reseñas</h1>
      </header>

      <main className="max-w-3xl mx-auto px-4 mt-6 space-y-8">
        {/* Sitter Mini Card */}
        <div className="flex items-center gap-4 p-4 rounded-2xl bg-pp-bg border border-pp-border/50">
          <Avatar className="h-14 w-14">
            <AvatarImage
              src={sitter.user.avatarUrl || ""}
              alt={sitter.user.name}
            />
            <AvatarFallback>{sitter.user.name.charAt(0)}</AvatarFallback>
          </Avatar>
          <div className="flex-1">
            <h2 className="font-medium tracking-tight text-lg leading-tight">
              {sitter.user.name}
            </h2>
            <div className="flex items-center gap-1.5 mt-1">
              <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
              <span className="font-bold text-sm">
                {reviewData.averageRating}
              </span>
              <span className="text-xs text-muted-foreground">
                ({reviewData.totalCount} reseñas)
              </span>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="rounded-full border-pp-border text-pp-green hover:bg-pp-mint"
            onClick={() => navigate(`/sitter/${sitterId}`)}
          >
            Ver perfil
          </Button>
        </div>

        {/* Rating Summary */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center bg-white p-6 rounded-2xl border border-pp-border shadow-sm">
          <div className="text-center md:text-left md:border-r md:border-pp-border md:pr-8">
            <p className="text-sm font-medium text-muted-foreground mb-1">
              Calificación promedio
            </p>
            <div className="flex items-baseline justify-center md:justify-start gap-2">
              <span className="text-5xl font-extrabold text-pp-text">
                {reviewData.averageRating}
              </span>
              <span className="text-lg text-muted-foreground font-medium">
                / 5
              </span>
            </div>
            <div className="flex justify-center md:justify-start mt-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <Star
                  key={star}
                  className={`h-5 w-5 ${
                    star <= Math.round(reviewData.averageRating)
                      ? "fill-amber-400 text-amber-400"
                      : "text-muted-foreground/20"
                  }`}
                />
              ))}
            </div>
            <p className="text-xs text-muted-foreground mt-4">
              Basado en {reviewData.totalCount} experiencias reales de dueños de
              mascotas.
            </p>
          </div>
          <div>
            <RatingBreakdown
              breakdown={reviewData.breakdown}
              totalReviews={reviewData.totalCount}
            />
          </div>
        </div>

        {/* Filters and Sort */}
        <div className="flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center pt-4 border-t border-pp-border">
          <h3 className="font-medium tracking-tight text-lg">Todas las reseñas</h3>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:flex-none">
              <Select value={sortBy} onValueChange={setSortBy}>
                <SelectTrigger className="w-full sm:w-[180px] h-9 text-sm">
                  <ArrowUpDown className="h-3.5 w-3.5 mr-2" />
                  <SelectValue placeholder="Ordenar por" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="recent">Más recientes</SelectItem>
                  <SelectItem value="best">Mejor calificación</SelectItem>
                  <SelectItem value="worst">Peor calificación</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        {/* Review List */}
        <div className="space-y-2">
          <ReviewList reviews={transformedReviews} onHelpful={handleHelpful} />
        </div>
      </main>
    </div>
  );
}

// Helper function to format relative dates
function formatRelativeDate(timestamp: number): string {
  const now = Date.now();
  const diff = now - timestamp;
  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const weeks = Math.floor(days / 7);
  const months = Math.floor(days / 30);

  if (months > 0) {
    return months === 1 ? "Hace 1 mes" : `Hace ${months} meses`;
  }
  if (weeks > 0) {
    return weeks === 1 ? "Hace 1 semana" : `Hace ${weeks} semanas`;
  }
  if (days > 0) {
    return days === 1 ? "Hace 1 día" : `Hace ${days} días`;
  }
  if (hours > 0) {
    return hours === 1 ? "Hace 1 hora" : `Hace ${hours} horas`;
  }
  return "Hace unos minutos";
}
