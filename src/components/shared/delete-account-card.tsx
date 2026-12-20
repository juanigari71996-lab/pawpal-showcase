import { useMutation } from "convex/react";
import { api } from "@convex/api";
import { useAuthActions } from "@convex-dev/auth/react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

// "Zona de peligro": borra la cuenta, cierra la sesión en todos lados y saca al usuario de la app.
// Está en el perfil de cliente y en el de cuidador (un usuario solo cuidador también tiene que poder borrarse).
export function DeleteAccountCard() {
  const deleteMyAccount = useMutation(api.users.deleteMyAccount);
  const { signOut } = useAuthActions();
  const navigate = useNavigate();

  return (
    <Card className="rounded-2xl border border-rose-100">
      <CardHeader className="pb-3">
        <CardTitle className="text-rose-600 text-base font-bold">Zona de peligro</CardTitle>
        <CardDescription className="text-pp-muted text-sm">
          Estas acciones son permanentes y no se pueden deshacer.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button
          variant="outline"
          className="border-rose-200 text-rose-600 hover:bg-rose-50 hover:border-rose-300 rounded-full font-semibold text-sm px-5"
          onClick={async () => {
            if (!window.confirm("¿Seguro? Se borran tu perfil, tus mascotas y tus datos, y se cierra tu sesión en todos tus dispositivos. No se puede deshacer. Si más adelante querés volver, te podés registrar de nuevo con el mismo email.")) return;
            try {
              await deleteMyAccount({});
            } catch (e) {
              toast.error(e instanceof Error ? e.message : "No pudimos eliminar la cuenta");
              return;
            }
            await signOut();
            try { localStorage.removeItem("pawpal_active_mode"); } catch {}
            toast.success("Cuenta eliminada");
            navigate("/", { replace: true });
          }}
        >
          Eliminar mi cuenta
        </Button>
      </CardContent>
    </Card>
  );
}
