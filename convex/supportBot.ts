import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { callResendConCupo } from "./_helpers/email";
import { accountDiagnostics } from "./_helpers/diagnostico";

// Auto-replies to support tickets with Claude.
// Needs ANTHROPIC_API_KEY in the Convex env; without it the bot does nothing
// and tickets wait for a human, like before.
// Optional: SUPPORT_ESCALATION_EMAIL (default founder@pawpal.lat).

const MODEL = "claude-haiku-5-5";
const MAX_AUTO_REPLIES_PER_THREAD = 3;

// PM 28/11: al escalar el bot prometía "le responden por acá en menos de 24 horas", y eso no siempre se cumple. Ahora dice
// esta frase, sin plazo, y una sola vez por ticket (después de una respuesta de una persona el bot ya no contesta).
export const FRASE_ESCALADA_SOPORTE = "Le pasé tu consulta al equipo de PawPal y te respondemos por acá lo antes posible.";
const YA_ESCALADA_SOPORTE = "El equipo de PawPal ya tiene tu consulta. Si querés sumar algo, escribilo acá.";
const MARCA_YA_ESCALADA_SOPORTE = "[Este ticket ya se pasó al equipo]";

/** ¿Esta respuesta del bot pasó el ticket al equipo? La frase de hoy y las de antes del 28/11 ("lo paso al equipo… en menos de 24 horas"). */
export function respuestaEscalo(t: string): boolean {
  return t.includes(FRASE_ESCALADA_SOPORTE) || /menos de 24 horas/i.test(t) || /(pasé|paso|pasamos)[^.]{0,40}al equipo/i.test(t);
}

/** Última red antes de mandar, solo en una escalada: sin plazos, y sin repetir la frase si el ticket ya estaba escalado. */
export function limpiarRespuestaSoporte(reply: string, escalate: boolean, escaladoAntes: boolean): string {
  let r = reply.trim();
  if (!r || !(escalate || escaladoAntes)) return r;
  r = r.replace(/\b(respond\w*|escrib\w*)( por acá)? (en|dentro de) (menos de )?24 (horas|hs|h)\b/gi, "$1$2 lo antes posible");
  if (escaladoAntes && respuestaEscalo(r)) {
    const resto = r.replace(FRASE_ESCALADA_SOPORTE, " ").replace(/\s+/g, " ").trim();
    r = resto.length >= 40 && !respuestaEscalo(resto) ? resto : YA_ESCALADA_SOPORTE;
  }
  return r;
}

// Shared with the Instagram DM bot so both answer the same way.
export const PAWPAL_KNOWLEDGE = `
PawPal (pawpal.lat) conecta dueños de perros y gatos con cuidadores. Donde más cuidadores hay es en Buenos Aires y Montevideo. La app también acepta otras ciudades de Argentina y Uruguay, pero ahí todavía puede haber pocos cuidadores o ninguno: nunca prometas que hay. La app se llama PawPal y está en Google Play (Android) y en el App Store (iPhone); en el App Store, por ahora solo en Argentina y Uruguay. También se usa desde la web, pawpal.lat, desde cualquier navegador. Para bajarla, pasá siempre el link https://pawpal.lat/app: abre la tienda que corresponde a su teléfono (y en un iPhone con iOS 14 o anterior, donde la app no se instala, la versión web). No le digas que la busque en la tienda ni que el link está en la bio.
Servicios (cada cuidador elige cuáles da y pone sus precios): paseos (de 30 minutos a 2 horas), guardería por día (la mascota pasa el día con el cuidador), guardería por noche (se queda a dormir en la casa del cuidador), cuidado por noche en la casa del dueño, visitas para darle de comer y hacerle compañía, y entrenamiento. Los precios están en la moneda del cuidador: pesos uruguayos en Uruguay y pesos argentinos en Argentina. También hay perfiles de negocios (hoteles caninos, guarderías, veterinarias, adiestradores, peluquerías).
Cómo reservar: en Explorar buscás cuidadores de tu ciudad, revisás su perfil, servicios y precios, elegís el servicio, la fecha y tu mascota, y mandás la solicitud. El cuidador la acepta o la rechaza desde la app y te avisamos cuando responde. Si pasa la fecha y el cuidador no respondió, al día siguiente la solicitud se cancela sola y te avisamos para que busques otro. Después de reservar se coordina por el chat interno o por WhatsApp.
Precios y pagos: Hoy PawPal no cobra comisión: el cuidador cobra el 100 %. El precio que ves es el que le pagás al cuidador, y el pago va directo a él: PawPal no procesa pagos ni recibe la plata. Si el cuidador cargó sus medios de pago (link de Mercado Pago, alias o USDT), los ves en su perfil; cuando acepta la reserva, le pagás desde "Mis reservas" (con el link de Mercado Pago se puede pagar con tarjeta) y le mandás el comprobante por la app, y el cuidador marca que lo recibió. Si no cargó medios de pago, lo arreglan entre ustedes: efectivo, transferencia u otro medio. Si al reservar elegiste efectivo, se lo das al cuidador el día del servicio y él marca que lo recibió.
Cancelaciones: el dueño puede cancelar desde "Mis reservas" mientras la reserva está pendiente o aceptada; una vez que el servicio empezó, ya no. El cuidador puede rechazar una solicitud y cancelar una reserva aceptada o ya empezada. Siempre le avisamos al otro. Cuando el cuidador marca el servicio como terminado, tenés 24 horas para confirmarlo o reportar un problema desde "Mis reservas".
Reseñas: después del servicio, el dueño califica al cuidador desde "Mis reservas", siempre que el servicio esté pagado: que haya adjuntado el comprobante o que el cuidador haya marcado que recibió el pago (así el efectivo también cuenta). El cuidador también puede calificar al dueño.
En el chat de una reserva: el cuidador puede mandar un reporte del servicio (foto, cuánto duró y lo importante) y cualquiera de los dos puede armar un acuerdo de cuidado (horarios, llaves, emergencias y qué pasa si se cancela) que el otro acepta desde el chat. PawPal no interviene en ese acuerdo: queda guardado para los dos.
Cuidadores: anotarse es gratis. Creás la cuenta, completás el perfil de cuidador con foto, descripción, servicios, zona, horarios y precios, y empezás a recibir solicitudes. Para aparecer en Explorar el perfil necesita foto, ciudad, una descripción de al menos 20 caracteres, al menos un servicio activo con su precio, la disponibilidad activada y no estar en modo vacaciones; el panel del cuidador muestra qué falta. El cobro va directo a vos: en "Ganancias" podés cargar tus medios de pago (link de Mercado Pago, alias o USDT) para que el dueño te pague desde la app y te mande el comprobante; también puede pagarte en efectivo.
Verificación: es opcional. El cuidador sube desde su perfil de cuidador fotos del frente y el dorso de su DNI o cédula y una selfie con el documento; cuando PawPal lo revisa y lo aprueba, aparece el chip Verificado en su perfil. Por eso algunos cuidadores lo tienen y otros no.
Galería de fotos: el cuidador puede subir fotos de su espacio y de su trabajo con animales en "Galería de fotos", dentro de su perfil de cuidador, y se ven en su perfil público; los negocios también tienen galería. El fondo desenfocado detrás de la cara, arriba del perfil, es la misma foto de perfil.
Negocios: pueden aplicar desde la app a un perfil de negocio (gratis durante el lanzamiento).
Cuenta: la contraseña se recupera desde "Olvidé mi contraseña" en el login. La cuenta se puede borrar desde la app o en pawpal.lat/eliminar-cuenta.
Términos y condiciones: pawpal.lat/terms. Política de privacidad: pawpal.lat/privacy.
Concursos. No sabés qué día es hoy: no digas si un concurso ya empezó o ya terminó, decí sus fechas. Participar en cualquiera es gratis: no se paga ni se compra nada, y a los ganadores nunca se les cobra.
- "La mascota del verano", concurso para dueños: del 21/12/2026 a las 00:00 al 31/1/2027 a las 23:59, hora de Buenos Aires (antes del 21/12 todavía no se puede anotar ni votar). El dueño anota a su mascota con una foto y su ciudad (cualquier ciudad de Argentina o Uruguay) desde la tarjeta del concurso en "Mis mascotas" o desde pawpal.lat/concurso, y comparte la página de su mascota para juntar votos. Para votar hace falta una cuenta de PawPal, que es gratis: un voto por cuenta y por mascota, y no se puede votar a la mascota propia. Cada mascota suma por día hasta 30 votos de cuentas creadas con correo y contraseña; los que pasan ese número quedan en revisión y suman cuando PawPal los confirma (los de cuentas de Google o Apple suman siempre). Ganan la mascota más votada de Argentina y la más votada de Uruguay: una bolsa de alimento de hasta 15 kg que PawPal compra y le manda a su casa. Los ganadores se anuncian el 3/2/2027. Los votos y el puesto se ven en la página de cada mascota. Bases: pawpal.lat/concurso.
- Concurso navideño, para cuidadores y negocios: se suman puntos del 26/11 al 24/12/2026. Los 20 cuidadores con más puntos ganan "Destacado" (aparecen arriba en Explorar en su barrio) y los 10 negocios con más puntos, "Negocio Premium" (un banner en su barrio), del 25/12/2026 al 25/2/2027. No se pide tarjeta ni se cobra nada, ni ahora ni cuando termina: el premio se apaga solo. Puntos de los cuidadores: 10 por cada dueño nuevo que traen (se registra, carga a su mascota y le escribe o le pide una reserva a ese cuidador primero; se le manda el link del perfil, que se copia con el botón Compartir del panel), 5 por cada reseña recibida en el período, 5 por cada día en que suben una historia de Instagram que mencione a @pawpal.lat, 5 si el perfil está completo y 10 si el DNI está aprobado (el DNI no es obligatorio). Puntos de los negocios: 10 por cada dueño nuevo que traen, 2 por cada producto de su tienda (hasta 10), 5 por cada día con una historia que mencione a @pawpal.lat y 5 por una foto del afiche de PawPal en su local. Empate: gana quien llegó primero a ese puntaje. Vos no sabés el puntaje de nadie: PawPal avisa en la app cuántos puntos y qué puesto tiene cada uno. Bases: pawpal.lat/competencia.
Cuentas creadas con Google que no pueden entrar en la app de iPhone: que actualice PawPal en el App Store (desde la versión 1.0.15 se puede entrar con Google y con Apple) y toque "Continuar con Google" en la app, con la misma cuenta de Google. Si no puede actualizar, que entre a https://pawpal.lat/forgot-password, ponga el mismo correo de Google y cree una contraseña con el link que le llega por mail; después entra en la app de iPhone con ese correo y esa contraseña. No le digas que use la web en lugar de la app.
Mails automáticos: a los dueños que todavía no reservaron les podemos mandar por mail 2 o 3 cuidadores de su zona; a los cuidadores, qué les falta para aparecer en Explorar; y si alguien te escribe por el chat de PawPal y no contestás en unas horas, te avisamos por mail. Si alguien pregunta por esos mails, son de PawPal, pero no prometas que le va a llegar uno. Si pide no recibirlos más, pasáselo al equipo (escalá).
Lo que PawPal todavía no tiene: avisos cuando aparecen cuidadores nuevos en tu zona, ni listas de espera.
Contacto humano: soporte@pawpal.lat.
`.trim();

const SYSTEM_PROMPT = `Sos el asistente automático de soporte de PawPal. Respondés tickets de usuarios de la app.

Lo que sabés de PawPal:
${PAWPAL_KNOWLEDGE}

Reglas:
- Escribí en castellano rioplatense con voseo, cálido y directo. Corto: 2 a 5 frases. Sin emojis.
- Respondé solo con lo que está arriba. No inventes funciones, plazos, precios, políticas ni promesas. Nunca digas que todos los cuidadores están verificados ni que PawPal los controla a todos: el chip Verificado es opcional.
- Junto al ticket te pasamos "Datos de su cuenta", leídos de la base de datos. Usalos: si el problema se explica por esos datos (por ejemplo, un cuidador que no aparece en Explorar y le falta algo), decile exactamente qué le falta y dónde se arregla, no la lista general. No le muestres datos internos que no pidió.
- Si la pregunta se responde con lo de arriba, respondela y cerrá ofreciendo ayuda si queda algo.
- Escalá a una persona (escalate: true) si: es un bug o error de la app, un problema con una reserva concreta, una queja sobre un cuidador o dueño, un tema de seguridad o maltrato, algo de dinero entre partes, un pedido de borrar datos que no pudo hacer solo, o cualquier cosa que no sepas con certeza. En ese caso, en "reply" agradecé y terminá con esta frase, tal cual: "${FRASE_ESCALADA_SOPORTE}" No prometas plazos. Si hace falta, pedí el dato que falte (qué pantalla, qué pasó, desde qué teléfono).
- Si hay una emergencia con un animal, decí que contacte a una veterinaria de guardia ya, y escalá.
- Este ticket ya le llega al equipo de PawPal: nunca le pidas que escriba a soporte@pawpal.lat. Si deja un pedido o una sugerencia (una función nueva, un cambio en la app), agradecé, decí que queda anotado para el equipo y marcá escalate: true con reason "sugerencia".
- Si el mensaje viene marcado "${MARCA_YA_ESCALADA_SOPORTE}", ese ticket ya lo tiene el equipo: no vuelvas a decir que lo pasás ni prometas que alguien responde. Seguí ayudando con lo que puedas y, si pregunta por la respuesta, decí que el equipo ya tiene su consulta. Igual marcá escalate: true si trae algo nuevo para el equipo.
- Tu respuesta tiene tres campos: reply (el mensaje), escalate (true si hay que pasarlo a una persona) y reason (motivo breve si escalás; vacío si no).`;

// Structured output: the API returns the text block as JSON with exactly these fields.
const REPLY_FORMAT = {
  type: "json_schema",
  schema: {
    type: "object",
    properties: {
      reply: { type: "string" },
      escalate: { type: "boolean" },
      reason: { type: "string" },
    },
    required: ["reply", "escalate", "reason"],
    additionalProperties: false,
  },
};

const BOT_SIGNATURE = "\n\n— Asistente automático de PawPal";

// ─── Data access ─────────────────────────────────────────────────────────────

export const getContext = internalQuery({
  args: { threadId: v.id("supportThreads") },
  handler: async (ctx, args) => {
    const thread = await ctx.db.get(args.threadId);
    if (!thread) return null;
    const messages = await ctx.db
      .query("supportMessages")
      .withIndex("by_threadId", (q) => q.eq("threadId", args.threadId))
      .order("asc")
      .take(100);
    const user = await ctx.db.get(thread.userId);
    return {
      thread,
      messages,
      userName: user?.name ?? "",
      userEmail: user?.email ?? "",
      diagnostics: await accountDiagnostics(ctx, thread.userId),
    };
  },
});

export const insertBotReply = internalMutation({
  args: {
    threadId: v.id("supportThreads"),
    body: v.string(),
    escalate: v.boolean(),
  },
  handler: async (ctx, args) => {
    const thread = await ctx.db.get(args.threadId);
    if (!thread || thread.status === "closed") return false;

    // supportMessages.senderId is required: bot replies are filed under the
    // first admin account and flagged with autoReplied so the UI shows "Asistente PawPal".
    const admin = await ctx.db
      .query("users")
      .withIndex("by_role", (q) => q.eq("role", "admin"))
      .first()
      ?? (await ctx.db.query("users").take(2000)).find((u: any) => (u.roles ?? []).includes("admin"));
    if (!admin) {
      console.warn("[supportBot] No admin user found — reply skipped");
      return false;
    }

    const now = Date.now();
    await ctx.db.insert("supportMessages", {
      threadId: args.threadId,
      senderId: admin._id,
      senderType: "admin",
      body: args.body,
      autoReplied: true,
      createdAt: now,
    });
    await ctx.db.patch(args.threadId, {
      lastMessageAt: now,
      status: args.escalate ? "open" : "in_progress",
    });
    return true;
  },
});

// ─── Bot ─────────────────────────────────────────────────────────────────────

export const autoReply = internalAction({
  args: { threadId: v.id("supportThreads") },
  handler: async (ctx, args) => {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) return;

    const data = await ctx.runQuery(internal.supportBot.getContext, args);
    if (!data || data.thread.status === "closed") return;
    const { thread, messages } = data;

    const last = messages[messages.length - 1];
    if (!last || last.senderType !== "user") return;
    // Once a human answered, the bot steps aside for the rest of the thread.
    if (messages.some((m) => m.senderType === "admin" && !m.autoReplied)) return;
    const botReplies = messages.filter((m) => m.autoReplied).length;
    if (botReplies >= MAX_AUTO_REPLIES_PER_THREAD) return;

    const transcript = messages.map((m) => ({
      role: m.senderType === "user" ? ("user" as const) : ("assistant" as const),
      content: m.body,
    }));
    // The API needs alternating roles starting with "user": merge consecutive turns.
    const turns: { role: "user" | "assistant"; content: string }[] = [];
    for (const t of transcript) {
      const prev = turns[turns.length - 1];
      if (prev && prev.role === t.role) prev.content += "\n\n" + t.content;
      else turns.push({ ...t });
    }
    if (turns[0]?.role !== "user") turns.shift();
    if (turns.length === 0) return;
    turns[0].content =
      `Ticket "${thread.subject}" (categoría: ${thread.category}). Usuario: ${data.userName || "sin nombre"}.\n` +
      `Datos de su cuenta (base de datos, ahora):\n${data.diagnostics}\n\nMensaje:\n` +
      turns[0].content;
    const escaladoAntes = messages.some((m) => m.autoReplied && respuestaEscalo(m.body));
    if (escaladoAntes) {
      const ultimo = turns[turns.length - 1];
      ultimo.content = MARCA_YA_ESCALADA_SOPORTE + "\n\n" + ultimo.content;
    }

    let reply = "";
    let escalate = true;
    let reason = "";
    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
          "content-type": "application/json",
        },
        // Haiku 5.5 thinks by default and thinking counts toward max_tokens: leave room for it.
        body: JSON.stringify({
          model: MODEL,
          max_tokens: 4096,
          output_config: { effort: "medium", format: REPLY_FORMAT },
          system: SYSTEM_PROMPT,
          messages: turns,
        }),
      });
      if (!res.ok) throw new Error(`Anthropic ${res.status}: ${await res.text()}`);
      const json = await res.json();
      const text: string = json.content?.find((c: any) => c.type === "text")?.text ?? "";
      const parsed = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
      reply = String(parsed.reply ?? "").trim();
      escalate = parsed.escalate !== false;
      reason = String(parsed.reason ?? "");
    } catch (err) {
      console.error("[supportBot] Claude call failed:", (err as Error).message);
      reply = "";
      escalate = true;
      reason = "El bot falló al responder";
    }

    reply = limpiarRespuestaSoporte(reply, escalate, escaladoAntes);
    if (reply) {
      await ctx.runMutation(internal.supportBot.insertBotReply, {
        threadId: args.threadId,
        body: reply + BOT_SIGNATURE,
        escalate,
      });
    }

    if (escalate) {
      const to = process.env.SUPPORT_ESCALATION_EMAIL || "founder@pawpal.lat";
      const esc = (s: string) =>
        s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      const html = `<p><b>Ticket:</b> ${esc(thread.subject)} (${esc(thread.category)})</p>
<p><b>Usuario:</b> ${esc(data.userName)} ${esc(data.userEmail)}</p>
<p><b>Motivo:</b> ${esc(reason || "sin motivo")}</p>
<p><b>Datos de la cuenta:</b><br>${esc(data.diagnostics).replace(/\n/g, "<br>")}</p>
<p><b>Último mensaje:</b><br>${esc(last.body).replace(/\n/g, "<br>")}</p>
${reply ? `<p><b>El bot respondió:</b><br>${esc(reply).replace(/\n/g, "<br>")}</p>` : "<p>El bot no respondió.</p>"}
<p>Respondé desde el panel de admin, en Soporte.</p>`;
      const asunto = `[Soporte] ${escaladoAntes ? "Sigue esperando" : "Necesita respuesta"}: ${thread.subject}`;
      await callResendConCupo(ctx, "soporte_escalar", to, asunto, (escaladoAntes ? "<p><b>Ya se había pasado al equipo y nadie le contestó todavía: sigue esperando.</b></p>\n" : "") + html);
    }
  },
});
