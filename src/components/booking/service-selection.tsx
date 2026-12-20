import { Star, Clock, ChevronRight, MapPin, Home, Moon, CalendarCheck, Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useBookingStore } from '@/stores/booking-store'
import { useFormatPriceIn } from '@/lib/currency-context'
import { currencyForCity } from '@/lib/cities'
import { cn } from '@/lib/utils'

const SERVICE_ICONS: Record<string, any> = {
  walking: MapPin,
  visit: Clock,
  daycare: Home,
  overnight: Moon,
  boarding: CalendarCheck,
}

const SERVICE_COLORS: Record<string, { bg: string; icon: string }> = {
  walking: { bg: "bg-emerald-50", icon: "text-emerald-600" },
  visit: { bg: "bg-blue-50", icon: "text-blue-600" },
  daycare: { bg: "bg-amber-50", icon: "text-amber-600" },
  overnight: { bg: "bg-indigo-50", icon: "text-indigo-600" },
  boarding: { bg: "bg-violet-50", icon: "text-violet-600" },
}

export function ServiceSelection({ embedded = false }: { embedded?: boolean } = {}) {
  const { sitter, selectedService, setSelectedService, setStep } = useBookingStore()
  const formatPrice = useFormatPriceIn(currencyForCity(sitter?.user?.city))

  if (!sitter) return null

  const enabledServices = sitter.services.filter(s => s.isEnabled)

  return (
    <div className="space-y-6">
      {/* Sitter mini card */}
      <div className="flex items-center gap-3.5 p-4 rounded-2xl bg-white border border-pp-border/60">
        <div className="w-14 h-14 rounded-2xl bg-pp-mint overflow-hidden shrink-0">
          {sitter.user.avatarUrl ? (
            <img src={sitter.user.avatarUrl} alt={sitter.user.name} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-pp-green font-bold text-xl">
              {sitter.user.name.charAt(0)}
            </div>
          )}
        </div>
        <div className="min-w-0">
          <h3 className="font-bold text-pp-text text-base truncate">{sitter.user.name}</h3>
          {sitter.profile.reviewCount > 0 ? (
            <div className="flex items-center gap-1.5 text-sm">
              <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
              <span className="font-semibold text-pp-text">{sitter.profile.rating.toFixed(1)}</span>
              <span className="text-pp-muted text-xs">({sitter.profile.reviewCount})</span>
            </div>
          ) : (
            <span className="text-[13px] font-medium text-pp-green">Nuevo en PawPal</span>
          )}
        </div>
      </div>

      {/* Service cards */}
      <div className="space-y-3">
        <h2
          className="text-xl font-bold text-pp-text tracking-tight"
        >
          Elegí el servicio
        </h2>

        {enabledServices.length === 0 ? (
          <p className="text-pp-muted text-center py-10 bg-white rounded-2xl border border-pp-border/60">
            Este cuidador no tiene servicios disponibles.
          </p>
        ) : (
          <div className="space-y-2.5">
            {enabledServices.map((service) => {
              const isSelected = selectedService?._id === service._id
              const type = (service as any).type as string
              const Icon = SERVICE_ICONS[type] || CalendarCheck
              const colors = SERVICE_COLORS[type] || SERVICE_COLORS.walking
              const price = (service as any).basePrice ?? service.price ?? 0

              return (
                <button
                  key={service._id}
                  onClick={() => setSelectedService(service)}
                  className={cn(
                    "w-full flex items-center gap-4 p-4 rounded-2xl border-2 transition-all duration-200 text-left",
                    isSelected
                      ? "border-pp-green bg-pp-green/5 shadow-sm"
                      : "border-pp-border/60 bg-white hover:border-pp-green/30"
                  )}
                >
                  <div className={cn("shrink-0 w-12 h-12 rounded-xl flex items-center justify-center", colors.bg)}>
                    <Icon className={cn("w-5 h-5", colors.icon)} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-pp-text text-[15px]">{service.name}</p>
                    {service.description && (
                      <p className="text-xs text-pp-muted mt-0.5 line-clamp-1">{service.description}</p>
                    )}
                    <p className="text-xs text-pp-muted mt-1 flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {service.duration}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-lg font-black text-pp-green">{formatPrice(price)}</p>
                    {isSelected && (
                      <div className="mt-1 w-6 h-6 rounded-full bg-pp-green flex items-center justify-center ml-auto">
                        <Check className="w-3.5 h-3.5 text-white stroke-[3px]" />
                      </div>
                    )}
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </div>

      {!embedded && (
        <Button
          className="w-full h-12 font-bold bg-pp-green hover:bg-pp-dark rounded-xl text-base shadow-sm"
          disabled={!selectedService}
          onClick={() => setStep(2)}
        >
          Siguiente
          <ChevronRight className="ml-2 w-5 h-5" />
        </Button>
      )}
    </div>
  )
}
