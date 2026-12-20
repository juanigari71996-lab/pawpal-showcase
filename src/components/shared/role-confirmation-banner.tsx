import { Link, useLocation } from "react-router"
import { X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useMutation } from "convex/react"
import { api } from "@convex/api"
import { useCurrentUser } from "@/hooks/use-current-user"

export function RoleConfirmationBanner() {
  const { user } = useCurrentUser()
  const { pathname } = useLocation()
  const dismiss = useMutation(api.authFunctions.dismissRoleConfirmation)

  if (!user || !(user as any).needsRoleConfirmation) return null
  // En Explorar la tarjeta de la mascota ya pregunta "¿Buscás cuidador o sos cuidador?" (08/12)
  if (pathname === "/explorar") return null

  const handleDismiss = async () => {
    try {
      await dismiss()
    } catch {
      // Silently fail — banner will reappear on next load if mutation fails
    }
  }

  return (
    <div className="bg-pp-mint/30 border-b border-pp-green/20 px-4 py-3">
      <div className="flex items-center justify-between max-w-7xl mx-auto">
        <p className="text-sm text-pp-text">
          ¿Sos cuidador?{" "}
          <Link
            to="/become-sitter"
            className="font-semibold text-pp-green hover:underline"
          >
            Activá tu perfil de cuidador
          </Link>
        </p>
        <Button
          variant="ghost"
          size="sm"
          onClick={handleDismiss}
          className="h-8 w-8 p-0 text-pp-muted hover:text-pp-text"
          aria-label="Descartar"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}
