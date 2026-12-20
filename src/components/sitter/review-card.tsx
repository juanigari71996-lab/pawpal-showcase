import { Star } from "lucide-react";

interface ReviewCardProps {
  author: string;
  rating: number;
  date: string;
  text: string;
  petName: string;
}

// Ítem 9 (23/11, DUENO-21): en el perfil público, nombre e inicial del apellido ("Martina G."), no el apellido completo
function nombreCorto(nombre: string) {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  if (partes.length < 2) return partes[0] ?? nombre;
  return `${partes[0]} ${partes[partes.length - 1][0].toUpperCase()}.`;
}

export function ReviewCard({ author, rating, date, text, petName }: ReviewCardProps) {
  const nombre = nombreCorto(author || "Dueño");
  return (
    <div className="p-5 rounded-2xl bg-pp-bg border border-pp-border/40">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-pp-green/10 flex items-center justify-center">
            <span className="text-sm font-bold text-pp-green">{nombre[0]}</span>
          </div>
          <div>
            <p className="font-bold text-pp-text text-sm">{nombre}</p>
            <p className="text-xs text-pp-muted">{petName ? `Dueño de ${petName}` : "Dueño"}</p>
          </div>
        </div>
        <div className="flex items-center gap-0.5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Star
              key={i}
              className={`w-3.5 h-3.5 ${
                i < rating ? "text-amber-500 fill-amber-500" : "text-gray-200"
              }`}
            />
          ))}
        </div>
      </div>
      <p className="text-sm text-pp-text/80 leading-relaxed mb-2">{text}</p>
      <p className="text-xs text-pp-muted">{date}</p>
    </div>
  );
}
