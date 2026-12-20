import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Clock, Calendar, Check, X, Info } from "lucide-react";
import { useCurrency } from "@/lib/currency-context";
import { PetRatingsSummary } from "@/components/sitter/pet-ratings-summary";
import { Id } from "@convex/dataModel";
import { describirMascota } from "@/lib/mascotas";

interface BookingRequest {
  id: string;
  owner: string;
  pets: { _id: string; name: string; type: string; size?: string }[];
  service: string;
  date: string;
  time: string;
  price: number;
  currency?: string;
  /** Las solicitudes vencen solas cuando llega la fecha de inicio sin respuesta */
  respondBy: string;
}

interface BookingRequestCardProps {
  request: BookingRequest;
  onAccept?: (id: string) => void;
  onDecline?: (id: string) => void;
}

export function BookingRequestCard({ request, onAccept, onDecline }: BookingRequestCardProps) {
  const { convertPrice } = useCurrency();
  return (
    <Card className="overflow-hidden border-l-4 border-l-amber-400 rounded-2xl border border-pp-border shadow-sm">
      <CardHeader className="pb-2">
        <div className="flex justify-between items-start">
          <div className="flex items-center gap-3">
            <Avatar>
              <AvatarFallback className="bg-pp-mint text-pp-green">
                {request.owner.split(" ").map(n => n[0]).join("")}
              </AvatarFallback>
            </Avatar>
            <div>
              <h4 className="font-semibold text-sm">{request.owner}</h4>
              <p className="text-xs text-pp-muted">Solicitud de {request.service}</p>
            </div>
          </div>
          {request.respondBy && (
            <Badge variant="outline" className="text-amber-600 border-amber-200 bg-amber-50 flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {request.respondBy}
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="pb-4">
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div className="flex items-center gap-2 text-pp-muted">
            <Calendar className="w-4 h-4 text-pp-green" />
            <span>{request.date}</span>
          </div>
          <div className="flex items-center gap-2 text-pp-muted">
            <Clock className="w-4 h-4 text-pp-green" />
            <span>{request.time}</span>
          </div>
          {request.pets.map((pet) => (
            <div key={pet._id} className="col-span-2 space-y-1.5">
              <div className="flex items-center gap-2 text-pp-muted">
                <Info className="w-4 h-4 text-pp-green" />
                <span>Mascota: {pet.name}{describirMascota(pet.type, pet.size) ? ` (${describirMascota(pet.type, pet.size)})` : ""}</span>
              </div>
              <div className="pl-6">
                <PetRatingsSummary petId={pet._id as Id<"pets">} />
              </div>
            </div>
          ))}
        </div>
        <div className="mt-4 p-2 bg-pp-bg rounded-xl flex justify-between items-center">
          <span className="text-xs font-medium text-pp-muted uppercase tracking-wider">Pago estimado</span>
          <span className="text-lg font-bold text-pp-green">{convertPrice(request.price, request.currency === "UYU" ? "UYU" : "ARS")}</span>
        </div>
      </CardContent>
      <CardFooter className="grid grid-cols-2 gap-2 pt-0">
        <Button 
          variant="outline" 
          className="w-full border-red-200 text-red-600 hover:bg-red-50"
          onClick={() => onDecline?.(request.id)}
        >
          <X className="w-4 h-4 mr-2" />
          Rechazar
        </Button>
        <Button 
          className="w-full bg-pp-green hover:bg-pp-dark"
          onClick={() => onAccept?.(request.id)}
        >
          <Check className="w-4 h-4 mr-2" />
          Aceptar
        </Button>
      </CardFooter>
    </Card>
  );
}
