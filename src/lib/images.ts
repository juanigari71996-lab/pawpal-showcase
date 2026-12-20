/**
 * Curated pet-focused images (Unsplash CDN, royalty-free).
 * Swap any URL here to update images site-wide.
 */
export const IMAGES = {
  // Hero – Jack Russell Terrier
  hero: "https://images.unsplash.com/photo-1543466835-00a7907e9de1?w=900&q=85&auto=format&fit=crop",

  // How-it-works step thumbnails
  howItWorksSearch: "https://images.unsplash.com/photo-1548199973-03cce0bbc87b?w=500&q=80&auto=format&fit=crop",
  howItWorksBook:   "https://images.unsplash.com/photo-1450778869180-41d0601e046e?w=500&q=80&auto=format&fit=crop",
  howItWorksRelax:  "https://images.unsplash.com/photo-1583511655826-05700d52f4d9?w=500&q=80&auto=format&fit=crop",

  // Trust section – warm close-up of dog being cuddled
  trust: "https://images.unsplash.com/photo-1601979031925-424e53b6caaa?w=700&q=85&auto=format&fit=crop",

  // Sitter card cover images (cycled by index % 6)
  sitterCovers: [
    "https://images.unsplash.com/photo-1587300003388-59208cc962cb?w=600&q=75&auto=format&fit=crop",
    "https://images.unsplash.com/photo-1544568100-847a948585b9?w=600&q=75&auto=format&fit=crop",
    "https://images.unsplash.com/photo-1583511655826-05700d52f4d9?w=600&q=75&auto=format&fit=crop",
    "https://images.unsplash.com/photo-1561037404-61cd46aa615b?w=600&q=75&auto=format&fit=crop",
    "https://images.unsplash.com/photo-1537151625747-768eb6cf92b2?w=600&q=75&auto=format&fit=crop",
    "https://images.unsplash.com/photo-1558788353-f76d92427f16?w=600&q=75&auto=format&fit=crop",
  ],
} as const;
