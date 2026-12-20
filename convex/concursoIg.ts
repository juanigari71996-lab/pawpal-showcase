import { internalMutation, internalQuery } from "./_generated/server";
import { v } from "convex/values";
import { INICIO, FIN, PUNTOS, diaBA, sumarHistoriaBot, type Tipo } from "./competencia";

// Concurso navideño (PM 08/12, tarjeta "Sí, armarlo" en Producto + "escribirles DM" en el hilo de reposteos):
// cuando alguien nos menciona en una historia, el bot le agradece y le pide el mail de su cuenta de PawPal. Con ese mail
// queda unida su cuenta de IG (igVinculos) y suman solas, sin carga a mano, las historias de ese día y de los días
// siguientes: 5 puntos, una por día, del 26/11 al 24/12 (competencia.sumarHistoriaBot).
// Un reposteo sin mención no llega a la API de Instagram: esos los sigue cargando Growth a mano.

export const MENSAJE = {
  pedirMail:
    "¡Gracias por mencionarnos en tu historia! 🐾 En el Concurso navideño cada día que nos mencionás suma 5 puntos. Para sumártelos, pasanos el mail con el que te registraste en PawPal como cuidador o negocio.",
  sumada:
    "¡Gracias por mencionarnos! Sumaste 5 puntos en el Concurso navideño por la historia de hoy. Podés sumar 5 más cada día que nos menciones, hasta el 24/12.",
  vinculada: (puntos: number) =>
    `¡Listo! Tu Instagram quedó unido a tu cuenta de PawPal${puntos > 0 ? ` y sumaste ${puntos} puntos en el Concurso navideño` : ""}. Desde ahora, cada día que nos menciones en una historia los 5 puntos se suman solos.`,
  noEncontrada:
    "No encontramos una cuenta de cuidador o de negocio con ese mail. Fijate que sea el mismo con el que entrás a la app. Si todavía no estás registrado, entrá a pawpal.lat, registrate como cuidador y después pasanos el mail por acá.",
} as const;

const DIA_MS = 24 * 60 * 60 * 1000;
/** Hasta cuántos días atrás una historia sin cuenta unida espera el mail. */
const ESPERA_MAIL_DIAS = 30;
const MAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;

/** Cuenta de PawPal que participa para ese mail: cuidador (con perfil de cuidador) o negocio. */
async function participantePorMail(ctx: any, mail: string): Promise<{ tipo: Tipo; participanteId: string } | null> {
  const candidatos = new Set([mail, mail.toLowerCase()]);
  for (const m of candidatos) {
    const users = await ctx.db.query("users").withIndex("email", (q: any) => q.eq("email", m)).take(5);
    for (const u of users) {
      if (u.isActive === false || u.deletedAt) continue;
      const perfil = await ctx.db.query("sitterProfiles").withIndex("by_userId", (q: any) => q.eq("userId", u._id)).first();
      if (perfil) return { tipo: "cuidador", participanteId: String(u._id) };
      const negocio = await ctx.db.query("businesses").withIndex("by_userId", (q: any) => q.eq("userId", u._id)).first();
      if (negocio && negocio.isActive !== false && !negocio.deletedAt) return { tipo: "negocio", participanteId: String(negocio._id) };
    }
  }
  return null;
}

/**
 * Un DM entrante (igBot.reply, ya guardado en igMessages). Devuelve null si no es del concurso (sigue el bot de siempre),
 * o el texto a mandar ("" = es del concurso pero no se contesta nada).
 * - esMencion: la historia queda anotada; con cuenta unida suma ya, sin cuenta pide el mail.
 * - mail en el texto, con una historia esperando y nuestro último mensaje pidiendo el mail: une la cuenta y suma todo.
 * callar: un chat que abrió Growth (aliados, cuidadores contactados) o que hoy contestó una persona del equipo; ahí se
 * anota y se suma igual, pero no se manda nada.
 */
export const procesar = internalMutation({
  args: { igsid: v.string(), username: v.optional(v.string()), text: v.string(), esMencion: v.boolean(), en: v.number(), callar: v.boolean() },
  handler: async (ctx, args): Promise<{ reply: string | null }> => {
    if (args.en < INICIO || args.en > FIN) return { reply: null };
    const vinculo: any = await ctx.db.query("igVinculos").withIndex("by_igsid", (q) => q.eq("igsid", args.igsid)).first();
    const nota = (u?: string) => `@${u || args.username || args.igsid} (bot)`;

    if (args.esMencion) {
      const dia = diaBA(args.en);
      const ya = await ctx.db.query("concursoMenciones").withIndex("by_igsid", (q) => q.eq("igsid", args.igsid).eq("dia", dia)).first();
      if (ya) return { reply: "" }; // segunda historia del mismo día: una por día, sin repetir mensajes
      if (vinculo) {
        const sumo = await sumarHistoriaBot(ctx, vinculo.tipo, vinculo.participanteId, dia, nota(vinculo.username));
        await ctx.db.insert("concursoMenciones", {
          igsid: args.igsid, username: args.username, dia, en: args.en, estado: sumo ? "sumada" : "repetida", participanteId: vinculo.participanteId,
        });
        return { reply: args.callar || !sumo ? "" : MENSAJE.sumada };
      }
      await ctx.db.insert("concursoMenciones", { igsid: args.igsid, username: args.username, dia, en: args.en, estado: "pendiente" });
      return { reply: args.callar ? "" : MENSAJE.pedirMail };
    }

    if (vinculo) return { reply: null };
    const mail = args.text.match(MAIL)?.[0];
    if (!mail) return { reply: null };
    const desde = args.en - ESPERA_MAIL_DIAS * DIA_MS;
    const pendientes = (await ctx.db.query("concursoMenciones").withIndex("by_igsid", (q) => q.eq("igsid", args.igsid)).collect()).filter(
      (m: any) => m.estado === "pendiente" && m.en >= desde
    );
    if (pendientes.length === 0) return { reply: null };
    // Solo si lo último que mandamos fue el pedido del mail (o el "no la encontramos"): un mail en otra charla no se toca.
    const recientes = await ctx.db.query("igMessages").withIndex("by_igsid", (q) => q.eq("igsid", args.igsid)).order("desc").take(10);
    const ultimoNuestro = recientes.find((m: any) => m.direction === "out");
    if (!ultimoNuestro || (ultimoNuestro.text !== MENSAJE.pedirMail && ultimoNuestro.text !== MENSAJE.noEncontrada)) return { reply: null };

    const p = await participantePorMail(ctx, mail.trim());
    if (!p) return { reply: MENSAJE.noEncontrada };
    await ctx.db.insert("igVinculos", { igsid: args.igsid, username: args.username, tipo: p.tipo, participanteId: p.participanteId, en: args.en });
    let puntos = 0;
    for (const m of pendientes) {
      const sumo = await sumarHistoriaBot(ctx, p.tipo, p.participanteId, m.dia, nota(m.username));
      if (sumo) puntos += PUNTOS.historia;
      await ctx.db.patch(m._id, { estado: sumo ? "sumada" : "repetida", participanteId: p.participanteId });
    }
    return { reply: MENSAJE.vinculada(puntos) };
  },
});

/** Admin/Growth (solo lectura): historias del concurso por estado, sin datos personales más allá del @. */
export const resumen = internalQuery({
  args: {},
  handler: async (ctx) => {
    const filas = await ctx.db.query("concursoMenciones").collect();
    const vinculos = await ctx.db.query("igVinculos").collect();
    return {
      historias: filas.length,
      porEstado: filas.reduce((a: Record<string, number>, f: any) => ({ ...a, [f.estado]: (a[f.estado] ?? 0) + 1 }), {}),
      cuentasUnidas: vinculos.length,
      pendientes: filas.filter((f: any) => f.estado === "pendiente").map((f: any) => `@${f.username ?? f.igsid} ${f.dia}`),
    };
  },
});
