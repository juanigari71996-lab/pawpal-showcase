import { useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@convex/api";
import { Id } from "@convex/dataModel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import {
  MessageCircle,
  Search,
  Send,
  CheckCircle2,
  Clock,
  AlertCircle,
  XCircle,
  ChevronRight,
  ArrowLeft,
} from "lucide-react";
import { cn } from "@/lib/utils";

const STATUS_CONFIG = {
  open: {
    label: "Abierto",
    icon: AlertCircle,
    className: "bg-amber-100 text-amber-700 border-amber-200",
  },
  in_progress: {
    label: "En curso",
    icon: Clock,
    className: "bg-blue-100 text-blue-700 border-blue-200",
  },
  resolved: {
    label: "Resuelto",
    icon: CheckCircle2,
    className: "bg-emerald-100 text-emerald-700 border-emerald-200",
  },
  closed: {
    label: "Cerrado",
    icon: XCircle,
    className: "bg-pp-bg text-pp-muted border-pp-border",
  },
} as const;

export default function AdminSupportPage() {
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [selectedThreadId, setSelectedThreadId] = useState<Id<"supportThreads"> | null>(null);
  const [replyText, setReplyText] = useState("");
  const [sending, setSending] = useState(false);

  const threads = useQuery(api.admin.getAllSupportThreads, {
    status: statusFilter === "all" ? undefined : (statusFilter as any),
  });
  const threadData = useQuery(
    api.admin.getSupportThreadMessages,
    selectedThreadId ? { threadId: selectedThreadId } : "skip"
  );

  const replyMutation = useMutation(api.admin.replySupportThread);
  const updateStatus = useMutation(api.admin.updateSupportThreadStatus);

  const filteredThreads = (threads ?? []).filter((t) => {
    if (!search) return true;
    return (
      t.subject.toLowerCase().includes(search.toLowerCase()) ||
      t.user?.name?.toLowerCase().includes(search.toLowerCase()) ||
      t.user?.email?.toLowerCase().includes(search.toLowerCase())
    );
  });

  const handleReply = async () => {
    if (!selectedThreadId || !replyText.trim()) return;
    setSending(true);
    try {
      await replyMutation({ threadId: selectedThreadId, body: replyText });
      setReplyText("");
      toast.success("Respuesta enviada");
    } catch (e: any) {
      toast.error(e.message ?? "Error al enviar respuesta");
    } finally {
      setSending(false);
    }
  };

  const handleStatusChange = async (status: string) => {
    if (!selectedThreadId) return;
    try {
      await updateStatus({ threadId: selectedThreadId, status: status as any });
      toast.success("Estado actualizado");
    } catch (e: any) {
      toast.error(e.message ?? "Error al actualizar estado");
    }
  };

  return (
    <div className="flex h-full gap-0 -m-4 lg:-m-8 overflow-hidden" style={{ height: "calc(100vh - 4rem)" }}>
      {/* Thread list */}
      {/* Phone: list OR detail, full width; md+: side by side */}
      <div className={cn(
        "w-full md:max-w-sm md:border-r bg-background flex-col shrink-0",
        selectedThreadId ? "hidden md:flex" : "flex"
      )}>
        <div className="p-4 border-b space-y-3">
          <div className="flex items-center justify-between">
            <h1 className="text-lg font-bold flex items-center gap-2">
              <MessageCircle className="h-5 w-5 text-emerald-600" />
              Soporte
            </h1>
            <Badge variant="outline" className="text-xs">
              {filteredThreads.length}
            </Badge>
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="Buscar..."
              className="pl-8 h-8 text-sm"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-8 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos los estados</SelectItem>
              <SelectItem value="open">Abiertos</SelectItem>
              <SelectItem value="in_progress">En curso</SelectItem>
              <SelectItem value="resolved">Resueltos</SelectItem>
              <SelectItem value="closed">Cerrados</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex-1 overflow-y-auto">
          {threads === undefined ? (
            <div className="p-3 space-y-3">
              {Array(5).fill(0).map((_, i) => (
                <Skeleton key={i} className="h-16 rounded-lg" />
              ))}
            </div>
          ) : filteredThreads.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground text-sm">
              No hay tickets {statusFilter !== "all" ? `con estado "${STATUS_CONFIG[statusFilter as keyof typeof STATUS_CONFIG]?.label ?? statusFilter}"` : ""}
            </div>
          ) : (
            filteredThreads.map((thread) => {
              const cfg = STATUS_CONFIG[thread.status as keyof typeof STATUS_CONFIG];
              const StatusIcon = cfg?.icon ?? Clock;
              const isSelected = selectedThreadId === thread._id;
              return (
                <button
                  key={thread._id}
                  className={cn(
                    "w-full text-left px-4 py-3 border-b hover:bg-muted/50 transition-colors flex items-start gap-3",
                    isSelected && "bg-emerald-50 border-l-2 border-l-emerald-500"
                  )}
                  onClick={() => setSelectedThreadId(thread._id)}
                >
                  <Avatar className="h-8 w-8 shrink-0 mt-0.5">
                    <AvatarImage src={thread.user?.avatarUrl} />
                    <AvatarFallback className="text-xs">
                      {thread.user?.name?.[0]?.toUpperCase() ?? "?"}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold truncate">
                        {thread.user?.name ?? "Usuario"}
                      </p>
                      <StatusIcon className={cn("h-3.5 w-3.5 shrink-0", cfg?.className?.split(" ").find(c => c.startsWith("text-")))} />
                    </div>
                    <p className="text-xs text-muted-foreground truncate">{thread.subject}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {new Date(thread.lastMessageAt).toLocaleDateString()}
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0 mt-2" />
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Thread detail */}
      <div className={cn(
        "flex-1 flex-col min-w-0 bg-muted/20",
        selectedThreadId ? "flex" : "hidden md:flex"
      )}>
        {!selectedThreadId ? (
          <div className="flex-1 flex items-center justify-center text-center text-muted-foreground">
            <div>
              <MessageCircle className="h-12 w-12 mx-auto mb-3 opacity-30" />
              <p className="text-sm">Seleccioná un ticket para ver los mensajes</p>
            </div>
          </div>
        ) : threadData === undefined ? (
          <div className="flex-1 flex items-center justify-center">
            <Skeleton className="h-8 w-32" />
          </div>
        ) : !threadData ? (
          <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm">
            Thread no encontrado
          </div>
        ) : (
          <>
            {/* Header */}
            <div className="px-4 md:px-6 py-3 md:py-4 border-b bg-background flex flex-wrap items-start justify-between gap-2 md:gap-4">
              <div className="min-w-0 flex-1 flex items-start gap-2">
                <Button
                  variant="ghost"
                  size="icon"
                  className="md:hidden h-8 w-8 shrink-0 -ml-2"
                  onClick={() => setSelectedThreadId(null)}
                  aria-label="Volver a la lista"
                >
                  <ArrowLeft className="h-4 w-4" />
                </Button>
                <div className="min-w-0">
                <h2 className="font-bold text-base truncate">{threadData.thread.subject}</h2>
                <div className="flex items-center gap-2 mt-1 flex-wrap">
                  <span className="text-sm text-muted-foreground break-all">
                    {threadData.thread.user?.name} · {threadData.thread.user?.email}
                  </span>
                  <Badge variant="outline" className="text-xs capitalize">
                    {threadData.thread.category}
                  </Badge>
                </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Select
                  value={threadData.thread.status}
                  onValueChange={handleStatusChange}
                >
                  <SelectTrigger className="h-8 text-xs w-36">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="open">Abierto</SelectItem>
                    <SelectItem value="in_progress">En curso</SelectItem>
                    <SelectItem value="resolved">Resuelto</SelectItem>
                    <SelectItem value="closed">Cerrado</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto px-4 md:px-6 py-4 space-y-4">
              {threadData.messages.map((msg) => {
                const isAdmin = msg.senderType === "admin";
                return (
                  <div
                    key={msg._id}
                    className={cn("flex gap-3", isAdmin && "flex-row-reverse")}
                  >
                    <Avatar className="h-8 w-8 shrink-0">
                      <AvatarFallback
                        className={cn(
                          "text-xs",
                          isAdmin
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-blue-100 text-blue-700"
                        )}
                      >
                        {isAdmin ? "AD" : msg.senderName?.[0]?.toUpperCase() ?? "?"}
                      </AvatarFallback>
                    </Avatar>
                    <div className={cn("max-w-[85%] md:max-w-[70%] min-w-0 space-y-1", isAdmin && "items-end flex flex-col")}>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-muted-foreground">
                          {isAdmin ? "Soporte PawPal" : msg.senderName}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {new Date(msg.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <div
                        className={cn(
                          "rounded-2xl px-4 py-2.5 text-sm",
                          isAdmin
                            ? "bg-emerald-600 text-white rounded-tr-sm"
                            : "bg-white border border-pp-border rounded-tl-sm"
                        )}
                      >
                        <p className="whitespace-pre-wrap break-words">{msg.body}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Reply box */}
            {threadData.thread.status !== "closed" ? (
              <div className="px-4 md:px-6 py-3 md:py-4 border-t bg-background">
                <div className="flex gap-3">
                  <Textarea
                    placeholder="Escribí tu respuesta..."
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    className="resize-none text-sm min-h-[80px]"
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && e.metaKey) handleReply();
                    }}
                  />
                  <Button
                    className="self-end bg-emerald-600 hover:bg-emerald-700 gap-2 shrink-0"
                    onClick={handleReply}
                    disabled={!replyText.trim() || sending}
                  >
                    <Send className="h-4 w-4" />
                    Enviar
                  </Button>
                </div>
                <p className="hidden md:block text-xs text-muted-foreground mt-1">⌘+Enter para enviar</p>
              </div>
            ) : (
              <div className="px-4 md:px-6 py-4 border-t bg-muted/30 text-center text-sm text-muted-foreground">
                Este ticket está cerrado.
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
