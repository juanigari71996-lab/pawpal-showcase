import { createContext, useContext, useState, useCallback, useEffect, ReactNode } from "react"

export type Currency = "ARS" | "UYU" | "USD"

const CURRENCY_KEY = "pawpal-currency"
const RATES_CACHE_KEY = "pawpal-exchange-rates"
const RATES_TTL_MS = 6 * 60 * 60 * 1000 // 6 hours

// Static fallback rates (ARS as base)
const FALLBACK_RATES: Record<Currency, number> = {
  ARS: 1,
  UYU: 0.039,  // 1 ARS ≈ 0.039 UYU  (1 USD ≈ 39 UYU, 1 USD ≈ 1000 ARS)
  USD: 0.001,  // 1 ARS ≈ 0.001 USD   (1 USD ≈ 1000 ARS)
}

export const CURRENCY_META: Record<Currency, { flag: string; label: string; symbol: string }> = {
  ARS: { flag: "🇦🇷", label: "Peso argentino", symbol: "ARS" },
  UYU: { flag: "🇺🇾", label: "Peso uruguayo", symbol: "$U" },
  USD: { flag: "🇺🇸", label: "Dólar",          symbol: "USD" },
}

interface CachedRates { rates: Record<Currency, number>; fetchedAt: number }

function loadCachedRates(): Record<Currency, number> | null {
  try {
    const raw = localStorage.getItem(RATES_CACHE_KEY)
    if (!raw) return null
    const cached: CachedRates = JSON.parse(raw)
    if (Date.now() - cached.fetchedAt > RATES_TTL_MS) return null
    return cached.rates
  } catch { return null }
}

function saveCachedRates(rates: Record<Currency, number>) {
  try {
    localStorage.setItem(RATES_CACHE_KEY, JSON.stringify({ rates, fetchedAt: Date.now() }))
  } catch {}
}

/** The currency the viewer picked, or null if they never picked one. */
function readStoredCurrency(): Currency | null {
  try {
    const v = localStorage.getItem(CURRENCY_KEY)
    if (v === "ARS" || v === "UYU" || v === "USD") return v
  } catch {}
  return null
}

interface CurrencyContextValue {
  /** Display currency: the viewer's pick, or ARS if they never picked one */
  currency: Currency
  /** The viewer's explicit pick; null means "show each price in its own currency" */
  preferred: Currency | null
  setCurrency: (c: Currency) => void
  /**
   * Format a price stored in `fromCurrency` (default "ARS").
   *
   * Prices are stored in full units (not cents) of the sitter's local currency:
   * ARS for Argentine cities, UYU for Uruguayan ones (see currencyForCity).
   * If the viewer picked a currency, the price is converted to it; otherwise
   * it is shown as is, in its own currency.
   * e.g. convertPrice(2420, "ARS") with USD picked → "USD 2,42"
   */
  convertPrice: (amount: number, fromCurrency?: Currency) => string
  /** Same as convertPrice; `from` defaults to "ARS" */
  formatPrice: (amount: number, fromCurrency?: Currency) => string
  rates: Record<Currency, number>
  ratesLoading: boolean
}

const CurrencyContext = createContext<CurrencyContextValue | null>(null)

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const [preferred, setPreferred] = useState<Currency | null>(readStoredCurrency)
  const currency: Currency = preferred ?? "ARS"
  const [rates, setRates] = useState<Record<Currency, number>>(
    () => loadCachedRates() ?? FALLBACK_RATES
  )
  const [ratesLoading, setRatesLoading] = useState(false)

  // Fetch live rates from ExchangeRate API on mount (if cache is stale)
  useEffect(() => {
    if (loadCachedRates()) return

    setRatesLoading(true)
    fetch("https://api.exchangerate-api.com/v4/latest/USD")
      .then((r) => r.json())
      .then((data: { rates: Record<string, number> }) => {
        const usdToArs = data.rates["ARS"] ?? 1000
        const usdToUyu = data.rates["UYU"] ?? 39
        const computed: Record<Currency, number> = {
          ARS: 1,
          UYU: usdToUyu / usdToArs,
          USD: 1 / usdToArs,
        }
        setRates(computed)
        saveCachedRates(computed)
      })
      .catch(() => { /* keep fallback */ })
      .finally(() => setRatesLoading(false))
  }, [])

  const setCurrency = useCallback((c: Currency) => {
    setPreferred(c)
    try { localStorage.setItem(CURRENCY_KEY, c) } catch {}
  }, [])

  const convertPrice = useCallback(
    (amount: number, fromCurrency: Currency = "ARS") => {
      // No pick: show the price in its own currency, unconverted
      const target: Currency = preferred ?? fromCurrency

      let converted = amount
      if (target !== fromCurrency) {
        // 1. Normalize to ARS
        const arsAmount = fromCurrency === "ARS"
          ? amount
          : amount / rates[fromCurrency]  // e.g. UYU amount → ARS
        // 2. Convert ARS → display currency
        converted = arsAmount * rates[target]
      }

      // 3. Format with symbol
      const { symbol } = CURRENCY_META[target]
      const isUSD = target === "USD"
      const formatted = converted.toLocaleString("es-AR", {
        minimumFractionDigits: isUSD ? 2 : 0,
        maximumFractionDigits: isUSD ? 2 : 0,
      })
      return `${symbol} ${formatted}`
    },
    [preferred, rates]
  )

  const formatPrice = useCallback(
    (amount: number, fromCurrency: Currency = "ARS") => convertPrice(amount, fromCurrency),
    [convertPrice]
  )

  return (
    <CurrencyContext.Provider value={{ currency, preferred, setCurrency, convertPrice, formatPrice, rates, ratesLoading }}>
      {children}
    </CurrencyContext.Provider>
  )
}

export function useCurrency(): CurrencyContextValue {
  const ctx = useContext(CurrencyContext)
  if (!ctx) throw new Error("useCurrency must be used inside CurrencyProvider")
  return ctx
}

/** A formatPrice bound to the currency a price is stored in (a sitter's or a booking's). */
export function useFormatPriceIn(from?: string | null): (amount: number) => string {
  const { convertPrice } = useCurrency()
  const source: Currency = from === "UYU" || from === "USD" ? from : "ARS"
  return useCallback((amount: number) => convertPrice(amount, source), [convertPrice, source])
}
