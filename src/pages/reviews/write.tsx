import { useNavigate, useParams, Navigate } from "react-router";
import { useVolver } from "@/lib/volver";
import { useQuery, useMutation } from "convex/react";
import { ConvexError } from "convex/values";
import { api } from "@convex/api";
import { useAuthenticatedUser } from "@/lib/mock-user";
import { Id } from "@convex/dataModel";
import { toast } from "sonner";
import { useState } from "react";
import { ChevronLeft, Loader2, AlertCircle, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { RatingInput } from "@/components/reviews/rating-input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { PagarReserva } from "@/components/pago/pago-reserva";

// Ítem 9 (23/11): a Mis reservas del que califica (el cuidador también deja reseña del dueño)
const misReservas = (rol?: string) => (rol === "sitter" ? "/sitter/bookings" : "/owner/bookings");

// DUENO-21: "2026-11-16" con new Date() se lee en UTC y en Argentina/Uruguay daba el 15. Se arma como fecha local.
function fechaLarga(ymd: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd);
  const date = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(ymd);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("es-AR", { day: "numeric", month: "long", year: "numeric" });
}

function LoadingState() {
  return (
    <div className="min-h-screen bg-pp-bg flex items-center justify-center">
      <Loader2 className="h-8 w-8 animate-spin text-pp-green" />
    </div>
  );
}

function ErrorState({ message, volverA = "/owner/bookings" }: { message: string; volverA?: string }) {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-pp-bg flex flex-col items-center justify-center p-4">
      <div className="rounded-full bg-destructive/10 p-4 mb-4">
        <AlertCircle className="h-8 w-8 text-destructive" />
      </div>
      <p className="text-lg font-medium text-center mb-4">{message}</p>
      <Button onClick={() => navigate(volverA)}>
        Volver a mis reservas
      </Button>
    </div>
  );
}

function AlreadyReviewedState({ volverA }: { volverA: string }) {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-pp-bg flex flex-col items-center justify-center p-4">
      <div className="rounded-full bg-pp-mint p-4 mb-4">
        <Check className="h-8 w-8 text-pp-green" />
      </div>
      <p className="text-lg font-medium text-center mb-2">
        Ya dejaste una reseña para esta reserva
      </p>
      <p className="text-muted-foreground text-center mb-4">
        Se puede dejar una sola reseña por reserva.
      </p>
      <Button onClick={() => navigate(volverA)}>
        Volver a mis reservas
      </Button>
    </div>
  );
}

function SuccessState({ sitterId, rol }: { sitterId: Id<"users">; rol?: string }) {
  const navigate = useNavigate();
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center animate-in zoom-in-95 duration-300">
      <div className="h-20 w-20 bg-pp-mint rounded-full flex items-center justify-center mb-6">
        <Check className="h-10 w-10 text-pp-green" />
      </div>
      <h2 className="text-2xl font-medium tracking-tight text-pp-text mb-2">
        Gracias por tu reseña
      </h2>
      <p className="text-muted-foreground mb-8">
        {rol === "sitter"
          ? "Tu opinión ayuda a otros cuidadores a conocer a quién cuidan."
          : "Tu opinión ayuda a otros dueños a elegir cuidador."}
      </p>
      <div className="flex flex-col gap-3 w-full max-w-xs">
        {rol !== "sitter" && (
          <Button
            className="bg-pp-green hover:bg-pp-dark w-full"
            onClick={() => navigate(`/sitter/${sitterId}/reviews`)}
          >
            Ver todas las reseñas
          </Button>
        )}
        <Button
          variant="outline"
          className="w-full"
          onClick={() => navigate(misReservas(rol))}
        >
          Volver a mis reservas
        </Button>
      </div>
    </div>
  );
}

export default function WriteReviewPage() {
  const { bookingId } = useParams();
  const navigate = useNavigate();
  const volver = useVolver("/owner/bookings");
  const { user, isLoading: authLoading } = useAuthenticatedUser();

  const bookingData = useQuery(
    api.reviews.getBookingForReview,
    bookingId ? { bookingId: bookingId as Id<"bookings"> } : "skip"
  );
  const createReview = useMutation(api.reviews.createReview);

  const [rating, setRating] = useState(0);
  const [text, setText] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  if (authLoading) return <LoadingState />;
  if (!user) return <Navigate to="/login" />;

  if (bookingData === undefined) return <LoadingState />;
  if (bookingData === null) {
    return <ErrorState message="Esta reserva todavía no se puede calificar. Vas a poder cuando termine el servicio." />;
  }

  const rol = bookingData.reviewerRole;
  const volverA = misReservas(rol);
  const otro = bookingData.reviewee ?? bookingData.sitter;

  // Recién publicada: la consulta ya trae la reseña, pero se muestra el agradecimiento (DUENO-21)
  if (isSuccess) {
    return (
      <div className="min-h-screen bg-pp-bg pb-12" style={{ fontFamily: "'Satoshi', sans-serif" }}>
        <header className="sticky top-0 z-10 flex items-center h-16 px-4 bg-pp-bg border-b border-pp-border">
          <h1 className="text-xl font-medium tracking-tight flex-1 text-center">Reseña enviada</h1>
        </header>
        <main className="max-w-2xl mx-auto px-4 mt-6">
          <SuccessState sitterId={bookingData.sitter._id} rol={rol} />
        </main>
      </div>
    );
  }

  if (bookingData.existingReview) {
    return <AlreadyReviewedState volverA={volverA} />;
  }

  // Fila D (23/11): el dueño califica un servicio pagado (comprobante adjunto o "Recibido" del cuidador).
  // Puede adjuntar el comprobante acá mismo; apenas lo manda, aparece el formulario.
  if (bookingData.faltaPago) {
    return (
      <div className="min-h-screen bg-pp-bg pb-12" style={{ fontFamily: "'Satoshi', sans-serif" }}>
        <header className="sticky top-0 z-10 flex items-center h-16 px-4 bg-pp-bg border-b border-pp-border">
          <Button variant="ghost" size="icon" onClick={() => volver()} className="mr-2 h-11 w-11">
            <ChevronLeft className="h-6 w-6" />
          </Button>
          <h1 className="text-xl font-medium tracking-tight flex-1 text-center mr-8">Dejá tu reseña</h1>
        </header>
        <main className="max-w-2xl mx-auto px-4 mt-6 space-y-4" data-qa="resena-falta-pago">
          <div className="bg-white rounded-2xl p-5 space-y-2">
            <p className="font-medium text-pp-text">Antes de calificar a {otro.name.split(" ")[0]}, falta el pago</p>
            <p className="text-sm text-muted-foreground">
              Las reseñas son de servicios pagados. Vas a poder calificar cuando adjuntes el comprobante, o cuando{" "}
              {otro.name.split(" ")[0]} marque que recibió el pago.
            </p>
          </div>
          <PagarReserva bookingId={bookingId as Id<"bookings">} />
          <Button variant="ghost" className="w-full h-11 text-muted-foreground" onClick={() => navigate(volverA)}>
            Volver a mis reservas
          </Button>
        </main>
      </div>
    );
  }

  const handleSubmit = async () => {
    if (rating === 0) {
      toast.error("Elegí una calificación");
      return;
    }
    if (text.length < 20) {
      toast.error("La reseña debe tener al menos 20 caracteres");
      return;
    }

    setIsSubmitting(true);
    try {
      await createReview({
        bookingId: bookingId as Id<"bookings">,
        rating,
        text,
      });
      setIsSuccess(true);
      toast.success("¡Gracias por tu reseña!");
    } catch (error) {
      toast.error(
        // Los avisos del servidor vienen como ConvexError (por ejemplo, el de la fila D); un Error común llega redactado
        error instanceof ConvexError && typeof error.data === "string"
          ? error.data
          : "No se pudo publicar la reseña. Probá de nuevo."
      );
    } finally {
      setIsSubmitting(false);
    }
  };


  return (
    <div className="min-h-screen bg-pp-bg pb-12" style={{ fontFamily: "'Satoshi', sans-serif" }}>
      {/* Header */}
      <header className="sticky top-0 z-10 flex items-center h-16 px-4 bg-pp-bg border-b border-pp-border">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => volver()}
          className="mr-2"
        >
          <ChevronLeft className="h-6 w-6" />
        </Button>
        <h1 className="text-xl font-medium tracking-tight flex-1 text-center mr-8">
          Dejá tu reseña
        </h1>
      </header>

      <main className="max-w-2xl mx-auto px-4 mt-6 space-y-8">
        {/* Booking Summary Card */}
        <Card className="overflow-hidden border-none shadow-sm bg-pp-mint/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-4">
              <Avatar className="h-16 w-16 border-2 border-white shadow-sm">
                <AvatarImage
                  src={otro.avatarUrl || ""}
                  alt={otro.name}
                />
                <AvatarFallback>
                  {otro.name.charAt(0)}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1">
                <p className="text-xs font-semibold text-pp-green uppercase tracking-wider mb-1">
                  Tu reserva con
                </p>
                <h2 className="text-lg font-medium tracking-tight text-pp-text">
                  {otro.name}
                </h2>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-sm text-muted-foreground">
                    {bookingData.service.name}{fechaLarga(bookingData.booking.startDate ?? (bookingData.booking as any).date ?? "") ? ` • ${fechaLarga(bookingData.booking.startDate ?? (bookingData.booking as any).date ?? "")}` : ""}
                  </span>
                </div>
              </div>
            </div>
            <div className="mt-4 pt-4 border-t border-pp-border flex justify-between items-center">
              <span className="text-sm font-medium text-foreground">
                Mascota:{" "}
                <span className="text-pp-green">
                  {bookingData.pets.map((p) => p.name).join(", ") || "N/A"}
                </span>
              </span>
              <span className="text-xs px-2 py-1 bg-white rounded-full text-pp-green border border-pp-border shadow-sm">
                Finalizado
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Review Form */}
        <div className="bg-white rounded-2xl p-6 space-y-8">
          <div className="space-y-4">
            <label className="text-sm font-medium text-center block">
              ¿Cómo calificarías el servicio?{" "}
              <span className="text-destructive">*</span>
            </label>
            <RatingInput value={rating} onChange={setRating} />
          </div>

          <div className="space-y-4">
            <div className="flex justify-between items-end">
              <label className="text-sm font-medium">
                Contanos más <span className="text-destructive">*</span>
              </label>
              <span
                className={cn(
                  "text-[10px]",
                  text.length > 500
                    ? "text-destructive"
                    : "text-muted-foreground"
                )}
              >
                {text.length}/500
              </span>
            </div>
            <Textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Contanos cómo te fue..."
              className="min-h-[120px] resize-none focus-visible:ring-pp-green"
              maxLength={500}
            />
            {text.length > 0 && text.length < 20 && (
              <p className="text-xs text-destructive">
                La reseña debe tener al menos 20 caracteres
              </p>
            )}
          </div>

          <div className="bg-muted/30 rounded-xl p-4 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Ideas para tu reseña:
            </p>
            <ul className="text-sm space-y-2 text-muted-foreground">
              {(rol === "sitter"
                ? ["¿La mascota estaba como te contaron?", "¿Te dio lo que necesitabas (llaves, comida, indicaciones)?", "¿Volverías a cuidarla?"]
                : ["¿Fue puntual?", "¿Cómo trató a tu mascota?", "¿Lo recomendarías?"]
              ).map((idea) => (
                <li key={idea} className="flex items-start gap-2 italic">
                  <span className="text-pp-green">•</span>
                  "{idea}"
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-col gap-3 pt-4">
            <Button
              onClick={handleSubmit}
              className="w-full bg-pp-green hover:bg-pp-dark h-12 text-base font-semibold"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Publicando...
                </>
              ) : (
                "Publicar reseña"
              )}
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="w-full text-muted-foreground"
              onClick={() => navigate(volverA)}
              disabled={isSubmitting}
            >
              Omitir por ahora
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
}
