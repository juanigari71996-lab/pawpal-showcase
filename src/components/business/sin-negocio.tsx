/**
 * Ítem 25 (23/11, PANTALLAS-3): el panel de negocio sin negocio aprobado. Antes decía "Negocio no encontrado" (también
 * mientras cargaba) o se quedaba cargando para siempre. Ahora:
 * - con la solicitud pendiente: "Tu solicitud de <nombre> está en revisión" (al aprobarla sale un mail, convex/businesses.ts)
 * - sin solicitud: "Todavía no registraste un negocio" y el botón para registrarlo.
 * Va dentro de BusinessDashboardLayout, en Inicio, Reservas y Perfil.
 */
import { useQuery } from "convex/react";
import { api } from "@convex/api";
import { Link } from "react-router";
import { Clock, Loader2, Store } from "lucide-react";
import { Button } from "@/components/ui/button";

export function CargandoNegocio() {
  return (
    <div className="p-6 flex items-center justify-center min-h-[60vh]">
      <Loader2 className="h-8 w-8 animate-spin text-pp-green" />
    </div>
  );
}

export function SinNegocio() {
  const pendiente = useQuery(api.businesses.getMyPendingApplication);
  if (pendiente === undefined) return <CargandoNegocio />;

  return (
    <div className="p-6 flex items-center justify-center min-h-[60vh]" data-qa={pendiente ? "negocio-en-revision" : "negocio-sin-registrar"}>
      <div className="text-center space-y-4 max-w-sm">
        <div className="bg-pp-mint/30 rounded-full p-6 inline-flex">
          {pendiente ? <Clock className="h-12 w-12 text-pp-green" /> : <Store className="h-12 w-12 text-pp-green" />}
        </div>
        <h2 className="text-xl font-black text-pp-text">
          {pendiente ? "Tu solicitud está en revisión" : "Todavía no registraste un negocio"}
        </h2>
        <p className="text-pp-muted text-sm">
          {pendiente ? (
            <>
              Estamos revisando <b className="text-pp-text">{pendiente.businessName}</b>. Te avisamos por mail cuando la
              aprobemos; ahí se habilita tu panel.
            </>
          ) : (
            "Si tenés un pet shop, una peluquería, una veterinaria u otro negocio para mascotas, podés sumarlo a PawPal."
          )}
        </p>
        <Button asChild className="rounded-full bg-pp-green hover:bg-pp-greenHover text-white font-bold h-11 px-6">
          <Link to="/become-business">{pendiente ? "Ver mi solicitud" : "Registrar mi negocio"}</Link>
        </Button>
      </div>
    </div>
  );
}
