import { useState } from "react";
import { Flag, X, Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useMutation } from "convex/react";
import { api } from "@convex/api";
import { useAuthenticatedUser } from "@/lib/mock-user";

export function FeedbackWidget({ hidden }: { hidden?: boolean }) {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState("");
  const [description, setDescription] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const { user } = useAuthenticatedUser();
  const submitFeedback = useMutation(api.feedback.submitFeedback);

  const handleSubmit = async () => {
    if (!type || !description.trim()) return;
    setSubmitting(true);
    try {
      await submitFeedback({
        type,
        description: description.trim(),
        page: window.location.pathname,
        email: user?.email || undefined,
      });
      setSubmitted(true);
      setTimeout(() => {
        setOpen(false);
        setSubmitted(false);
        setType("");
        setDescription("");
      }, 2000);
    } catch {
      // silent fail
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className={`fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 lg:bottom-8 lg:right-6 z-50 flex items-center gap-2 bg-pp-green text-white rounded-full pl-3.5 pr-4 py-2.5 shadow-lg hover:bg-pp-dark transition-all hover:scale-105 active:scale-95 text-sm font-semibold max-w-[calc(100vw-2rem)] ${hidden ? "opacity-0 pointer-events-none" : ""}`}
      >
        <Flag className="w-4 h-4" />
        <span className="hidden sm:inline">Comentarios</span>
      </button>
    );
  }

  return (
    <div className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 lg:bottom-8 lg:right-6 z-50 w-[calc(100vw-2rem)] max-w-[340px]">
      <div className="bg-white rounded-2xl shadow-2xl border border-pp-border/60 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-pp-border/40">
          <h3 className="font-bold text-pp-text text-sm">Enviar comentarios</h3>
          <button onClick={() => setOpen(false)} className="text-pp-muted hover:text-pp-text p-1 rounded-lg hover:bg-pp-bg transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {submitted ? (
          <div className="p-6 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-pp-green mx-auto flex items-center justify-center">
              <Check className="w-6 h-6 text-white stroke-[3px]" />
            </div>
            <p className="text-sm font-semibold text-pp-text">Gracias! Tus comentarios nos ayudan a mejorar PawPal</p>
          </div>
        ) : (
          <div className="p-4 space-y-3">
            <Select value={type} onValueChange={setType}>
              <SelectTrigger className="rounded-xl border-pp-border/60 h-10 text-sm">
                <SelectValue placeholder="Tipo de comentario" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="error">Error en la app</SelectItem>
                <SelectItem value="bug">Algo no funciona</SelectItem>
                <SelectItem value="suggestion">Sugerencia</SelectItem>
                <SelectItem value="other">Otro</SelectItem>
              </SelectContent>
            </Select>

            <Textarea
              placeholder="Contanos qué pasó..."
              value={description}
              onChange={(e) => setDescription(e.target.value.slice(0, 500))}
              className="rounded-xl border-pp-border/60 min-h-[80px] text-sm resize-none"
            />
            <p className="text-[10px] text-pp-muted text-right">{description.length}/500</p>

            <Button
              onClick={handleSubmit}
              disabled={!type || !description.trim() || submitting}
              className="w-full bg-pp-green hover:bg-pp-dark rounded-xl h-10 font-bold text-sm"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Enviar
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
