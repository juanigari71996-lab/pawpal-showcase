import { ChevronLeft, ChevronRight, Calendar, Clock, PawPrint, Info, Moon, Star } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { useBookingStore } from '@/stores/booking-store'
import { useFormatPriceIn } from '@/lib/currency-context'
import { currencyForCity } from '@/lib/cities'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { useQuery } from 'convex/react'
import { api } from '@convex/api'
import { useAuthenticatedUser } from '@/lib/mock-user'
import { Link } from 'react-router'
import { bookingModeForService } from '@/lib/services-config'

export function BookingSummary({ embedded = false }: { embedded?: boolean } = {}) {
  const {
    sitter, selectedService, selectedDate, checkOutDate, nights,
    selectedTime, selectedPets, specialInstructions,
    basePrice, additionalPetFee, platformFee, totalPrice, setStep,
    termsAccepted, setTermsAccepted,
  } = useBookingStore()

  const formatPrice = useFormatPriceIn(currencyForCity(sitter?.user?.city))
  const agreed = termsAccepted
  const setAgreed = setTermsAccepted
  const { userId } = useAuthenticatedUser()

  const petsData = useQuery(api.pets.getPetsByOwner, userId ? { ownerId: userId } : "skip")
  const selectedPetDetails = petsData?.filter(p => selectedPets.includes(p._id)) ?? []

  if (!sitter || !selectedService || !selectedDate) return null
  const mode = bookingModeForService(selectedService as any)
  const isBoarding = mode === "date_range"
  const isFullDay = mode === "full_day"
  if (isBoarding && !checkOutDate) return null

  const pricePerNight = (selectedService as any).basePrice ?? (selectedService as any).price ?? 0

  return (
    <div className="space-y-6">
      <h2
        className="text-xl font-bold text-pp-text tracking-tight"
      >
        Resumen de tu reserva
      </h2>

      {/* Receipt card */}
      <div className="bg-white rounded-2xl border border-pp-border/60 overflow-hidden">
        {/* Sitter header */}
        <div className="p-4 bg-gradient-to-r from-pp-green to-emerald-700 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-white/20 overflow-hidden shrink-0">
            {sitter.user.avatarUrl ? (
              <img src={sitter.user.avatarUrl} alt={sitter.user.name} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-white font-bold">
                {sitter.user.name.charAt(0)}
              </div>
            )}
          </div>
          <div className="text-white min-w-0">
            <h3 className="font-bold truncate">{sitter.user.name}</h3>
            <div className="flex items-center gap-1 text-white/70 text-sm">
              {/* Sin reseñas no hay estrellas: "★ 0.0" parecía una mala nota (23/11, DUENO-19) */}
              {(sitter.profile as any).reviewCount > 0 ? (
                <>
                  <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                  <span>{sitter.profile.rating.toFixed(1)}</span>
                </>
              ) : (
                <span>Nuevo en PawPal</span>
              )}
              <span className="text-white/50 text-xs">· {selectedService.name}</span>
            </div>
          </div>
          <button onClick={() => setStep(1)} className="ml-auto text-xs text-white/60 hover:text-white underline shrink-0">
            Editar
          </button>
        </div>

        {/* Details */}
        <div className="p-4 space-y-3">
          {isBoarding ? (
            <div className="flex items-center gap-3 text-sm text-pp-text">
              <div className="w-8 h-8 rounded-lg bg-indigo-50 flex items-center justify-center shrink-0">
                <Moon className="w-4 h-4 text-indigo-600" />
              </div>
              <div>
                <p className="font-semibold">
                  {format(selectedDate, "d MMM", { locale: es })} → {format(checkOutDate!, "d MMM", { locale: es })}
                </p>
                <p className="text-xs text-pp-muted">{nights} noche{nights !== 1 ? "s" : ""}</p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div className="flex items-center gap-2.5 text-sm text-pp-text">
                <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center shrink-0">
                  <Calendar className="w-4 h-4 text-blue-600" />
                </div>
                <div>
                  <p className="font-semibold">{format(selectedDate, 'd MMM yyyy', { locale: es })}</p>
                  <p className="text-xs text-pp-muted">Fecha</p>
                </div>
              </div>
              <div className="flex items-center gap-2.5 text-sm text-pp-text">
                <div className="w-8 h-8 rounded-lg bg-amber-50 flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4 text-amber-600" />
                </div>
                <div>
                  <p className="font-semibold">{isFullDay ? "Por día" : selectedTime}</p>
                  <p className="text-xs text-pp-muted">{isFullDay ? "Sin horario" : selectedService.duration}</p>
                </div>
              </div>
            </div>
          )}

          {/* Pets */}
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center shrink-0">
              <PawPrint className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap gap-1.5">
                {selectedPetDetails.map(pet => (
                  <span key={pet._id} className="text-xs bg-pp-bg text-pp-text px-2.5 py-1 rounded-full font-medium">
                    {pet.name}
                  </span>
                ))}
              </div>
            </div>
            {!embedded && (
              <button onClick={() => setStep(3)} className="text-xs text-pp-muted hover:text-pp-green underline shrink-0">
                Editar
              </button>
            )}
          </div>

          {specialInstructions && (
            <div className="p-3 bg-pp-bg rounded-xl text-xs text-pp-muted">
              <span className="font-bold text-pp-text block mb-0.5">Instrucciones:</span>
              {specialInstructions}
            </div>
          )}
        </div>

        {/* Price breakdown */}
        <div className="border-t border-pp-border/40 p-4 space-y-2.5">
          <h4 className="text-xs font-bold text-pp-muted uppercase tracking-wider">Desglose</h4>
          <div className="space-y-2 text-sm">
            {isBoarding ? (
              <div className="flex justify-between text-pp-muted">
                <span>{nights} noche{nights !== 1 ? "s" : ""} x {formatPrice(pricePerNight)}</span>
                <span className="text-pp-text font-medium">{formatPrice(basePrice)}</span>
              </div>
            ) : (
              <div className="flex justify-between text-pp-muted">
                <span>{selectedService.name}</span>
                <span className="text-pp-text font-medium">{formatPrice(basePrice)}</span>
              </div>
            )}
            {additionalPetFee > 0 && (
              <div className="flex justify-between text-pp-muted">
                <span>Mascotas adicionales ({selectedPets.length - 1})</span>
                <span className="text-pp-text font-medium">+{formatPrice(additionalPetFee)}</span>
              </div>
            )}
            {platformFee > 0 && (
              <div className="flex justify-between text-pp-muted items-center">
                <span className="flex items-center gap-1">Tarifa de servicio <Info className="w-3 h-3" /></span>
                <span className="text-pp-text font-medium">+{formatPrice(platformFee)}</span>
              </div>
            )}
          </div>
          <div className="pt-3 border-t border-pp-border/40 flex justify-between items-center">
            <span className="font-bold text-pp-text">Total</span>
            <span className="text-xl font-black text-pp-green">{formatPrice(totalPrice)}</span>
          </div>
        </div>
      </div>

      {/* Terms */}
      <div className="flex items-start gap-3 p-4 bg-white rounded-2xl border border-pp-border/60">
        <Checkbox
          id="terms"
          checked={agreed}
          onCheckedChange={(v) => setAgreed(!!v)}
          className="mt-0.5 data-[state=checked]:bg-pp-green data-[state=checked]:border-pp-green"
        />
        <Label htmlFor="terms" className="block text-sm font-normal text-pp-muted leading-relaxed cursor-pointer">
          Acepto los <Link to="/terms" className="text-pp-green font-semibold underline underline-offset-2">términos y condiciones</Link> y la <Link to="/cancellation-policy" className="text-pp-green font-semibold underline underline-offset-2">política de cancelación</Link>.
        </Label>
      </div>

      {!embedded && (
        <div className="flex gap-3">
          <Button variant="outline" className="flex-1 h-12 font-bold rounded-xl border-pp-border/60" onClick={() => setStep(3)}>
            <ChevronLeft className="mr-2 w-5 h-5" /> Anterior
          </Button>
          <Button
            className="flex-1 h-12 font-bold bg-pp-green hover:bg-pp-dark rounded-xl shadow-sm"
            disabled={!agreed}
            onClick={() => setStep(5)}
          >
            Ir al pago <ChevronRight className="ml-2 w-5 h-5" />
          </Button>
        </div>
      )}
    </div>
  )
}
