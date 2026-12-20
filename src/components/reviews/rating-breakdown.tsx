import { Progress } from "@/components/ui/progress";
import { Star } from "lucide-react";

interface RatingBreakdownProps {
  breakdown: Record<number, number>;
  totalReviews: number;
}

export function RatingBreakdown({ breakdown, totalReviews }: RatingBreakdownProps) {
  return (
    <div className="space-y-2">
      {[5, 4, 3, 2, 1].map((stars) => {
        const count = breakdown[stars] || 0;
        const percentage = totalReviews > 0 ? (count / totalReviews) * 100 : 0;

        return (
          <div key={stars} className="flex items-center gap-4">
            <div className="flex w-12 items-center gap-1">
              <span className="text-sm font-medium">{stars}</span>
              <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
            </div>
            <Progress value={percentage} className="h-2 flex-1" />
            <span className="w-8 text-right text-sm text-muted-foreground">
              {count}
            </span>
          </div>
        );
      })}
    </div>
  );
}
