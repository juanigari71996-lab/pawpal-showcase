import { Link } from "react-router";
import { Moon, MapPin, Home, Dumbbell } from "lucide-react";

const SERVICES = [
  {
    id: "guarderia",
    label: "Guardería",
    desc: "Tu mascota se queda con el cuidador, de noche o de día.",
    icon: Moon,
    gradient: "from-emerald-50 to-teal-50",
    iconBg: "bg-pp-green",
    hoverBorder: "hover:border-pp-green",
  },
  {
    id: "paseo",
    label: "Paseo",
    desc: "Sacamos a tu mascota a caminar y jugar al aire libre.",
    icon: MapPin,
    gradient: "from-emerald-50 to-teal-50",
    iconBg: "bg-pp-green",
    hoverBorder: "hover:border-pp-green",
  },
  {
    id: "visita",
    label: "Alimentación / visita",
    desc: "Vamos a tu casa a alimentar y hacerle compañía.",
    icon: Home,
    gradient: "from-emerald-50 to-teal-50",
    iconBg: "bg-pp-green",
    hoverBorder: "hover:border-pp-green",
  },
  {
    id: "entrenamiento",
    label: "Entrenamiento",
    desc: "Sesiones de adiestramiento para tu mascota.",
    icon: Dumbbell,
    gradient: "from-emerald-50 to-teal-50",
    iconBg: "bg-pp-green",
    hoverBorder: "hover:border-pp-green",
  },
];

export function ServicesSection() {
  return (
    <section className="bg-pp-bg py-20 sm:py-28">
      <div className="mx-auto max-w-[1200px] px-6 lg:px-8">
        <div className="text-center mb-14">
          <span className="inline-block bg-pp-mint text-pp-green text-xs font-bold uppercase tracking-widest px-4 py-1.5 rounded-full mb-5">
            Servicios
          </span>
          <h2
            className="text-3xl sm:text-4xl lg:text-5xl text-pp-text tracking-tight leading-tight"
            style={{ fontFamily: "'Instrument Serif', serif" }}
          >
            ¿Qué necesita tu mascota?
          </h2>
          <p className="text-pp-muted text-lg mt-4 max-w-xl mx-auto">
            Elegí el servicio ideal y encontrá al cuidador perfecto en minutos.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {SERVICES.map((s) => {
            const Icon = s.icon;
            return (
              <Link
                key={s.id}
                to={`/search?service=${encodeURIComponent(s.id)}`}
                className={`group relative flex items-start gap-5 p-6 rounded-2xl border-2 border-transparent bg-gradient-to-br ${s.gradient} transition-all duration-300 hover:shadow-lg hover:-translate-y-0.5 ${s.hoverBorder}`}
              >
                <div className={`${s.iconBg} rounded-2xl p-3.5 shrink-0 shadow-sm`}>
                  <Icon className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h3 className="font-bold text-pp-text text-[17px] mb-1 group-hover:text-pp-green transition-colors">
                    {s.label}
                  </h3>
                  <p className="text-pp-muted text-sm leading-relaxed">{s.desc}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
