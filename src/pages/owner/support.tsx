import { useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@convex/api";
import { Id } from "@convex/dataModel";
import { ModeLayout } from "@/components/shared/mode-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
  Plus,
  Send,
  ChevronLeft,
  HelpCircle,
  CheckCircle2,
  Clock,
  AlertCircle,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuthenticatedUser } from "@/lib/mock-user";
import { Navigate } from "react-router";

const STATUS_CONFIG = {
  open: { label: "Abierto", icon: AlertCircle, className: "bg-amber-100 text-amber-700" },
  in_progress: { label: "En curso", icon: Clock, className: "bg-blue-100 text-blue-700" },
  resolved: { label: "Resuelto", icon: CheckCircle2, className: "bg-pp-mint text-pp-green" },
  closed: { label: "Cerrado", icon: XCircle, className: "bg-gray-100 text-gray-500" },
} as const;

const CATEGORIES = [
  { value: "general", label: "Consulta general" },
  { value: "billing", label: "Pagos y facturación" },
  { value: "account", label: "Mi cuenta" },
  { value: "technical", label: "Problema técnico" },
  { value: "other", label: "Otro" },
];

export default function OwnerSupportPage() {
  const { user, isLoading } = useAuthenticatedUser();
  const [view, setView] = useState<"list" | "thread">("list");
  const [selectedThreadId, setSelectedThreadId] = useState<Id<"supportThreads"> | null>(null);
  const [replyText, setReplyText] = useState("");
  const [sending, setSending] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [newForm, setNewForm] = useState({ category: "general", subject: "", body: "" });
  const [creating, setCreating] = useState(false);

  const threads = useQuery(api.support.getMyThreads);
  const threadData = useQuery(
    api.support.getThreadMessages,
    selectedThreadId ? { threadId: selectedThreadId } : "skip"
  );

  const createThread = useMutation(api.support.createThread);
  const sendMessage = useMutation(api.support.sendMessage);

  if (isLoading) {
    return (
      <ModeLayout>
        <div className="space-y-4">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-32 rounded-2xl" />
          <Skeleton className="h-32 rounded-2xl" />
        </div>
      </ModeLayout>
    );
  }

  if (!user) return <Navigate to="/login" />;

  const openThread = (id: Id<"supportThreads">) => {
    setSelectedThreadId(id);
    setView("thread");
    setReplyText("");
  };

  const handleReply = async () => {
    if (!selectedThreadId || !replyText.trim()) return;
    setSending(true);
    try {
      await sendMessage({ threadId: selectedThreadId, body: replyText });
      setReplyText("");
      toast.success("Mensaje enviado");
    } catch (e: any) {
      toast.error(e.message ?? "Error al enviar mensaje");
    } finally {
      setSending(false);
    }
  };

  const handleCreate = async () => {
    if (!newForm.subject.trim() || !newForm.body.trim()) {
      toast.error("Por favor completá el asunto y el mensaje");
      return;
    }
    setCreating(true);
    try {
      const threadId = await createThread(newForm);
      toast.success("Ticket creado");
      setNewOpen(false);
      setNewForm({ category: "general", subject: "", body: "" });
      openThread(threadId);
    } catch (e: any) {
      toast.error(e.message ?? "Error al crear ticket");
    } finally {
      setCreating(false);
    }
  };

  return (
    <ModeLayout>
      <div className="w-full max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          {view === "thread" ? (
            <button
              className="flex items-center gap-2 text-pp-muted hover:text-pp-text transition-colors text-sm font-semibold"
              onClick={() => setView("list")}
            >
              <ChevronLeft className="h-4 w-4" />
              Volver a mis tickets
            </button>
          ) : (
            <div>
              <h1 className="text-2xl font-extrabold text-pp-text">Centro de Ayuda</h1>
              <p className="text-pp-muted text-sm mt-1">Contactá a nuestro equipo de soporte</p>
            </div>
          )}
          {view === "list" && (
            <Button
              className="bg-pp-green hover:bg-pp-dark text-white rounded-full px-5 gap-2 font-semibold"
              onClick={() => setNewOpen(true)}
            >
              <Plus className="h-4 w-4" />
              Nuevo ticket
            </Button>
          )}
        </div>

        {view === "list" ? (
          <>
            {/* Info card */}
            <Card className="rounded-2xl border border-pp-border shadow-sm bg-pp-mint/40">
              <CardContent className="p-5 flex gap-4 items-start">
                <div className="bg-pp-green rounded-xl p-2.5 shrink-0">
                  <HelpCircle className="h-5 w-5 text-white" />
                </div>
                <div>
                  <p className="font-bold text-pp-text text-sm">¿Necesitás ayuda?</p>
                  <p className="text-pp-muted text-sm mt-0.5">
                    Creá un ticket y nuestro equipo te responde lo antes posible.
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Thread list */}
            {threads === undefined ? (
              <div className="space-y-3">
                {Array(3).fill(0).map((_, i) => (
                  <Skeleton key={i} className="h-20 rounded-2xl" />
                ))}
              </div>
            ) : threads === null || threads.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-pp-border bg-white py-14 px-6 text-center">
                <div className="bg-pp-mint rounded-2xl p-4 mb-4">
                  <MessageCircle className="h-8 w-8 text-pp-green" />
                </div>
                <h3 className="font-bold text-pp-text">No tenés tickets aún</h3>
                <p className="text-sm text-pp-muted mt-1">Creá uno para contactar a soporte</p>
              </div>
            ) : (
              <div className="space-y-3">
                {threads.map((thread) => {
                  const cfg = STATUS_CONFIG[thread.status as keyof typeof STATUS_CONFIG];
                  const StatusIcon = cfg?.icon ?? Clock;
                  return (
                    <Card
                      key={thread._id}
                      className="rounded-2xl border border-pp-border shadow-sm cursor-pointer hover:shadow-md transition-shadow"
                      onClick={() => openThread(thread._id)}
                    >
                      <CardContent className="p-4 flex items-center gap-4">
                        <div className="bg-pp-mint rounded-xl p-2.5 shrink-0">
                          <MessageCircle className="h-4 w-4 text-pp-green" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-pp-text text-sm truncate">{thread.subject}</p>
                          <p className="text-xs text-pp-muted mt-0.5 truncate">
                            {thread.lastMessage?.body ?? "Sin mensajes"}
                          </p>
                          <p className="text-xs text-pp-muted mt-0.5">
                            {new Date(thread.lastMessageAt).toLocaleDateString()}
                          </p>
                        </div>
                        <Badge
                          variant="outline"
                          className={cn("text-xs border shrink-0 flex items-center gap-1", cfg?.className)}
                        >
                          <StatusIcon className="h-3 w-3" />
                          {cfg?.label}
                        </Badge>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          /* Thread view */
          <Card className="rounded-2xl border border-pp-border shadow-sm overflow-hidden">
            {threadData === undefined ? (
              <div className="p-8 flex justify-center">
                <Skeleton className="h-8 w-32" />
              </div>
            ) : !threadData ? (
              <div className="p-8 text-center text-pp-muted text-sm">
                Ticket no encontrado
              </div>
            ) : (
              <>
                {/* Thread header */}
                <CardHeader className="border-b pb-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <CardTitle className="text-base text-pp-text">{threadData.thread.subject}</CardTitle>
                      <p className="text-xs text-pp-muted mt-1 capitalize">
                        {CATEGORIES.find(c => c.value === threadData.thread.category)?.label ?? threadData.thread.category}
                        {" · "}
                        {new Date(threadData.thread.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    {(() => {
                      const cfg = STATUS_CONFIG[threadData.thread.status as keyof typeof STATUS_CONFIG];
                      const Icon = cfg?.icon ?? Clock;
                      return (
                        <Badge variant="outline" className={cn("text-xs border flex items-center gap-1 shrink-0", cfg?.className)}>
                          <Icon className="h-3 w-3" />
                          {cfg?.label}
                        </Badge>
                      );
                    })()}
                  </div>
                </CardHeader>

                {/* Messages */}
                <div className="p-4 space-y-4 min-h-[200px] max-h-[50vh] overflow-y-auto">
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
                              isAdmin ? "bg-pp-mint text-pp-green" : "bg-blue-100 text-blue-700"
                            )}
                          >
                            {isAdmin ? "PP" : user.name[0].toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className={cn("max-w-[75%] space-y-1", isAdmin && "items-end flex flex-col")}>
                          <span className="text-xs text-pp-muted font-medium">
                            {isAdmin ? "Soporte PawPal" : "Vos"}{" "}
                            · {new Date(msg.createdAt).toLocaleString()}
                          </span>
                          <div
                            className={cn(
                              "rounded-2xl px-4 py-2.5 text-sm",
                              isAdmin
                                ? "bg-pp-mint text-pp-text rounded-tr-sm"
                                : "bg-pp-green text-white rounded-tl-sm"
                            )}
                          >
                            <p className="whitespace-pre-wrap">{msg.body}</p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Reply */}
                {threadData.thread.status !== "closed" ? (
                  <div className="p-4 border-t bg-pp-bg/50 flex gap-3">
                    <Textarea
                      placeholder="Escribí tu mensaje..."
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      className="resize-none text-sm min-h-[72px] border-pp-border rounded-xl focus-visible:ring-pp-green/30 focus-visible:border-pp-green"
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && e.metaKey) handleReply();
                      }}
                    />
                    <Button
                      className="self-end bg-pp-green hover:bg-pp-dark text-white rounded-full w-10 h-10 p-0 shrink-0"
                      onClick={handleReply}
                      disabled={!replyText.trim() || sending}
                    >
                      <Send className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  <div className="p-4 border-t text-center text-sm text-pp-muted">
                    Este ticket está cerrado. Para más ayuda, abrí un nuevo ticket.
                  </div>
                )}
              </>
            )}
          </Card>
        )}
      </div>

      {/* New ticket dialog */}
      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-pp-text">
              <MessageCircle className="h-5 w-5 text-pp-green" />
              Nuevo ticket de soporte
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label className="text-pp-text font-semibold text-sm">Categoría</Label>
              <Select
                value={newForm.category}
                onValueChange={(v) => setNewForm((f) => ({ ...f, category: v }))}
              >
                <SelectTrigger className="border-pp-border rounded-xl">
                  <SelectValue placeholder="Seleccionar categoría" />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((c) => (
                    <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-pp-text font-semibold text-sm">Asunto</Label>
              <Input
                placeholder="¿En qué podemos ayudarte?"
                value={newForm.subject}
                onChange={(e) => setNewForm((f) => ({ ...f, subject: e.target.value }))}
                className="border-pp-border rounded-xl focus-visible:ring-pp-green/30 focus-visible:border-pp-green"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-pp-text font-semibold text-sm">Mensaje</Label>
              <Textarea
                placeholder="Describí tu consulta o problema en detalle..."
                value={newForm.body}
                onChange={(e) => setNewForm((f) => ({ ...f, body: e.target.value }))}
                className="resize-none border-pp-border rounded-xl focus-visible:ring-pp-green/30 focus-visible:border-pp-green min-h-[100px]"
              />
            </div>
            <div className="flex gap-2 justify-end pt-2">
              <Button variant="outline" onClick={() => setNewOpen(false)} className="rounded-full">
                Cancelar
              </Button>
              <Button
                className="bg-pp-green hover:bg-pp-dark text-white rounded-full gap-2 font-semibold"
                onClick={handleCreate}
                disabled={creating}
              >
                <Send className="h-4 w-4" />
                Enviar ticket
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </ModeLayout>
  );
}
