import { useState } from "react";
import { Link } from "react-router";
import { ChevronDown, ChevronUp, Mail } from "lucide-react";
import { PawLogo } from "@/components/shared/paw-logo";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface FAQItem {
  question: string;
  answer: string;
}

const OWNER_FAQS: FAQItem[] = [
  {
    question: "¿Cómo funciona PawPal?",
    answer:
      "PawPal te conecta con cuidadores cerca de tu casa. Buscás un cuidador en Explorar, revisás su perfil, servicios y precios, elegís el servicio, la fecha y tu mascota, y mandás la solicitud. El cuidador la acepta o la rechaza desde la app y te avisamos cuando responde. Después coordinan los detalles por el chat.",
  },
  {
    question: "¿Cómo se realiza el pago?",
    answer:
      "Le pagás directo al cuidador. Si eligió cobrar desde la app, cuando acepta la reserva ves en Mis reservas su alias, su link de Mercado Pago o su billetera USDT: le pagás y adjuntás el comprobante. Si acordaron efectivo, se lo das a él. PawPal no recibe ni procesa la plata. Hoy PawPal no cobra comisión: el cuidador cobra el 100 %.",
  },
  {
    question: "¿Puedo cancelar una reserva?",
    answer:
      "Sí. Podés cancelar una reserva pendiente o aceptada desde Mis reservas, mientras el servicio no haya empezado, y le avisamos al cuidador. Como el pago es entre ustedes, si ya pagaste algo la devolución la acuerdan directamente. Mirá la política de cancelación para más detalles.",
  },
  {
    question: "¿Qué pasa si algo sale mal durante el servicio?",
    answer:
      "Cuando el cuidador marca el servicio como terminado, tenés 24 horas para confirmarlo o reportar un problema desde Mis reservas. También podés escribirnos a soporte@pawpal.lat: vamos a hacer lo posible por mediar, aunque la solución final depende de las partes.",
  },
  {
    question: "¿Cómo sé que el cuidador es confiable?",
    answer:
      "Antes de reservar podés ver su perfil, su experiencia y las reseñas de otros dueños, y hablar con el cuidador por el chat. Te recomendamos conocerse antes del primer servicio.",
  },
  {
    question: "¿Puedo reservar para más de una mascota?",
    answer:
      "Sí. Podés agregar varias mascotas a una misma reserva. Tené en cuenta que se aplica una tarifa adicional por cada mascota extra.",
  },
  {
    question: "¿Cómo me comunico con el cuidador?",
    answer:
      "Una vez que enviás la solicitud de reserva, podés chatear directamente con el cuidador desde la sección de Mensajes en tu panel.",
  },
  {
    question: "¿Cómo confirmo que el servicio se realizó?",
    answer:
      "Cuando el servicio termina, el cuidador lo marca como completado. Vos tenés 24 horas para confirmarlo o reportar un problema desde Mis reservas. Si no hacés nada en ese plazo, queda confirmado solo.",
  },
];

const SITTER_FAQS: FAQItem[] = [
  {
    question: "¿Cómo me registro como cuidador?",
    answer:
      "Anotarte es gratis. Creá tu cuenta y completá tu perfil de cuidador. Para aparecer en Explorar necesitás foto, una descripción, al menos un servicio con precio y la disponibilidad activada; tu panel te muestra qué te falta.",
  },
  {
    question: "¿Cuándo recibo mi pago?",
    answer:
      "El dueño te paga directo a vos. Si cargaste tu alias, link de Mercado Pago o billetera USDT en Ganancias, cuando aceptás la reserva el dueño los ve en Mis reservas, te paga y te manda el comprobante; vos marcás \"Recibido\" cuando te llega. Si acordaron efectivo, te lo da él. PawPal no recibe ni procesa la plata.",
  },
  {
    question: "¿Cuánto cobra PawPal de comisión?",
    answer:
      "Hoy PawPal no cobra comisión: el cuidador cobra el 100 %. El precio que ponés es el que te paga el dueño, directo a vos.",
  },
  {
    question: "¿Puedo rechazar una solicitud?",
    answer:
      "Sí. Aceptás o rechazás cada solicitud desde la app antes de la fecha del servicio. Si llega la fecha y no respondiste, la solicitud se cancela sola y le avisamos al dueño.",
  },
  {
    question: "¿Cómo configuro mi disponibilidad?",
    answer:
      "Desde tu panel, en Disponibilidad, configurás los días y horarios en los que podés trabajar.",
  },
  {
    question: "¿Qué pasa si un dueño abre una disputa?",
    answer:
      "Nuestro equipo se va a comunicar con vos para entender tu versión y tratar de mediar. Te recomendamos dejar los acuerdos por escrito en el chat de PawPal para evitar malentendidos.",
  },
  {
    question: "¿Puedo pausar mi perfil temporalmente?",
    answer:
      "Sí. En tu perfil, podés activar el Modo Vacaciones para dejar de aparecer en los resultados de búsqueda sin perder tu historial ni tus reseñas.",
  },
  {
    question: "¿Cómo mejoro mi posición en los resultados?",
    answer:
      "Completá tu perfil con buenas fotos y una descripción clara, respondé rápido las solicitudes y pedile una reseña a cada dueño después del servicio: es lo que más ayuda a que te elijan.",
  },
];

function FAQSection({ faqs, title }: { faqs: FAQItem[]; title: string }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  return (
    <div className="space-y-3">
      <h2 className="text-xl font-bold text-pp-text">{title}</h2>
      <div className="space-y-2">
        {faqs.map((faq, i) => (
          <div key={i} className="rounded-xl border border-pp-border overflow-hidden">
            <button
              className="w-full flex items-center justify-between gap-4 p-4 text-left bg-white hover:bg-pp-bg transition-colors"
              onClick={() => setOpenIndex(openIndex === i ? null : i)}
            >
              <span className="font-semibold text-sm text-pp-text">{faq.question}</span>
              {openIndex === i ? (
                <ChevronUp className="w-4 h-4 text-pp-muted shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-pp-muted shrink-0" />
              )}
            </button>
            {openIndex === i && (
              <div className="px-4 pb-4 bg-white">
                <p className="text-sm text-pp-muted leading-relaxed">{faq.answer}</p>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function HelpPage() {
  const [tab, setTab] = useState<"owners" | "sitters">("owners");

  return (
    <div className="min-h-screen bg-pp-bg">
      {/* Header */}
      <header className="bg-white border-b border-pp-border">
        <div className="max-w-3xl mx-auto px-4 py-6 flex items-center gap-3">
          <PawLogo size="sm" linkTo="/" className="text-pp-text" />
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-10 space-y-10">
        <div className="text-center space-y-2">
          <h1 className="text-3xl font-extrabold text-pp-text">Centro de ayuda</h1>
          <p className="text-pp-muted">Encontrá respuestas a las preguntas más frecuentes.</p>
        </div>

        {/* Tab selector */}
        <div className="flex gap-2 bg-pp-bg rounded-full p-1 border border-pp-border w-fit mx-auto">
          <button
            className={cn(
              "px-6 py-2 rounded-full text-sm font-semibold transition-all",
              tab === "owners"
                ? "bg-pp-green text-white shadow"
                : "text-pp-muted hover:text-pp-text"
            )}
            onClick={() => setTab("owners")}
          >
            Soy dueño
          </button>
          <button
            className={cn(
              "px-6 py-2 rounded-full text-sm font-semibold transition-all",
              tab === "sitters"
                ? "bg-pp-green text-white shadow"
                : "text-pp-muted hover:text-pp-text"
            )}
            onClick={() => setTab("sitters")}
          >
            Soy cuidador
          </button>
        </div>

        {tab === "owners" ? (
          <FAQSection faqs={OWNER_FAQS} title="Preguntas frecuentes para dueños" />
        ) : (
          <FAQSection faqs={SITTER_FAQS} title="Preguntas frecuentes para cuidadores" />
        )}

        {/* Contact */}
        <div className="rounded-2xl bg-white border border-pp-border p-6 text-center space-y-3">
          <h3 className="font-bold text-pp-text">¿No encontrás lo que buscás?</h3>
          <p className="text-sm text-pp-muted">
            Nuestro equipo de soporte está disponible para ayudarte.
          </p>
          <Button
            className="bg-pp-green hover:bg-pp-dark text-white rounded-full gap-2"
            asChild
          >
            <a href="mailto:soporte@pawpal.lat">
              <Mail className="w-4 h-4" />
              Contactar soporte
            </a>
          </Button>
        </div>

        {/* Footer links */}
        <div className="flex flex-wrap justify-center gap-4 text-xs text-pp-muted pb-6">
          <Link to="/terms" className="hover:text-pp-text">Términos y condiciones</Link>
          <Link to="/privacy" className="hover:text-pp-text">Política de privacidad</Link>
          <Link to="/cancellation-policy" className="hover:text-pp-text">Política de cancelación</Link>
        </div>
      </main>
    </div>
  );
}
