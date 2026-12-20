import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { formatDistanceToNow } from "date-fns";
import { es } from "date-fns/locale";
import { Link, useParams } from "react-router";
import type { Thread } from "./thread-list";
import { bookingDateLabel } from "@/lib/booking-dates";
import { ShieldCheck } from "lucide-react";

interface ThreadItemProps {
  thread: Thread;
}

export function ThreadItem({ thread }: ThreadItemProps) {
  const { threadId: activeThreadId } = useParams();
  const isActive = activeThreadId === thread._id;

  const { otherUser, lastMessage, unreadCount, booking } = thread;

  return (
    <Link
      to={`/messages/${thread._id}`}
      className={cn(
        "flex items-center gap-3 p-4 transition-colors hover:bg-muted/50 border-b",
        isActive && "bg-muted"
      )}
    >
      <div className="relative">
        <Avatar className="h-12 w-12 border">
          <AvatarImage src={otherUser.avatarUrl} alt={otherUser.name} />
          <AvatarFallback className="bg-emerald-100 text-emerald-700 font-semibold">
            {otherUser.name.substring(0, 2).toUpperCase()}
          </AvatarFallback>
        </Avatar>
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between mb-0.5">
          {/* Fila C (23/11): sello Verificado al lado del nombre (min-w-0: el nombre se corta antes que la fecha) */}
          <div className="flex min-w-0 items-center gap-1">
            <h3 className="font-semibold text-sm truncate min-w-0">{otherUser.name}</h3>
            {otherUser.verificado && (
              <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-pp-mint px-1.5 py-px text-[10px] font-bold text-pp-green" title="Identidad verificada por PawPal" data-qa="lista-verificado">
                <ShieldCheck className="h-3 w-3" aria-hidden="true" /> Verificado
              </span>
            )}
          </div>
          <span className="ml-2 shrink-0 text-[10px] text-muted-foreground whitespace-nowrap">
            {lastMessage?.createdAt
              ? formatDistanceToNow(new Date(lastMessage.createdAt), { addSuffix: true, locale: es })
              : ""}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground truncate leading-relaxed">
            {lastMessage?.isFromMe && (
              <span className="text-muted-foreground/70">Vos: </span>
            )}
            {lastMessage?.content ?? ""}
          </p>
          {unreadCount > 0 && (
            <Badge className="h-5 min-w-5 flex items-center justify-center rounded-full bg-emerald-500 hover:bg-emerald-600 px-1 text-[10px]">
              {unreadCount}
            </Badge>
          )}
        </div>

        {booking && (
          <div className="mt-1">
            <Badge
              variant="secondary"
              className="text-[10px] h-4 font-normal py-0"
            >
              {booking.serviceName}{booking.startDate ? ` • ${bookingDateLabel(booking)}` : ""}
            </Badge>
          </div>
        )}
      </div>
    </Link>
  );
}
