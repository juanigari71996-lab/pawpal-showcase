import { cn } from "@/lib/utils";
import { Check, CheckCheck, ImageIcon } from "lucide-react";
import { format } from "date-fns";

interface MessageBubbleProps {
  id: string;
  content: string;
  messageType: "text" | "image" | "system";
  imageUrl?: string;
  timestamp: number;
  isRead: boolean;
  isFromMe: boolean;
}

export function MessageBubble({
  content,
  messageType,
  imageUrl,
  timestamp,
  isRead,
  isFromMe,
}: MessageBubbleProps) {
  if (messageType === "system") {
    return (
      <div className="flex justify-center my-4">
        <span className="bg-muted px-3 py-1 rounded-full text-[10px] text-muted-foreground font-medium uppercase tracking-wider">
          {content}
        </span>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex w-full mb-1 px-4",
        isFromMe ? "justify-end" : "justify-start"
      )}
    >
      <div
        className={cn(
          "max-w-[85%] md:max-w-[70%] rounded-2xl px-3 py-2 shadow-sm relative group",
          isFromMe
            ? "bg-[#10B981] text-white rounded-tr-none"
            : "bg-white dark:bg-zinc-800 text-foreground rounded-tl-none"
        )}
      >
        {messageType === "image" ? (
          <div className="flex flex-col gap-2">
            {imageUrl ? (
              <img
                src={imageUrl}
                alt="Imagen"
                className="rounded-lg max-w-full"
              />
            ) : (
              <div className="bg-muted rounded-lg aspect-square flex items-center justify-center min-w-[200px]">
                <ImageIcon className="h-10 w-10 text-muted-foreground opacity-20" />
              </div>
            )}
            {content && <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{content}</p>}
          </div>
        ) : (
          <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
            {content}
          </p>
        )}

        <div
          className={cn(
            "flex items-center justify-end gap-1 mt-1 select-none",
            isFromMe ? "text-emerald-50" : "text-muted-foreground"
          )}
        >
          <span className="text-[10px] tabular-nums">
            {format(new Date(timestamp), "HH:mm")}
          </span>
          {isFromMe && (
            <div className="flex">
              {isRead ? (
                <CheckCheck className="h-3 w-3" />
              ) : (
                <Check className="h-3 w-3" />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
