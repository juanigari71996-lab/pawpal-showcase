import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Send } from "lucide-react";
import { useState, useRef, useEffect } from "react";
import { useLocation, useNavigate } from "react-router";

interface MessageInputProps {
  onSendMessage: (text: string) => void;
}

export function MessageInput({ onSendMessage }: MessageInputProps) {
  // Mensaje que escribió en el perfil del cuidador antes de crear la cuenta (23/11, ítem 1): queda listo para enviar
  const { state, pathname } = useLocation();
  const navigate = useNavigate();
  const [message, setMessage] = useState<string>(() => (state as { borrador?: string } | null)?.borrador ?? "");
  useEffect(() => {
    if ((state as { borrador?: string } | null)?.borrador) navigate(pathname, { replace: true, state: null });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleSend = () => {
    if (message.trim()) {
      onSendMessage(message.trim());
      setMessage("");
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "inherit";
      const scrollHeight = textareaRef.current.scrollHeight;
      textareaRef.current.style.height = `${Math.min(scrollHeight, 120)}px`;
    }
  }, [message]);

  return (
    <div className="bg-background border-t pt-3 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="flex items-end gap-2 max-w-5xl mx-auto">
        {/* Ítem 22 (23/11): sin el botón de foto, que no hacía nada (PANTALLAS-11). La foto va en "Mandar reporte". */}
        <div className="flex-1 relative">
          <Textarea
            ref={textareaRef}
            placeholder="Escribí un mensaje..."
            className="min-h-[40px] max-h-[120px] py-2 resize-none border-none bg-muted/50 focus-visible:ring-emerald-500 rounded-2xl pr-10"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={handleKeyDown}
            maxLength={1000}
          />
          {message.length > 800 && (
            <span className="absolute right-3 bottom-2 text-[10px] text-muted-foreground">
              {1000 - message.length}
            </span>
          )}
        </div>

        <Button
          size="icon"
          className="shrink-0 rounded-full bg-emerald-500 hover:bg-emerald-600 h-10 w-10 transition-all active:scale-95 disabled:opacity-50 disabled:bg-slate-300"
          disabled={!message.trim()}
          onClick={handleSend}
        >
          <Send className="h-5 w-5 text-white" />
        </Button>
      </div>
    </div>
  );
}
