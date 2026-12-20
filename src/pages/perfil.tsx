import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { useAuthActions } from "@convex-dev/auth/react";
import { useMutation } from "convex/react";
import { api } from "@convex/api";
import { toast } from "sonner";
import { ArrowRight, Check, ChevronRight, Loader2 } from "lucide-react";
import { DashboardLayout } from "@/components/owner/dashboard-layout";
import { SitterDashboardLayout } from "@/components/sitter/dashboard-layout";
import { AdminPinModal } from "@/components/shared/admin-pin-modal";
import { Textarea } from "@/components/ui/textarea";
import { useCurrentUser, useSwitchMode } from "@/hooks/use-current-user";
import { useUserBusiness } from "@/hooks/use-user-business";
import { CurrencyToggle } from "@/components/shared/currency-toggle";
import { cn } from "@/lib/utils";
import { MisInsignias, useSincronizarInsignias } from "@/components/shared/insignias";

const FEEDBACK_TYPES = [
  { value: "bug", label: "Algo no funciona" },
  { value: "suggestion", label: "Sugerencia" },
  { value: "other", label: "Otro" },
];

/**
 * Perfil hub: one place for account options so the tab bar stays at five items.
 * Holds what used to be in the header (currency, avatar menu) and the floating buttons (feedback).
 */
export default function PerfilPage() {
  const navigate = useNavigate();
  const { signOut } = useAuthActions();
  const { user, isOwner, isSitter, isAdmin, activeMode } = useCurrentUser();
  const { hasBusiness } = useUserBusiness();
  const switchMode = useSwitchMode();
  const [pinOpen, setPinOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  const isSitterMode = activeMode === "sitter";
  const modoInsignias = isSitterMode ? (isSitter ? "cuidador" : null) : isOwner ? "dueno" : null;
  useSincronizarInsignias(!!user);
  const Layout = isSitterMode ? SitterDashboardLayout : DashboardLayout;

  const firstName = user?.name?.split(" ")[0] ?? "";
  const initial = (user?.name ?? "?").trim().charAt(0).toUpperCase() || "?";
  const editPath = isSitterMode ? "/sitter/profile" : "/owner/profile";

  const changeMode = (mode: "owner" | "sitter") => {
    void switchMode(mode);
  };

  const handleLogout = async () => {
    await signOut();
    navigate("/");
    toast.success("Sesión cerrada");
  };

  // Mint card: switch mode if the user has both roles, otherwise invite to the other role
  const modeCard = isSitterMode
    ? isOwner
      ? { title: "Cambiar a modo cliente", text: "Buscá cuidadores y reservá para tus mascotas.", onClick: () => changeMode("owner") }
      : { title: "Buscar servicios", text: "Encontrá cuidadores para tus propias mascotas.", onClick: () => navigate("/become-owner") }
    : isSitter
      ? { title: "Cambiar a modo cuidador", text: "Mirá tus reservas, servicios y calendario.", onClick: () => changeMode("sitter") }
      : { title: "Convertite en cuidador", text: "Ofrecé paseos o guardería en tu barrio, con tus horarios.", onClick: () => navigate("/become-sitter") };

  return (
    <Layout followMode>
      <div className="mx-auto flex max-w-xl flex-col gap-6">
        <h1 className="text-3xl font-medium tracking-tight text-pp-text">Perfil</h1>

        <Link
          to={editPath}
          className="flex items-center gap-4 border-b border-pp-border pb-5 text-pp-text"
        >
          <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-pp-text text-xl font-medium text-white">
            {user?.avatarUrl ? (
              <img src={user.avatarUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              initial
            )}
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="truncate text-lg font-medium">{firstName}</span>
            <span className="truncate text-sm text-pp-muted">{user?.city ? `${user.city} · Ver y editar perfil` : "Agregá tu ciudad"}</span>
          </span>
          <ChevronRight className="h-5 w-5 shrink-0 text-pp-muted" />
        </Link>

        <button
          type="button"
          onClick={modeCard.onClick}
          className="flex items-center gap-4 rounded-[20px] bg-[#E6F1ED] p-5 text-left text-pp-text transition-opacity active:opacity-80"
        >
          <span className="flex flex-1 flex-col gap-1">
            <span className="text-base font-medium">{modeCard.title}</span>
            <span className="text-sm leading-snug text-pp-text/75">{modeCard.text}</span>
          </span>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-pp-green">
            <ArrowRight className="h-5 w-5 text-white" />
          </span>
        </button>

        {modoInsignias && <MisInsignias modo={modoInsignias} />}

        <div className="flex flex-col">
          {isSitterMode && (
            <>
              <Row to="/sitter/availability" label="Calendario" />
              <Row to="/sitter/earnings" label="Ganancias" />
              {user && <Row to={`/sitter/${user._id}`} label="Ver mi perfil público" />}
            </>
          )}
          {/* Los cuidadores guardados con el corazón (23/11, ítem 7, DUENO-8: no había cómo llegar) */}
          {isOwner && !isSitterMode && <Row to="/owner/favorites" label="Favoritos" />}
          {isOwner && <Row to="/owner/profile?abrir=notificaciones" label="Notificaciones" />}

          <div className="flex min-h-14 items-center justify-between gap-4 border-b border-pp-border/70 py-2">
            <span className="text-base text-pp-text">Moneda</span>
            <CurrencyToggle />
          </div>

          <Row to="/owner/support" label="Ayuda" />
          <Row to="/aliados" label="Aliados PawPal" />
          <Row label="Contanos qué mejorar" onClick={() => setFeedbackOpen((o) => !o)} open={feedbackOpen} />
          {feedbackOpen && <FeedbackForm email={user?.email} onDone={() => setFeedbackOpen(false)} />}
          {hasBusiness ? (
            <Row to="/business/dashboard" label="Mi negocio" />
          ) : (
            <Row to="/become-business" label="Registrar mi negocio" />
          )}
          {isAdmin && <Row label="Modo Admin" onClick={() => setPinOpen(true)} />}
          <Row to="/terms" label="Términos y privacidad" />
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="self-start py-2 text-base font-medium text-pp-text underline underline-offset-4"
        >
          Cerrar sesión
        </button>
      </div>

      <AdminPinModal open={pinOpen} onOpenChange={setPinOpen} />
    </Layout>
  );
}

function Row({
  label,
  to,
  onClick,
  open,
}: {
  label: string;
  to?: string;
  onClick?: () => void;
  open?: boolean;
}) {
  const className =
    "flex min-h-14 w-full items-center justify-between gap-4 border-b border-pp-border/70 py-2 text-left text-base text-pp-text hover:text-pp-green";
  const chevron = (
    <ChevronRight className={cn("h-5 w-5 shrink-0 text-pp-muted transition-transform", open && "rotate-90")} />
  );
  if (to) {
    return (
      <Link to={to} className={className}>
        <span>{label}</span>
        {chevron}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} className={className} aria-expanded={open}>
      <span>{label}</span>
      {chevron}
    </button>
  );
}

function FeedbackForm({ email, onDone }: { email?: string; onDone: () => void }) {
  const submitFeedback = useMutation(api.feedback.submitFeedback);
  const [type, setType] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async () => {
    if (!type || !description.trim()) return;
    setSubmitting(true);
    try {
      await submitFeedback({
        type,
        description: description.trim(),
        page: window.location.pathname,
        email: email || undefined,
      });
      setSent(true);
      setTimeout(onDone, 2000);
    } catch {
      toast.error("No se pudo enviar. Probá de nuevo.");
    } finally {
      setSubmitting(false);
    }
  };

  if (sent) {
    return (
      <div className="flex items-center gap-3 border-b border-pp-border/70 py-5 text-sm text-pp-text">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-pp-green">
          <Check className="h-4 w-4 text-white" />
        </span>
        Gracias, lo leemos todo.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 border-b border-pp-border/70 py-4">
      <div className="flex flex-wrap gap-2">
        {FEEDBACK_TYPES.map((t) => (
          <button
            key={t.value}
            type="button"
            onClick={() => setType(t.value)}
            className={cn(
              "h-9 rounded-full border px-4 text-sm font-medium transition-colors",
              type === t.value
                ? "border-pp-text bg-pp-text text-white"
                : "border-pp-border bg-white text-pp-text"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      <Textarea
        placeholder="Contanos qué pasó o qué cambiarías"
        value={description}
        onChange={(e) => setDescription(e.target.value.slice(0, 500))}
        className="min-h-[96px] resize-none rounded-2xl border-pp-border text-base"
      />
      <button
        type="button"
        onClick={handleSubmit}
        disabled={!type || !description.trim() || submitting}
        className="flex h-11 items-center justify-center gap-2 self-start rounded-full bg-pp-green px-6 text-sm font-medium text-white disabled:opacity-40"
      >
        {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
        Enviar
      </button>
    </div>
  );
}
