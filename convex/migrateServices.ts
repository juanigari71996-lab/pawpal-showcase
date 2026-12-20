import { internalMutation } from "./_generated/server";

/**
 * Migrate sitterServices from old service type codes to new canonical taxonomy.
 * Run: npx convex run migrateServices:migrate
 *
 * Mapping:
 *   walking    → paseo
 *   visit      → visita
 *   home_visit → visita
 *   home_care  → guarderia + subcategory:domicilio
 *   daycare    → guarderia + subcategory:diurna
 *   overnight  → guarderia + subcategory:noche
 *   boarding   → guarderia + subcategory:noche
 *   training   → entrenamiento
 *
 * Old service name (if custom) is preserved in the description field.
 * The `name` field is set to the canonical name.
 */

const OLD_TO_NEW: Record<string, { type: string; subcategory?: string; canonicalName: string }> = {
  walking:    { type: "paseo",         canonicalName: "Paseo" },
  visit:      { type: "visita",        canonicalName: "Alimentación / visita" },
  home_visit: { type: "visita",        canonicalName: "Alimentación / visita" },
  home_care:  { type: "guarderia",     subcategory: "domicilio", canonicalName: "Guardería — A domicilio" },
  daycare:    { type: "guarderia",     subcategory: "diurna",    canonicalName: "Guardería — Diurna" },
  overnight:  { type: "guarderia",     subcategory: "noche",     canonicalName: "Guardería — Por noche" },
  boarding:   { type: "guarderia",     subcategory: "noche",     canonicalName: "Guardería — Por noche" },
  training:   { type: "entrenamiento", canonicalName: "Entrenamiento" },
};

export const migrate = internalMutation({
  args: {},
  handler: async (ctx) => {
    const allServices = await ctx.db.query("sitterServices").collect();
    let migrated = 0;
    let skipped = 0;

    for (const svc of allServices) {
      const mapping = OLD_TO_NEW[svc.type];
      if (!mapping) {
        // Already a new code, skip
        skipped++;
        continue;
      }

      // Preserve the old custom name in description if it differs from canonical
      const oldName = svc.name;
      const isCustomName = oldName !== mapping.canonicalName && !mapping.canonicalName.includes(oldName);
      const newDescription = isCustomName
        ? [oldName, svc.description].filter(Boolean).join(" — ")
        : svc.description;

      await ctx.db.patch(svc._id, {
        type: mapping.type as any,
        subcategory: mapping.subcategory as any,
        name: mapping.canonicalName,
        ...(newDescription !== svc.description ? { description: newDescription } : {}),
      });
      migrated++;
    }

    return { total: allServices.length, migrated, skipped };
  },
});

/** Dry run: show what would change without writing */
export const dryRun = internalMutation({
  args: {},
  handler: async (ctx) => {
    const allServices = await ctx.db.query("sitterServices").collect();
    const changes: Array<{ id: string; oldType: string; oldName: string; newType: string; newName: string; subcategory?: string }> = [];

    for (const svc of allServices) {
      const mapping = OLD_TO_NEW[svc.type];
      if (!mapping) continue;
      changes.push({
        id: svc._id,
        oldType: svc.type,
        oldName: svc.name,
        newType: mapping.type,
        newName: mapping.canonicalName,
        subcategory: mapping.subcategory,
      });
    }

    return { total: allServices.length, willMigrate: changes.length, changes };
  },
});
