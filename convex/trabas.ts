import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { callResend } from "./_helpers/email";
import { getUserRoles } from "./_helpers/auth";
import { isSeedUser, visibilityGaps } from "./sitters";
import { esDestinatario, deBaja, mailsHoy, cupoLibre, SOPORTE } from "./primeraReserva";
import {
  CLAVE_CONTEO, CLAVE_MODO, DIA, MODO_POR_DEFECTO, ORDEN, SEGMENTOS, TOPE_DIA,
  armarArregloPropuesto, armarAviso, armarPregunta, armarResumen, causaDe, estadoArreglo, motivoParaNoPreguntar,
  nuevoToken, opcionDe, ordenar, revisarTraba, segmentoDe,
  type Conteo, type Modo, type Resumen, type Segmento,
} from "./trabasLogica";

// Dueños trabados (PM 16/12). La lógica y los textos están en trabasLogica.ts; acá van las lecturas, el cron
// diario, los mails y lo que llama convex/http.ts (/traba y /traba/arreglo).
//
// Modo (settings "trabas_modo"):
//   "prueba" (por defecto): el cron solo cuenta quién está trabado. Ningún mail sale a usuarios.
//                           `trabas:probar` manda a founder@ una pregunta de muestra por paso.
//   "usuarios":             el cron pregunta de verdad (máx. TOPE_DIA por día, dentro del cupo de rutinas).
//   "apagado":              no hace nada.
// Cambiar: npx convex run --prod trabas:cambiarModo '{"modo":"usuarios"}'

const FOUNDER = "founder@pawpal.lat";
const MIN_RADIO_KM = 10;
/** Tipos de campanita que significan "también le llegó un mail de rutina" (primeraReserva.ts, dniCampana.ts). */
const TIPOS_CON_MAIL = new Set(["primera_reserva_1", "reactivar_cuidador_1", "dni_campana_1", "rescate_rol_1", "chat_sin_respuesta"]);
/** Respuestas que dicen algo útil pero no piden un cambio en la app: van al resumen semanal, no a un mail de arreglo. */
const NO_ACCIONABLES = new Set(["todavia_no", "ya_resolvi", "cambie_planes", "encontre_otro"]);

/** Azar para los tokens de los links del mail (28 caracteres, imposibles de adivinar). */
const azar = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 2 ** 32; };
const urlBase = () => process.env.CONVEX_SITE_URL ?? "";
const primerNombre = (u: any) => String(u?.name ?? "").trim().split(/\s+/)[0] ?? "";

async function filaSetting(ctx: any, key: string) {
  return ((await ctx.db.query("settings").collect()) as any[]).find((s) => s.key === key) ?? null;
}
async function guardarSetting(ctx: any, key: string, value: any) {
  const fila = await filaSetting(ctx, key);
  if (fila) await ctx.db.patch(fila._id, { value, updatedAt: Date.now() });
  else await ctx.db.insert("settings", { key, value, updatedAt: Date.now() });
}
export async function leerModo(ctx: any): Promise<Modo> {
  const v = (await filaSetting(ctx, CLAVE_MODO))?.value;
  return v === "usuarios" || v === "apagado" || v === "prueba" ? v : MODO_POR_DEFECTO;
}

function km(a: any, b: any) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad, dLng = (b.longitude - a.longitude) * rad;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

/** Dueños "puros" que podrían recibir la pregunta, con el resumen de lo que hicieron. */
async function resumenesDeDuenos(ctx: any) {
  const users = (await ctx.db.query("users").collect()) as any[];
  const porId = new Map(users.map((u) => [String(u._id), u]));
  const profiles = new Map(((await ctx.db.query("sitterProfiles").collect()) as any[]).map((p) => [String(p.userId), p]));
  const servicios = new Map<string, any[]>();
  for (const s of (await ctx.db.query("sitterServices").collect()) as any[]) {
    const k = String(s.sitterId);
    if (!servicios.has(k)) servicios.set(k, []);
    servicios.get(k)!.push(s);
  }
  const esCuidador = (u: any) => !!u && getUserRoles(u).includes("sitter");
  const visibles = users.filter((u) => esCuidador(u) && u.isActive && !isSeedUser(u) &&
    visibilityGaps(u, profiles.get(String(u._id)), servicios.get(String(u._id)) ?? []).length === 0);

  const mascotas = new Map<string, { nombre: string; en: number }[]>();
  for (const p of (await ctx.db.query("pets").collect()) as any[]) {
    if (p.isActive === false) continue;
    const k = String(p.ownerId);
    if (!mascotas.has(k)) mascotas.set(k, []);
    mascotas.get(k)!.push({ nombre: String(p.name ?? ""), en: p._creationTime });
  }
  const reservas = new Map<string, { estado: string; en: number }[]>();
  for (const b of (await ctx.db.query("bookings").collect()) as any[]) {
    const k = String(b.ownerId);
    if (!reservas.has(k)) reservas.set(k, []);
    reservas.get(k)!.push({ estado: b.status, en: b._creationTime });
  }
  // Charlas dueño -> cuidador
  const convs = new Map(((await ctx.db.query("conversations").collect()) as any[]).map((c) => [String(c._id), c]));
  const charla = new Map<string, { primero?: number; contestaron: boolean; ultimo?: number }>();
  const msgs = ((await ctx.db.query("messages").collect()) as any[])
    .filter((m) => m.conversationId && m.messageType !== "system" && !m.isDeleted)
    .sort((a, b) => a._creationTime - b._creationTime);
  for (const m of msgs) {
    const c = convs.get(String(m.conversationId));
    if (!c) continue;
    const de = String(m.senderId);
    const para = String(c.participant1Id) === de ? String(c.participant2Id) : String(c.participant1Id);
    const remitente = porId.get(de), destino = porId.get(para);
    if (!remitente || !destino) continue;
    if (!esCuidador(remitente) && esCuidador(destino)) {
      const x = charla.get(de) ?? { contestaron: false };
      x.primero ??= m._creationTime;
      x.ultimo = m._creationTime;
      charla.set(de, x);
    } else if (esCuidador(remitente) && charla.has(para)) {
      const x = charla.get(para)!;
      x.contestaron = true;
      x.ultimo = m._creationTime;
    }
  }

  const out: { user: any; resumen: Resumen }[] = [];
  for (const u of users) {
    if (!esDestinatario(u) || !getUserRoles(u).includes("owner") || esCuidador(u)) continue;
    const tieneCoords = u.latitude != null && u.longitude != null;
    const cerca = visibles.filter((s) => s._id !== u._id && (tieneCoords && s.latitude != null && s.longitude != null
      ? km(u, s) <= MIN_RADIO_KM : !!u.city && s.city === u.city)).length;
    const c = charla.get(String(u._id));
    out.push({
      user: u,
      resumen: {
        alta: u._creationTime,
        mascotas: mascotas.get(String(u._id)) ?? [],
        primerMensajeEn: c?.primero,
        leContestaron: !!c?.contestaron,
        ultimoMensajeEn: c?.ultimo,
        reservas: reservas.get(String(u._id)) ?? [],
        cuidadoresCerca: cerca,
      },
    });
  }
  return out;
}

const conteoVacio = (): Conteo => ({ sin_mascota: 0, sin_contacto: 0, sin_respuesta: 0, charla_sin_reserva: 0, reserva_caida: 0, apuestas: {} });

/** Suma una respuesta a su grupo (arreglo). Devuelve el arreglo si con esta respuesta llegó al umbral. */
async function agrupar(ctx: any, traba: any) {
  if (!traba.opcion) return null;
  const causa = causaDe(traba.segmento, traba.opcion);
  const existentes = (await ctx.db.query("arreglosTraba").withIndex("by_causa", (q: any) => q.eq("causa", causa)).collect()) as any[];
  // Un arreglo cerrado o ya avisado no junta más: la misma causa abre uno nuevo
  let arreglo = existentes.find((a) => a.esPrueba === traba.esPrueba && ["juntando", "propuesto", "reabierto"].includes(a.estado));
  const ahora = Date.now();
  let arregloId: Id<"arreglosTraba">;
  let antes = "juntando";
  if (!arreglo) {
    arregloId = await ctx.db.insert("arreglosTraba", {
      causa, segmento: traba.segmento, opcion: traba.opcion, estado: "juntando", usuarios: 1, esPrueba: traba.esPrueba, creadoEn: ahora,
    });
    arreglo = { _id: arregloId, estado: "juntando", usuarios: 1 };
  } else {
    arregloId = arreglo._id;
    antes = arreglo.estado;
    arreglo.usuarios += 1;
  }
  const despues = estadoArreglo(antes, arreglo.usuarios);
  await ctx.db.patch(arregloId, { usuarios: arreglo.usuarios, estado: despues, ...(despues === "propuesto" && antes !== "propuesto" ? { propuestoEn: ahora } : {}) });
  await ctx.db.patch(traba._id, { arregloId, estado: "en_arreglo" });
  if (despues === "propuesto" && antes !== "propuesto" && !NO_ACCIONABLES.has(traba.opcion)) {
    await ctx.scheduler.runAfter(0, internal.trabas.mailArregloPropuesto, { arregloId });
  }
  return despues;
}

// ══════════════════════════════════════════════════════════════════════════════
// Cron diario
// ══════════════════════════════════════════════════════════════════════════════
export const diario = internalMutation({
  args: { dryRun: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const ahora = Date.now();
    const modo = await leerModo(ctx);
    const resumen = { modo, dryRun: !!args.dryRun, trabados: 0, elegibles: 0, preguntas: 0, avisos: 0, cambiosDeEstado: 0, motivos: {} as Record<string, number>, conteo: conteoVacio() };
    if (modo === "apagado") return resumen;

    const duenos = await resumenesDeDuenos(ctx);
    const actualPorUser = new Map<string, ReturnType<typeof segmentoDe>>();
    for (const d of duenos) {
      const s = segmentoDe(d.resumen, ahora);
      actualPorUser.set(String(d.user._id), s);
      if (!s) continue;
      resumen.trabados++;
      resumen.conteo[s.segmento]++;
      const k = causaDe(s.segmento, s.apuesta);
      resumen.conteo.apuestas[k] = (resumen.conteo.apuestas[k] ?? 0) + 1;
    }
    if (!args.dryRun) await guardarSetting(ctx, CLAVE_CONTEO, { en: ahora, ...resumen.conteo });

    // 1. Trabas abiertas: ¿avanzó solo, venció, se cerró?
    for (const estado of ["preguntado", "respondido", "avisado"]) {
      for (const t of (await ctx.db.query("trabas").withIndex("by_estado", (q) => q.eq("estado", estado)).collect()) as any[]) {
        if (t.esPrueba) continue;
        const nuevo = revisarTraba(t, t.userId ? actualPorUser.get(String(t.userId)) ?? null : null, ahora);
        if (!nuevo) continue;
        resumen.cambiosDeEstado++;
        if (!args.dryRun) await ctx.db.patch(t._id, { estado: nuevo, cerradoEn: ahora });
      }
    }
    // Arreglos avisados sin trabas abiertas: cerrados
    for (const a of (await ctx.db.query("arreglosTraba").withIndex("by_estado", (q) => q.eq("estado", "avisado")).collect()) as any[]) {
      const suyas = (await ctx.db.query("trabas").withIndex("by_arreglo", (q) => q.eq("arregloId", a._id)).collect()) as any[];
      if (suyas.every((t) => t.estado === "cerrado") && !args.dryRun) await ctx.db.patch(a._id, { estado: "cerrado", cerradoEn: ahora });
    }

    if (modo !== "usuarios") return resumen;
    let cupo = Math.min(TOPE_DIA, cupoLibre(await mailsHoy(ctx, ahora), "trabas"));

    // 2. Primero los avisos de arreglos publicados (le debemos la respuesta a quien nos contestó)
    for (const t of (await ctx.db.query("trabas").withIndex("by_estado", (q) => q.eq("estado", "por_avisar")).collect()) as any[]) {
      if (t.esPrueba) continue;
      if (cupo <= 0) break;
      cupo--;
      resumen.avisos++;
      if (args.dryRun) continue;
      await ctx.db.patch(t._id, { estado: "avisado", avisadoEn: ahora });
      await ctx.scheduler.runAfter(0, internal.trabas.enviarAviso, { trabaId: t._id });
    }

    // 3. Preguntas nuevas
    const candidatos: { user: any; segmento: Segmento; apuesta: string; desde: number; mascota?: string }[] = [];
    for (const d of duenos) {
      const s = actualPorUser.get(String(d.user._id));
      if (!s) continue;
      const notifs = (await ctx.db.query("notifications").withIndex("by_userId", (q) => q.eq("userId", d.user._id)).collect()) as any[];
      const previas = (await ctx.db.query("trabas").withIndex("by_userId", (q) => q.eq("userId", d.user._id)).collect()) as any[];
      const mailsRecientes = notifs.filter((n) => TIPOS_CON_MAIL.has(n.type)).map((n) => n._creationTime);
      if (d.user.welcomeEmailSentAt) mailsRecientes.push(d.user.welcomeEmailSentAt);
      const motivo = motivoParaNoPreguntar({ segmento: s.segmento, deBaja: deBaja(notifs), mailsRecientes, previas: previas.filter((p) => !p.esPrueba), ahora });
      if (motivo) { resumen.motivos[motivo] = (resumen.motivos[motivo] ?? 0) + 1; continue; }
      candidatos.push({ user: d.user, ...s, mascota: d.resumen.mascotas.length === 1 ? d.resumen.mascotas[0].nombre : undefined });
    }
    resumen.elegibles = candidatos.length;
    for (const c of ordenar(candidatos)) {
      if (cupo <= 0) break;
      cupo--;
      resumen.preguntas++;
      if (args.dryRun) continue;
      const trabaId = await ctx.db.insert("trabas", {
        userId: c.user._id, segmento: c.segmento, apuesta: c.apuesta, mascota: c.mascota, token: nuevoToken(azar),
        estado: "preguntado", preguntadoEn: ahora, esPrueba: false,
      });
      await ctx.scheduler.runAfter(0, internal.trabas.enviarPregunta, { trabaId });
    }
    return resumen;
  },
});

// ══════════════════════════════════════════════════════════════════════════════
// Mails
// ══════════════════════════════════════════════════════════════════════════════
export const datosMail = internalQuery({
  args: { trabaId: v.id("trabas") },
  handler: async (ctx, { trabaId }) => {
    const t = await ctx.db.get(trabaId);
    if (!t) return null;
    const user: any = t.userId ? await ctx.db.get(t.userId) : null;
    const arreglo: any = t.arregloId ? await ctx.db.get(t.arregloId) : null;
    return {
      traba: t,
      para: t.esPrueba ? FOUNDER : user?.email ?? null,
      nombre: t.esPrueba ? "Juan" : primerNombre(user),
      nota: arreglo?.nota ?? "",
    };
  },
});

export const enviarPregunta = internalAction({
  args: { trabaId: v.id("trabas") },
  handler: async (ctx, { trabaId }): Promise<boolean> => {
    const d = await ctx.runQuery(internal.trabas.datosMail, { trabaId });
    if (!d?.para || !urlBase()) return false;
    const t = d.traba;
    const mail = armarPregunta({ nombre: d.nombre, mascota: t.mascota, segmento: t.segmento as Segmento, apuesta: t.apuesta, urlBase: urlBase(), token: t.token });
    const asunto = t.esPrueba ? `[PRUEBA ${SEGMENTOS[t.segmento as Segmento].nombre}] ${mail.subject}` : mail.subject;
    return await callResend(d.para, asunto, mail.html, SOPORTE);
  },
});

export const enviarAviso = internalAction({
  args: { trabaId: v.id("trabas") },
  handler: async (ctx, { trabaId }): Promise<boolean> => {
    const d = await ctx.runQuery(internal.trabas.datosMail, { trabaId });
    if (!d?.para || !urlBase() || !d.traba.opcion) return false;
    const t = d.traba;
    const mail = armarAviso({ nombre: d.nombre, segmento: t.segmento as Segmento, opcion: t.opcion!, nota: d.nota, urlBase: urlBase(), token: t.token });
    return await callResend(d.para, t.esPrueba ? `[PRUEBA] ${mail.subject}` : mail.subject, mail.html, SOPORTE);
  },
});

export const datosArreglo = internalQuery({
  args: { arregloId: v.id("arreglosTraba") },
  handler: async (ctx, { arregloId }) => {
    const a = await ctx.db.get(arregloId);
    if (!a) return null;
    const suyas = await ctx.db.query("trabas").withIndex("by_arreglo", (q) => q.eq("arregloId", arregloId)).collect();
    return {
      arreglo: a,
      confirmaron: suyas.filter((t) => t.opcion === t.apuesta).length,
      textos: suyas.map((t) => t.texto ?? "").filter(Boolean),
    };
  },
});

export const mailArregloPropuesto = internalAction({
  args: { arregloId: v.id("arreglosTraba") },
  handler: async (ctx, { arregloId }): Promise<boolean> => {
    const d = await ctx.runQuery(internal.trabas.datosArreglo, { arregloId });
    if (!d) return false;
    const a = d.arreglo;
    const mail = armarArregloPropuesto({
      arregloId: String(arregloId), segmento: a.segmento as Segmento, opcion: a.opcion, usuarios: a.usuarios,
      confirmaron: d.confirmaron, textos: d.textos, esPrueba: a.esPrueba,
    });
    return await callResend(FOUNDER, mail.subject, mail.html);
  },
});

// ══════════════════════════════════════════════════════════════════════════════
// Lo que llama http.ts
// ══════════════════════════════════════════════════════════════════════════════
export const porToken = internalQuery({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    if (!token || token.length > 64) return null;
    const t = await ctx.db.query("trabas").withIndex("by_token", (q) => q.eq("token", token)).first();
    if (!t) return null;
    return { segmento: t.segmento, apuesta: t.apuesta, mascota: t.mascota, opcion: t.opcion, estado: t.estado };
  },
});

export const responder = internalMutation({
  args: { token: v.string(), opcion: v.string(), texto: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const t: any = await ctx.db.query("trabas").withIndex("by_token", (q) => q.eq("token", args.token)).first();
    if (!t || !opcionDe(t.segmento, args.opcion)) return null;
    const texto = (args.texto ?? "").trim().slice(0, 1000) || undefined;
    // Ya está en un grupo: no cambiamos la causa (cambiaría el conteo), solo sumamos el texto
    if (t.arregloId) {
      if (texto) await ctx.db.patch(t._id, { texto });
      return { segmento: t.segmento, opcion: t.opcion };
    }
    await ctx.db.patch(t._id, { opcion: args.opcion, texto, respondidoEn: Date.now(), estado: "respondido" });
    await agrupar(ctx, { ...t, opcion: args.opcion });
    return { segmento: t.segmento, opcion: args.opcion };
  },
});

export const responderAviso = internalMutation({
  args: { token: v.string(), r: v.string(), texto: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const t: any = await ctx.db.query("trabas").withIndex("by_token", (q) => q.eq("token", args.token)).first();
    if (!t || t.estado !== "avisado" || (args.r !== "funciona" && args.r !== "sigue")) return false;
    const ahora = Date.now();
    const texto = (args.texto ?? "").trim().slice(0, 1000);
    if (args.r === "funciona") {
      await ctx.db.patch(t._id, { estado: "cerrado", resultadoAviso: "funciona", cerradoEn: ahora });
    } else {
      await ctx.db.patch(t._id, { estado: "reabierto", resultadoAviso: "sigue", ...(texto ? { texto: `${t.texto ? t.texto + " | " : ""}Después del arreglo: ${texto}` } : {}) });
      if (t.arregloId) {
        const a: any = await ctx.db.get(t.arregloId);
        if (a && a.estado !== "reabierto") {
          await ctx.db.patch(a._id, { estado: "reabierto" });
          await ctx.scheduler.runAfter(0, internal.trabas.mailArregloPropuesto, { arregloId: a._id });
        }
      }
    }
    return true;
  },
});

// ══════════════════════════════════════════════════════════════════════════════
// A mano (npx convex run --prod trabas:...)
// ══════════════════════════════════════════════════════════════════════════════

/** Cuántos dueños están trabados en cada paso hoy. No escribe nada. */
export const verConteo = internalQuery({
  args: {},
  handler: async (ctx) => {
    const ahora = Date.now();
    const conteo = conteoVacio();
    let duenos = 0;
    for (const d of await resumenesDeDuenos(ctx)) {
      duenos++;
      const s = segmentoDe(d.resumen, ahora);
      if (!s) continue;
      conteo[s.segmento]++;
      const k = causaDe(s.segmento, s.apuesta);
      conteo.apuestas[k] = (conteo.apuestas[k] ?? 0) + 1;
    }
    return { duenosQueRecibirianMail: duenos, modo: await leerModo(ctx), conteo };
  },
});

export const cambiarModo = internalMutation({
  args: { modo: v.union(v.literal("apagado"), v.literal("prueba"), v.literal("usuarios")) },
  handler: async (ctx, { modo }) => {
    await guardarSetting(ctx, CLAVE_MODO, modo);
    return modo;
  },
});

/** Una pregunta de muestra por paso, a founder@ (o solo `segmento`). Las respuestas quedan como prueba. */
export const probar = internalMutation({
  args: { segmento: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const segs = ORDEN.filter((s) => !args.segmento || s === args.segmento).reverse();
    const ids: string[] = [];
    for (const segmento of segs) {
      const apuesta = Object.keys(SEGMENTOS[segmento].apuestas).slice(-1)[0];
      const trabaId = await ctx.db.insert("trabas", {
        segmento, apuesta, mascota: segmento === "sin_contacto" ? "Alegra" : undefined, token: nuevoToken(azar),
        estado: "preguntado", preguntadoEn: Date.now(), esPrueba: true,
      });
      ids.push(String(trabaId));
      await ctx.scheduler.runAfter(0, internal.trabas.enviarPregunta, { trabaId });
    }
    return { mandadas: ids.length, a: FOUNDER };
  },
});

/** Prueba del agrupado: `n` respuestas de prueba iguales (sin mail a nadie salvo el de arreglo propuesto a founder@). */
export const simularRespuestas = internalMutation({
  args: { segmento: v.string(), opcion: v.string(), n: v.number() },
  handler: async (ctx, args) => {
    if (!opcionDe(args.segmento, args.opcion) || args.n < 1 || args.n > 10) throw new Error("segmento u opción inválidos");
    let ultimo: string | null = null;
    for (let i = 0; i < args.n; i++) {
      const trabaId = await ctx.db.insert("trabas", {
        segmento: args.segmento, apuesta: Object.keys(SEGMENTOS[args.segmento as Segmento].apuestas)[0], token: nuevoToken(azar),
        estado: "respondido", preguntadoEn: Date.now(), respondidoEn: Date.now(), opcion: args.opcion,
        texto: `Respuesta de prueba ${i + 1}`, esPrueba: true,
      });
      ultimo = await agrupar(ctx, await ctx.db.get(trabaId));
    }
    return { estadoDelArreglo: ultimo };
  },
});

/** Cuando el arreglo ya está publicado: queda para avisar a cada dueño del grupo (el cron diario manda los mails). */
export const marcarPublicado = internalMutation({
  args: { arregloId: v.id("arreglosTraba"), nota: v.string() },
  handler: async (ctx, { arregloId, nota }) => {
    const a = await ctx.db.get(arregloId);
    if (!a) throw new Error("No existe ese arreglo");
    const ahora = Date.now();
    await ctx.db.patch(arregloId, { estado: "avisado", nota: nota.trim().slice(0, 400), publicadoEn: ahora, avisadoEn: ahora });
    const suyas = await ctx.db.query("trabas").withIndex("by_arreglo", (q) => q.eq("arregloId", arregloId)).collect();
    let n = 0;
    for (const t of suyas) {
      if (t.estado !== "en_arreglo" && t.estado !== "reabierto") continue;
      n++;
      if (t.esPrueba) {
        // Prueba: el aviso sale ya, a founder@
        await ctx.db.patch(t._id, { estado: "avisado", avisadoEn: ahora });
        await ctx.scheduler.runAfter(0, internal.trabas.enviarAviso, { trabaId: t._id });
      } else {
        await ctx.db.patch(t._id, { estado: "por_avisar" });
      }
    }
    return { porAvisar: n, esPrueba: a.esPrueba };
  },
});

/** Borra todo lo de prueba (trabas y arreglos con esPrueba). */
export const borrarPruebas = internalMutation({
  args: {},
  handler: async (ctx) => {
    let n = 0;
    for (const t of await ctx.db.query("trabas").collect()) if (t.esPrueba) { await ctx.db.delete(t._id); n++; }
    for (const a of await ctx.db.query("arreglosTraba").collect()) if (a.esPrueba) { await ctx.db.delete(a._id); n++; }
    return { borrados: n };
  },
});

// ══════════════════════════════════════════════════════════════════════════════
// Resumen semanal a founder@
// ══════════════════════════════════════════════════════════════════════════════
export const datosResumen = internalQuery({
  args: {},
  handler: async (ctx) => {
    const ahora = Date.now();
    const semana = ahora - 7 * DIA;
    const trabas = (await ctx.db.query("trabas").collect()).filter((t) => !t.esPrueba);
    const deLaSemana = trabas.filter((t) => t.preguntadoEn >= semana);
    const respondidas = trabas.filter((t) => t.respondidoEn && t.respondidoEn >= semana);
    const causas = new Map<string, number>();
    for (const t of trabas) if (t.opcion) causas.set(causaDe(t.segmento, t.opcion), (causas.get(causaDe(t.segmento, t.opcion)) ?? 0) + 1);
    const arreglos = (await ctx.db.query("arreglosTraba").collect()).filter((a) => !a.esPrueba && a.estado !== "cerrado");
    return {
      modo: await leerModo(ctx),
      conteo: ((await filaSetting(ctx, CLAVE_CONTEO))?.value ?? null) as Conteo | null,
      semana: {
        preguntados: deLaSemana.length,
        respondieron: respondidas.length,
        acertamos: respondidas.filter((t) => t.opcion === t.apuesta).length,
        destrabados: trabas.filter((t) => t.estado === "destrabado" && (t.cerradoEn ?? 0) >= semana).length,
      },
      causas: [...causas].map(([causa, n]) => ({ causa, n })).sort((a, b) => b.n - a.n),
      arreglos: arreglos.map((a) => ({ causa: a.causa, estado: a.estado, usuarios: a.usuarios })),
    };
  },
});

export const resumenSemanal = internalAction({
  args: { soloVer: v.optional(v.boolean()) },
  handler: async (ctx, { soloVer }): Promise<string> => {
    const d = await ctx.runQuery(internal.trabas.datosResumen, {});
    if (d.modo === "apagado") return "apagado";
    const mail = armarResumen(d);
    if (soloVer) return JSON.stringify(d);
    return (await callResend(FOUNDER, mail.subject, mail.html)) ? "enviado" : "fallo";
  },
});

