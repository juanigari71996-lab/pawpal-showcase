import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface ChartPlaceholderProps {
  title: string;
  description?: string;
  className?: string;
  height?: string;
}

export function ChartPlaceholder({ title, description, className, height = "h-[300px]" }: ChartPlaceholderProps) {
  return (
    <Card className={cn("flex flex-col", className)}>
      <CardHeader>
        <CardTitle className="text-base font-semibold">{title}</CardTitle>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </CardHeader>
      <CardContent className="flex-1 pb-6">
        <div className={cn(
          "w-full rounded-lg border-2 border-dashed border-muted flex items-center justify-center bg-muted/30",
          height
        )}>
          <div className="text-center">
            <p className="text-sm text-muted-foreground font-medium">Gráfico: {title}</p>
            <p className="text-xs text-muted-foreground/60 mt-1">Visualización de datos en desarrollo</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
