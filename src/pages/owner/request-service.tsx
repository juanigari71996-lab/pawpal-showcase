import { useNavigate } from "react-router";
import { DashboardLayout } from "@/components/owner/dashboard-layout";
import { Moon, MapPin, Home, Dumbbell } from "lucide-react";

const SERVICES = [
  {
    id: "guarderia",
    label: "Guardería",
    description: "Tu mascota se queda con el cuidador.",
    icon: Moon,
    color: "hover:border-pp-green hover:bg-pp-mint/30",
    iconBg: "bg-pp-bg",
    iconColor: "text-pp-muted",
  },
  {
    id: "paseo",
    label: "Paseo",
    description: "Sacamos a tu mascota a caminar y jugar.",
    icon: MapPin,
    color: "hover:border-pp-green hover:bg-pp-mint/30",
    iconBg: "bg-pp-bg",
    iconColor: "text-pp-muted",
  },
  {
    id: "visita",
    label: "Alimentación / visita",
    description: "Vamos a tu casa a alimentar y hacerle compañía.",
    icon: Home,
    color: "hover:border-pp-green hover:bg-pp-mint/30",
    iconBg: "bg-pp-bg",
    iconColor: "text-pp-muted",
  },
  {
    id: "entrenamiento",
    label: "Entrenamiento",
    description: "Sesiones de adiestramiento para tu mascota.",
    icon: Dumbbell,
    color: "hover:border-pp-green hover:bg-pp-mint/30",
    iconBg: "bg-pp-bg",
    iconColor: "text-pp-muted",
  },
];

export default function RequestServicePage() {
  const navigate = useNavigate();

  return (
    <DashboardLayout>
      <div className="max-w-3xl mx-auto space-y-8">
        {/* Page header */}
        <div>
          <h1 className="text-3xl font-extrabold text-pp-text">Solicitar servicio</h1>
          <p className="text-pp-muted mt-1">
            Elegí el servicio que necesita tu mascota y encontrá al cuidador ideal.
          </p>
        </div>

        {/* Service grid */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SERVICES.map((service) => {
            const Icon = service.icon;
            return (
              <button
                key={service.id}
                type="button"
                onClick={() => navigate(`/search?service=${encodeURIComponent(service.id)}`)}
                className={`group flex flex-col items-start gap-4 rounded-2xl border-2 border-pp-border bg-white p-6 text-left transition-all hover:shadow-md ${service.color}`}
              >
                <div className={`rounded-xl p-3 transition-colors ${service.iconBg}`}>
                  <Icon className={`h-6 w-6 ${service.iconColor}`} />
                </div>
                <div>
                  <h3 className="font-bold text-pp-text text-base">{service.label}</h3>
                  <p className="text-sm text-pp-muted mt-1 leading-snug">
                    {service.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </DashboardLayout>
  );
}
