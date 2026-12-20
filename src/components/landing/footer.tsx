import { Instagram, Twitter, Facebook } from "lucide-react";
import { Link } from "react-router";
import { PawLogo } from "@/components/shared/paw-logo";

export function Footer() {
  return (
    <footer className="bg-pp-bg pt-20 pb-10 border-t border-pp-border">
      <div className="mx-auto max-w-[1200px] px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-12 mb-16">
          <div className="col-span-1">
            <div className="mb-5">
              <PawLogo size="sm" linkTo="/" className="text-pp-text" />
            </div>
            <p className="text-pp-muted text-sm leading-relaxed mb-6">
              Cuidado de mascotas con personas de tu barrio en Argentina y Uruguay.
            </p>
            <div className="flex gap-3">
              {[Instagram, Twitter, Facebook].map((Icon, i) => (
                <span
                  key={i}
                  className="w-9 h-9 rounded-full bg-white border border-pp-border flex items-center justify-center text-pp-muted/40"
                >
                  <Icon className="w-4 h-4" />
                </span>
              ))}
            </div>
          </div>

          <div>
            <h4 className="font-bold text-pp-text text-sm mb-5">Compañía</h4>
            <ul className="space-y-3 text-sm text-pp-muted">
              <li><Link to="/como-funciona" className="hover:text-pp-green transition-colors">Cómo funciona</Link></li>
              <li><Link to="/seguridad" className="hover:text-pp-green transition-colors">Seguridad</Link></li>
              <li><Link to="/help" className="hover:text-pp-green transition-colors">Preguntas frecuentes</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="font-bold text-pp-text text-sm mb-5">Servicios</h4>
            <ul className="space-y-3 text-sm text-pp-muted">
              <li><Link to="/search" className="hover:text-pp-green transition-colors">Paseo de perros</Link></li>
              <li><Link to="/search" className="hover:text-pp-green transition-colors">Cuidado en casa</Link></li>
              <li><Link to="/search" className="hover:text-pp-green transition-colors">Guardería</Link></li>
              <li><Link to="/search" className="hover:text-pp-green transition-colors">Visitas</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="font-bold text-pp-text text-sm mb-5">Ayuda</h4>
            <ul className="space-y-3 text-sm text-pp-muted">
              <li><Link to="/help" className="hover:text-pp-green transition-colors">Centro de ayuda</Link></li>
              <li><Link to="/terms" className="hover:text-pp-green transition-colors">Términos y condiciones</Link></li>
              <li><Link to="/privacy" className="hover:text-pp-green transition-colors">Privacidad</Link></li>
              <li><Link to="/cancellation-policy" className="hover:text-pp-green transition-colors">Cancelaciones</Link></li>
            </ul>
          </div>
        </div>

        <div className="pt-8 border-t border-pp-border flex flex-col md:flex-row justify-between items-center gap-4">
          <p className="text-pp-muted text-xs">
            © 2026 PawPal. Todos los derechos reservados. Hecho con ❤️ para las mascotas de Sudamérica.
          </p>
          <p className="text-xs text-pp-muted">Buenos Aires · Montevideo</p>
        </div>
      </div>
    </footer>
  );
}
