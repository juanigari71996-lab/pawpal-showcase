import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

const MESSAGES = [
  "Buscando al cuidador perfecto...",
  "Olfateando las mejores opciones...",
  "Moviendo la colita...",
  "Preparando las patitas...",
  "Casi listo, el perro se está peinando...",
  "Consultando con los expertos (los perros)...",
  "Revisando los huesos de datos...",
  "Sacando a pasear las reservas...",
];

function PawSVG({ className, filled = false }: { className?: string; filled?: boolean }) {
  return (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      {/* Main pad */}
      <ellipse cx="50" cy="63" rx="22" ry="17" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="4" />
      {/* Toe pads */}
      <ellipse cx="24" cy="38" rx="11" ry="9" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="4" />
      <ellipse cx="40" cy="27" rx="11" ry="9" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="4" />
      <ellipse cx="60" cy="27" rx="11" ry="9" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="4" />
      <ellipse cx="76" cy="38" rx="11" ry="9" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="4" />
    </svg>
  );
}

interface PawLoaderProps {
  message?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
  fullscreen?: boolean;
}

export function PawLoader({ message, size = "md", className, fullscreen = false }: PawLoaderProps) {
  const [msgIndex, setMsgIndex] = useState(() => Math.floor(Math.random() * MESSAGES.length));
  const [progress, setProgress] = useState(0);
  const [pawsFilled, setPawsFilled] = useState(0);

  useEffect(() => {
    const msgInterval = setInterval(() => {
      setMsgIndex((i) => (i + 1) % MESSAGES.length);
    }, 2200);
    return () => clearInterval(msgInterval);
  }, []);

  useEffect(() => {
    const progInterval = setInterval(() => {
      setProgress((p) => {
        const next = p + 2;
        if (next >= 100) return 0;
        return next;
      });
    }, 60);
    return () => clearInterval(progInterval);
  }, []);

  useEffect(() => {
    setPawsFilled(Math.floor((progress / 100) * 5));
  }, [progress]);

  const sizeMap = {
    sm: { paw: "w-8 h-8", bar: "h-1", text: "text-xs", gap: "gap-2" },
    md: { paw: "w-12 h-12", bar: "h-1.5", text: "text-sm", gap: "gap-3" },
    lg: { paw: "w-16 h-16", bar: "h-2", text: "text-base", gap: "gap-4" },
  };

  const s = sizeMap[size];

  const content = (
    <div className={cn("flex flex-col items-center", s.gap, className)}>
      {/* Animated paw + 5 paw progress dots */}
      <div className="flex flex-col items-center gap-3">
        <div className={cn("text-pp-green animate-bounce", s.paw === "w-8 h-8" ? "w-8 h-8" : s.paw)}>
          <PawSVG className="w-full h-full text-pp-green" filled />
        </div>

        {/* Paw print progress bar */}
        <div className="flex items-center gap-1.5">
          {Array(5).fill(0).map((_, i) => (
            <div
              key={i}
              className={cn(
                "w-4 h-4 transition-all duration-300",
                i < pawsFilled ? "text-pp-green opacity-100 scale-110" : "text-pp-muted opacity-30 scale-100"
              )}
            >
              <PawSVG className="w-full h-full" filled={i < pawsFilled} />
            </div>
          ))}
        </div>

        {/* Progress bar */}
        <div className={cn("w-40 bg-pp-border rounded-full overflow-hidden", s.bar)}>
          <div
            className="h-full bg-pp-green rounded-full transition-all duration-75"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {/* Rotating message */}
      <p className={cn("text-pp-muted font-medium text-center max-w-xs animate-in fade-in duration-500", s.text)}>
        {message ?? MESSAGES[msgIndex]}
      </p>
    </div>
  );

  if (fullscreen) {
    return (
      <div className="min-h-screen bg-pp-bg flex items-center justify-center">
        {content}
      </div>
    );
  }

  return content;
}

/** Drop-in replacement for a full-page Loader2 spinner */
export function PawLoaderFullscreen({ message }: { message?: string }) {
  return <PawLoader fullscreen size="lg" message={message} />;
}
