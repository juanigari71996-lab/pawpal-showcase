// What the support and feedback bots know about the user's own account, so they can say
// exactly what is wrong ("tenés la disponibilidad apagada") instead of a generic checklist.
// Only facts read from the database about that same user.
import { getUserRoles } from "./auth";
import { visibilityGaps } from "../sitters";

const fecha = (ms?: number) => (ms ? new Date(ms).toISOString().slice(0, 10) : "?");

export async function accountDiagnostics(ctx: any, userId: any): Promise<string> {
  if (!userId) return "No hay cuenta asociada (lo mandó sin iniciar sesión).";
  const user = await ctx.db.get(userId);
  if (!user) return "La cuenta ya no existe.";
  const roles = getUserRoles(user);
  const lines: string[] = [];
  lines.push(
    `Cuenta: ${user.name ?? "sin nombre"}, roles ${roles.join(" y ") || "ninguno"}, ciudad ${user.city ?? "sin ciudad"}, ` +
      `entra con ${user.authProvider === "google" ? "Google" : "email y contraseña"}, alta ${fecha(user._creationTime)}` +
      (user.isActive === false ? ", CUENTA DESACTIVADA" : "") +
      (user.isDeleted ? ", CUENTA ELIMINADA" : "")
  );

  if (roles.includes("sitter")) {
    const profile = await ctx.db
      .query("sitterProfiles")
      .withIndex("by_userId", (q: any) => q.eq("userId", user._id))
      .first();
    const services = await ctx.db
      .query("sitterServices")
      .withIndex("by_sitterId", (q: any) => q.eq("sitterId", user._id))
      .collect();
    const gaps = visibilityGaps(user, profile, services);
    lines.push(
      gaps.length === 0
        ? "Como cuidador: SÍ aparece en Explorar (perfil completo)."
        : `Como cuidador: NO aparece en Explorar. Le falta: ${gaps.map((g) => g.label).join("; ")}.`
    );
    if (profile) {
      lines.push(
        `Interruptor "Disponible" del panel de cuidador: ${profile.isAvailable ? "prendido" : "APAGADO"}; modo vacaciones: ${profile.isOnVacation ? "PRENDIDO" : "apagado"}.`
      );
    }
    lines.push(
      services.length === 0
        ? "Servicios cargados: ninguno."
        : "Servicios cargados: " +
            services
              .map((s: any) => `${s.name ?? s.type} (${s.duration ?? "?"}) $${s.basePrice}${s.isEnabled ? "" : " [desactivado]"}`)
              .join(", ") +
            "."
    );
  }

  if (roles.includes("owner")) {
    const pets = await ctx.db
      .query("pets")
      .withIndex("by_ownerId", (q: any) => q.eq("ownerId", user._id))
      .collect();
    const bookings = await ctx.db
      .query("bookings")
      .withIndex("by_ownerId", (q: any) => q.eq("ownerId", user._id))
      .collect();
    const porEstado: Record<string, number> = {};
    for (const b of bookings) porEstado[b.status] = (porEstado[b.status] ?? 0) + 1;
    lines.push(
      `Como dueño: ${pets.filter((p: any) => p.isActive !== false).length} mascota(s) cargada(s); reservas: ` +
        (bookings.length ? Object.entries(porEstado).map(([k, n]) => `${n} ${k}`).join(", ") : "ninguna") +
        "."
    );
  }
  return lines.join("\n");
}
