/** PawPal design tokens – single source of truth for the brand palette. */
export const tokens = {
  colors: {
    /** Page/section background (warm off-white) */
    bg: "#F7F7F5",
    /** Primary CTA / active emerald */
    green: "#006B54",
    greenHover: "#005844",
    /** Accent mint for badges, highlights */
    mint: "#CFF5E7",
    /** Headings */
    text: "#0F172A",
    /** Secondary text */
    muted: "#64748B",
    /** Dividers and card borders */
    border: "#E5E7EB",
  },
  radii: {
    card: "1rem",       // rounded-2xl
    button: "9999px",  // rounded-full
    section: "1.5rem", // rounded-3xl
  },
  shadows: {
    card: "0 2px 16px 0 rgba(0,0,0,0.06)",
    floating: "0 8px 32px 0 rgba(0,0,0,0.10)",
  },
} as const;
