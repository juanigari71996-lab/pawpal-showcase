import { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router";
import { useMutation } from "convex/react";
import { api } from "@convex/api";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Info, MoreVertical, Ban, Flag, Check, ShieldCheck } from "lucide-react";
import { Id } from "@convex/dataModel";
import { toast } from "sonner";

interface ChatHeaderProps {
  user: {
    _id: Id<"users">;
    name: string;
    avatarUrl?: string;
    role: "owner" | "sitter" | "admin";
    insignias?: { id: string; nombre: string; emoji: string; descripcion: string }[];
    // Charla que empezó con "Lo quiero" en una tienda (convex/tienda.ts)
    tienda?: { businessId: Id<"businesses">; nombre: string; soyElNegocio: boolean } | null;
    /** Fila C (23/11): DNI aprobado por PawPal */
    verificado?: boolean;
    /** Tiene perfil de cuidador: solo entonces "Ver perfil" (PANTALLAS-9) */
    esCuidador?: boolean;
  };
  iBlockedThem?: boolean;
}

const REPORT_REASONS = [
  "Spam",
  "Acoso o lenguaje ofensivo",
  "Contenido inapropiado",
  "Estafa o fraude",
  "Otro",
];

export function ChatHeader({ user, iBlockedThem }: ChatHeaderProps) {
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [showBlockModal, setShowBlockModal] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [reportComment, setReportComment] = useState("");
  const [reportSubmitted, setReportSubmitted] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const blockUserMut = useMutation(api.messages.blockUser);
  const unblockUserMut = useMutation(api.messages.unblockUser);
  const reportUserMut = useMutation(api.messages.reportUser);

  useEffect(() => {
    if (!menuOpen) return;
    const handler = (e: MouseEvent | TouchEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    document.addEventListener("touchstart", handler);
    return () => {
      document.removeEventListener("mousedown", handler);
      document.removeEventListener("touchstart", handler);
    };
  }, [menuOpen]);

  const handleBlock = async () => {
    try {
      await blockUserMut({ blockedId: user._id });
      toast.success(`Bloqueaste a ${user.name}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error al bloquear");
    }
    setShowBlockModal(false);
  };

  const handleReport = async () => {
    if (!reportReason) return;
    try {
      await reportUserMut({
        reportedId: user._id,
        reason: reportReason,
        comment: reportComment.trim() || undefined,
      });
      setReportSubmitted(true);
      setTimeout(() => {
        setShowReportModal(false);
        setReportSubmitted(false);
        setReportReason("");
        setReportComment("");
      }, 2000);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error al reportar");
    }
  };

  const initials = user.name.substring(0, 2).toUpperCase();

  return (
    <>
      <header
        className="flex items-center justify-between px-4 py-2 border-b border-pp-border bg-white/80 backdrop-blur-md sticky top-0 z-10"
        style={{ paddingTop: "max(0.5rem, env(safe-area-inset-top))" }}
      >
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden rounded-full"
            onClick={() => navigate("/messages")}
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>

          <div className="flex items-center gap-3">
            {user.avatarUrl ? (
              <img src={user.avatarUrl} alt={user.name} className="h-10 w-10 rounded-full border border-pp-border object-cover" />
            ) : (
              <div className="h-10 w-10 rounded-full border border-pp-border bg-pp-mint text-pp-green flex items-center justify-center text-xs font-bold">
                {initials}
              </div>
            )}
            <div className="flex flex-col">
              <span className="flex items-center gap-1 font-medium text-sm text-pp-text leading-tight">
                {user.name}
                {/* Insignias que eligió mostrar (convex/insignias.ts); "Verificado" va como sello aparte */}
                {(user.insignias ?? []).filter((i) => i.id !== "verificado").map((i) => (
                  <span key={i.id} title={`${i.nombre}: ${i.descripcion}`} aria-label={i.nombre} className="text-[13px] leading-none">
                    {i.emoji}
                  </span>
                ))}
              </span>
              {user.tienda ? (
                <span className="text-[10px] text-pp-green font-medium">
                  {user.tienda.soyElNegocio ? "Consulta por tu tienda" : "Tienda en PawPal"}
                </span>
              ) : user.verificado ? (
                /* Ítem 22 (23/11): sin "En linea" fijo (no había ningún dato de presencia detrás). Fila C: sello Verificado */
                <span className="inline-flex w-fit items-center gap-0.5 rounded-full bg-pp-mint px-1.5 py-px text-[10px] font-bold text-pp-green" title="Identidad verificada por PawPal" data-qa="chat-verificado">
                  <ShieldCheck className="h-3 w-3" aria-hidden="true" /> Verificado
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <div ref={menuRef} className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen(!menuOpen)}
            onTouchEnd={(e) => { e.preventDefault(); setMenuOpen(!menuOpen); }}
            className="touch-manipulation rounded-full text-pp-muted hover:text-pp-text hover:bg-pp-bg h-9 w-9 flex items-center justify-center min-w-[44px] min-h-[44px]"
          >
            <MoreVertical className="h-4 w-4 pointer-events-none" />
          </button>

          {menuOpen && (
            <div
              className="absolute right-0 top-full mt-1 w-56 rounded-xl bg-white border border-pp-border z-50 py-1"
              style={{ boxShadow: "0 4px 20px rgba(0,0,0,0.1)" }}
            >
              {user.tienda && !user.tienda.soyElNegocio ? (
                <button
                  type="button"
                  onClick={() => { setMenuOpen(false); navigate(`/business/${user.tienda!.businessId}#tienda`); }}
                  className="flex items-center gap-2 w-full px-3 py-2.5 text-sm text-pp-text hover:bg-pp-bg transition-colors"
                >
                  <Info className="h-4 w-4 text-pp-muted" /> Ver tienda
                </button>
              ) : user.esCuidador !== false ? (
                /* El perfil público es de cuidador: con un dueño quedaba cargando para siempre (PANTALLAS-9) */
                <button
                  type="button"
                  onClick={() => { setMenuOpen(false); navigate(`/sitter/${user._id}`); }}
                  className="flex items-center gap-2 w-full px-3 py-2.5 text-sm text-pp-text hover:bg-pp-bg transition-colors"
                >
                  <Info className="h-4 w-4 text-pp-muted" /> Ver perfil
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  if (iBlockedThem) {
                    unblockUserMut({ blockedId: user._id })
                      .then(() => toast.success(`Desbloqueaste a ${user.name}`))
                      .catch((err) => toast.error(err instanceof Error ? err.message : "Error al desbloquear"));
                  } else {
                    setShowBlockModal(true);
                  }
                }}
                className="flex items-center gap-2 w-full px-3 py-2.5 text-sm text-pp-text hover:bg-pp-bg transition-colors"
              >
                <Ban className="h-4 w-4 text-pp-muted" />
                {iBlockedThem ? "Desbloquear usuario" : "Bloquear usuario"}
              </button>
              <button
                type="button"
                onClick={() => { setMenuOpen(false); setShowReportModal(true); }}
                className="flex items-center gap-2 w-full px-3 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors"
              >
                <Flag className="h-4 w-4" /> Reportar usuario
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Block confirmation modal */}
      {showBlockModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setShowBlockModal(false)}>
          <div className="bg-white rounded-2xl w-[90vw] max-w-sm p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-pp-text mb-2">Bloquear a {user.name}?</h3>
            <p className="text-sm text-pp-muted mb-6">
              {user.name} no va a poder enviarte mensajes. Podés desbloquearlo en cualquier momento.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowBlockModal(false)}
                className="flex-1 py-2.5 rounded-xl border border-pp-border text-sm font-semibold text-pp-text hover:bg-pp-bg transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={handleBlock}
                className="flex-1 py-2.5 rounded-xl bg-red-600 text-white text-sm font-semibold hover:bg-red-700 transition-colors"
              >
                Bloquear
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Report modal */}
      {showReportModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
          onClick={() => {
            if (!reportSubmitted) {
              setShowReportModal(false);
              setReportReason("");
              setReportComment("");
            }
          }}
        >
          <div className="bg-white rounded-2xl w-[90vw] max-w-sm shadow-2xl" onClick={(e) => e.stopPropagation()}>
            {reportSubmitted ? (
              <div className="p-6 text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-pp-green mx-auto flex items-center justify-center">
                  <Check className="w-6 h-6 text-white stroke-[3px]" />
                </div>
                <p className="text-sm font-semibold text-pp-text">Reporte enviado. Nuestro equipo lo va a revisar.</p>
              </div>
            ) : (
              <>
                <div className="px-6 pt-6 pb-2">
                  <h3 className="text-lg font-bold text-pp-text mb-1">Reportar a {user.name}</h3>
                  <p className="text-sm text-pp-muted">Seleccioná el motivo del reporte</p>
                </div>
                <div className="px-6 py-3 space-y-2">
                  {REPORT_REASONS.map((reason) => (
                    <button
                      key={reason}
                      onClick={() => setReportReason(reason)}
                      className={`w-full text-left px-3 py-2.5 rounded-xl text-sm border transition-colors ${
                        reportReason === reason
                          ? "border-pp-green bg-pp-mint text-pp-green font-semibold"
                          : "border-pp-border/60 text-pp-text hover:border-pp-green/40"
                      }`}
                    >
                      {reason}
                    </button>
                  ))}
                </div>
                <div className="px-6 pb-2">
                  <textarea
                    placeholder="Comentario adicional (opcional)"
                    value={reportComment}
                    onChange={(e) => setReportComment(e.target.value.slice(0, 500))}
                    className="w-full rounded-xl border border-pp-border/60 px-3 py-2.5 text-sm resize-none min-h-[60px] focus:outline-none focus:border-pp-green"
                  />
                </div>
                <div className="px-6 pb-6 flex gap-3">
                  <button
                    onClick={() => { setShowReportModal(false); setReportReason(""); setReportComment(""); }}
                    className="flex-1 py-2.5 rounded-xl border border-pp-border text-sm font-semibold text-pp-text hover:bg-pp-bg transition-colors"
                  >
                    Cancelar
                  </button>
                  <button
                    onClick={handleReport}
                    disabled={!reportReason}
                    className="flex-1 py-2.5 rounded-xl bg-red-600 text-white text-sm font-semibold hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Enviar reporte
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
