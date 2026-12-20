import { Star } from "lucide-react";

const testimonials = [
  {
    name: "Carolina Paz",
    city: "Buenos Aires",
    pet: "Toby, Golden Retriever",
    quote: "Encontrar a alguien de confianza para Toby siempre fue un reto. Con PawPal encontré a Carlos, quien lo cuida como si fuera suyo. Las fotos diarias me dan mucha paz.",
    rating: 5,
    initials: "CP",
    color: "bg-emerald-100 text-emerald-700",
  },
  {
    name: "Mateo Rossi",
    city: "Buenos Aires",
    pet: "Luna, Gata Siamesa",
    quote: "Excelente servicio de visitas a domicilio. María fue muy puntual y cariñosa con Luna. El proceso de reserva fue super sencillo y seguro.",
    rating: 5,
    initials: "MR",
    color: "bg-amber-100 text-amber-700",
  },
  {
    name: "Valentina Sosa",
    city: "Montevideo",
    pet: "Bruno, Bulldog Francés",
    quote: "PawPal cambió mi vida. Ahora puedo viajar sabiendo que Bruno está feliz y bien cuidado. La verificación de cuidadores me da mucha confianza.",
    rating: 5,
    initials: "VS",
    color: "bg-violet-100 text-violet-700",
  },
];

export function Testimonials() {
  return (
    <section className="py-20 sm:py-28 bg-white">
      <div className="mx-auto max-w-[1200px] px-6 lg:px-8">
        <div className="text-center mb-14">
          <span className="inline-block bg-amber-100 text-amber-700 text-xs font-bold uppercase tracking-widest px-4 py-1.5 rounded-full mb-5">
            Testimonios
          </span>
          <h2
            className="text-3xl sm:text-4xl lg:text-5xl text-pp-text tracking-tight"
            style={{ fontFamily: "'Instrument Serif', serif" }}
          >
            Lo que dicen los dueños
          </h2>
          <p className="text-pp-muted text-lg mt-4 max-w-xl mx-auto">
            Miles de familias en Argentina y Uruguay ya confían en PawPal.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-6 lg:gap-8">
          {testimonials.map((t, i) => (
            <div
              key={i}
              className="relative p-7 rounded-3xl bg-gradient-to-b from-white to-gray-50/50 border border-pp-border hover:border-pp-green/20 hover:shadow-lg transition-all duration-300 group"
            >
              {/* Stars */}
              <div className="flex gap-0.5 mb-5">
                {[...Array(t.rating)].map((_, j) => (
                  <Star key={j} className="w-4 h-4 fill-amber-400 text-amber-400" />
                ))}
              </div>

              {/* Quote */}
              <p className="text-pp-text leading-relaxed text-[15px] mb-7">
                "{t.quote}"
              </p>

              {/* Author */}
              <div className="flex items-center gap-3.5 pt-5 border-t border-pp-border/60">
                <div className={`w-11 h-11 rounded-full ${t.color} flex items-center justify-center font-bold text-sm`}>
                  {t.initials}
                </div>
                <div>
                  <p className="font-bold text-pp-text text-sm">{t.name}</p>
                  <p className="text-xs text-pp-muted">{t.pet} · {t.city}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
