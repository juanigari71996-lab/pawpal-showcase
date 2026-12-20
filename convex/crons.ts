import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// Copia de pruebas (dev): sin tareas automáticas. Leían la base llena de usuarios de prueba cada hora y eran
// la mitad del consumo del plan gratis de Convex (medido 10/11). En dev: `convex env set CRONS_APAGADOS 1`.
// Producción no tiene esa variable, así que ahí no cambia nada.
const apagados = process.env.CRONS_APAGADOS === "1";

if (!apagados) {

  // Every hour: premium competition ranking (convex/competencia.ts). Does nothing outside 25/11–7/12/2026.
  crons.hourly(
    "competencia premium: ranking",
    { minuteUTC: 41 },
    internal.competencia.recalcular,
    {}
  );

  // Every hour: "La mascota del verano" owners' contest, place of each pet in its country (convex/mascotaVerano.ts).
  // Does nothing outside 20/12/2026–3/2/2027.
  crons.hourly(
    "mascota del verano: puestos",
    { minuteUTC: 47 },
    internal.mascotaVerano.recalcular,
    {}
  );

  // Every hour: allies created by the IG bot 48 h ago without a banner -> mail to Growth (convex/aliados.ts).
  crons.hourly(
    "aliados sin banner a las 48 h",
    { minuteUTC: 17 },
    internal.aliados.revisarPendientes
  );

  // Every 10 minutes: welcome email to new users, once each (convex/bienvenida.ts).
  crons.interval(
    "welcome emails",
    { minutes: 10 },
    internal.bienvenida.enviarPendientes,
    {}
  );

  // Backup sweep: every hour, auto-confirm any bookings that have been in
  // "completed" status for 24+ hours with no owner response.
  // The primary mechanism is ctx.scheduler.runAfter() in updateBookingStatus;
  // this cron catches any that were missed (e.g. after a deploy).
  crons.hourly(
    "auto-confirm stale completions",
    { minuteUTC: 30 },
    internal.bookings.processAutoConfirmations
  );

  // Every hour: mark past-date bookings still in pending/accepted/in_progress
  // as "needs_confirmation" so the owner is prompted to confirm or dispute.
  crons.hourly(
    "expire past-date bookings",
    { minuteUTC: 0 },
    internal.bookings.processExpiredBookings
  );

  // Daily: auto-publish reviews that have been waiting 14+ days for
  // the counterparty to respond (Airbnb-style simultaneous reveal).
  crons.daily(
    "auto-publish stale reviews",
    { hourUTC: 6, minuteUTC: 0 },
    internal.reviews.autoPublishStaleReviews
  );

  // Monday 08:00 Buenos Aires (11:00 UTC): weekly digest of feedback and
  // support tickets, emailed to the founder for the Monday release proposal.
  crons.weekly(
    "weekly feedback digest",
    { dayOfWeek: "monday", hourUTC: 11, minuteUTC: 0 },
    internal.feedbackDigest.sendWeekly
  );

  // Monday 07:00 Buenos Aires (10:00 UTC): weekly funnel (owners and sitters), emailed to the founder
  // before the 07:23 "Embudo semanal" routine reads it (convex/embudoSemanal.ts). No PC needed.
  crons.weekly(
    "weekly funnel email",
    { dayOfWeek: "monday", hourUTC: 10, minuteUTC: 0 },
    internal.embudoSemanal.enviar,
    {}
  );

  // Weekly: renew the Instagram access token (it expires after 60 days).
  crons.weekly(
    "refresh instagram token",
    { dayOfWeek: "wednesday", hourUTC: 12, minuteUTC: 0 },
    internal.igBot.refreshToken
  );

  // Daily: delete DNI/selfie photos 30 days after the verification was reviewed.
  crons.daily(
    "purge reviewed verification documents",
    { hourUTC: 7, minuteUTC: 0 },
    internal.verification.purgeReviewedDocuments
  );

  // Hourly: in-app notice to sitters without a service and owners without a pet
  // (2 h after signup, one reminder 3 days later; convex/campanas.ts).
  crons.hourly(
    "onboarding reminders",
    { minuteUTC: 17 },
    internal.campanas.recordatoriosOnboarding,
    {}
  );

  // Routines to unlock the first booking (convex/primeraReserva.ts): owners without a booking get
  // sitters of their zone, sleeping sitters get what is missing, unanswered chats get one nudge.
  crons.daily("primera reserva: sugerir cuidadores", { hourUTC: 13, minuteUTC: 7 }, internal.primeraReserva.sugerirCuidadores, {});
  crons.daily("primera reserva: cuidadores dormidos", { hourUTC: 14, minuteUTC: 7 }, internal.primeraReserva.cuidadoresDormidos, {});
  crons.hourly("primera reserva: chats sin respuesta", { minuteUTC: 47 }, internal.primeraReserva.chatsSinRespuesta, {});
  // Google/Apple accounts that never picked a role: "¿Buscás cuidador o sos cuidador?" (08/12; 10 mails/day share)
  crons.daily("primera reserva: rescate sin rol (manana)", { hourUTC: 12, minuteUTC: 37 }, internal.primeraReserva.rescatarSinRol, {});
  crons.daily("primera reserva: rescate sin rol (noche)", { hourUTC: 21, minuteUTC: 37 }, internal.primeraReserva.rescatarSinRol, {});

  // Ask visible sitters without a DNI to verify (email + bell + push, max 2; convex/dniCampana.ts).
  crons.daily("pedir dni a cuidadores", { hourUTC: 15, minuteUTC: 37 }, internal.dniCampana.pedirDni, {});
  // Dueños trabados (convex/trabas.ts, 16/12): cuenta en qué paso se traba cada dueño y, solo en modo "usuarios",
  // le manda UNA pregunta (máx. 5 por día, del cupo de rutinas). En modo "prueba" (por defecto) no sale ningún mail.
  crons.daily("duenos trabados: deteccion diaria", { hourUTC: 15, minuteUTC: 7 }, internal.trabas.diario, {});
  // Lunes 07:30 Buenos Aires: resumen a founder@ (agregados, sin datos personales).
  crons.weekly("duenos trabados: resumen semanal", { dayOfWeek: "monday", hourUTC: 10, minuteUTC: 30 }, internal.trabas.resumenSemanal, {});

  // 03:13 de Buenos Aires: rehace el índice de Explorar entero y rota a los que empatan (convex/explorar.ts, #68 y #74)
  crons.daily("explorar: reconstruir indice", { hourUTC: 6, minuteUTC: 13 }, internal.explorar.reconstruir, {});

  // Cada 15 min: altas, primeras mascotas y primeras charlas a la API de conversiones de Meta (convex/metaPixel.ts).
  // Sin META_PIXEL_ID y META_CAPI_TOKEN no hace nada.
  crons.interval("meta: eventos de conversion", { minutes: 15 }, internal.metaPixel.enviar, {});
  // 04:53 de Buenos Aires: borra cookies de Meta de cuentas borradas o sin uso hace 90 días.
  crons.daily("meta: limpiar navegadores", { hourUTC: 7, minuteUTC: 53 }, internal.metaPixel.limpiar, {});

  // 00:20 de Buenos Aires: prende las vacaciones que empiezan hoy y apaga las que terminaron ayer (convex/vacaciones.ts)
  crons.daily("vacaciones: aplicar fechas", { hourUTC: 3, minuteUTC: 20 }, internal.vacaciones.aplicarFechas, {});
}

export default crons;
