import { useEffect, useRef } from "react";
import { useNavigate } from "react-router";
import { useConvexAuth, useMutation } from "convex/react";
import { api } from "@convex/api";
import type { Id } from "@convex/dataModel";
import { toast } from "sonner";
import { PawLoaderFullscreen } from "@/components/ui/paw-loader";
import { useCurrentUser } from "@/hooks/use-current-user";
import { withAuthRetry } from "@/lib/complete-signup";
import { borrarPendiente, leerPendiente, primerNombre } from "@/lib/pendiente";
import { TEXTOS as TEXTOS_CONCURSO } from "@/lib/mascota-verano";

/**
 * Después de crear la cuenta (o entrar) termina lo que la persona quiso hacer sin cuenta en el perfil de un cuidador:
 * abre el chat con ese cuidador con el mensaje que había escrito, o lo guarda en favoritos (23/11, ítem 1, DUENO-1).
 * La mascota del verano (21/12 al 31/1): deja el voto que quiso dar sin cuenta, o lleva a anotar a su mascota.
 */
export default function ContinuarPage() {
  const navigate = useNavigate();
  const { isAuthenticated, isLoading: authLoading } = useConvexAuth();
  const { user } = useCurrentUser();
  const abrirChat = useMutation(api.messages.getOrCreateConversationId);
  const guardarFavorito = useMutation(api.favorites.addFavorite);
  const votar = useMutation(api.mascotaVerano.votar);
  const hecho = useRef(false);

  useEffect(() => {
    if (hecho.current || authLoading) return;
    const p = leerPendiente();
    if (!p) {
      hecho.current = true;
      navigate("/explorar", { replace: true });
      return;
    }
    if (!isAuthenticated) {
      hecho.current = true;
      navigate("/signup/owner", { replace: true });
      return;
    }
    if (!user) return; // la sesión está, falta el usuario: un momento
    hecho.current = true;
    const nombre = primerNombre(p.nombre);
    if (p.tipo === "anotar") {
      borrarPendiente();
      navigate("/owner/pets?concurso=1", { replace: true });
      return;
    }
    if (p.tipo === "votar") {
      const volver = p.volver ?? `/m/${p.mascotaId}`;
      (async () => {
        try {
          const r = await withAuthRetry(() => votar({ id: String(p.mascotaId) }), 4);
          const nombre = p.nombre ?? "esta mascota";
          toast.success(
            (r as any).enRevision
              ? TEXTOS_CONCURSO.enRevision(nombre)
              : r.yaVotaste
                ? `Ya habías votado a ${nombre}`
                : `¡Votaste a ${nombre}!`
          );
        } catch (e: any) {
          toast.error(e?.data ?? "No pudimos guardar tu voto. Probá de nuevo desde su página.");
        }
        borrarPendiente();
        navigate(volver, { replace: true });
      })();
      return;
    }
    (async () => {
      try {
        if (p.tipo === "escribir") {
          const convId = await withAuthRetry(() => abrirChat({ otherUserId: p.sitterId as Id<"users"> }), 4);
          borrarPendiente();
          navigate(`/messages/${convId}`, { replace: true, state: { borrador: p.texto ?? "" } });
        } else {
          try {
            await withAuthRetry(() => guardarFavorito({ ownerId: user._id as Id<"users">, sitterId: p.sitterId as Id<"users"> }), 4);
          } catch (e) {
            // Ya estaba guardado: está bien igual
            if (!String(e instanceof Error ? e.message : e).includes("ya está en tus favoritos")) throw e;
          }
          borrarPendiente();
          toast.success(nombre ? `Guardaste a ${nombre} en tus favoritos` : "Guardado en tus favoritos");
          navigate(p.volver ?? `/sitter/${p.sitterId}`, { replace: true });
        }
      } catch {
        borrarPendiente();
        toast.error(p.tipo === "escribir" ? "No pudimos abrir el chat. Probá de nuevo desde su perfil." : "No pudimos guardar el favorito. Probá de nuevo.");
        navigate(`/sitter/${p.sitterId}`, { replace: true });
      }
    })();
  }, [authLoading, isAuthenticated, user, navigate, abrirChat, guardarFavorito, votar]);

  return <PawLoaderFullscreen message="Un momento..." />;
}
