import { internalMutation } from "./_generated/server";

const SEED_DOMAIN = "@seed.pawpal.com";

const AVATAR_MAP: Record<string, string> = {
  "valentina.garcia":   "https://randomuser.me/api/portraits/women/1.jpg",
  "matias.lopez":       "https://randomuser.me/api/portraits/men/1.jpg",
  "camila.fernandez":   "https://randomuser.me/api/portraits/women/2.jpg",
  "santiago.rodriguez": "https://randomuser.me/api/portraits/men/2.jpg",
  "luciana.gonzalez":   "https://randomuser.me/api/portraits/women/3.jpg",
  "nicolas.martinez":   "https://randomuser.me/api/portraits/men/3.jpg",
  "martina.perez":      "https://randomuser.me/api/portraits/women/4.jpg",
  "franco.torres":      "https://randomuser.me/api/portraits/men/4.jpg",
  "sofia.diaz":         "https://randomuser.me/api/portraits/women/5.jpg",
  "agustin.ruiz":       "https://randomuser.me/api/portraits/men/5.jpg",
  "florencia.morales":  "https://randomuser.me/api/portraits/women/6.jpg",
  "sebastian.suarez":   "https://randomuser.me/api/portraits/men/6.jpg",
  "rocio.castro":       "https://randomuser.me/api/portraits/women/7.jpg",
  "lucas.romero":       "https://randomuser.me/api/portraits/men/7.jpg",
  "belen.herrera":      "https://randomuser.me/api/portraits/women/8.jpg",
  "tomas.vargas":       "https://randomuser.me/api/portraits/men/8.jpg",
  "carolina.molina":    "https://randomuser.me/api/portraits/women/9.jpg",
  "gonzalo.rios":       "https://randomuser.me/api/portraits/men/9.jpg",
  "daniela.mendez":     "https://randomuser.me/api/portraits/women/10.jpg",
  "facundo.silva":      "https://randomuser.me/api/portraits/men/10.jpg",
  "elena.flores":       "https://randomuser.me/api/portraits/women/11.jpg",
  "leandro.benitez":    "https://randomuser.me/api/portraits/men/11.jpg",
  "fernanda.ortega":    "https://randomuser.me/api/portraits/women/12.jpg",
  "ezequiel.jimenez":   "https://randomuser.me/api/portraits/men/12.jpg",
  "guadalupe.rojas":    "https://randomuser.me/api/portraits/women/13.jpg",
};

type ServiceType = "walking" | "visit" | "daycare" | "overnight" | "boarding";

const BA_PRICES: Record<ServiceType, number[]> = {
  boarding:  [20000, 16000, 22000, 18000, 20000, 24000, 20000, 22000, 16000, 20000, 18000, 22000, 20000, 24000, 16000, 20000, 18000, 22000, 20000, 16000, 22000, 18000, 20000, 24000, 18000],
  daycare:   [14000, 11000, 15000, 12000, 14000, 17000, 14000, 15000, 11000, 14000, 12000, 15000, 14000, 17000, 11000, 14000, 12000, 15000, 14000, 11000, 15000, 12000, 14000, 17000, 12000],
  walking:   [10000,  8000, 11000,  9000, 10000, 12000, 10000, 11000,  8000, 10000,  9000, 11000, 10000, 12000,  8000, 10000,  9000, 11000, 10000,  8000, 11000,  9000, 10000, 12000,  9000],
  visit:     [ 8000,  6000,  9000,  7000,  8000, 10000,  8000,  9000,  6000,  8000,  7000,  9000,  8000, 10000,  6000,  8000,  7000,  9000,  8000,  6000,  9000,  7000,  8000, 10000,  7000],
  overnight: [23000, 18000, 25000, 20000, 23000, 28000, 23000, 25000, 18000, 23000, 20000, 25000, 23000, 28000, 18000, 23000, 20000, 25000, 23000, 18000, 25000, 20000, 23000, 28000, 20000],
};

const MVD_PRICES: Record<ServiceType, number[]> = {
  boarding:  [14000, 11000, 17000, 13000, 14000, 16000, 14000, 17000, 11000, 14000, 13000, 16000, 14000, 17000, 11000, 14000, 13000, 16000, 14000, 11000, 17000, 13000, 14000, 16000, 13000],
  daycare:   [10000,  8000, 12000,  9000, 10000, 12000, 10000, 12000,  8000, 10000,  9000, 12000, 10000, 12000,  8000, 10000,  9000, 12000, 10000,  8000, 12000,  9000, 10000, 12000,  9000],
  walking:   [ 8000,  6000,  9000,  7000,  8000, 10000,  8000,  9000,  6000,  8000,  7000,  9000,  8000, 10000,  6000,  8000,  7000,  9000,  8000,  6000,  9000,  7000,  8000, 10000,  7000],
  visit:     [ 7000,  6000,  8000,  6000,  7000,  8000,  7000,  8000,  6000,  7000,  6000,  8000,  7000,  8000,  6000,  7000,  6000,  8000,  7000,  6000,  8000,  6000,  7000,  8000,  6000],
  overnight: [16000, 13000, 19000, 14000, 16000, 19000, 16000, 19000, 13000, 16000, 14000, 19000, 16000, 19000, 13000, 16000, 14000, 19000, 16000, 13000, 19000, 14000, 16000, 19000, 14000],
};

export const fixSitterAvatarsAndPrices = internalMutation({
  args: {},
  handler: async (ctx) => {
    let avatarFixed = 0;
    let pricesFixed = 0;
    const keys = Object.keys(AVATAR_MAP);

    for (let idx = 0; idx < keys.length; idx++) {
      const prefix = keys[idx];
      const email = prefix + SEED_DOMAIN;

      const sitterUser = await ctx.db
        .query("users")
        .withIndex("email", (q) => q.eq("email", email))
        .first();
      if (!sitterUser) continue;

      const correctAvatar = AVATAR_MAP[prefix];
      if (correctAvatar && sitterUser.avatarUrl !== correctAvatar) {
        await ctx.db.patch(sitterUser._id, { avatarUrl: correctAvatar });
        avatarFixed++;
      }

      const isMontevideo = (sitterUser.city ?? "").toLowerCase().includes("montevideo");
      const priceTable = isMontevideo ? MVD_PRICES : BA_PRICES;

      const services = await ctx.db
        .query("sitterServices")
        .withIndex("by_sitterId", (q) => q.eq("sitterId", sitterUser._id))
        .collect();

      for (const svc of services) {
        const typeKey = svc.type as ServiceType;
        const priceRow = priceTable[typeKey];
        if (!priceRow) continue;
        const newPrice = priceRow[idx % priceRow.length];
        await ctx.db.patch(svc._id, { basePrice: newPrice });
        pricesFixed++;
      }
    }

    return { avatarFixed, pricesFixed };
  },
});
