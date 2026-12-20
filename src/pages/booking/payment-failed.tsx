import { Link, useSearchParams } from "react-router";
import { XCircle, ArrowLeft, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function PaymentFailedPage() {
  const [searchParams] = useSearchParams();
  const bookingId = searchParams.get("id");

  return (
    <div className="min-h-screen bg-pp-bg flex flex-col items-center justify-center px-6 text-center">
      <div className="w-20 h-20 rounded-full bg-red-50 flex items-center justify-center mb-6">
        <XCircle className="w-10 h-10 text-red-500" />
      </div>
      <h1
        className="text-3xl font-extrabold text-pp-text mb-3"
        style={{ fontFamily: "'Instrument Serif', serif" }}
      >
        El pago no se completó
      </h1>
      <p className="text-pp-muted max-w-sm mb-8 leading-relaxed">
        Hubo un problema al procesar tu pago. Tu reserva sigue pendiente y
        podés intentar nuevamente.
      </p>
      <div className="flex gap-3">
        {bookingId ? (
          <Button asChild className="bg-pp-green hover:bg-pp-dark text-white rounded-full px-6 gap-2">
            <Link to={`/booking/success?id=${bookingId}`}>
              <RefreshCw className="w-4 h-4" />
              Reintentar
            </Link>
          </Button>
        ) : null}
        <Button asChild variant="outline" className="rounded-full px-6 border-pp-border gap-2">
          <Link to="/owner/bookings">
            <ArrowLeft className="w-4 h-4" />
            Mis reservas
          </Link>
        </Button>
      </div>
    </div>
  );
}
