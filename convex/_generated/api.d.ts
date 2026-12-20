/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as _helpers_apple from "../_helpers/apple.js";
import type * as _helpers_auth from "../_helpers/auth.js";
import type * as _helpers_avisosDueno from "../_helpers/avisosDueno.js";
import type * as _helpers_bookingNotices from "../_helpers/bookingNotices.js";
import type * as _helpers_bookingRules from "../_helpers/bookingRules.js";
import type * as _helpers_diagnostico from "../_helpers/diagnostico.js";
import type * as _helpers_email from "../_helpers/email.js";
import type * as _helpers_instagram from "../_helpers/instagram.js";
import type * as _helpers_pagoReglas from "../_helpers/pagoReglas.js";
import type * as _helpers_passwordReset from "../_helpers/passwordReset.js";
import type * as _helpers_push from "../_helpers/push.js";
import type * as actividad from "../actividad.js";
import type * as adBanners from "../adBanners.js";
import type * as admin from "../admin.js";
import type * as adminFix from "../adminFix.js";
import type * as aliados from "../aliados.js";
import type * as auth from "../auth.js";
import type * as authFunctions from "../authFunctions.js";
import type * as avisoActualizar from "../avisoActualizar.js";
import type * as avisosGrowth from "../avisosGrowth.js";
import type * as avisosNegocios from "../avisosNegocios.js";
import type * as badges from "../badges.js";
import type * as bienvenida from "../bienvenida.js";
import type * as bookings from "../bookings.js";
import type * as businessBookings from "../businessBookings.js";
import type * as businesses from "../businesses.js";
import type * as campanas from "../campanas.js";
import type * as chatHerramientas from "../chatHerramientas.js";
import type * as competencia from "../competencia.js";
import type * as concursoIg from "../concursoIg.js";
import type * as crons from "../crons.js";
import type * as debug from "../debug.js";
import type * as dniCampana from "../dniCampana.js";
import type * as dueno from "../dueno.js";
import type * as emails from "../emails.js";
import type * as embudoCalculo from "../embudoCalculo.js";
import type * as embudoSemanal from "../embudoSemanal.js";
import type * as explorar from "../explorar.js";
import type * as favorites from "../favorites.js";
import type * as feedback from "../feedback.js";
import type * as feedbackBot from "../feedbackBot.js";
import type * as feedbackDigest from "../feedbackDigest.js";
import type * as files from "../files.js";
import type * as fixSeedBadges from "../fixSeedBadges.js";
import type * as http from "../http.js";
import type * as igBot from "../igBot.js";
import type * as igOutreach from "../igOutreach.js";
import type * as insignias from "../insignias.js";
import type * as mailVacaciones from "../mailVacaciones.js";
import type * as mascotaVerano from "../mascotaVerano.js";
import type * as messages from "../messages.js";
import type * as metaPixel from "../metaPixel.js";
import type * as migrateServices from "../migrateServices.js";
import type * as mpMarketplace from "../mpMarketplace.js";
import type * as notifications from "../notifications.js";
import type * as origen from "../origen.js";
import type * as outreachFaq from "../outreachFaq.js";
import type * as outreachFirma from "../outreachFirma.js";
import type * as pagoDirecto from "../pagoDirecto.js";
import type * as panelCuidador from "../panelCuidador.js";
import type * as payments from "../payments.js";
import type * as perfilesDuplicados from "../perfilesDuplicados.js";
import type * as petRatings from "../petRatings.js";
import type * as pets from "../pets.js";
import type * as primeraReserva from "../primeraReserva.js";
import type * as pushEnvio from "../pushEnvio.js";
import type * as pushTokens from "../pushTokens.js";
import type * as reviews from "../reviews.js";
import type * as seed from "../seed.js";
import type * as seedBusinesses from "../seedBusinesses.js";
import type * as services from "../services.js";
import type * as sitters from "../sitters.js";
import type * as support from "../support.js";
import type * as supportBot from "../supportBot.js";
import type * as tienda from "../tienda.js";
import type * as users from "../users.js";
import type * as vacaciones from "../vacaciones.js";
import type * as verification from "../verification.js";
import type * as waBot from "../waBot.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  "_helpers/apple": typeof _helpers_apple;
  "_helpers/auth": typeof _helpers_auth;
  "_helpers/avisosDueno": typeof _helpers_avisosDueno;
  "_helpers/bookingNotices": typeof _helpers_bookingNotices;
  "_helpers/bookingRules": typeof _helpers_bookingRules;
  "_helpers/diagnostico": typeof _helpers_diagnostico;
  "_helpers/email": typeof _helpers_email;
  "_helpers/instagram": typeof _helpers_instagram;
  "_helpers/pagoReglas": typeof _helpers_pagoReglas;
  "_helpers/passwordReset": typeof _helpers_passwordReset;
  "_helpers/push": typeof _helpers_push;
  actividad: typeof actividad;
  adBanners: typeof adBanners;
  admin: typeof admin;
  adminFix: typeof adminFix;
  aliados: typeof aliados;
  auth: typeof auth;
  authFunctions: typeof authFunctions;
  avisoActualizar: typeof avisoActualizar;
  avisosGrowth: typeof avisosGrowth;
  avisosNegocios: typeof avisosNegocios;
  badges: typeof badges;
  bienvenida: typeof bienvenida;
  bookings: typeof bookings;
  businessBookings: typeof businessBookings;
  businesses: typeof businesses;
  campanas: typeof campanas;
  chatHerramientas: typeof chatHerramientas;
  competencia: typeof competencia;
  concursoIg: typeof concursoIg;
  crons: typeof crons;
  debug: typeof debug;
  dniCampana: typeof dniCampana;
  dueno: typeof dueno;
  emails: typeof emails;
  embudoCalculo: typeof embudoCalculo;
  embudoSemanal: typeof embudoSemanal;
  explorar: typeof explorar;
  favorites: typeof favorites;
  feedback: typeof feedback;
  feedbackBot: typeof feedbackBot;
  feedbackDigest: typeof feedbackDigest;
  files: typeof files;
  fixSeedBadges: typeof fixSeedBadges;
  http: typeof http;
  igBot: typeof igBot;
  igOutreach: typeof igOutreach;
  insignias: typeof insignias;
  mailVacaciones: typeof mailVacaciones;
  mascotaVerano: typeof mascotaVerano;
  messages: typeof messages;
  metaPixel: typeof metaPixel;
  migrateServices: typeof migrateServices;
  mpMarketplace: typeof mpMarketplace;
  notifications: typeof notifications;
  origen: typeof origen;
  outreachFaq: typeof outreachFaq;
  outreachFirma: typeof outreachFirma;
  pagoDirecto: typeof pagoDirecto;
  panelCuidador: typeof panelCuidador;
  payments: typeof payments;
  perfilesDuplicados: typeof perfilesDuplicados;
  petRatings: typeof petRatings;
  pets: typeof pets;
  primeraReserva: typeof primeraReserva;
  pushEnvio: typeof pushEnvio;
  pushTokens: typeof pushTokens;
  reviews: typeof reviews;
  seed: typeof seed;
  seedBusinesses: typeof seedBusinesses;
  services: typeof services;
  sitters: typeof sitters;
  support: typeof support;
  supportBot: typeof supportBot;
  tienda: typeof tienda;
  users: typeof users;
  vacaciones: typeof vacaciones;
  verification: typeof verification;
  waBot: typeof waBot;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
