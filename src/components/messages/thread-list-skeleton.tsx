import { Loader2 } from "lucide-react";

export function ThreadListSkeleton() {
  return (
    <div className="flex flex-col h-full bg-background">
      <div className="p-4 border-b space-y-4">
        <div className="h-7 w-24 bg-muted animate-pulse rounded" />
        <div className="h-10 bg-muted animate-pulse rounded-lg" />
      </div>
      <div className="flex-1 flex items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    </div>
  );
}
