import { PawLogo } from "@/components/shared/paw-logo";
import { Link } from "react-router";
import { Trash2 } from "lucide-react";

export default function EliminarCuentaPage() {
  return (
    <div className="min-h-screen bg-white" style={{ fontFamily: "var(--pw-font)" }}>
      <header className="border-b border-pp-border bg-white sticky top-0 z-10">
        <div className="max-w-2xl mx-auto px-6 py-4 flex items-center gap-3">
          <PawLogo size="sm" linkTo="/" className="text-pp-text" />
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-6 py-12">
        <div className="flex items-center gap-3 mb-6">
          <div className="bg-red-50 rounded-xl p-2.5">
            <Trash2 className="h-5 w-5 text-red-500" />
          </div>
          <h1 className="text-2xl font-medium tracking-tight text-pp-text">Eliminar mi cuenta</h1>
        </div>

        <div className="space-y-6 text-[15px] text-pp-muted leading-relaxed">
          <p>
            Si querés eliminar tu cuenta de PawPal y todos tus datos personales, tenés dos opciones:
          </p>

          <div className="border border-pp-border rounded-2xl p-5 space-y-3">
            <h2 className="text-base font-medium text-pp-text">Opción 1: Desde la app o la web</h2>
            <ol className="list-decimal pl-5 space-y-1">
              <li>Iniciá sesión en <a href="https://pawpal.lat/login" className="text-pp-green underline">pawpal.lat</a> o en la app.</li>
              <li>Andá a tu perfil (icono de perfil abajo a la derecha).</li>
              <li>Bajá hasta "Zona de peligro" y tocá "Eliminar mi cuenta".</li>
              <li>Confirmá la eliminación.</li>
            </ol>
          </div>

          <div className="border border-pp-border rounded-2xl p-5 space-y-3">
            <h2 className="text-base font-medium text-pp-text">Opción 2: Por email</h2>
            <p>
              Si no podés acceder a tu cuenta, enviá un email a{" "}
              <a href="mailto:soporte@pawpal.lat" className="text-pp-green underline">soporte@pawpal.lat</a>{" "}
              con el asunto "Eliminar cuenta" e incluí el email con el que te registraste.
              Procesamos la solicitud en un plazo máximo de 72 horas.
            </p>
          </div>

          <div className="border border-pp-border rounded-2xl p-5 space-y-3">
            <h2 className="text-base font-medium text-pp-text">Si nos escribiste por Instagram</h2>
            <p>
              Guardamos los mensajes que mandás a @pawpal.lat para responderte. Para borrarlos, enviá un email a{" "}
              <a href="mailto:soporte@pawpal.lat" className="text-pp-green underline">soporte@pawpal.lat</a>{" "}
              con tu usuario de Instagram, o escribinos "borrar mis datos" por DM. Los borramos en un plazo máximo de 72 horas.
            </p>
          </div>

          <div className="space-y-3">
            <h2 className="text-base font-medium text-pp-text">¿Qué se elimina?</h2>
            <ul className="list-disc pl-5 space-y-1">
              <li>Tu perfil, fotos y datos personales (nombre, email, teléfono).</li>
              <li>Tus mascotas y sus fotos.</li>
              <li>Fotos de verificación de identidad (DNI y selfie).</li>
              <li>Servicios publicados (si sos cuidador).</li>
              <li>Favoritos, notificaciones y tokens de push.</li>
              <li>Solicitudes de negocio.</li>
            </ul>
          </div>

          <div className="space-y-3">
            <h2 className="text-base font-medium text-pp-text">¿Qué se conserva de forma anónima?</h2>
            <ul className="list-disc pl-5 space-y-1">
              <li>Historial de reservas (anonimizado, sin tu nombre ni datos de contacto — requerido por normativa contable).</li>
              <li>Conversaciones existentes (el otro participante conserva su copia).</li>
            </ul>
          </div>

          <p className="text-sm text-pp-muted">
            La eliminación es irreversible. Si tenés reservas activas, te recomendamos cancelarlas antes de eliminar tu cuenta.
          </p>
        </div>

        <div className="mt-10 pt-6 border-t border-pp-border">
          <p className="text-xs text-pp-muted">
            Para más información, consultá nuestra{" "}
            <Link to="/privacy" className="text-pp-green underline">Política de Privacidad</Link>.
          </p>
        </div>
      </main>
    </div>
  );
}
