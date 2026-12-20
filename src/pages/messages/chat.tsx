import { useEffect, useRef } from "react";
import { useParams, Navigate, useNavigate } from "react-router";
import { useQuery, useMutation } from "convex/react";
import { api } from "@convex/api";
import { Id } from "@convex/dataModel";
import { useAuthenticatedUser } from "@/lib/mock-user";
import { MessagesLayout } from "@/components/messages/messages-layout";
import { MessagesWrapper } from "@/components/messages/messages-wrapper";
import { ThreadList } from "@/components/messages/thread-list";
import { ChatHeader } from "@/components/messages/chat-header";
import { MessageBubble } from "@/components/messages/message-bubble";
import { MessageInput } from "@/components/messages/message-input";
import { ReservarEnChat } from "@/components/messages/reservar-en-chat";
import { ParaQuienEsChat } from "@/components/owner/mascota-rapida";
import { HerramientasChat } from "@/components/messages/herramientas-chat";
import { Badge } from "@/components/ui/badge";
import { Calendar, Loader2, MessageSquare } from "lucide-react";
import { ThreadListSkeleton } from "@/components/messages/thread-list-skeleton";
import { format, isToday, isYesterday } from "date-fns";
import { es } from "date-fns/locale";
import { toast } from "sonner";
import { bookingDateLabel, bookingTimeLabel } from "@/lib/booking-dates";

export default function ChatPage() {
  const { threadId } = useParams();
  const navigate = useNavigate();
  const { user, isLoading: authLoading, role: activeMode } = useAuthenticatedUser();
  const scrollRef = useRef<HTMLDivElement>(null);

  // Queries
  const threads = useQuery(api.messages.getConversations);
  const messages = useQuery(
    api.messages.getMessages,
    threadId ? { conversationId: threadId as Id<"conversations"> } : "skip"
  );
  const threadInfo = useQuery(
    api.messages.getConversationInfo,
    threadId ? { conversationId: threadId as Id<"conversations"> } : "skip"
  );

  // Block status
  const blockStatus = useQuery(
    api.messages.getBlockStatus,
    threadInfo?.otherUser ? { otherUserId: threadInfo.otherUser._id } : "skip"
  );

  // Mutations
  const sendMessage = useMutation(api.messages.sendMessage);
  const markAsRead = useMutation(api.messages.markAsRead);
  const unblockUserMut = useMutation(api.messages.unblockUser);

  // Mark messages as read when viewing
  useEffect(() => {
    if (threadId && messages && messages.length > 0) {
      const hasUnread = messages.some((m) => !m.isRead && !m.isFromMe);
      if (hasUnread) {
        markAsRead({ conversationId: threadId as Id<"conversations"> });
      }
    }
  }, [threadId, messages, markAsRead]);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: "smooth",
      });
    }
  }, [messages?.length]);

  const handleSendMessage = async (content: string) => {
    if (!threadId || !content.trim() || !threadInfo?.otherUser) return;

    try {
      await sendMessage({
        receiverId: threadInfo.otherUser._id,
        content: content.trim(),
      });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Error al enviar mensaje"
      );
    }
  };

  const formatDateLabel = (timestamp: number) => {
    const date = new Date(timestamp);
    if (isToday(date)) return "Hoy";
    if (isYesterday(date)) return "Ayer";
    return format(date, "d 'de' MMMM", { locale: es });
  };

  // Loading state
  if (authLoading) {
    return (
      <MessagesWrapper>
        <MessagesLayout sidebar={<ThreadListSkeleton />} showSidebarOnMobile={false}>
          <ChatSkeleton />
        </MessagesLayout>
      </MessagesWrapper>
    );
  }

  // Not authenticated
  if (!user) {
    return <Navigate to="/login" />;
  }

  // Loading threads/messages
  if (threads === undefined || messages === undefined || threadInfo === undefined) {
    return (
      <MessagesWrapper>
        <MessagesLayout
          sidebar={threads ? <ThreadList threads={threads.filter(Boolean) as any} /> : <ThreadListSkeleton />}
          showSidebarOnMobile={false}
        >
          <ChatSkeleton />
        </MessagesLayout>
      </MessagesWrapper>
    );
  }

  // Thread not found or not authorized
  if (!threadInfo) {
    return (
      <MessagesWrapper>
        <MessagesLayout sidebar={<ThreadList threads={threads.filter(Boolean) as any} />} showSidebarOnMobile={false}>
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-pp-bg">
            <div className="h-16 w-16 rounded-full bg-pp-mint flex items-center justify-center mb-4">
              <MessageSquare className="h-7 w-7 text-pp-green" />
            </div>
            <h2 className="text-lg text-pp-text mb-2" style={{ fontFamily: "'Instrument Serif', serif" }}>
              Conversación no encontrada
            </h2>
            <p className="text-sm text-pp-muted">
              Esta conversación no existe o no tenés acceso a ella.
            </p>
          </div>
        </MessagesLayout>
      </MessagesWrapper>
    );
  }

  const { otherUser, booking } = threadInfo;

  return (
    <MessagesWrapper>
      <MessagesLayout
        sidebar={<ThreadList threads={threads.filter(Boolean) as any} />}
        showSidebarOnMobile={false}
      >
        <ChatHeader user={otherUser} iBlockedThem={blockStatus?.iBlockedThem} />

        {booking && (
          <div className="bg-emerald-50 dark:bg-emerald-950/30 px-4 py-2 flex items-center justify-between border-b border-emerald-100 dark:border-emerald-900/50">
            <div className="flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-300">
              <Calendar className="h-3.5 w-3.5" />
              <span className="font-medium">
                Reserva: {booking.serviceName} · {bookingDateLabel(booking)}{booking.startTime ? `, ${bookingTimeLabel(booking)}` : ""}
              </span>
            </div>
            <Badge
              variant="outline"
              className="text-[10px] bg-white dark:bg-zinc-900 border-emerald-200 text-emerald-700 cursor-pointer hover:bg-emerald-50"
              onClick={() => navigate(activeMode === 'sitter' ? '/sitter/bookings' : '/owner/bookings')}
            >
              Ver detalles
            </Badge>
          </div>
        )}

        {/* Dueño sin mascota escribiéndole a un cuidador: "¿Para quién es?" (08/12) */}
        {activeMode !== "sitter" && <ParaQuienEsChat otro={otherUser as any} reserva={booking} />}
        <ReservarEnChat otro={otherUser} reserva={booking} modo={activeMode} />

        {blockStatus?.iBlockedThem && (
          <div className="bg-red-50 px-4 py-3 flex items-center justify-between border-b border-red-100">
            <span className="text-sm text-red-800">Bloqueaste a este usuario</span>
            <button
              onClick={async () => {
                try {
                  await unblockUserMut({ blockedId: otherUser._id });
                  toast.success(`Desbloqueaste a ${otherUser.name}`);
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : "Error al desbloquear");
                }
              }}
              className="text-sm font-semibold text-red-700 hover:text-red-900 transition-colors"
            >
              Desbloquear
            </button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-0" ref={scrollRef}>
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full p-8 text-center">
              <div className="h-16 w-16 rounded-full bg-pp-mint flex items-center justify-center mb-4">
                <MessageSquare className="h-7 w-7 text-pp-green" />
              </div>
              <h3 className="font-bold text-pp-text mb-1" style={{ fontFamily: "'Instrument Serif', serif" }}>
                Iniciá la conversación
              </h3>
              <p className="text-sm text-pp-muted">
                Enviá un mensaje a {otherUser.name} para comenzar.
              </p>
            </div>
          ) : (
            <div className="py-4 space-y-1">
              {messages.map((msg, index) => {
                const prevMsg = messages[index - 1];
                const showDate =
                  !prevMsg ||
                  formatDateLabel(prevMsg.createdAt) !==
                    formatDateLabel(msg.createdAt);

                return (
                  <div key={msg._id}>
                    {showDate && (
                      <div className="flex justify-center my-4">
                        <span className="bg-muted/50 px-3 py-1 rounded-full text-[10px] text-muted-foreground font-medium">
                          {formatDateLabel(msg.createdAt)}
                        </span>
                      </div>
                    )}
                    <MessageBubble
                      id={msg._id}
                      content={msg.content}
                      messageType={msg.messageType as "text" | "image" | "system"}
                      imageUrl={msg.imageUrl}
                      timestamp={msg.createdAt}
                      isRead={msg.isRead}
                      isFromMe={msg.isFromMe}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <HerramientasChat conversationId={threadId as Id<"conversations">} nombre={otherUser.name} alCambiarAlto={() => scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight })} />
        {/* Message input: pb accounts for mobile tab bar */}
        <div className="pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0">
          <MessageInput onSendMessage={handleSendMessage} />
        </div>
      </MessagesLayout>
    </MessagesWrapper>
  );
}

function ChatSkeleton() {
  return (
    <div className="flex-1 flex flex-col">
      <div className="h-14 border-b bg-background flex items-center px-4 gap-3">
        <div className="h-10 w-10 rounded-full bg-muted animate-pulse" />
        <div className="space-y-2">
          <div className="h-4 w-24 bg-muted animate-pulse rounded" />
          <div className="h-3 w-16 bg-muted animate-pulse rounded" />
        </div>
      </div>
      <div className="flex-1 flex items-center justify-center bg-pp-bg">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    </div>
  );
}
