import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { useFormatPriceIn } from "@/lib/currency-context";
import { Heart, MessageCircle, XCircle, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useQuery, useMutation } from "convex/react";
import { api } from "@convex/api";
import { useAuthenticatedUser } from "@/lib/mock-user";
import { toast } from "sonner";
import { Id } from "@convex/dataModel";

interface BookingSidebarProps {
  services: { _id?: string; name: string; price: number; basePrice?: number; duration: string }[];
  sitterId: string;
  isAvailable?: boolean;
  /** Currency the sitter charges in (ARS or UYU) */
  currency?: string;
}

export function BookingSidebar({ services, sitterId, isAvailable = true, currency }: BookingSidebarProps) {
  const navigate = useNavigate();
  const { userId, isOwner, isAuthenticated } = useAuthenticatedUser();
  const formatPrice = useFormatPriceIn(currency);

  // Se elige por posición: varias modalidades pueden tener el mismo nombre ("Paseo" de 30 min y de 1 hora, hallazgo #50)
  const [selectedService, setSelectedService] = useState<string>(services.length ? "0" : "");
  const [isTogglingFavorite, setIsTogglingFavorite] = useState(false);

  const isFavorite = useQuery(
    api.favorites.isFavorite,
    userId && isOwner && sitterId
      ? { ownerId: userId, sitterId: sitterId as Id<"users"> }
      : "skip"
  );
  const addFavorite = useMutation(api.favorites.addFavorite);
  const removeFavorite = useMutation(api.favorites.removeFavorite);
  const getOrCreateConversation = useMutation(api.messages.getOrCreateConversationId);

  const currentService = selectedService !== "" ? services[Number(selectedService)] : undefined;
  const displayPrice = (currentService as any)?.basePrice ?? (currentService as any)?.price ?? 0;
  const unidad = /noche/i.test(currentService?.duration ?? "") ? "por noche" : /d[ií]a/i.test(currentService?.duration ?? "") ? "por día" : "por servicio";
  const etiqueta = (s: { name: string; duration: string }) => (s.duration ? `${s.name} · ${s.duration}` : s.name);

  const handleMessage = async () => {
    if (!isAuthenticated) { toast.error("Iniciá sesión para enviar mensajes"); navigate("/login"); return; }
    try {
      const convId = await getOrCreateConversation({ otherUserId: sitterId as Id<"users"> });
      navigate(`/messages/${convId}`);
    } catch { navigate("/messages"); }
  };

  const handleToggleFavorite = async () => {
    if (!isAuthenticated) { toast.error("Iniciá sesión para guardar favoritos"); navigate("/login"); return; }
    if (!userId || !sitterId || isTogglingFavorite) return;
    setIsTogglingFavorite(true);
    try {
      if (isFavorite) {
        await removeFavorite({ ownerId: userId, sitterId: sitterId as Id<"users"> });
        toast.success("Eliminado de favoritos");
      } else {
        await addFavorite({ ownerId: userId, sitterId: sitterId as Id<"users"> });
        toast.success("Agregado a favoritos");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error al actualizar favoritos");
    } finally { setIsTogglingFavorite(false); }
  };

  return (
    <div className="sticky top-20 bg-white rounded-3xl border border-pp-border/60 shadow-lg overflow-hidden">
      {/* Header */}
      <div className="bg-gradient-to-r from-pp-green to-emerald-700 px-6 py-5 text-white">
        <p className="text-sm text-white/70">{currentService ? etiqueta(currentService) : "Precio"}</p>
        <p className="text-3xl font-black">{formatPrice(displayPrice)}</p>
        <p className="text-sm text-white/60 mt-0.5">{unidad}</p>
      </div>

      <div className="p-5 space-y-4">
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-pp-muted uppercase tracking-wider">Servicio</label>
          <Select value={selectedService} onValueChange={setSelectedService}>
            <SelectTrigger className="w-full rounded-xl h-11 border-pp-border/60">
              <SelectValue placeholder="Elegí un servicio" />
            </SelectTrigger>
            <SelectContent>
              {services.map((service, i) => (
                <SelectItem key={service._id ?? i} value={String(i)}>
                  {etiqueta(service)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="pt-2 space-y-2.5">
          {isAvailable ? (
            <Button className="w-full bg-pp-green hover:bg-pp-dark h-12 text-base font-bold rounded-xl shadow-md shadow-pp-green/15" asChild>
              <Link to={currentService?._id ? `/book/${sitterId}?servicio=${currentService._id}` : `/book/${sitterId}`}>Reservar ahora</Link>
            </Button>
          ) : (
            <div className="w-full h-12 flex items-center justify-center gap-2 rounded-xl bg-gray-100 text-gray-400 font-semibold text-sm">
              <XCircle className="w-4 h-4" /> No disponible
            </div>
          )}
          <Button variant="outline" className="w-full border-pp-border/60 text-pp-green hover:bg-pp-mint h-11 rounded-xl" onClick={handleMessage}>
            <MessageCircle className="w-4 h-4 mr-2" /> Enviar mensaje
          </Button>
          <Button
            variant="ghost"
            className={cn(
              "w-full h-10 rounded-xl",
              isFavorite ? "text-rose-500 hover:text-rose-600 hover:bg-rose-50" : "text-pp-muted hover:text-rose-500 hover:bg-rose-50"
            )}
            onClick={handleToggleFavorite}
            disabled={isTogglingFavorite}
          >
            <Heart className={cn("w-4 h-4 mr-2", isFavorite && "fill-current")} />
            {isFavorite ? "En favoritos" : "Guardar favorito"}
          </Button>
        </div>

        <div className="bg-pp-bg rounded-xl p-3.5 flex gap-3 items-start">
          <ShieldCheck className="w-4 h-4 text-pp-green mt-0.5 shrink-0" />
          <p className="text-xs text-pp-muted leading-relaxed">
            Le pagás directo al cuidador. Podés cancelar desde Mis reservas mientras no haya empezado el servicio.
          </p>
        </div>
      </div>
    </div>
  );
}
