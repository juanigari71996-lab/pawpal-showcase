import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { currencyForCity } from "@/lib/cities"
import { SERVICE_TYPES, SIGNUP_SERVICE_DEFAULTS } from "@/lib/services-config"

interface ServicePriceInputsProps {
  /** Service types the sitter picked (guarderia, paseo, visita, entrenamiento) */
  services: string[]
  /** Price typed for each service type, as text */
  prices: Record<string, string>
  onChange: (type: string, value: string) => void
  /** Sitter's city: decides whether prices are in ARS or $U */
  city?: string | null
  error?: string
}

/**
 * One price per service the sitter offers, each with the unit it is charged in
 * ("por noche", "por paseo de 1 hora"...). Signup creates these services, so the
 * sitter shows up in Explorar without an extra step.
 */
export function ServicePriceInputs({ services, prices, onChange, city, error }: ServicePriceInputsProps) {
  const isUruguay = currencyForCity(city) === "UYU"
  const symbol = isUruguay ? "$U" : "ARS"

  if (services.length === 0) return null

  return (
    <div className="space-y-3">
      <div>
        <Label className="text-base">Tus precios</Label>
        <p className="text-xs text-slate-500 mt-1">
          {city
            ? `En ${isUruguay ? "pesos uruguayos" : "pesos argentinos"}, porque estás en ${city}. Podés cambiarlos cuando quieras.`
            : "Podés cambiarlos cuando quieras."}
        </p>
      </div>
      {services.map((type) => {
        const defaults = SIGNUP_SERVICE_DEFAULTS[type]
        const label = SERVICE_TYPES[type]?.name ?? type
        return (
          <div key={type} className="space-y-1.5">
            <Label htmlFor={`price-${type}`} className="font-normal">
              {label} <span className="text-slate-400">· {defaults?.unit ?? "por servicio"}</span>
            </Label>
            <div className="relative">
              <span className="absolute left-3 top-3 text-slate-400">{symbol}</span>
              <Input
                id={`price-${type}`}
                type="number"
                inputMode="numeric"
                min={1}
                placeholder="0"
                className="pl-14 h-12 rounded-xl border-slate-200"
                value={prices[type] ?? ""}
                onChange={(e) => onChange(type, e.target.value)}
              />
            </div>
          </div>
        )
      })}
      {error && <p className="text-sm text-red-500">{error}</p>}
    </div>
  )
}

/** True when every picked service has a price above zero. */
export function allServicesPriced(services: string[], prices: Record<string, string>): boolean {
  return services.every((t) => parseFloat(prices[t] ?? "") > 0)
}

/** The shape addRoleToUser expects. */
export function toServicePrices(services: string[], prices: Record<string, string>) {
  return services
    .map((type) => ({ type, price: parseFloat(prices[type] ?? "") }))
    .filter((sp) => sp.price > 0)
}
