import { useState, useRef, useEffect } from "react"
import { ChevronDown } from "lucide-react"
import { useCurrency, CURRENCY_META, type Currency } from "@/lib/currency-context"
import { cn } from "@/lib/utils"

const CURRENCIES: Currency[] = ["ARS", "UYU", "USD"]

export function CurrencySelector({ className }: { className?: string }) {
  const { currency, setCurrency } = useCurrency()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  // Close on outside click/tap
  useEffect(() => {
    if (!open) return
    const handler = (e: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener("mousedown", handler)
    document.addEventListener("touchstart", handler)
    return () => {
      document.removeEventListener("mousedown", handler)
      document.removeEventListener("touchstart", handler)
    }
  }, [open])

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className={cn(
          "h-8 px-2.5 gap-1 font-semibold text-xs text-pp-muted hover:text-pp-text hover:bg-pp-bg rounded-full border border-pp-border inline-flex items-center",
          className
        )}
      >
        <span>{CURRENCY_META[currency].flag}</span>
        <span>{currency}</span>
        <ChevronDown className={cn("h-3 w-3 opacity-60 transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-1 w-44 rounded-xl shadow-lg bg-white border border-pp-border z-50 py-1">
          {CURRENCIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                setCurrency(c)
                setOpen(false)
              }}
              className={cn(
                "flex items-center gap-2.5 w-full px-3 py-2 text-sm text-left rounded-lg cursor-pointer hover:bg-pp-bg transition-colors",
                c === currency && "font-semibold text-pp-green bg-pp-mint"
              )}
            >
              <span className="text-base">{CURRENCY_META[c].flag}</span>
              <div className="flex flex-col leading-tight">
                <span>{c}</span>
                <span className="text-[10px] text-pp-muted font-normal">{CURRENCY_META[c].label}</span>
              </div>
              {c === currency && (
                <span className="ml-auto text-pp-green text-xs">✓</span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
