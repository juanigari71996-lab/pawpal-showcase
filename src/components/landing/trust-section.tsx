import { MessageCircle, UserCheck, Star, Headphones, BadgePercent } from "lucide-react";
import { IMAGES } from "@/lib/images";

const bullets = [
  {
    icon: UserCheck,
    title: "Perfiles completos",
    desc: "Cada cuidador completa su perfil y sus servicios antes de aparecer en la búsqueda.",
  },
  {
    icon: MessageCircle,
    title: "Chat con el cuidador",
    desc: "Con la solicitud se abre un chat para coordinar todo antes del servicio.",
  },
  {
    icon: Star,
    title: "Reseñas y perfiles transparentes",
    desc: "Solo dueños con reservas completadas pueden dejar una reseña.",
  },
  {
    icon: Headphones,
    title: "Soporte ante imprevistos",
    desc: "Nuestro equipo responde consultas por email y a través del widget de Feedback.",
  },
];

export function TrustSection() {
  return (
    <section id="seguridad" className="bg-pp-bg py-20 sm:py-28 overflow-hidden">
      <div className="mx-auto max-w-[1200px] px-6 lg:px-8">
        <div className="grid lg:grid-cols-2 gap-12 lg:gap-20 items-center">
          {/* Image */}
          <div className="relative order-2 lg:order-1">
            <div className="rounded-3xl overflow-hidden shadow-2xl">
              <img
                src={IMAGES.trust}
                alt="Cuidador con mascota"
                width={560}
                height={500}
                className="w-full aspect-[5/4] object-cover"
              />
            </div>
            {/* Guarantee badge */}
            <div className="absolute -bottom-5 -right-4 bg-white rounded-2xl shadow-xl border border-pp-border px-5 py-3.5 flex items-center gap-3.5">
              <div className="bg-pp-green rounded-xl p-2.5">
                <BadgePercent className="w-5 h-5 text-white" />
              </div>
              <div>
                <p className="text-xs text-pp-muted leading-none mb-0.5">Hoy PawPal no cobra comisión:</p>
                <p className="font-bold text-pp-text text-sm">el cuidador cobra el 100 %.</p>
              </div>
            </div>
            {/* Decorative blob */}
            <div className="absolute -top-8 -left-8 w-32 h-32 bg-pp-mint rounded-full blur-2xl opacity-60 -z-10" />
          </div>

          {/* Content */}
          <div className="order-1 lg:order-2 space-y-8">
            <div>
              <span className="inline-block bg-pp-mint text-pp-green text-xs font-bold uppercase tracking-widest px-4 py-1.5 rounded-full mb-5">
                Seguridad
              </span>
              <h2
                className="text-3xl sm:text-4xl lg:text-5xl text-pp-text tracking-tight leading-tight"
                style={{ fontFamily: "'Instrument Serif', serif" }}
              >
                Tranquilidad en
                <br />
                cada reserva.
              </h2>
              <p className="mt-4 text-pp-muted text-lg leading-relaxed">
                Tomamos la seguridad de tu mascota muy en serio. Antes de reservar podés ver el perfil, los servicios y las reseñas de cada cuidador.
              </p>
            </div>

            <ul className="space-y-4">
              {bullets.map(({ icon: Icon, title, desc }) => (
                <li
                  key={title}
                  className="flex gap-4 p-4 rounded-2xl bg-white border border-pp-border/60 hover:border-pp-green/30 hover:shadow-sm transition-all"
                >
                  <div className="bg-pp-green rounded-xl p-2.5 shrink-0 h-fit">
                    <Icon className="w-4 h-4 text-white" />
                  </div>
                  <div>
                    <h4 className="font-bold text-pp-text text-[15px]">{title}</h4>
                    <p className="text-pp-muted text-sm mt-0.5 leading-snug">{desc}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
