import * as React from "react"
import { ChevronDown } from "lucide-react"
import { cn } from "@/lib/utils"

/**
 * Plain <select> styled like our inputs. Radix pickers can ignore touch inside the
 * Capacitor webview, while the native picker always works on Android and iOS.
 */
export const NativeSelect = React.forwardRef<HTMLSelectElement, React.ComponentProps<"select">>(
  ({ className, children, ...props }, ref) => (
    <div className="relative">
      <select
        ref={ref}
        className={cn(
          "h-12 w-full appearance-none rounded-xl border border-slate-200 bg-white pl-3 pr-10 text-base text-pp-text focus:outline-none focus:ring-2 focus:ring-pp-green/30 disabled:opacity-50",
          className
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
    </div>
  )
)
NativeSelect.displayName = "NativeSelect"
