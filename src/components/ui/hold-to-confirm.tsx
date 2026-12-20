import * as React from "react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

type Props = Omit<React.ComponentProps<typeof Button>, "onClick" | "onConfirm"> & {
  onConfirm: () => void
  holdMs?: number
  hint?: string
}

// Botón de "mantené apretado para confirmar": se va llenando mientras lo apretás,
// si soltás antes se vacía y no pasa nada. Reemplaza al cartel de confirmación.
export function HoldToConfirm({
  onConfirm,
  holdMs = 900,
  hint = "Mantené apretado",
  className,
  children,
  disabled,
  style,
  ...props
}: Props) {
  const [holding, setHolding] = React.useState(false)
  const [showHint, setShowHint] = React.useState(false)
  const timer = React.useRef<number | null>(null)
  const hintTimer = React.useRef<number | null>(null)
  const done = React.useRef(false)
  const started = React.useRef(0)

  const clear = () => {
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = null
  }

  const start = () => {
    if (disabled || timer.current) return
    done.current = false
    started.current = Date.now()
    setHolding(true)
    timer.current = window.setTimeout(() => {
      timer.current = null
      done.current = true
      setHolding(false)
      onConfirm()
    }, holdMs)
  }

  const stop = () => {
    if (!timer.current) return
    clear()
    setHolding(false)
    // Un toque corto: le explicamos que hay que mantener
    if (!done.current && Date.now() - started.current < holdMs * 0.6) {
      setShowHint(true)
      if (hintTimer.current) window.clearTimeout(hintTimer.current)
      hintTimer.current = window.setTimeout(() => setShowHint(false), 1800)
    }
  }

  React.useEffect(() => () => {
    clear()
    if (hintTimer.current) window.clearTimeout(hintTimer.current)
  }, [])

  return (
    <Button
      {...props}
      type="button"
      disabled={disabled}
      data-holding={holding}
      aria-label={typeof children === "string" ? `${children}: ${hint.toLowerCase()} para confirmar` : undefined}
      className={cn("pp-hold", className)}
      style={{ ...style, ["--pp-hold-ms" as string]: `${holdMs}ms` }}
      onPointerDown={(e) => { if (e.button === 0) start() }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); start() }
      }}
      onKeyUp={(e) => { if (e.key === " " || e.key === "Enter") stop() }}
      onBlur={stop}
    >
      <span aria-live="polite">{showHint ? hint : children}</span>
    </Button>
  )
}
