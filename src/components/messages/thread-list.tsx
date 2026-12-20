import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search, MessageSquare, ArrowLeft, Inbox } from "lucide-react";
import { ThreadItem } from "./thread-item";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useState } from "react";
import { useNavigate } from "react-router";
import { useCurrentUser } from "@/hooks/use-current-user";
import { Id } from "@convex/dataModel";

export interface Thread {
  _id: string;
  otherUser: {
    _id: Id<"users">;
    name: string;
    avatarUrl?: string;
    role: "owner" | "sitter" | "admin";
    /** Fila C (23/11): DNI aprobado */
    verificado?: boolean;
  };
  lastMessage: {
    content: string;
    createdAt?: number;
    isFromMe: boolean;
  } | null;
  unreadCount: number;
  isArchived?: boolean;
  booking: {
    _id: Id<"bookings">;
    startDate?: string;
    serviceName: string;
  } | null;
  updatedAt?: number;
}

interface ThreadListProps {
  threads: Thread[];
  /** Shown under the header, above the chats (for example the notifications notice). */
  arriba?: React.ReactNode;
}

export function ThreadList({ threads, arriba }: ThreadListProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const navigate = useNavigate();
  const { isSitter, isOwner } = useCurrentUser();
  const dashboardPath = isSitter && !isOwner ? "/sitter/dashboard" : "/owner/dashboard";

  const filteredThreads = threads.filter((thread) =>
    thread.otherUser.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="flex flex-col h-full bg-background">
      <div className="p-4 border-b space-y-4">
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 shrink-0 text-pp-muted hover:text-pp-text hover:bg-pp-bg"
            onClick={() => navigate(dashboardPath)}
            aria-label="Volver al inicio"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h1 className="text-xl font-bold">Mensajes</h1>
        </div>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar chats..."
            className="pl-9 bg-muted/50 border-none focus-visible:ring-emerald-500"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      {arriba}

      {/* Radix pone display:table adentro del viewport y la fila crecía con el último mensaje (a 360 px se salía de la pantalla) */}
      <ScrollArea className="flex-1 [&_[data-slot=scroll-area-viewport]>div]:block!">
        {filteredThreads.length > 0 ? (
          <div className="flex flex-col">
            {filteredThreads.map((thread) => (
              <ThreadItem key={thread._id} thread={thread} />
            ))}
          </div>
        ) : threads.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-40 text-muted-foreground p-4 text-center">
            <Inbox className="h-8 w-8 text-pp-muted mb-2" />
            <p className="text-sm font-medium">Tu bandeja está más vacía que el plato de comida de un labrador</p>
            <p className="text-xs mt-1">Contactá a un cuidador para empezar</p>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center h-40 text-muted-foreground p-4 text-center">
            <p className="text-sm">No se encontraron resultados</p>
          </div>
        )}
      </ScrollArea>
    </div>
  );
}
