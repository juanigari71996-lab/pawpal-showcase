import { IMAGES } from "@/lib/images";
import { Search, MessageSquare, Heart } from "lucide-react";

const steps = [
  {
    number: "01",
    title: "Buscá",
    description: "Filtrá por ciudad, servicio y fechas. Leé perfiles detallados y las reseñas de otros dueños.",
    image: IMAGES.howItWorksSearch,
    alt: "Buscando cuidadores",
    icon: Search,
    accent: "bg-pp-green",
  },
  {
    number: "02",
    title: "Reservá",
    description: "Chateá con el cuidador, resolvé tus dudas y confirmá la reserva de forma segura.",
    image: IMAGES.howItWorksBook,
    alt: "Reservando servicio",
    icon: MessageSquare,
    accent: "bg-amber-500",
  },
  {
    number: "03",
    title: "Relajate",
    description: "Recibí fotos y actualizaciones en tiempo real. Tu mascota está en buenas manos.",
    image: IMAGES.howItWorksRelax,
    alt: "Mascota feliz",
    icon: Heart,
    accent: "bg-rose-500",
  },
];

export function HowItWorks() {
  return (
    <section id="como-funciona" className="bg-white py-20 sm:py-28">
      <div className="mx-auto max-w-[1200px] px-6 lg:px-8">
        <div className="text-center mb-16">
          <span className="inline-block bg-pp-mint text-pp-green text-xs font-bold uppercase tracking-widest px-4 py-1.5 rounded-full mb-5">
            Cómo funciona
          </span>
          <h2
            className="text-3xl sm:text-4xl lg:text-5xl text-pp-text tracking-tight"
            style={{ fontFamily: "'Instrument Serif', serif" }}
          >
            Tres pasos simples
          </h2>
          <p className="text-pp-muted text-lg mt-4 max-w-md mx-auto">
            Encontrá al cuidador ideal en minutos, no en horas.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-8 lg:gap-12 relative">
          {/* Connecting line (desktop only) */}
          <div className="hidden md:block absolute top-[140px] left-[16.66%] right-[16.66%] h-px bg-gradient-to-r from-pp-green/20 via-amber-400/20 to-rose-400/20" />

          {steps.map((step) => {
            const Icon = step.icon;
            return (
              <div key={step.number} className="group flex flex-col items-center text-center gap-6">
                {/* Image */}
                <div className="relative overflow-hidden rounded-3xl w-full aspect-[4/3] shadow-md">
                  <img
                    src={step.image}
                    alt={step.alt}
                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                    width={400}
                    height={300}
                  />
                  {/* Number overlay */}
                  <div className="absolute top-4 left-4 bg-white/95 backdrop-blur-sm rounded-xl px-3 py-1 shadow-sm">
                    <span className="text-sm font-black text-pp-text">Paso {step.number}</span>
                  </div>
                </div>

                {/* Icon circle */}
                <div className={`${step.accent} w-14 h-14 rounded-2xl flex items-center justify-center shadow-lg -mt-10 relative z-10 border-4 border-white`}>
                  <Icon className="w-6 h-6 text-white" />
                </div>

                {/* Content */}
                <div className="-mt-1">
                  <h3
                    className="text-2xl text-pp-text mb-2"
                    style={{ fontFamily: "'Instrument Serif', serif" }}
                  >
                    {step.title}
                  </h3>
                  <p className="text-pp-muted leading-relaxed text-[15px] max-w-xs mx-auto">
                    {step.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
