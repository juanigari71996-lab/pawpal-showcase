import { useEffect, useId, useRef, useState } from "react"
import { cn } from "@/lib/utils"

// Mismo dibujo que el Heart de lucide, pero se llena como un vaso al marcar favorito.
const HEART =
  "M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"
const WAVE = "M-48 2.5q6-2.5 12 0t12 0t12 0t12 0t12 0t12 0t12 0t12 0V30H-48Z"

// filled puede llegar undefined mientras carga: el primer valor se pinta sin animar,
// así un favorito guardado no "se llena" solo al abrir la página.
export function LiquidHeart({ filled, className }: { filled: boolean | undefined; className?: string }) {
  const clip = `pp-heart-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`
  const [settled, setSettled] = useState(false)
  const [sloshing, setSloshing] = useState(false)
  const prev = useRef(filled)

  useEffect(() => {
    if (filled === undefined || settled) return
    let b = 0
    const a = requestAnimationFrame(() => { b = requestAnimationFrame(() => setSettled(true)) })
    return () => { cancelAnimationFrame(a); cancelAnimationFrame(b) }
  }, [filled, settled])

  useEffect(() => {
    const was = prev.current
    prev.current = filled
    if (!settled || !filled || was === filled) return
    setSloshing(true)
    const t = window.setTimeout(() => setSloshing(false), 750)
    return () => window.clearTimeout(t)
  }, [filled, settled])

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-filled={!!filled}
      data-instant={!settled}
      data-slosh={sloshing}
      className={cn("pp-heart size-4 shrink-0", className)}
    >
      <defs>
        <clipPath id={clip}>
          <path d={HEART} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`} stroke="none" fill="currentColor">
        <g className="pp-heart-liquid">
          <path className="pp-heart-wave" d={WAVE} />
        </g>
      </g>
      <path d={HEART} />
    </svg>
  )
}
