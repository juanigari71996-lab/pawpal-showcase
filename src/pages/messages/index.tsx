import { useQuery } from "convex/react";
import { api } from "@convex/api";
import { useAuthenticatedUser } from "@/lib/mock-user";
import { Navigate } from "react-router";
import { MessagesLayout } from "@/components/messages/messages-layout";
import { MessagesWrapper } from "@/components/messages/messages-wrapper";
import { ThreadList } from "@/components/messages/thread-list";
import { MessageSquare } from "lucide-react";
import { ThreadListSkeleton } from "@/components/messages/thread-list-skeleton";
import { AvisoNotificaciones } from "@/components/shared/aviso-notificaciones";

export default function MessagesPage() {
  const { user, isLoading: authLoading } = useAuthenticatedUser();
  const threads = useQuery(api.messages.getConversations);

  // Not authenticated
  if (!authLoading && !user) {
    return <Navigate to="/login" />;
  }

  return (
    <MessagesWrapper>
      <MessagesLayout
        sidebar={
          threads === undefined
            ? <ThreadListSkeleton />
            : <ThreadList threads={threads.filter(Boolean) as any} arriba={<AvisoNotificaciones para="mensajes" className="mx-3 mt-3" />} />
        }
      >
        <EmptyStateContent />
      </MessagesLayout>
    </MessagesWrapper>
  );
}

function EmptyStateContent() {
  return (
    <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-pp-bg">
      <div className="h-20 w-20 rounded-full bg-pp-mint flex items-center justify-center mb-5">
        <MessageSquare className="h-9 w-9 text-pp-green" />
      </div>
      <h2 className="text-xl text-pp-text mb-2" style={{ fontFamily: "'Instrument Serif', serif" }}>Tus mensajes</h2>
      <p className="max-w-xs text-sm text-pp-muted">
        Seleccioná una conversación para chatear con tus cuidadores o dueños de mascotas.
      </p>
    </div>
  );
}
