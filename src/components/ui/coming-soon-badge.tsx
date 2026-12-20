import { Badge } from "@/components/ui/badge";
import { Clock } from "lucide-react";

export function ComingSoonBadge() {
  return (
    <Badge variant="secondary" className="gap-1">
      <Clock className="h-3 w-3" />
      Próximamente
    </Badge>
  );
}
