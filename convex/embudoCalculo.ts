// Cálculo del embudo semanal de PawPal. Copia fiel de embudo/embudo.py (PC), sin imports de Convex
// para poder probarlo aparte. Solo devuelve agregados, nunca datos personales.

type Doc = Record<string, any>;
export type Tablas = {
  users: Doc[]; sitterProfiles: Doc[]; sitterServices: Doc[]; pets: Doc[];
  bookings: Doc[]; conversations: Doc[]; messages: Doc[]; visitasCampana: Doc[];
};
export type Paso = [string, number];
export type Embudo = {
  corte_utc: string; filas: Record<string, number>;
  duenos: Paso[]; cuidadores: Paso[]; duenos_7d: Paso[]; cuidadores_7d: Paso[];
  cuidadores_respondieron: number; charlas_sin_respuesta_24h: number;
  a_cuidadores_les_falta: Record<string, number>;
  reservas_reales: number; reservas_confirmadas: number; mensajes_reales_7d: number;
  por_origen: Record<string, Record<string, number>>;
  visitas_7d: Record<string, Record<string, number>>;
};

const DIA = 86400000;
const utc = (y: number, m: number, d: number, h = 0, mi = 0) => Date.UTC(y, m - 1, d, h, mi);
// Team and internal test accounts are excluded from metrics. Set TEAM_EMAILS (comma-separated) in the Convex env.
const EQUIPO = new Set(['founder@pawpal.lat', 'soporte@pawpal.lat', ...String(process.env.TEAM_EMAILS ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean)]);
const DESECHABLES = new Set(['mtupu.com', '7novels.com', 'pawpal.deleted']);
const TEST = /(test|prueba|ejemplo|example|deleted|borrad|mailinator|yopmail|tempmail|guerrilla|10minute|sharklasers|trashmail|discard|fake)/i;
const OK = new Set(['accepted', 'in_progress', 'completed', 'needs_confirmation', 'payout_pending', 'paid_out']);

function excluido(u: Doc): boolean {
  const e = String(u.email ?? '').toLowerCase().trim();
  const c = u._creationTime as number;
  if (e.endsWith('@seed.pawpal.com')) return true;
  if (EQUIPO.has(e)) return true;
  if (TEST.test(e) || u.deletedAt || u.role === 'admin' || DESECHABLES.has(e.split('@').pop()!)) return true;
  if (c >= utc(2026, 8, 24) && c < utc(2026, 8, 28)) return true;
  return false;
}
function roles(u: Doc): Set<string> {
  const r = new Set<string>(u.roles ?? []);
  if (u.role === 'owner' || u.role === 'sitter') r.add(u.role);
  return r;
}
const inter = (a: Set<string>, b: Set<string>) => { let n = 0; for (const x of a) if (b.has(x)) n++; return n; };

export function calcularEmbudo(t: Tablas, now: number): Embudo {
  const filas = { users: t.users.length, conversations: t.conversations.length, messages: t.messages.length,
    bookings: t.bookings.length, visitasCampana: t.visitasCampana.length };
  const U = t.users.filter(u => u._creationTime <= now);
  const real = U.filter(u => !excluido(u));
  const rid = new Set(real.map(u => String(u._id)));
  const owners = real.filter(u => roles(u).has('owner'));
  const sitters = real.filter(u => roles(u).has('sitter'));
  const sitterIds = new Set(sitters.map(u => String(u._id)));

  // perfil completo
  const profUser = new Map<string, string>(t.sitterProfiles.map(p => [String(p._id), String(p.userId)]));
  const profByUser = new Map<string, Doc>(t.sitterProfiles.map(p => [String(p.userId), p]));
  const servByUser = new Map<string, Doc[]>();
  for (const s of t.sitterServices) {
    const k = profUser.get(String(s.sitterId)) ?? String(s.sitterId);
    if (!servByUser.has(k)) servByUser.set(k, []);
    servByUser.get(k)!.push(s);
  }
  const gaps = (u: Doc): string[] => { // copia de visibilityGaps (convex/sitters.ts): vacío = aparece en Explorar
    const g: string[] = [];
    if (!u.isActive) g.push('cuenta inactiva');
    const pr = profByUser.get(String(u._id));
    if (!pr) return [...g, 'perfil de cuidador'];
    if (!u.city) g.push('ciudad');
    if (!pr.isAvailable) g.push('disponibilidad');
    if (pr.isOnVacation) g.push('vacaciones');
    if (!u.avatarUrl) g.push('foto');
    if (String(pr.bio ?? '').trim().length < 20) g.push('bio');
    if (!(servByUser.get(String(u._id)) ?? []).some(x => x.isEnabled)) g.push('servicio con precio');
    return g;
  };
  const conMascota = new Set(t.pets.filter(p => (p.isActive ?? true) && p._creationTime <= now).map(p => String(p.ownerId)));

  // mensajes entre usuarios reales
  const conv = new Map<string, Doc>(t.conversations.map(c => [String(c._id), c]));
  const otro = (m: Doc): string | undefined => {
    const c = conv.get(String(m.conversationId));
    if (c) return String(c.participant1Id) === String(m.senderId) ? String(c.participant2Id) : String(c.participant1Id);
    return m.receiverId ? String(m.receiverId) : undefined;
  };
  const msgs: [string, string, string, number][] = [];
  for (const m of t.messages) {
    if (m.messageType === 'system' || m.isDeleted || m._creationTime > now) continue;
    const r = otro(m);
    if (rid.has(String(m.senderId)) && r && rid.has(r)) msgs.push([String(m.senderId), r, String(m.conversationId), m._creationTime]);
  }
  const escribioACuidador = new Set(msgs.filter(([, r]) => sitterIds.has(r)).map(([s]) => s));
  const recibioDeDueno = new Set(msgs.filter(([s, r]) => sitterIds.has(r) && s !== r).map(([, r]) => r));
  const respondio = new Set<string>();
  const porConv = new Map<string, [number, string, string][]>();
  for (const [s, r, cid, ts] of msgs) {
    if (!porConv.has(cid)) porConv.set(cid, []);
    porConv.get(cid)!.push([ts, s, r]);
  }
  let sinRespuesta = 0;
  for (const lst of porConv.values()) {
    lst.sort((a, b) => a[0] - b[0]);
    const [t0, , r0] = lst[0];
    if (sitterIds.has(r0)) {
      if (lst.some(([, s]) => s === r0)) respondio.add(r0);
      else if (now - t0 > DIA) sinRespuesta++;
    }
  }

  // reservas entre usuarios reales
  const sid = (b: Doc) => profUser.get(String(b.sitterId)) ?? String(b.sitterId);
  const breal = t.bookings.filter(b => rid.has(String(b.ownerId)) && rid.has(sid(b)) && b._creationTime <= now);
  const pidio = new Set(breal.map(b => String(b.ownerId)));
  const pidioConf = new Set(breal.filter(b => OK.has(b.status)).map(b => String(b.ownerId)));
  const recibioPedido = new Set(breal.map(sid));
  const recibioConf = new Set(breal.filter(b => OK.has(b.status)).map(sid));

  const embDuenos = (lst: Doc[]): Paso[] => {
    const ids = new Set(lst.map(u => String(u._id)));
    return [['Se registró', ids.size], ['Cargó una mascota', inter(ids, conMascota)],
      ['Le escribió a un cuidador', inter(ids, escribioACuidador)], ['Pidió una reserva', inter(ids, pidio)],
      ['Reserva confirmada', inter(ids, pidioConf)]];
  };
  const embCuid = (lst: Doc[]): Paso[] => {
    const ids = new Set(lst.map(u => String(u._id)));
    return [['Se registró', ids.size], ['Aparece en Explorar', lst.filter(u => gaps(u).length === 0).length],
      ['Recibió un mensaje', inter(ids, recibioDeDueno)], ['Recibió un pedido', inter(ids, recibioPedido)],
      ['Reserva confirmada', inter(ids, recibioConf)]];
  };
  const sem = now - 7 * DIA;
  const nuevos = (lst: Doc[]) => lst.filter(u => u._creationTime >= sem);
  const origenDe = (u: Doc): string => {
    const o = u.origen;
    if (!o) return '(sin origen)';
    return o.campaign != null && o.campaign !== '(ninguna)' ? `${o.source}/${o.campaign}` : `${o.source}/${o.medium}`;
  };
  const faltan: Record<string, number> = {};
  for (const u of sitters) for (const g of gaps(u)) faltan[g] = (faltan[g] ?? 0) + 1;

  const porOrigen: Record<string, Record<string, number>> = {};
  const grupos = new Map<string, Doc[]>();
  for (const u of real) {
    if (!u.origen && u._creationTime < utc(2026, 11, 8, 3, 19)) continue;
    const k = origenDe(u);
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k)!.push(u);
  }
  const unionE = new Set([...escribioACuidador, ...recibioDeDueno]);
  const unionR = new Set([...pidio, ...recibioPedido]);
  const unionC = new Set([...pidioConf, ...recibioConf]);
  for (const [k, lst] of [...grupos.entries()].sort((a, b) => b[1].length - a[1].length)) {
    const ids = new Set(lst.map(u => String(u._id)));
    porOrigen[k] = { altas: ids.size, duenos: lst.filter(u => roles(u).has('owner')).length,
      cuidadores: lst.filter(u => roles(u).has('sitter')).length,
      perfil_completo: lst.filter(u => conMascota.has(String(u._id)) || (roles(u).has('sitter') && gaps(u).length === 0)).length,
      mensaje: inter(ids, unionE), reserva: inter(ids, unionR), confirmada: inter(ids, unionC) };
  }
  // visitas a /bienvenido, últimos 7 días (días de Buenos Aires)
  const dias = new Set<string>();
  for (let i = 0; i < 7; i++) dias.add(new Date(now - 3 * 3600000 - i * DIA).toISOString().slice(0, 10));
  const vis: Record<string, Record<string, number>> = {};
  for (const r of t.visitasCampana) {
    if (!dias.has(r.dia)) continue;
    const k = r.campaign !== '(ninguna)' ? `${r.source}/${r.campaign}` : `${r.source}/${r.medium}`;
    vis[k] ??= {};
    vis[k][r.evento] = (vis[k][r.evento] ?? 0) + r.cantidad;
  }
  const visOrd = Object.fromEntries(Object.entries(vis).sort((a, b) => (b[1].visita ?? 0) - (a[1].visita ?? 0)));

  return {
    corte_utc: new Date(now).toISOString().slice(0, 16).replace('T', ' '), filas,
    duenos: embDuenos(owners), cuidadores: embCuid(sitters),
    duenos_7d: embDuenos(nuevos(owners)), cuidadores_7d: embCuid(nuevos(sitters)),
    cuidadores_respondieron: respondio.size, charlas_sin_respuesta_24h: sinRespuesta,
    a_cuidadores_les_falta: Object.fromEntries(Object.entries(faltan).sort((a, b) => b[1] - a[1])),
    reservas_reales: breal.length, reservas_confirmadas: breal.filter(b => OK.has(b.status)).length,
    mensajes_reales_7d: msgs.filter(m => m[3] >= sem).length,
    por_origen: porOrigen, visitas_7d: visOrd,
  };
}

// ---- texto del mail (mismo formato que el reporte de la PC, en HTML simple) ----
const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : '–');
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function peor(e: Paso[]) {
  let w: [number, string, string, number] | null = null;
  for (let i = 1; i < e.length; i++) {
    const perdidos = e[i - 1][1] - e[i][1];
    if (e[i - 1][1] && (w === null || perdidos > w[3])) w = [e[i][1] / e[i - 1][1], e[i - 1][0], e[i][0], perdidos];
  }
  return w;
}
function tabla(head: string[], rows: (string | number)[][]) {
  const th = head.map(h => `<th style="text-align:left;padding:4px 8px;border-bottom:1px solid #ccc">${esc(h)}</th>`).join('');
  const tr = rows.map(r => `<tr>${r.map(c => `<td style="padding:4px 8px;border-bottom:1px solid #eee">${esc(String(c))}</td>`).join('')}</tr>`).join('');
  return `<table style="border-collapse:collapse;font-size:14px">${th ? `<tr>${th}</tr>` : ''}${tr}</table>`;
}
function tablaEmbudo(titulo: string, e: Paso[], e7: Paso[], ant: Paso[] | null) {
  const rows = e.map(([n, v], i) => [n, v, i ? pct(v, e[i - 1][1]) : '', e7[i][1], ant ? `${v - ant[i][1] >= 0 ? '+' : ''}${v - ant[i][1]}` : '']);
  return `<h3>${esc(titulo)}</h3>` + tabla(['Paso', 'Total', 'Pasa del paso anterior', 'Nuevos 7 días', 'vs. hace 7 días'], rows);
}
export function armarMail(out: Embudo, ant: Embudo | null): { asunto: string; html: string; texto: string } {
  const p: string[] = [];
  const wd = peor(out.duenos), wc = peor(out.cuidadores);
  if (wd) p.push(`Dueños: el salto más grande es de "${wd[1]}" a "${wd[2]}" (${pct(Math.round(wd[0] * 1000), 1000)} pasa, se quedan ${wd[3]}).`);
  if (wc) p.push(`Cuidadores: el salto más grande es de "${wc[1]}" a "${wc[2]}" (${pct(Math.round(wc[0] * 1000), 1000)} pasa, se quedan ${wc[3]}).`);
  if (out.duenos[0][1]) p.push(`De ${out.duenos[0][1]} dueños registrados, ${out.duenos[2][1]} le escribieron alguna vez a un cuidador (${pct(out.duenos[2][1], out.duenos[0][1])}).`);
  p.push(`Charlas que un dueño empezó y el cuidador nunca contestó (más de 24 h): ${out.charlas_sin_respuesta_24h}.`);
  const top = Object.entries(out.a_cuidadores_les_falta).slice(0, 3);
  if (top.length) p.push('A los cuidadores que no aparecen en Explorar les falta sobre todo: ' + top.map(([k, v]) => `${k} (${v})`).join(', ') + '.');

  let html = `<div style="font-family:Arial,sans-serif;color:#222"><h2>Embudo semanal PawPal (corte ${out.corte_utc} UTC)</h2>`;
  html += `<h3>Dónde se pierde la gente</h3><ul>${p.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
  html += tablaEmbudo('Dueños', out.duenos, out.duenos_7d, ant?.duenos ?? null);
  html += tablaEmbudo('Cuidadores', out.cuidadores, out.cuidadores_7d, ant?.cuidadores ?? null);
  html += `<h3>Por origen</h3><p style="font-size:13px">Cuentas creadas desde el 8/11, cuando empezó a guardarse; las altas desde la app del celular no traen origen.</p>`;
  const po = Object.entries(out.por_origen);
  html += po.length ? tabla(['Origen', 'Altas', 'Dueños', 'Cuidadores', 'Perfil completo', 'Mensaje', 'Reserva', 'Confirmada'],
    po.map(([k, r]) => [k, r.altas, r.duenos, r.cuidadores, r.perfil_completo, r.mensaje, r.reserva, r.confirmada])) : '<p>Todavía no hay cuentas con origen.</p>';
  html += `<h3>Visitas a /bienvenido, últimos 7 días</h3>`;
  const vv = Object.entries(out.visitas_7d);
  html += vv.length ? tabla(['Campaña', 'Visitas', 'Google Play', 'App Store', 'Buscar', 'Quiero ser cuidador'],
    vv.map(([k, r]) => [k, r.visita ?? 0, r.clic_google_play ?? 0, r.clic_app_store ?? 0, r.clic_buscar ?? 0, r.clic_cuidador ?? 0])) : '<p>Sin visitas registradas.</p>';
  html += `<p style="font-size:12px;color:#666">Reservas reales: ${out.reservas_reales} (confirmadas ${out.reservas_confirmadas}). Mensajes reales en 7 días: ${out.mensajes_reales_7d}. `
    + `Filas leídas: ${Object.entries(out.filas).map(([k, v]) => `${k} ${v}`).join(', ')}. "vs. hace 7 días" recalcula el embudo con los datos de hace una semana. `
    + `Lo calcula y lo manda Convex solo, sin la PC.</p></div>`;
  const texto = [`Embudo semanal PawPal (corte ${out.corte_utc} UTC)`, '', ...p.map(x => `- ${x}`), '',
    'Dueños: ' + out.duenos.map(([n, v]) => `${n} ${v}`).join(' > '),
    'Cuidadores: ' + out.cuidadores.map(([n, v]) => `${n} ${v}`).join(' > ')].join('\n');
  return { asunto: `PawPal embudo semanal ${out.corte_utc.slice(0, 10)}`, html, texto };
}
