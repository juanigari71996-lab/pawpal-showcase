import confetti from "canvas-confetti";

const PAWPAL_COLORS = ["#00C48C", "#FFD700", "#FF6B6B", "#4ECDC4", "#A8E6CF", "#FFEAA7"];

export function useConfetti() {
  const fire = (opts?: { x?: number; y?: number }) => {
    const origin = { x: opts?.x ?? 0.5, y: opts?.y ?? 0.6 };

    // First burst
    confetti({
      particleCount: 80,
      spread: 70,
      origin,
      colors: PAWPAL_COLORS,
      shapes: ["circle", "square"],
    });

    // Second burst slightly delayed
    setTimeout(() => {
      confetti({
        particleCount: 40,
        spread: 100,
        origin: { x: origin.x - 0.15, y: origin.y - 0.1 },
        colors: PAWPAL_COLORS,
      });
      confetti({
        particleCount: 40,
        spread: 100,
        origin: { x: origin.x + 0.15, y: origin.y - 0.1 },
        colors: PAWPAL_COLORS,
      });
    }, 200);
  };

  const fireCelebration = () => {
    const duration = 2500;
    const end = Date.now() + duration;
    let cancelled = false;

    const frame = () => {
      if (cancelled) return;
      confetti({
        particleCount: 3,
        angle: 60,
        spread: 55,
        origin: { x: 0 },
        colors: PAWPAL_COLORS,
      });
      confetti({
        particleCount: 3,
        angle: 120,
        spread: 55,
        origin: { x: 1 },
        colors: PAWPAL_COLORS,
      });
      if (Date.now() < end) requestAnimationFrame(frame);
    };

    frame();

    // Return cancel function so callers can stop on unmount
    return () => { cancelled = true; };
  };

  return { fire, fireCelebration };
}
