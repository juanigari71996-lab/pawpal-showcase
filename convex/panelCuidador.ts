// Panel del cuidador (versión 23/11, ítems 14 y 17): contadores de la barra de abajo y "¿ya aparezco en Explorar?".
import { query } from "./_generated/server";
import { getUserRoles, resolveUser } from "./_helpers/auth";
import { isSeedUser, visibilityGaps } from "./sitters";

/**
 * Cuántas solicitudes de reserva esperan respuesta (para el contador de "Reservas" en la barra de abajo).
 * Lee solo las pendientes del cuidador con sesión (índice by_sitterId_and_status), con tope de 20.
 */
export const solicitudesPendientes = query({
  args: {},
  handler: async (ctx) => {
    const user = await resolveUser(ctx);
    if (!user || !getUserRoles(user).includes("sitter")) return 0;
    const pendientes = await ctx.db
      .query("bookings")
      .withIndex("by_sitterId_and_status", (q) => q.eq("sitterId", user._id).eq("status", "pending"))
      .take(20);
    return pendientes.length;
  },
});

/**
 * Cuántas charlas tienen mensajes sin leer (contador de "Mensajes" en la barra de abajo del cuidador).
 * Mismo dato que muestra la bandeja (unreadCount1/unreadCount2 de cada charla, sin las archivadas), con tope de 200 charlas por lado.
 */
export const charlasSinLeer = query({
  args: {},
  handler: async (ctx) => {
    const user = await resolveUser(ctx);
    if (!user) return 0;
    const [como1, como2] = await Promise.all([
      ctx.db.query("conversations").withIndex("by_participant1", (q) => q.eq("participant1Id", user._id)).take(200),
      ctx.db.query("conversations").withIndex("by_participant2", (q) => q.eq("participant2Id", user._id)).take(200),
    ]);
    return (
      como1.filter((c) => (c.unreadCount1 ?? 0) > 0 && !c.isArchived1).length +
      como2.filter((c) => (c.unreadCount2 ?? 0) > 0 && !c.isArchived2).length
    );
  },
});

/**
 * "¿Ya aparezco en Explorar?" para el panel (CUIDADOR-6), con la misma regla que arma el índice de Explorar
 * (explorar.ts, claveDe): rol de cuidador, cuenta activa, no de demostración y sin nada de visibilityGaps (perfil,
 * disponible, sin vacaciones, ciudad, foto, descripción y un servicio prendido). Una prueba compara las dos cosas.
 * Además lo que usa "Mientras llega tu primera solicitud" (CUIDADOR-8): si marcó su zona y cómo va el DNI.
 */
export const estado = query({
  args: {},
  handler: async (ctx) => {
    const user = await resolveUser(ctx);
    if (!user || !getUserRoles(user).includes("sitter")) return null;
    const perfiles = await ctx.db
      .query("sitterProfiles")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .collect();
    const profile = perfiles.length ? perfiles[perfiles.length - 1] : null;
    const services = await ctx.db
      .query("sitterServices")
      .withIndex("by_sitterId", (q) => q.eq("sitterId", user._id))
      .collect();
    const faltan = visibilityGaps(user, profile, services);
    if (isSeedUser(user)) faltan.push({ key: "demo", label: "Las cuentas de demostración no aparecen en Explorar", link: "/help" });
    const u = user as any;
    return {
      visible: faltan.length === 0,
      faltan,
      ciudad: (u.city as string | undefined) ?? null,
      conUbicacion: typeof u.latitude === "number" && typeof u.longitude === "number",
      // Sus propias coordenadas (para nombrar el barrio en el panel); a nadie más se le devuelven así
      lat: typeof u.latitude === "number" ? (u.latitude as number) : null,
      lng: typeof u.longitude === "number" ? (u.longitude as number) : null,
      dni: (u.verificationStatus as string | undefined) ?? null,
      vacaciones: profile
        ? {
            prendidas: !!profile.isOnVacation,
            desde: (profile.vacationStart as string | undefined) ?? null,
            hasta: (profile.vacationEnd as string | undefined) ?? null,
          }
        : null,
    };
  },
});
