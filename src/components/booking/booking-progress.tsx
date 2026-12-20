import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

const steps = [
  { id: 1, label: 'Servicio' },
  { id: 2, label: 'Fecha' },
  { id: 3, label: 'Mascotas' },
  { id: 4, label: 'Resumen' },
  { id: 5, label: 'Pago' },
]

interface BookingProgressProps {
  currentStep: number
}

export function BookingProgress({ currentStep }: BookingProgressProps) {
  return (
    <div className="w-full">
      <div className="flex items-center">
        {steps.map((step, index) => (
          <div key={step.id} className="flex flex-1 items-center last:flex-none">
            <div className="flex flex-col items-center relative">
              {/* Circle */}
              <div
                className={cn(
                  "w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold transition-all duration-300 border-2",
                  currentStep === step.id
                    ? "bg-pp-green border-pp-green text-white shadow-md shadow-pp-green/20"
                    : currentStep > step.id
                    ? "bg-pp-green border-pp-green text-white"
                    : "bg-white border-pp-border text-pp-muted"
                )}
              >
                {currentStep > step.id ? (
                  <Check className="w-4 h-4 stroke-[3px]" />
                ) : (
                  step.id
                )}
              </div>
              {/* Label — show all on md+, only current on mobile */}
              <span
                className={cn(
                  "absolute -bottom-6 text-[11px] whitespace-nowrap font-semibold tracking-tight",
                  currentStep === step.id ? "text-pp-green" : currentStep > step.id ? "text-pp-text" : "text-pp-muted/60",
                  currentStep !== step.id && "hidden sm:inline"
                )}
              >
                {step.label}
              </span>
            </div>
            {/* Connector line */}
            {index < steps.length - 1 && (
              <div className="flex-1 h-0.5 mx-1.5 rounded-full overflow-hidden bg-pp-border">
                <div
                  className="h-full bg-pp-green transition-all duration-500 ease-out"
                  style={{ width: currentStep > step.id ? '100%' : '0%' }}
                />
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="h-8" />
    </div>
  )
}
