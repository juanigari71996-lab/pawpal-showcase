// Dueños trabados (PM 16/12, patrón "Product Feedback Engineer", versión casera y gratis):
// detectar a cada dueño que se quedó en un paso del embudo, mandarle UNA pregunta con nuestra mejor apuesta de qué lo
// trabó (que puede corregir en un clic), juntar las respuestas iguales en un arreglo propuesto y, cuando el arreglo
// sale, avisarle a cada uno y preguntarle si ahora le funciona.
//
// Este archivo es puro (sin imports de Convex) para poder probarlo aparte: convex/trabas.ts lo usa.
// Estados de una traba: preguntado -> respondido -> en_arreglo -> avisado -> cerrado
//   (y también: destrabado = avanzó solo; no_contesto = 14 días sin respuesta; reabierto si el arreglo no le sirvió)
// Estados de un arreglo: juntando -> propuesto (llegó a UMBRAL) -> publicado -> avisado -> cerrado (o reabierto)

export const DIA = 86_400_000;

/** Cuántos dueños con la misma causa hacen falta para proponer un arreglo. */
export const UMBRAL = 4;
/** Recién después de este tiempo en el paso cuenta como trabado (dejamos actuar a las otras rutinas antes). */
export const ESPERA = {
  sin_mascota: 3 * DIA,
  sin_contacto: 3 * DIA,
  sin_respuesta: 2 * DIA,
  charla_sin_reserva: 4 * DIA,
  reserva_caida: 1 * DIA,
} as const;
/** Pedidos sin respuesta del cuidador: después de esto cuentan como caídos. */
export const PEDIDO_VENCIDO = 3 * DIA;
/** Ninguna pregunta si recibió otro mail de rutina hace menos que esto. */
export const SIN_MAILS_RECIENTES = 3 * DIA;
/** Entre dos preguntas a la misma persona, como mínimo. */
export const ENTRE_PREGUNTAS = 21 * DIA;
/** Sin respuesta en este tiempo: la traba queda "no_contesto". Avisado sin queja en este tiempo: "cerrado". */
export const VENCE = 14 * DIA;
/** Máximo de preguntas por día (sale del cupo de mails de rutina, ver primeraReserva.CUPO_MAILS.trabas). */
export const TOPE_DIA = 5;

export type Segmento = "sin_mascota" | "sin_contacto" | "sin_respuesta" | "charla_sin_reserva" | "reserva_caida";
export type Modo = "apagado" | "prueba" | "usuarios";
export const MODO_POR_DEFECTO: Modo = "prueba";
export const CLAVE_MODO = "trabas_modo";
export const CLAVE_CONTEO = "trabas_conteo";

/** Orden de prioridad para el cupo diario: lo más abajo del embudo primero (son pocos y valen más). */
export const ORDEN: Segmento[] = ["reserva_caida", "charla_sin_reserva", "sin_respuesta", "sin_contacto", "sin_mascota"];

type Opcion = { clave: string; texto: string; ayuda?: { texto: string; link: string } };
type DefSegmento = {
  nombre: string;
  /** Qué vimos, en segunda persona. {mascota} se reemplaza si la sabemos. */
  contexto: string;
  /** Apuestas posibles: clave de opción -> frase que completa "Mi apuesta es que ..." */
  apuestas: Record<string, string>;
  opciones: Opcion[];
};

const AYUDA_EXPLORAR = { texto: "Ver cuidadores cerca tuyo", link: "/explorar" };
const AYUDA_CUIDADOR = { texto: "Activar mi perfil de cuidador", link: "/become-sitter" };
const AYUDA_MASCOTA = { texto: "Cargar a mi mascota", link: "/owner/pets" };
const AYUDA_VACACIONES = { texto: "Ver cuidadores para las vacaciones", link: "/explorar" };

export const SEGMENTOS: Record<Segmento, DefSegmento> = {
  sin_mascota: {
    nombre: "Se registró y no cargó mascota",
    contexto: "Te registraste en PawPal, pero todavía no cargaste a tu mascota.",
    apuestas: {
      zona: "no viste cuidadores cerca de tu casa",
      todavia_no: "todavía no lo necesitás y lo vas a usar más adelante, por ejemplo en las vacaciones",
    },
    opciones: [
      { clave: "todavia_no", texto: "Todavía no lo necesito, lo voy a usar más adelante", ayuda: AYUDA_VACACIONES },
      { clave: "zona", texto: "No vi cuidadores cerca de mi casa", ayuda: AYUDA_EXPLORAR },
      { clave: "complicado", texto: "No encontré dónde cargarla o se me complicó", ayuda: AYUDA_MASCOTA },
      { clave: "soy_cuidador", texto: "En realidad quiero ofrecer cuidado, no buscarlo", ayuda: AYUDA_CUIDADOR },
      { clave: "confianza", texto: "No me terminó de dar confianza" },
      { clave: "otra", texto: "Otra cosa" },
    ],
  },
  sin_contacto: {
    nombre: "Cargó mascota y no le escribió a nadie",
    contexto: "Cargaste a {mascota} en PawPal, pero todavía no le escribiste a ningún cuidador.",
    apuestas: {
      zona: "no encontraste cuidadores cerca de tu casa",
      no_convence: "ninguno de los cuidadores que viste te terminó de convencer",
    },
    opciones: [
      { clave: "no_convence", texto: "Ninguno me convenció (fotos, reseñas o descripción)", ayuda: AYUDA_EXPLORAR },
      { clave: "precio", texto: "Los precios no me cerraron" },
      { clave: "zona", texto: "No hay cuidadores cerca de mi casa", ayuda: AYUDA_EXPLORAR },
      { clave: "todavia_no", texto: "Todavía no lo necesito", ayuda: AYUDA_VACACIONES },
      { clave: "no_se_como", texto: "No supe cómo escribirle a un cuidador", ayuda: AYUDA_EXPLORAR },
      { clave: "otra", texto: "Otra cosa" },
    ],
  },
  sin_respuesta: {
    nombre: "Escribió y el cuidador no contestó",
    contexto: "Le escribiste a un cuidador en PawPal y no te contestó.",
    apuestas: { no_respondieron: "te quedaste esperando la respuesta y lo dejaste ahí" },
    opciones: [
      { clave: "no_respondieron", texto: "Me quedé esperando y no me contestaron", ayuda: { texto: "Escribirle a otro cuidador", link: "/explorar" } },
      { clave: "ya_resolvi", texto: "Lo resolví por otro lado" },
      { clave: "todavia_no", texto: "Todavía no lo necesito" },
      { clave: "otra", texto: "Otra cosa" },
    ],
  },
  charla_sin_reserva: {
    nombre: "Habló con un cuidador y no reservó",
    contexto: "Hablaste con un cuidador en PawPal, pero no llegaron a hacer una reserva.",
    apuestas: { precio_fecha: "no se pusieron de acuerdo en el precio o en las fechas" },
    opciones: [
      { clave: "precio_fecha", texto: "No coincidimos en precio o fechas", ayuda: { texto: "Ver otros cuidadores", link: "/explorar" } },
      { clave: "por_fuera", texto: "Lo arreglamos por fuera de la app" },
      { clave: "no_se_como", texto: "No supe cómo hacer la reserva en la app", ayuda: { texto: "Ir a mis mensajes", link: "/messages" } },
      { clave: "confianza", texto: "No me dio confianza" },
      { clave: "todavia_no", texto: "Todavía no lo necesito" },
      { clave: "otra", texto: "Otra cosa" },
    ],
  },
  reserva_caida: {
    nombre: "Pidió una reserva y no se concretó",
    contexto: "Pediste una reserva en PawPal y no llegó a confirmarse.",
    apuestas: {
      rechazo: "el cuidador no la aceptó y no te dieron ganas de buscar otro",
      cancelada: "se canceló y no volviste a intentar",
      sin_respuesta: "el cuidador no respondió a tiempo",
    },
    opciones: [
      { clave: "rechazo", texto: "El cuidador no la aceptó", ayuda: { texto: "Buscar otro cuidador", link: "/explorar" } },
      { clave: "sin_respuesta", texto: "El cuidador no respondió a tiempo", ayuda: { texto: "Buscar otro cuidador", link: "/explorar" } },
      { clave: "cancelada", texto: "Se canceló" },
      { clave: "cambie_planes", texto: "Cambié de planes" },
      { clave: "encontre_otro", texto: "Encontré a alguien por otro lado" },
      { clave: "otra", texto: "Otra cosa" },
    ],
  },
};

export const opcionDe = (segmento: string, clave: string) =>
  SEGMENTOS[segmento as Segmento]?.opciones.find((o) => o.clave === clave);

// ── detección ─────────────────────────────────────────────────────────────────

/** Lo que sabemos de un dueño, ya armado por convex/trabas.ts. Fechas en ms. */
export type Resumen = {
  alta: number;
  mascotas: { nombre: string; en: number }[];
  /** Primer mensaje que el dueño le mandó a un cuidador. */
  primerMensajeEn?: number;
  /** Algún cuidador le contestó alguna vez. */
  leContestaron: boolean;
  /** Último mensaje de la charla (de cualquiera de los dos). */
  ultimoMensajeEn?: number;
  reservas: { estado: string; en: number }[];
  /** Cuidadores visibles en su zona (10 km o su ciudad). */
  cuidadoresCerca: number;
};

export const RESERVA_OK = new Set(["accepted", "in_progress", "completed", "needs_confirmation", "payout_pending", "paid_out", "disputed"]);

/** En qué paso está trabado y cuál es nuestra apuesta. null = no está trabado (o todavía es pronto). */
export function segmentoDe(r: Resumen, ahora: number): { segmento: Segmento; apuesta: string; desde: number } | null {
  if (r.reservas.some((b) => RESERVA_OK.has(b.estado))) return null;
  if (r.reservas.length) {
    const ultima = [...r.reservas].sort((a, b) => b.en - a.en)[0];
    if (ultima.estado === "pending") {
      if (ahora - ultima.en < PEDIDO_VENCIDO) return null; // todavía puede contestar
      return { segmento: "reserva_caida", apuesta: "sin_respuesta", desde: ultima.en + PEDIDO_VENCIDO };
    }
    if (ahora - ultima.en < ESPERA.reserva_caida) return null;
    return { segmento: "reserva_caida", apuesta: ultima.estado === "declined" ? "rechazo" : "cancelada", desde: ultima.en };
  }
  if (r.primerMensajeEn != null) {
    if (!r.leContestaron) {
      if (ahora - r.primerMensajeEn < ESPERA.sin_respuesta) return null;
      return { segmento: "sin_respuesta", apuesta: "no_respondieron", desde: r.primerMensajeEn };
    }
    const ultimo = r.ultimoMensajeEn ?? r.primerMensajeEn;
    if (ahora - ultimo < ESPERA.charla_sin_reserva) return null;
    return { segmento: "charla_sin_reserva", apuesta: "precio_fecha", desde: ultimo };
  }
  if (r.mascotas.length) {
    const primera = Math.min(...r.mascotas.map((m) => m.en));
    if (ahora - primera < ESPERA.sin_contacto) return null;
    return { segmento: "sin_contacto", apuesta: r.cuidadoresCerca === 0 ? "zona" : "no_convence", desde: primera };
  }
  if (ahora - r.alta < ESPERA.sin_mascota) return null;
  return { segmento: "sin_mascota", apuesta: r.cuidadoresCerca === 0 ? "zona" : "todavia_no", desde: r.alta };
}

/** ¿Le podemos preguntar hoy? Devuelve el motivo si no. */
export function motivoParaNoPreguntar(a: {
  segmento: Segmento;
  deBaja: boolean;
  /** Momentos de otros mails de rutina que recibió (bienvenida, rescate, sugerencias...). */
  mailsRecientes: number[];
  /** Trabas anteriores de esta persona. */
  previas: { segmento: string; preguntadoEn: number }[];
  ahora: number;
}): string | null {
  if (a.deBaja) return "de_baja";
  if (a.previas.some((p) => p.segmento === a.segmento)) return "ya_preguntado";
  if (a.previas.some((p) => a.ahora - p.preguntadoEn < ENTRE_PREGUNTAS)) return "pregunta_reciente";
  if (a.mailsRecientes.some((t) => a.ahora - t < SIN_MAILS_RECIENTES)) return "mail_reciente";
  return null;
}

/** Orden para el cupo: primero el segmento más abajo del embudo, después el más reciente. */
export function ordenar<T extends { segmento: Segmento; desde: number }>(lista: T[]): T[] {
  return [...lista].sort((a, b) => ORDEN.indexOf(a.segmento) - ORDEN.indexOf(b.segmento) || b.desde - a.desde);
}

/** Una traba ya preguntada: ¿cambió algo? (pure) */
export function revisarTraba(t: { estado: string; segmento: string; preguntadoEn: number; avisadoEn?: number },
  actual: { segmento: Segmento } | null, ahora: number): string | null {
  const abierta = t.estado === "preguntado" || t.estado === "respondido";
  // Avanzó solo: ya no está trabado en ese paso (o pasó a uno más adelante del embudo)
  if (abierta && (!actual || ORDEN.indexOf(actual.segmento) < ORDEN.indexOf(t.segmento as Segmento))) return "destrabado";
  if (t.estado === "preguntado" && ahora - t.preguntadoEn >= VENCE) return "no_contesto";
  if (t.estado === "avisado" && t.avisadoEn && ahora - t.avisadoEn >= VENCE) return "cerrado";
  return null;
}

// ── agrupar ───────────────────────────────────────────────────────────────────

export const causaDe = (segmento: string, opcion: string) => `${segmento}:${opcion}`;

/** Estado de un arreglo después de sumar una respuesta. */
export function estadoArreglo(estado: string, usuarios: number): string {
  if (estado === "juntando" && usuarios >= UMBRAL) return "propuesto";
  return estado;
}

// ── textos y HTML ─────────────────────────────────────────────────────────────

export function esc(s: unknown): string {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
const VERDE = "#006B54";
const VERDE_OSCURO = "#04241C";
export const PIE_BAJA = "¿No querés recibir más estos mails? Respondé BAJA a este mail.";

function boton(texto: string, url: string, lleno: boolean) {
  const estilo = lleno
    ? `background:${VERDE};color:#ffffff;border:1px solid ${VERDE}`
    : `background:#ffffff;color:${VERDE};border:1px solid ${VERDE}`;
  return `<a href="${esc(url)}" style="display:inline-block;margin:0 8px 10px 0;padding:12px 22px;border-radius:999px;font-size:15px;font-weight:500;text-decoration:none;${estilo}">${esc(texto)}</a>`;
}

function marcoMail(preheader: string, cuerpo: string, pie: string) {
  return `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head>
<body style="margin:0;padding:0;background:#f6f7f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif">
<div style="display:none;max-height:0;overflow:hidden">${esc(preheader)}</div>
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f6f7f6;padding:32px 16px"><tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;padding:28px">
<tr><td style="font-size:20px;font-weight:500;color:${VERDE_OSCURO};padding-bottom:18px">PawPal</td></tr>
<tr><td style="color:#1f2a27;font-size:15px;line-height:1.6">${cuerpo}</td></tr>
<tr><td style="padding-top:22px;color:#6b7470;font-size:12px;line-height:1.5">${pie}</td></tr>
</table></td></tr></table></body></html>`;
}

/** Mail con la pregunta. urlBase = dirección pública de Convex (CONVEX_SITE_URL). */
export function armarPregunta(a: { nombre: string; mascota?: string; segmento: Segmento; apuesta: string; urlBase: string; token: string }) {
  const def = SEGMENTOS[a.segmento];
  const contexto = def.contexto.replace("{mascota}", a.mascota ? esc(a.mascota) : "a tu mascota");
  const apuesta = def.apuestas[a.apuesta] ?? Object.values(def.apuestas)[0];
  const url = `${a.urlBase}/traba?t=${encodeURIComponent(a.token)}`;
  const saludo = a.nombre ? `Hola, ${esc(a.nombre)}:` : "Hola:";
  const cuerpo = [
    `<p style="margin:0 0 14px">${saludo}</p>`,
    `<p style="margin:0 0 14px">${contexto} Mi apuesta es que ${esc(apuesta)}. ¿Acerté?</p>`,
    `<p style="margin:0 0 8px">${boton("Sí, es eso", `${url}&r=si`, true)}${boton("No, es otra cosa", `${url}&r=no`, false)}</p>`,
    `<p style="margin:0 0 14px">Lo que nos contestes va directo a arreglar PawPal. Es un clic, o si preferís, respondé este mail con tus palabras.</p>`,
    `<p style="margin:0">Gracias,<br />El equipo de PawPal</p>`,
  ].join("");
  return {
    subject: a.nombre ? `${a.nombre}, ¿te puedo hacer una pregunta?` : "¿Te puedo hacer una pregunta?",
    html: marcoMail(`${def.contexto.replace("{mascota}", a.mascota ?? "a tu mascota")} ¿Qué pasó?`, cuerpo, esc(PIE_BAJA)),
  };
}

/** Mail cuando sale el arreglo: le contamos qué cambió y le preguntamos si ahora le funciona. */
export function armarAviso(a: { nombre: string; segmento: Segmento; opcion: string; nota: string; urlBase: string; token: string }) {
  const op = opcionDe(a.segmento, a.opcion);
  const url = `${a.urlBase}/traba/arreglo?t=${encodeURIComponent(a.token)}`;
  const cuerpo = [
    `<p style="margin:0 0 14px">${a.nombre ? `Hola, ${esc(a.nombre)}:` : "Hola:"}</p>`,
    `<p style="margin:0 0 14px">Hace unos días nos contaste: “${esc(op?.texto ?? "")}”. No fuiste la única persona, así que lo cambiamos.</p>`,
    `<p style="margin:0 0 14px"><strong>Qué cambió:</strong> ${esc(a.nota)}</p>`,
    `<p style="margin:0 0 8px">¿Ahora te funciona?</p>`,
    `<p style="margin:0 0 8px">${boton("Sí, ahora sí", `${url}&r=funciona`, true)}${boton("Sigue igual", `${url}&r=sigue`, false)}</p>`,
    `<p style="margin:0">Gracias por avisarnos,<br />El equipo de PawPal</p>`,
  ].join("");
  return { subject: "Lo arreglamos gracias a tu respuesta", html: marcoMail("Cambiamos lo que nos contaste. ¿Ahora te funciona?", cuerpo, esc(PIE_BAJA)) };
}

function marcoPagina(titulo: string, cuerpo: string) {
  return `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width,initial-scale=1" />
<meta name="robots" content="noindex" /><title>${esc(titulo)}</title>
<style>
body{margin:0;background:#f6f7f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#1f2a27}
.caja{max-width:520px;margin:32px auto;background:#fff;border-radius:16px;padding:28px}
.marca{font-size:20px;font-weight:500;color:${VERDE_OSCURO};margin-bottom:18px}
h1{font-size:20px;font-weight:500;letter-spacing:-0.01em;margin:0 0 14px}
p{font-size:15px;line-height:1.6;margin:0 0 14px}
label.op{display:block;border:1px solid #dfe5e2;border-radius:12px;padding:12px 14px;margin:0 0 8px;font-size:15px;cursor:pointer}
label.op input{margin-right:10px}
textarea{width:100%;box-sizing:border-box;min-height:90px;border:1px solid #dfe5e2;border-radius:12px;padding:12px;font:inherit;font-size:15px}
button,a.btn{display:inline-block;background:${VERDE};color:#fff;border:0;border-radius:999px;padding:12px 24px;font-size:15px;font-weight:500;text-decoration:none;cursor:pointer;margin-top:12px}
.suave{color:#6b7470;font-size:13px}
</style></head><body><div class="caja"><div class="marca">PawPal</div>${cuerpo}</div></body></html>`;
}

/** Página de la pregunta (GET /traba). Elegir y confirmar es un POST: los escáneres de mail no responden por la persona. */
export function paginaPregunta(a: { token: string; segmento: Segmento; apuesta: string; r?: string; mascota?: string; opcionPrevia?: string }) {
  const def = SEGMENTOS[a.segmento];
  const marcada = a.opcionPrevia ?? (a.r === "si" ? a.apuesta : undefined);
  const ops = def.opciones
    .map((o) => `<label class="op"><input type="radio" name="opcion" value="${esc(o.clave)}"${o.clave === marcada ? " checked" : ""} required />${esc(o.texto)}</label>`)
    .join("");
  const contexto = esc(def.contexto.replace("{mascota}", a.mascota ?? "a tu mascota"));
  return marcoPagina("Una pregunta de PawPal", `<h1>¿Qué te trabó?</h1><p>${contexto}</p>
<form method="POST" action="/traba"><input type="hidden" name="t" value="${esc(a.token)}" />${ops}
<p style="margin-top:14px">Si querés, contanos con tus palabras (opcional):</p>
<textarea name="texto" maxlength="1000"></textarea>
<button type="submit">Enviar respuesta</button></form>`);
}

export function paginaGracias(a: { segmento: Segmento; opcion: string; appUrl: string }) {
  const ayuda = opcionDe(a.segmento, a.opcion)?.ayuda;
  const link = ayuda ? `<a class="btn" href="${esc(a.appUrl + ayuda.link)}">${esc(ayuda.texto)}</a>` : "";
  return marcoPagina("Gracias", `<h1>Gracias, lo anotamos</h1><p>Juntamos las respuestas iguales y arreglamos primero lo que más se repite. Si lo tuyo se arregla, te avisamos.</p>${link}`);
}

export function paginaAviso(a: { token: string; r?: string }) {
  const op = (v: string, t: string) => `<label class="op"><input type="radio" name="r" value="${v}"${a.r === v ? " checked" : ""} required />${t}</label>`;
  return marcoPagina("¿Te funciona ahora?", `<h1>¿Ahora te funciona?</h1>
<form method="POST" action="/traba/arreglo"><input type="hidden" name="t" value="${esc(a.token)}" />${op("funciona", "Sí, ahora sí")}${op("sigue", "Sigue igual")}
<p style="margin-top:14px">Si sigue igual, contanos qué pasa (opcional):</p><textarea name="texto" maxlength="1000"></textarea>
<button type="submit">Enviar</button></form>`);
}

export function paginaSimple(titulo: string, texto: string) {
  return marcoPagina(titulo, `<h1>${esc(titulo)}</h1><p>${esc(texto)}</p>`);
}

/** Mail a founder@ cuando un grupo llega al umbral. Sin datos personales: solo las palabras de cada uno. */
export function armarArregloPropuesto(a: { arregloId: string; segmento: Segmento; opcion: string; usuarios: number; confirmaron: number; textos: string[]; esPrueba: boolean }) {
  const def = SEGMENTOS[a.segmento];
  const op = opcionDe(a.segmento, a.opcion);
  const textos = a.textos.filter((t) => t.trim()).slice(0, 15);
  const lista = textos.length
    ? `<ul style="margin:0 0 14px;padding-left:18px">${textos.map((t) => `<li style="margin-bottom:6px">“${esc(t)}”</li>`).join("")}</ul>`
    : `<p style="margin:0 0 14px">Nadie agregó texto propio.</p>`;
  const cuerpo = [
    `<p style="margin:0 0 14px"><strong>${a.usuarios} dueños</strong> trabados en “${esc(def.nombre)}” dijeron lo mismo: <strong>${esc(op?.texto ?? a.opcion)}</strong>.</p>`,
    `<p style="margin:0 0 14px">${a.confirmaron} de ${a.usuarios} confirmaron nuestra apuesta tal cual; el resto la corrigió hacia esta causa.</p>`,
    `<p style="margin:0 0 6px">Lo que escribieron:</p>${lista}`,
    `<p style="margin:0 0 14px"><strong>Qué sigue:</strong> Claude arma el arreglo en una rama con PR y te lo pasa para aprobar. Cuando esté publicado, se marca con <code>trabas:marcarPublicado</code> (arreglo ${esc(a.arregloId)}) y a cada uno le llega un mail con lo que cambió y la pregunta de si ahora le funciona.</p>`,
  ].join("");
  return {
    subject: `${a.esPrueba ? "[PRUEBA] " : ""}PawPal: ${a.usuarios} dueños trabados por lo mismo (${op?.texto ?? a.opcion})`,
    html: marcoMail("Arreglo propuesto", cuerpo, "Mail interno de PawPal (convex/trabas.ts)."),
  };
}

export type Conteo = Record<Segmento, number> & { apuestas: Record<string, number> };

/** Resumen semanal a founder@ (solo agregados). */
export function armarResumen(a: {
  modo: Modo; conteo: Conteo | null; semana: { preguntados: number; respondieron: number; acertamos: number; destrabados: number };
  causas: { causa: string; n: number }[]; arreglos: { causa: string; estado: string; usuarios: number }[];
}) {
  const filaSeg = (s: Segmento) => `<tr><td style="padding:4px 0">${esc(SEGMENTOS[s].nombre)}</td><td style="padding:4px 0;text-align:right">${a.conteo ? a.conteo[s] : "-"}</td></tr>`;
  const nombreCausa = (c: string) => {
    const [s, o] = c.split(":");
    return `${SEGMENTOS[s as Segmento]?.nombre ?? s}: ${opcionDe(s, o)?.texto ?? o}`;
  };
  const cuerpo = [
    `<p style="margin:0 0 6px"><strong>Dueños trabados hoy, por paso</strong> (modo: ${esc(a.modo)})</p>`,
    `<table width="100%" style="font-size:14px;margin-bottom:14px">${ORDEN.slice().reverse().map(filaSeg).join("")}</table>`,
    `<p style="margin:0 0 14px"><strong>Últimos 7 días:</strong> ${a.semana.preguntados} preguntas, ${a.semana.respondieron} respuestas, ${a.semana.acertamos} confirmaron nuestra apuesta, ${a.semana.destrabados} avanzaron solos.</p>`,
    a.causas.length ? `<p style="margin:0 0 6px"><strong>Causas más repetidas</strong></p><ul style="margin:0 0 14px;padding-left:18px">${a.causas.slice(0, 8).map((c) => `<li>${esc(nombreCausa(c.causa))}: ${c.n}</li>`).join("")}</ul>` : "",
    a.arreglos.length ? `<p style="margin:0 0 6px"><strong>Arreglos</strong></p><ul style="margin:0 0 14px;padding-left:18px">${a.arreglos.map((x) => `<li>${esc(nombreCausa(x.causa))}: ${esc(x.estado)} (${x.usuarios})</li>`).join("")}</ul>` : "",
  ].join("");
  return { subject: "PawPal: dueños trabados, resumen semanal", html: marcoMail("Dónde se traban los dueños esta semana", cuerpo, "Mail interno de PawPal (convex/trabas.ts).") };
}

/** Token difícil de adivinar para los links del mail. */
export function nuevoToken(rand: () => number = Math.random): string {
  const abc = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 28; i++) s += abc[Math.floor(rand() * abc.length)];
  return s;
}

/** Lee un form POST (application/x-www-form-urlencoded). */
export function leerForm(cuerpo: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const par of cuerpo.split("&")) {
    if (!par) continue;
    const [k, v = ""] = par.split("=");
    try {
      out[decodeURIComponent(k.replace(/\+/g, " "))] = decodeURIComponent(v.replace(/\+/g, " "));
    } catch { /* par mal formado: lo ignoramos */ }
  }
  return out;
}
