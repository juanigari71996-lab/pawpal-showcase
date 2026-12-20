import { useCurrency, type Currency } from "@/lib/currency-context";
import { currencyForCity as localCurrencyForCity } from "@/lib/cities";
import { cn } from "@/lib/utils";

const CURRENCIES: Currency[] = ["ARS", "UYU", "USD"];

/** Currency that fits a city: Uruguayan cities show UYU, the rest ARS. */
export function currencyForCity(city: string): Currency {
  return localCurrencyForCity(city);
}

// Custom segmented toggle: Radix pickers misbehave on touch in the app
export function CurrencyToggle() {
  // No pick yet = prices show in their own currency, so nothing is highlighted
  const { preferred, setCurrency } = useCurrency();
  return (
    <div className="flex w-fit rounded-full border border-pp-border p-0.5" role="radiogroup" aria-label="Moneda">
      {CURRENCIES.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={preferred === c}
          onClick={() => setCurrency(c)}
          className={cn(
            "h-8 rounded-full px-3 text-sm font-medium transition-colors",
            preferred === c ? "bg-pp-text text-white" : "text-pp-muted hover:text-pp-text"
          )}
        >
          {c}
        </button>
      ))}
    </div>
  );
}
