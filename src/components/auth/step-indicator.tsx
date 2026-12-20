import { cn } from "@/lib/utils"

interface StepIndicatorProps {
  currentStep: number
  totalSteps: number
}

export function StepIndicator({ currentStep, totalSteps }: StepIndicatorProps) {
  return (
    <div className="flex items-center justify-center gap-2 mb-8">
      {Array.from({ length: totalSteps }).map((_, i) => (
        <div
          key={i}
          className={cn(
            "h-2 rounded-full transition-all duration-300",
            i + 1 === currentStep
              ? "w-8 bg-emerald-500"
              : i + 1 < currentStep
              ? "w-2 bg-emerald-200"
              : "w-2 bg-slate-200"
          )}
        />
      ))}
    </div>
  )
}
