import { useEffect, useState } from "react";
import { useNavigate, Link, useLocation } from "react-router";
import { useCargandoSesion } from "@/hooks/use-cargando-sesion";
import { useCurrentUser, saveDeviceMode } from "@/hooks/use-current-user";
import { useMutation } from "convex/react";
import { api } from "@convex/api";
import { Button } from "@/components/ui/button";
import { UserRound, PawPrint, Calendar, Loader2, Shield } from "lucide-react";
import { PawLogo } from "@/components/shared/paw-logo";
import { toast } from "sonner";

export default function BecomeOwnerPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isLoading, allRoles } = useCurrentUser();
  // Ítem 24 (23/11): con sesión guardada, el primer user puede llegar en null; se espera antes de mandar a /login
  const cargando = useCargandoSesion(!!user, isLoading);
  const addRoleToUser = useMutation(api.authFunctions.addRoleToUser);
  const switchActiveMode = useMutation(api.users.switchActiveMode);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isLoading && user && allRoles.includes("owner")) {
      navigate("/owner/dashboard", { replace: true });
    }
  }, [user, isLoading, allRoles, navigate]);

  useEffect(() => {
    if (!cargando && !user) {
      navigate("/login", { replace: true, state: { from: location } });
    }
  }, [user, cargando, navigate, location]);

  const handleActivate = async () => {
    setIsSubmitting(true);
    try {
      await addRoleToUser({ role: "owner" });
      // Recién activado: la cuenta pasa a modo cliente en este dispositivo (y el servidor también lo guarda, #56)
      if (user) saveDeviceMode(String(user._id), "owner");
      await switchActiveMode({ mode: "owner" }).catch(() => {});
      toast.success("¡Modo Cliente activado! Ahora podés buscar cuidadores y gestionar tus mascotas.");
      navigate("/explorar", { replace: true });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error al activar el modo Cliente");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (cargando || !user) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-pp-bg">
        <Loader2 className="h-8 w-8 animate-spin text-pp-green" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-pp-bg">
      {/* Navbar */}
      <nav className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-pp-border">
        <div className="mx-auto max-w-[1200px] px-6 h-16 flex items-center justify-between">
          <PawLogo size="sm" linkTo="/" className="text-pp-text" />
          <Button variant="ghost" size="sm" asChild className="text-pp-muted hover:text-pp-green rounded-full">
            <Link to="/">← Volver al dashboard</Link>
          </Button>
        </div>
      </nav>

      <main className="mx-auto max-w-lg px-6 py-16">
        <div className="text-center mb-10">
          <div className="inline-flex items-center justify-center bg-pp-mint rounded-2xl p-4 mb-5">
            <UserRound className="h-10 w-10 text-pp-green" />
          </div>
          <h1 className="text-3xl font-extrabold text-pp-text mb-3">
            Activar modo Cliente
          </h1>
          <p className="text-pp-muted text-lg">
            Seguís siendo Cuidador. Solo estamos habilitando también el perfil de Cliente en tu misma cuenta.
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-pp-border shadow-sm p-8 space-y-6">
          <h2 className="font-bold text-pp-text">Con el modo Cliente podés:</h2>
          <ul className="space-y-3">
            {[
              { icon: PawPrint, label: "Registrar tus mascotas y su información de salud" },
              { icon: Calendar, label: "Reservar servicios con otros cuidadores" },
              { icon: Shield, label: "Calificar cuidadores después de cada reserva" },
            ].map(({ icon: Icon, label }) => (
              <li key={label} className="flex items-center gap-3">
                <div className="bg-pp-mint rounded-lg p-2 shrink-0">
                  <Icon className="h-4 w-4 text-pp-green" />
                </div>
                <span className="text-sm text-pp-text">{label}</span>
              </li>
            ))}
          </ul>

          <Button
            className="w-full bg-pp-green hover:bg-pp-dark text-white rounded-full h-12 font-semibold gap-2"
            onClick={handleActivate}
            disabled={isSubmitting}
          >
            {isSubmitting ? (
              <><Loader2 className="h-4 w-4 animate-spin" /> Activando...</>
            ) : (
              "Activar modo Cliente"
            )}
          </Button>
        </div>
      </main>
    </div>
  );
}
