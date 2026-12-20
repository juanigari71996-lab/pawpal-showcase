import { useState, useRef, useEffect } from "react";
import { MessageCircle, X, PawPrint } from "lucide-react";
import { useNavigate } from "react-router";

// ── Decision tree ───────────────────────────────────────────────────────────

interface ChatNode {
  id: string;
  message: string;
  buttons: { label: string; nextId?: string; link?: string }[];
}

const TREE: Record<string, ChatNode> = {
  start: {
    id: "start",
    message: "Hola! Soy el asistente de PawPal. En que puedo ayudarte?",
    buttons: [
      { label: "Como funciona PawPal?", nextId: "how" },
      { label: "Problema con una reserva", nextId: "booking_problem" },
      { label: "Preguntas sobre pagos", nextId: "payment_safe" },
      { label: "Soy cuidador", nextId: "sitter" },
      { label: "Registrar mi negocio", nextId: "business" },
      { label: "Emergencia o situación grave", nextId: "emergency" },
      { label: "Otro", nextId: "other" },
    ],
  },
  how: {
    id: "how",
    message: "PawPal conecta dueños de mascotas con cuidadores de confianza en Buenos Aires y Montevideo. Podés buscar cuidadores, ver perfiles, precios y reseñas, y reservar directamente.",
    buttons: [
      { label: "¿Cómo reservo?", nextId: "how_book" },
      { label: "¿Cuánto cuesta?", nextId: "cost" },
      { label: "Volver al inicio", nextId: "start" },
    ],
  },
  how_book: {
    id: "how_book",
    message: "Es muy simple:\n1. Buscá un cuidador en tu ciudad\n2. Revisá su perfil y servicios\n3. Elegí fecha y mascota\n4. Mandá la solicitud: el cuidador la acepta o la rechaza desde la app\n5. Coordiná los detalles y el pago directamente con el cuidador.",
    buttons: [
      { label: "Buscar cuidadores", link: "/search" },
      { label: "Volver al inicio", nextId: "start" },
    ],
  },
  cost: {
    id: "cost",
    message: "Hoy PawPal no cobra comisión: el cuidador cobra el 100 %. El precio que ves es el que le pagás directamente al cuidador.",
    buttons: [
      { label: "¿Es seguro pagar?", nextId: "payment_safe" },
      { label: "Volver al inicio", nextId: "start" },
    ],
  },
  payment_safe: {
    id: "payment_safe",
    message: "Los pagos se coordinan directamente entre vos y el cuidador o negocio, fuera de PawPal. Podés acordar efectivo, transferencia o el medio que prefieran. PawPal no procesa pagos ni almacena datos financieros.",
    buttons: [
      { label: "¿Qué pasa si cancelo?", nextId: "cancel" },
      { label: "Volver al inicio", nextId: "start" },
    ],
  },
  cancel: {
    id: "cancel",
    message: "Podés cancelar una reserva pendiente o aceptada. Si el servicio ya comenzó, no es posible cancelar. Para disputas, tenés 24hs después del servicio para reportar un problema desde 'Mis reservas'.",
    buttons: [
      { label: "Contactar soporte", nextId: "support" },
      { label: "Volver al inicio", nextId: "start" },
    ],
  },
  booking_problem: {
    id: "booking_problem",
    message: "Lamentamos que hayas tenido un problema. ¿Qué tipo de problema es?",
    buttons: [
      { label: "El cuidador no confirmó", nextId: "no_confirm" },
      { label: "Quiero cancelar", nextId: "cancel" },
      { label: "Problema con el pago", nextId: "payment_problem" },
      { label: "Otro problema", nextId: "support" },
    ],
  },
  no_confirm: {
    id: "no_confirm",
    message: "El cuidador acepta o rechaza tu solicitud desde la app y te avisamos cuando responde. Si llega la fecha y no respondió, la solicitud se cancela sola para que puedas buscar otro. ¿Necesitás más ayuda?",
    buttons: [
      { label: "Contactar soporte", nextId: "support" },
      { label: "Volver al inicio", nextId: "start" },
    ],
  },
  payment_problem: {
    id: "payment_problem",
    message: "Los pagos se coordinan directamente entre dueño y cuidador. Si tenés un problema con un pago, contactá al cuidador por el chat de PawPal. Si no se resuelve, escribinos a soporte@pawpal.lat con los detalles.",
    buttons: [
      { label: "Contactar soporte", nextId: "support" },
      { label: "Volver al inicio", nextId: "start" },
    ],
  },
  sitter: {
    id: "sitter",
    message: "¡Bienvenido! ¿En qué te puedo ayudar?",
    buttons: [
      { label: "¿Cómo me registro?", nextId: "sitter_register" },
      { label: "¿Cuándo cobro?", nextId: "sitter_pay" },
      { label: "Volver al inicio", nextId: "start" },
    ],
  },
  sitter_register: {
    id: "sitter_register",
    message: "Registrarse es gratis. Creá tu cuenta, completá tu perfil de cuidador con tus servicios y precios, y empezá a recibir solicitudes.",
    buttons: [
      { label: "Registrarme", link: "/signup/sitter" },
      { label: "Volver al inicio", nextId: "start" },
    ],
  },
  sitter_pay: {
    id: "sitter_pay",
    message: "Coordinás el cobro directamente con el dueño de la mascota. Pueden acordar efectivo, transferencia u otro medio. PawPal no interviene en los pagos.",
    buttons: [{ label: "Volver al inicio", nextId: "start" }],
  },
  business: {
    id: "business",
    message: "PawPal tiene perfiles verificados para negocios como hoteles caninos, guarderías, veterinarias y más. Podés aplicar para obtener el badge de 'Negocio Oficial'.",
    buttons: [
      { label: "Aplicar ahora", link: "/become-business" },
      { label: "¿Qué incluye?", nextId: "business_details" },
      { label: "Volver al inicio", nextId: "start" },
    ],
  },
  business_details: {
    id: "business_details",
    message: "El perfil de Negocio Oficial incluye: badge de verificación, página pública con servicios y horarios, aparición en la búsqueda de negocios, y galería de fotos. La verificación es gratuita durante el lanzamiento.",
    buttons: [
      { label: "Aplicar ahora", link: "/become-business" },
      { label: "Volver al inicio", nextId: "start" },
    ],
  },
  support: {
    id: "support",
    message: "Podés contactarnos por email a soporte@pawpal.lat o dejarnos un mensaje usando el botón de Feedback abajo a la derecha. Te respondemos a la brevedad.",
    buttons: [{ label: "Volver al inicio", nextId: "start" }],
  },
  other: {
    id: "other",
    message: "Para consultas específicas podés contactar a nuestro equipo de soporte. Te respondemos a la brevedad.",
    buttons: [
      { label: "Contactar soporte", nextId: "support" },
      { label: "Volver al inicio", nextId: "start" },
    ],
  },
  emergency: {
    id: "emergency",
    message: "Este canal es solo de soporte de la app PawPal. No podemos atender emergencias médicas, veterinarias ni situaciones de crisis.\n\nSi necesitás ayuda urgente:\n— Emergencias médicas: 107 (SAME) o 911\n— Atención en crisis: 135 (línea de escucha)\n— Emergencia veterinaria: contactá a tu veterinario de confianza\n\nPara consultas sobre la app, escribinos a soporte@pawpal.lat.",
    buttons: [
      { label: "Contactar soporte de PawPal", nextId: "support" },
      { label: "Volver al inicio", nextId: "start" },
    ],
  },
};

// ── Component ───────────────────────────────────────────────────────────────

interface ChatMessage {
  from: "bot" | "user";
  text: string;
  buttons?: { label: string; nextId?: string; link?: string }[];
}

export function FaqChatbot({ onOpenChange }: { onOpenChange?: (open: boolean) => void }) {
  const [open, setOpenState] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [typing, setTyping] = useState(false);
  const [showDot, setShowDot] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  const setOpen = (v: boolean) => {
    setOpenState(v);
    onOpenChange?.(v);
  };

  // Show notification dot after 5s if not opened
  useEffect(() => {
    const t = setTimeout(() => { if (!open) setShowDot(true); }, 5000);
    return () => clearTimeout(t);
  }, []);

  // Auto-scroll on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
    }
  }, [messages, typing]);

  const sendBotMessage = (nodeId: string) => {
    const node = TREE[nodeId];
    if (!node) return;
    setTyping(true);
    setTimeout(() => {
      setTyping(false);
      setMessages((prev) => [
        ...prev,
        { from: "bot", text: node.message, buttons: node.buttons },
      ]);
    }, 400);
  };

  const handleOpen = () => {
    setOpen(true);
    setShowDot(false);
    // Always reset to start when opening — fresh conversation each time
    setMessages([]);
    setTimeout(() => sendBotMessage("start"), 100);
  };

  const handleButton = (btn: { label: string; nextId?: string; link?: string }) => {
    // Add user message
    setMessages((prev) => {
      // Remove buttons from previous bot message
      const updated = prev.map((m, i) =>
        i === prev.length - 1 && m.from === "bot" ? { ...m, buttons: undefined } : m
      );
      return [...updated, { from: "user", text: btn.label }];
    });

    if (btn.link) {
      navigate(btn.link);
      setOpen(false);
      return;
    }

    if (btn.nextId) {
      sendBotMessage(btn.nextId);
    }
  };

  if (!open) {
    return (
      <button
        onClick={handleOpen}
        className="fixed bottom-24 left-4 lg:bottom-8 lg:left-6 z-50 flex items-center gap-2 bg-white text-pp-green border border-pp-border rounded-full pl-3.5 pr-4 py-2.5 shadow-lg hover:shadow-xl hover:border-pp-green transition-all hover:scale-105 active:scale-95 text-sm font-semibold"
      >
        <MessageCircle className="w-4 h-4" />
        <span className="hidden sm:inline">Ayuda</span>
        {showDot && (
          <span className="absolute -top-1 -right-1 w-3 h-3 bg-pp-green rounded-full border-2 border-white" />
        )}
      </button>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-white overflow-hidden sm:inset-auto sm:bottom-20 sm:left-6 sm:right-auto sm:top-auto sm:w-[375px] sm:h-[500px] sm:rounded-2xl sm:shadow-2xl sm:border sm:border-pp-border/60">
      {/* Header — respects safe-area-inset-top for notch/status bar */}
      <div className="bg-pp-green px-4 py-3 flex items-center justify-between shrink-0" style={{ paddingTop: "max(12px, env(safe-area-inset-top))" }}>
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center">
            <PawPrint className="w-4 h-4 text-white" />
          </div>
          <div>
            <p className="text-white font-bold text-sm">PawPal Ayuda</p>
            <p className="text-white/60 text-[10px]">Respuesta inmediata</p>
          </div>
        </div>
        <button onClick={() => setOpen(false)} className="text-white/60 hover:text-white min-w-[44px] min-h-[44px] flex items-center justify-center">
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3 bg-pp-bg">
        {messages.map((msg, i) => (
          <div key={i}>
            {msg.from === "bot" ? (
              <div className="flex gap-2">
                <div className="w-7 h-7 rounded-full bg-pp-green flex items-center justify-center shrink-0 mt-0.5">
                  <PawPrint className="w-3 h-3 text-white" />
                </div>
                <div className="max-w-[85%]">
                  <div className="bg-white rounded-2xl rounded-tl-md px-3.5 py-2.5 text-sm text-pp-text leading-relaxed shadow-sm border border-pp-border/30 whitespace-pre-line">
                    {msg.text}
                  </div>
                  {msg.buttons && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {msg.buttons.map((btn, j) => (
                        <button
                          key={j}
                          onClick={() => handleButton(btn)}
                          className="text-xs font-semibold text-pp-green bg-white border border-pp-green/30 rounded-full px-3 py-1.5 hover:bg-pp-green hover:text-white transition-colors"
                        >
                          {btn.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex justify-end">
                <div className="max-w-[85%] bg-pp-green text-white rounded-2xl rounded-tr-md px-3.5 py-2.5 text-sm shadow-sm">
                  {msg.text}
                </div>
              </div>
            )}
          </div>
        ))}

        {typing && (
          <div className="flex gap-2">
            <div className="w-7 h-7 rounded-full bg-pp-green flex items-center justify-center shrink-0">
              <PawPrint className="w-3 h-3 text-white" />
            </div>
            <div className="bg-white rounded-2xl rounded-tl-md px-4 py-3 shadow-sm border border-pp-border/30">
              <div className="flex gap-1">
                <span className="w-2 h-2 bg-pp-muted/40 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                <span className="w-2 h-2 bg-pp-muted/40 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                <span className="w-2 h-2 bg-pp-muted/40 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
