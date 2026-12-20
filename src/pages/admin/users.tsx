import { useState, useEffect, useRef } from "react";
import { useSearchParams } from "react-router";
import { DataTable } from "@/components/admin/data-table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Search,
  MoreHorizontal,
  Eye,
  Ban,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Phone,
  FileCheck,
  UserCheck,
  MessageCircle,
  Shield,
  XCircle,
  Download,
  X,
  ChevronLeft,
  ChevronRight,
  RotateCw,
  Star,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { useQuery, useMutation } from "convex/react";
import { api } from "@convex/api";
import { Id } from "@convex/dataModel";
import { Skeleton } from "@/components/ui/skeleton";

/** Roles del usuario, sumando el campo viejo `role` (cuentas de antes del array `roles`). */
function rolesDe(user: any): string[] {
  return Array.from(new Set([...(user?.roles ?? []), user?.role].filter(Boolean)));
}

export default function AdminUsersPage() {
  const [searchTerm, setSearchTerm] = useState("");
  // ?tab=dni abre directo los DNI para aprobar (link del brief diario)
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(searchParams.get("tab") === "dni" ? "dni" : "all");
  const [selectedUser, setSelectedUser] = useState<any | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  // Block dialog
  const [blockDialogOpen, setBlockDialogOpen] = useState(false);
  const [blockTarget, setBlockTarget] = useState<{
    id: Id<"users">;
    name: string;
    isBlocked: boolean;
  } | null>(null);
  const [blockReason, setBlockReason] = useState("");

  // Verification details for selected user
  const verificationDetails = useQuery(
    api.verification.getVerificationDetails,
    selectedUser ? { userId: selectedUser._id } : "skip"
  );

  // Send message dialog
  const [msgDialogOpen, setMsgDialogOpen] = useState(false);
  const [msgTarget, setMsgTarget] = useState<{ id: Id<"users">; name: string } | null>(null);
  const [msgSubject, setMsgSubject] = useState("");
  const [msgBody, setMsgBody] = useState("");
  const [sendingMsg, setSendingMsg] = useState(false);

  const roleFilter =
    activeTab === "owners" ? "owner" : activeTab === "sitters" || activeTab === "dni" ? "sitter" : undefined;
  const isActiveFilter = activeTab === "blocked" ? false : undefined;

  const users = useQuery(api.admin.getAllUsers, {
    role: roleFilter as any,
    isActive: isActiveFilter,
    // DNI: mirar todos los cuidadores (el tope de 200 deja afuera a los más nuevos)
    ...(activeTab === "dni" ? { limit: 2000 } : {}),
  });

  const blockUser = useMutation(api.admin.blockUser);
  const unblockUser = useMutation(api.admin.unblockUser);
  const approveVerification = useMutation(api.verification.approveVerification);
  const rejectVerification = useMutation(api.verification.rejectVerification);
  const sendAdminMessage = useMutation(api.admin.adminCreateSupportThread);

  const openBlockDialog = (id: Id<"users">, name: string, isBlocked: boolean) => {
    setBlockTarget({ id, name, isBlocked });
    setBlockReason("");
    setBlockDialogOpen(true);
  };

  const handleBlockConfirm = async () => {
    if (!blockTarget) return;
    try {
      if (blockTarget.isBlocked) {
        await unblockUser({ userId: blockTarget.id });
        toast.success(`${blockTarget.name} fue desbloqueado`);
      } else {
        if (!blockReason.trim()) {
          toast.error("Ingresá un motivo para bloquear al usuario");
          return;
        }
        await blockUser({ userId: blockTarget.id, reason: blockReason.trim() });
        toast.success(`${blockTarget.name} fue bloqueado`);
      }
      setBlockDialogOpen(false);
      setBlockTarget(null);
      setIsDetailOpen(false);
    } catch (e: any) {
      toast.error(e.message ?? "Error al cambiar estado del usuario");
    }
  };

  const openMsgDialog = (id: Id<"users">, name: string) => {
    setMsgTarget({ id, name });
    setMsgSubject("");
    setMsgBody("");
    setMsgDialogOpen(true);
  };

  const handleSendMessage = async () => {
    if (!msgTarget || !msgSubject.trim() || !msgBody.trim()) {
      toast.error("Completá el asunto y el mensaje");
      return;
    }
    setSendingMsg(true);
    try {
      await sendAdminMessage({
        userId: msgTarget.id,
        subject: msgSubject.trim(),
        body: msgBody.trim(),
      });
      toast.success(`Mensaje enviado a ${msgTarget.name}`);
      setMsgDialogOpen(false);
    } catch (e: any) {
      toast.error(e.message ?? "Error al enviar mensaje");
    } finally {
      setSendingMsg(false);
    }
  };

  const [rejectReason, setRejectReason] = useState("");
  const [showRejectDialog, setShowRejectDialog] = useState(false);
  // Visor de fotos del DNI: índice de la foto abierta (flechas, teclado y swipe para pasar)
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);
  const [rotation, setRotation] = useState(0);
  const touchStartX = useRef<number | null>(null);
  const photos: { label: string; url: string }[] = verificationDetails
    ? ([
        { label: "DNI Frente", url: verificationDetails.dniFrontUrl },
        { label: "DNI Dorso", url: verificationDetails.dniBackUrl },
        { label: "Selfie con DNI", url: verificationDetails.selfieUrl },
      ].filter((p) => !!p.url) as { label: string; url: string }[])
    : [];
  const expandedImage = expandedIndex !== null ? photos[expandedIndex] ?? null : null;
  const openPhoto = (url: string) => {
    const i = photos.findIndex((p) => p.url === url);
    setRotation(0);
    setExpandedIndex(i >= 0 ? i : null);
  };
  const closePhoto = () => setExpandedIndex(null);
  const stepPhoto = (d: number) => {
    if (expandedIndex === null || photos.length === 0) return;
    setRotation(0);
    setExpandedIndex((expandedIndex + d + photos.length) % photos.length);
  };
  useEffect(() => {
    if (expandedIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") { e.preventDefault(); e.stopPropagation(); stepPhoto(1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); e.stopPropagation(); stepPhoto(-1); }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  const handleApproveVerification = async (userId: Id<"users">) => {
    try {
      await approveVerification({ userId });
      toast.success("Verificación aprobada");
    } catch (e: any) {
      toast.error(e.message ?? "Error al aprobar");
    }
  };

  const handleRejectVerification = async (userId: Id<"users">) => {
    if (!rejectReason.trim()) { toast.error("Ingresá una razón"); return; }
    try {
      await rejectVerification({ userId, reason: rejectReason.trim() });
      toast.success("Verificación rechazada");
      setRejectReason("");
      setShowRejectDialog(false);
    } catch (e: any) {
      toast.error(e.message ?? "Error al rechazar");
    }
  };

  const pendingDniCount = (users ?? []).filter((u: any) => u.verificationStatus === "pending").length;

  const filteredUsers = (users ?? []).filter((user) => {
    if (activeTab === "dni" && (user as any).verificationStatus !== "pending") return false;
    const q = searchTerm.toLowerCase();
    return (
      user.name.toLowerCase().includes(q) || user.email.toLowerCase().includes(q)
    );
  });

  if (users === undefined) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-4 w-96" />
        <Skeleton className="h-[400px] w-full" />
      </div>
    );
  }

  const columns = [
    {
      header: "Usuario",
      cell: (user: any) => (
        <div className="flex items-center gap-3">
          <Avatar className="h-9 w-9">
            <AvatarImage src={user.avatarUrl} />
            <AvatarFallback>
              {user.name
                .split(" ")
                .map((n: string) => n[0])
                .join("")}
            </AvatarFallback>
          </Avatar>
          <div className="flex flex-col">
            <span className="font-medium">{user.name}</span>
            <span className="text-xs text-muted-foreground">{user.email}</span>
          </div>
        </div>
      ),
    },
    {
      header: "Rol",
      cell: (user: any) => (
        <Badge
          variant="outline"
          className={
            rolesDe(user).includes("sitter")
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : rolesDe(user).includes("admin")
              ? "border-purple-200 bg-purple-50 text-purple-700"
              : "border-blue-200 bg-blue-50 text-blue-700"
          }
        >
          {rolesDe(user).includes("sitter") ? "Cuidador" : rolesDe(user).includes("admin") ? "Admin" : "Dueño"}
        </Badge>
      ),
    },
    { header: "Ciudad", accessorKey: "city" as any },
    {
      header: "Estado",
      cell: (user: any) => (
        <div className="space-y-1">
          <div
            className={`flex items-center gap-1.5 px-2 py-1 rounded-full text-xs font-medium w-fit ${
              user.isActive
                ? "bg-emerald-100 text-emerald-700"
                : "bg-destructive/10 text-destructive"
            }`}
          >
            {user.isActive ? (
              <CheckCircle2 className="h-3 w-3" />
            ) : (
              <Ban className="h-3 w-3" />
            )}
            {user.isActive ? "Activo" : "Bloqueado"}
          </div>
          {user.verificationStatus === "pending" && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setSelectedUser(user); setIsDetailOpen(true); }}
              className="flex items-center gap-1.5 px-2 py-1 rounded-full text-xs font-semibold w-fit bg-amber-100 text-amber-800 hover:bg-amber-200 underline-offset-2 hover:underline"
            >
              <FileCheck className="h-3 w-3" /> Revisar DNI
            </button>
          )}
          {user.verificationStatus === "approved" && (
            <div className="flex items-center gap-1.5 px-2 py-1 rounded-full text-xs font-medium w-fit bg-emerald-50 text-emerald-700">
              <ShieldCheck className="h-3 w-3" /> Verificado
            </div>
          )}
          {user.moderation?.isBlocked && user.moderation?.blockedReason && (
            <p className="text-xs text-muted-foreground truncate max-w-[140px]">
              {user.moderation.blockedReason}
            </p>
          )}
        </div>
      ),
    },
    {
      header: "Registro",
      cell: (user: any) => new Date(user._creationTime).toLocaleDateString(),
    },
    {
      header: "Acciones",
      cell: (user: any) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
            <Button variant="ghost" size="icon">
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Acciones</DropdownMenuLabel>
            <DropdownMenuItem
              onClick={() => {
                setSelectedUser(user);
                setIsDetailOpen(true);
              }}
            >
              <Eye className="mr-2 h-4 w-4" /> Ver Detalles
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => openMsgDialog(user._id, user.name)}>
              <MessageCircle className="mr-2 h-4 w-4" /> Enviar Mensaje
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {!(user as any).roles?.includes("admin") && (
              <DropdownMenuItem
                className={!user.isActive ? "text-emerald-600" : "text-destructive"}
                onClick={() => openBlockDialog(user._id, user.name, !user.isActive)}
              >
                {!user.isActive ? (
                  <>
                    <Shield className="mr-2 h-4 w-4" /> Desbloquear
                  </>
                ) : (
                  <>
                    <Ban className="mr-2 h-4 w-4" /> Bloquear
                  </>
                )}
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Gestión de Usuarios</h1>
          <p className="text-muted-foreground mt-1">
            Administrá dueños de mascotas y cuidadores de la plataforma.
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-4 md:flex-row md:items-center justify-between">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full md:w-auto">
          <TabsList>
            <TabsTrigger value="all">Todos</TabsTrigger>
            <TabsTrigger value="owners">Dueños</TabsTrigger>
            <TabsTrigger value="sitters">Cuidadores</TabsTrigger>
            <TabsTrigger value="blocked">Bloqueados</TabsTrigger>
            <TabsTrigger value="dni">
              DNI para aprobar{activeTab === "dni" || pendingDniCount > 0 ? ` (${pendingDniCount})` : ""}
            </TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="relative w-full md:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar por nombre o email..."
            className="pl-9"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      <DataTable
        columns={columns}
        data={filteredUsers}
        onRowClick={(user) => {
          setSelectedUser(user);
          setIsDetailOpen(true);
        }}
        pagination={{ currentPage: 1, totalPages: 1, onPageChange: () => {} }}
      />

      {/* User Detail Dialog */}
      <Dialog open={isDetailOpen} onOpenChange={setIsDetailOpen}>
        <DialogContent className="sm:max-w-[600px]">
          <DialogHeader>
            <DialogTitle>Detalle del Usuario</DialogTitle>
            <DialogDescription>
              Información completa del usuario en la plataforma.
            </DialogDescription>
          </DialogHeader>

          {selectedUser && (
            <div className="grid gap-5 py-2">
              <div className="flex items-center gap-4">
                <Avatar className="h-16 w-16 border-2 border-emerald-100">
                  <AvatarImage src={selectedUser.avatarUrl} />
                  <AvatarFallback className="text-xl">
                    {selectedUser.name
                      .split(" ")
                      .map((n: string) => n[0])
                      .join("")}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <h3 className="text-xl font-bold">{selectedUser.name}</h3>
                  <p className="text-muted-foreground">{selectedUser.email}</p>
                  <div className="flex gap-2 mt-2 flex-wrap">
                    <Badge variant="outline">
                      {rolesDe(selectedUser).includes("sitter")
                        ? "Cuidador"
                        : rolesDe(selectedUser).includes("admin")
                        ? "Admin"
                        : "Dueño"}
                    </Badge>
                    <Badge variant="secondary">{selectedUser.city || "Sin ciudad"}</Badge>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1 p-3 rounded-lg border bg-muted/30">
                  <p className="text-xs text-muted-foreground uppercase font-semibold">Estado</p>
                  <p className="font-medium flex items-center gap-2">
                    {selectedUser.isActive ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                    ) : (
                      <Ban className="h-4 w-4 text-destructive" />
                    )}
                    {selectedUser.isActive ? "Activo" : "Bloqueado"}
                  </p>
                </div>
                <div className="space-y-1 p-3 rounded-lg border bg-muted/30">
                  <p className="text-xs text-muted-foreground uppercase font-semibold">Registro</p>
                  <p className="font-medium">
                    {new Date(selectedUser._creationTime).toLocaleDateString()}
                  </p>
                </div>
              </div>

              {selectedUser.moderation?.isBlocked && selectedUser.moderation?.blockedReason && (
                <div className="p-3 rounded-lg border border-destructive/20 bg-destructive/5">
                  <p className="text-xs text-muted-foreground uppercase font-semibold mb-1">
                    Motivo de bloqueo
                  </p>
                  <p className="text-sm">{selectedUser.moderation.blockedReason}</p>
                  {selectedUser.moderation.blockedAt && (
                    <p className="text-xs text-muted-foreground mt-1">
                      {new Date(selectedUser.moderation.blockedAt).toLocaleString()}
                    </p>
                  )}
                </div>
              )}

              {(rolesDe(selectedUser).includes("sitter") || (selectedUser as any).verificationStatus) && (
                <div className="space-y-3">
                  <h4 className="text-sm font-semibold flex items-center gap-2">
                    <UserCheck className="h-4 w-4" />
                    Verificación de Identidad
                  </h4>

                  {verificationDetails === undefined ? (
                    <p className="text-sm text-muted-foreground p-3 rounded-lg border bg-muted/30">Cargando fotos…</p>
                  ) : verificationDetails === null ? (
                    <p className="text-sm text-destructive p-3 rounded-lg border border-destructive/30 bg-destructive/5">
                      No se pudieron cargar las fotos (tu usuario no figura como admin en esta sesión). Cerrá sesión y volvé a entrar.
                    </p>
                  ) : verificationDetails.status === "none" ? (
                    <p className="text-sm text-muted-foreground p-3 rounded-lg border bg-muted/30">
                      El usuario aún no envió documentación de verificación.
                    </p>
                  ) : verificationDetails.status === "pending" ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {[
                          { label: "DNI Frente", url: verificationDetails.dniFrontUrl },
                          { label: "DNI Dorso", url: verificationDetails.dniBackUrl },
                          { label: "Selfie con DNI", url: verificationDetails.selfieUrl },
                        ].map(({ label, url }) => (
                          <div key={label} className="space-y-1.5">
                            <span className="text-xs text-muted-foreground font-semibold uppercase">{label}</span>
                            {url ? (
                              <button onClick={() => openPhoto(url)} className="block w-full">
                                <img src={url} alt={label} className="w-full h-40 object-contain rounded-lg border bg-pp-bg cursor-pointer hover:opacity-80 transition-opacity" />
                              </button>
                            ) : (
                              <div className="w-full h-40 rounded-lg border bg-muted/50 flex items-center justify-center text-xs text-muted-foreground">No disponible</div>
                            )}
                          </div>
                        ))}
                      </div>
                      <p className="text-xs text-muted-foreground">Enviado el {verificationDetails.submittedAt ? new Date(verificationDetails.submittedAt).toLocaleDateString("es-AR") : "—"}</p>
                      {!showRejectDialog ? (
                        <div className="flex gap-2">
                          <Button size="sm" className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white" onClick={() => handleApproveVerification(selectedUser._id)}>
                            <CheckCircle2 className="h-4 w-4 mr-1" /> Aprobar
                          </Button>
                          <Button size="sm" variant="outline" className="flex-1 text-destructive border-destructive/30 hover:bg-destructive/10" onClick={() => setShowRejectDialog(true)}>
                            <XCircle className="h-4 w-4 mr-1" /> Rechazar
                          </Button>
                        </div>
                      ) : (
                        <div className="space-y-2 p-3 rounded-lg border border-destructive/30 bg-destructive/5">
                          <textarea
                            className="w-full text-sm border rounded-lg p-2 min-h-[60px]"
                            placeholder="Razón del rechazo..."
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                          />
                          <div className="flex gap-2">
                            <Button size="sm" variant="destructive" className="flex-1" onClick={() => handleRejectVerification(selectedUser._id)}>Confirmar rechazo</Button>
                            <Button size="sm" variant="ghost" onClick={() => { setShowRejectDialog(false); setRejectReason(""); }}>Cancelar</Button>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : verificationDetails.status === "approved" ? (
                    <div className="p-3 rounded-lg border bg-emerald-50 border-emerald-200 space-y-1">
                      <p className="text-sm font-semibold text-emerald-800 flex items-center gap-1.5">
                        <CheckCircle2 className="h-4 w-4" /> Verificado
                      </p>
                      <p className="text-xs text-emerald-600">
                        Aprobado el {verificationDetails.reviewedAt ? new Date(verificationDetails.reviewedAt).toLocaleDateString("es-AR") : "—"}
                      </p>
                    </div>
                  ) : verificationDetails.status === "rejected" ? (
                    <div className="p-3 rounded-lg border bg-red-50 border-red-200 space-y-1">
                      <p className="text-sm font-semibold text-red-800 flex items-center gap-1.5">
                        <XCircle className="h-4 w-4" /> Rechazado
                      </p>
                      <p className="text-xs text-red-600">Razón: {verificationDetails.rejectionReason ?? "—"}</p>
                      <p className="text-xs text-red-500">
                        El {verificationDetails.reviewedAt ? new Date(verificationDetails.reviewedAt).toLocaleDateString("es-AR") : "—"}
                      </p>
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          )}

          <DialogFooter className="flex sm:justify-between gap-2">
            <Button
              variant="outline"
              className="gap-2"
              onClick={() => {
                setIsDetailOpen(false);
                if (selectedUser) openMsgDialog(selectedUser._id, selectedUser.name);
              }}
            >
              <MessageCircle className="h-4 w-4" />
              Enviar Mensaje
            </Button>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setIsDetailOpen(false)}>
                Cerrar
              </Button>
              {!(selectedUser as any)?.roles?.includes("admin") && (
                <Button
                  className={
                    !selectedUser?.isActive
                      ? "bg-emerald-600 hover:bg-emerald-700"
                      : "bg-destructive hover:bg-destructive/90"
                  }
                  onClick={() => {
                    setIsDetailOpen(false);
                    if (selectedUser)
                      openBlockDialog(selectedUser._id, selectedUser.name, !selectedUser.isActive);
                  }}
                >
                  {!selectedUser?.isActive ? "Desbloquear" : "Bloquear"}
                </Button>
              )}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Block / Unblock dialog */}
      <Dialog open={blockDialogOpen} onOpenChange={setBlockDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {blockTarget?.isBlocked
                ? `Desbloquear a ${blockTarget?.name}`
                : `Bloquear a ${blockTarget?.name}`}
            </DialogTitle>
            <DialogDescription>
              {blockTarget?.isBlocked
                ? "El usuario volverá a tener acceso completo a la plataforma."
                : "El usuario perderá acceso a la plataforma de inmediato."}
            </DialogDescription>
          </DialogHeader>

          {!blockTarget?.isBlocked && (
            <div className="space-y-1.5 py-2">
              <Label className="font-semibold text-sm">Motivo (requerido)</Label>
              <Textarea
                placeholder="Ej: Violación de términos de servicio..."
                value={blockReason}
                onChange={(e) => setBlockReason(e.target.value)}
                className="resize-none"
              />
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setBlockDialogOpen(false)}>
              Cancelar
            </Button>
            <Button
              className={
                blockTarget?.isBlocked
                  ? "bg-emerald-600 hover:bg-emerald-700"
                  : "bg-destructive hover:bg-destructive/90"
              }
              onClick={handleBlockConfirm}
            >
              {blockTarget?.isBlocked ? "Desbloquear" : "Bloquear Usuario"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Send message dialog */}
      <Dialog open={msgDialogOpen} onOpenChange={setMsgDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Enviar mensaje a {msgTarget?.name}</DialogTitle>
            <DialogDescription>
              El usuario verá este mensaje en su Centro de Ayuda.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="font-semibold text-sm">Asunto</Label>
              <Input
                placeholder="Asunto del mensaje..."
                value={msgSubject}
                onChange={(e) => setMsgSubject(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="font-semibold text-sm">Mensaje</Label>
              <Textarea
                placeholder="Escribí el mensaje..."
                value={msgBody}
                onChange={(e) => setMsgBody(e.target.value)}
                className="resize-none min-h-[100px]"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMsgDialogOpen(false)}>
              Cancelar
            </Button>
            <Button
              className="bg-emerald-600 hover:bg-emerald-700"
              onClick={handleSendMessage}
              disabled={sendingMsg}
            >
              Enviar Mensaje
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* Image expand modal */}
      {/* Visor de fotos: Dialog propio (anidado) para que reciba clics y teclado encima del detalle */}
      <Dialog open={expandedIndex !== null && !!expandedImage} onOpenChange={(o) => { if (!o) closePhoto(); }}>
        <DialogContent
          showCloseButton={false}
          className="visor-dni sm:max-w-4xl max-w-[calc(100%-1rem)] bg-black/90 border-none p-3 sm:p-6 z-[100]"
          onTouchStart={(e) => { touchStartX.current = e.touches[0]?.clientX ?? null; }}
          onTouchEnd={(e) => {
            const x0 = touchStartX.current;
            const x1 = e.changedTouches[0]?.clientX;
            touchStartX.current = null;
            if (x0 == null || x1 == null || Math.abs(x1 - x0) < 50) return;
            stepPhoto(x1 < x0 ? 1 : -1);
          }}
        >
          <DialogTitle className="sr-only">Fotos del DNI</DialogTitle>
          <DialogDescription className="sr-only">Usá las flechas o deslizá para pasar de foto.</DialogDescription>
          {expandedImage && expandedIndex !== null && (
          <div className="relative w-full flex flex-col items-center gap-3">
            <div className="w-full flex items-center justify-between gap-2">
              <p className="text-white text-sm font-semibold">
                {expandedImage.label} <span className="text-white/60 font-normal">· {expandedIndex + 1} de {photos.length}</span>
              </p>
              <div className="flex gap-2">
                <button onClick={() => setRotation((r) => (r + 90) % 360)} className="bg-white/90 hover:bg-white rounded-full p-2 border border-pp-border" title="Girar">
                  <RotateCw className="h-5 w-5 text-pp-text" />
                </button>
                <a
                  href={expandedImage.url}
                  download={`${expandedImage.label}.jpg`}
                  className="bg-white/90 hover:bg-white rounded-full p-2 border border-pp-border"
                  title="Descargar"
                >
                  <Download className="h-5 w-5 text-pp-text" />
                </a>
                <button onClick={closePhoto} className="bg-white/90 hover:bg-white rounded-full p-2 border border-pp-border" title="Cerrar">
                  <X className="h-5 w-5 text-pp-text" />
                </button>
              </div>
            </div>
            <div className="relative w-full h-[62dvh] flex items-center justify-center overflow-hidden">
              {photos.length > 1 && (
                <button
                  onClick={() => stepPhoto(-1)}
                  className="absolute left-1 z-10 bg-white/90 hover:bg-white rounded-full p-2 border border-pp-border"
                  aria-label="Foto anterior"
                >
                  <ChevronLeft className="h-6 w-6 text-pp-text" />
                </button>
              )}
              <img
                src={expandedImage.url}
                alt={expandedImage.label}
                className="object-contain rounded-lg"
                style={{
                  transform: `rotate(${rotation}deg)`,
                  // Girada de costado, el ancho pasa a ser alto: se limita para que entre entera
                  maxWidth: rotation % 180 ? "62dvh" : "100%",
                  maxHeight: rotation % 180 ? "min(100%, 90vw)" : "100%",
                }}
              />
              {photos.length > 1 && (
                <button
                  onClick={() => stepPhoto(1)}
                  className="absolute right-1 z-10 bg-white/90 hover:bg-white rounded-full p-2 border border-pp-border"
                  aria-label="Foto siguiente"
                >
                  <ChevronRight className="h-6 w-6 text-pp-text" />
                </button>
              )}
            </div>
            {selectedUser && verificationDetails?.status === "pending" && (
              <div className="w-full flex gap-2 max-w-md">
                <Button
                  className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                  onClick={async () => { await handleApproveVerification(selectedUser._id); closePhoto(); }}
                >
                  <CheckCircle2 className="h-4 w-4 mr-1" /> Aprobar
                </Button>
                <Button
                  variant="outline"
                  className="flex-1 bg-white text-destructive border-destructive/30 hover:bg-destructive/10"
                  onClick={() => { closePhoto(); setShowRejectDialog(true); }}
                >
                  <XCircle className="h-4 w-4 mr-1" /> Rechazar
                </Button>
              </div>
            )}
          </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
