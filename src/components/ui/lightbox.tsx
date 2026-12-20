import { useState, useEffect, useCallback } from "react";
import { X, ChevronLeft, ChevronRight } from "lucide-react";

interface LightboxProps {
  images: string[];
  initialIndex?: number;
  /** Texto alternativo; si no viene, "Foto N" */
  alt?: string;
  onClose: () => void;
}

export function Lightbox({ images, initialIndex = 0, alt, onClose }: LightboxProps) {
  const [index, setIndex] = useState(initialIndex);

  const prev = useCallback(() => setIndex((i) => (i > 0 ? i - 1 : images.length - 1)), [images.length]);
  const next = useCallback(() => setIndex((i) => (i < images.length - 1 ? i + 1 : 0)), [images.length]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") prev();
      if (e.key === "ArrowRight") next();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onClose, prev, next]);

  // Swipe support
  const [touchStart, setTouchStart] = useState<number | null>(null);
  const handleTouchStart = (e: React.TouchEvent) => setTouchStart(e.touches[0].clientX);
  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStart === null) return;
    const diff = e.changedTouches[0].clientX - touchStart;
    if (Math.abs(diff) > 50) {
      diff > 0 ? prev() : next();
    }
    setTouchStart(null);
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center"
      style={{ background: "rgba(0,0,0,0.9)" }}
      onClick={onClose}
    >
      {/* Close */}
      <button
        onClick={onClose}
        aria-label="Cerrar"
        className="absolute top-4 right-4 text-white/70 hover:text-white min-w-[44px] min-h-[44px] flex items-center justify-center z-10"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <X size={24} />
      </button>

      {/* Counter */}
      {images.length > 1 && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 text-white/60 text-sm z-10" style={{ paddingTop: "env(safe-area-inset-top)" }}>
          {index + 1} / {images.length}
        </div>
      )}

      {/* Image */}
      <div
        className="flex items-center justify-center w-full h-full p-4"
        onClick={(e) => e.stopPropagation()}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <img
          src={images[index]}
          alt={alt ?? `Foto ${index + 1}`}
          // Una foto chica (las de perfil viejas son de unos 200 px) también se ve grande, sin deformarse
          className="max-w-full max-h-[85vh] min-w-[min(88vw,70vh)] object-contain rounded-lg select-none"
          draggable={false}
        />
      </div>

      {/* Arrows */}
      {images.length > 1 && (
        <>
          <button
            onClick={(e) => { e.stopPropagation(); prev(); }}
            aria-label="Foto anterior"
            className="absolute left-2 top-1/2 -translate-y-1/2 text-white/50 hover:text-white min-w-[44px] min-h-[44px] flex items-center justify-center"
          >
            <ChevronLeft size={28} />
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); next(); }}
            aria-label="Foto siguiente"
            className="absolute right-2 top-1/2 -translate-y-1/2 text-white/50 hover:text-white min-w-[44px] min-h-[44px] flex items-center justify-center"
          >
            <ChevronRight size={28} />
          </button>
        </>
      )}
    </div>
  );
}
