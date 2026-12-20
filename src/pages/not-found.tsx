import { Link } from "react-router";
import { Button } from "@/components/ui/button";

export default function NotFoundPage() {
  return (
    <div className="min-h-screen bg-pp-bg flex flex-col items-center justify-center px-6 text-center">
      <div className="text-8xl mb-4 animate-bounce select-none">🐶</div>
      <h1 className="text-6xl font-extrabold text-pp-text mb-3">404</h1>
      <h2 className="text-2xl font-bold text-pp-text mb-3">
        ¡Ups! Este hueso no existe... 🦴
      </h2>
      <p className="text-pp-muted max-w-sm mb-2 leading-relaxed">
        Esta página salió a pasear y no volvió. No te preocupes, tus mascotas están bien.
      </p>
      <p className="text-pp-muted/60 text-sm mb-8">
        (El perro se comió la URL 🐾)
      </p>
      <div className="flex gap-3">
        <Button asChild className="bg-pp-green hover:bg-pp-dark text-white rounded-full px-6">
          <Link to="/">Volver al inicio</Link>
        </Button>
        <Button asChild variant="outline" className="rounded-full px-6 border-pp-border">
          <Link to="/search">Buscar cuidadores</Link>
        </Button>
      </div>
    </div>
  );
}
