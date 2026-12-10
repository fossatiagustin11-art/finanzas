// Lectura de capturas/comprobantes (texto ya reconocido por OCR) y de archivos CSV. Funciones puras.
import { parseMoney, normalize } from './engine.js';

const AMOUNT = /([+\-−–]?)\s*\$\s*(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2})?)/;
const DATE = /(\d{2})\/(\d{2})\/(\d{4}|\d{2})/;
const pad = (n) => String(n).padStart(2, '0');
const year = (y) => (y.length === 2 ? 2000 + +y : +y);
const lines = (t) => t.split('\n').map((l) => l.trim()).filter(Boolean);
const cents = (str) => parseMoney(str);

/** Segundos desde epoch a partir de fecha local (o UTC) -> ISO. */
const toISO = (y, mo, d, h = 12, mi = 0, s = 0, utc = false) => (utc ? new Date(Date.UTC(y, mo - 1, d, h, mi, s)) : new Date(y, mo - 1, d, h, mi, s)).toISOString();

const MERCHANT_NOISE = /^[^\p{L}\d]*$/u;

function classify(item) {
  const t = normalize(`${item.title} ${item.sub || ''}`);
  item.kind = null;
  if (/rendimiento/.test(t)) { item.kind = 'yield'; item.type = 'income'; }
  else if (/ctas propias|cuentas propias|entre cuentas|cuenta propia/.test(t)) item.kind = 'own_transfer';
  else if (/suscripcion|rescate|fima|fci\b|fondo comun|plazo fijo/.test(t) && /fima|fci|fondo|plazo fijo/.test(t)) item.kind = item.sign === '+' ? 'invest_out' : 'invest_in';
  if (item.type === 'income' && SALARY_RE.test(t)) item.catHint = 'sueldo';
  if (item.kind === 'own_transfer' || item.kind === 'invest_in' || item.kind === 'invest_out') item.type = 'transfer';
  return item;
}

function methodFrom(s = '') {
  const t = normalize(s);
  if (/credito/.test(t)) return 'Crédito';
  if (/tarjeta|debito/.test(t)) return 'Débito';
  if (/con dinero|qr/.test(t)) return 'QR';
  if (/transfer/.test(t)) return 'Transferencia';
  return 'Otro';
}

function describe(item) {
  const t = item.title.replace(/\s+/g, ' ').trim();
  const nm = t.match(/compr\w*\s+(?:en|de)\s+(.+?)(?:\s+(?:por|de|a|con))?$/i);
  if (nm && !/^compra en\s/i.test(t)) return nm[1].trim();
  const m = t.match(/^compra en\s+(.+)/i);
  if (m) return m[1];
  if (/^transferencia (enviada|a terceros)$/i.test(t) && item.counterparty) return `Transferencia a ${item.counterparty}`;
  const who = t.match(/^(.{2,40}?)\s+te\s+(?:envi|transfiri|deposit|pag|mand)\w*/i);
  if (who && item.sign === '+') return `Transferencia de ${who[1].trim()}`;
  if (/^transferencia recibida$/i.test(t) && item.counterparty) return `Transferencia de ${item.counterparty}`;
  return t;
}

/** ¿Es un comprobante individual (un solo movimiento, con N° de operación)? */
export const isReceipt = (text) => /n.{0,2}\s*de\s+operaci[oó]n/i.test(text);

// Frases que significan que ENTRÓ plata (texto normalizado: minúsculas, sin tildes). Se pueden sumar las tuyas en Ajustes.
const INCOMING_PHRASES = [
  /\bte (envio|envia|enviaron|transfirio|transfirieron|deposito|depositaron|acredito|acreditaron|mando|mandaron|pago|pagaron)\b/,
  /\bingres\w* (de )?(dinero|plata)|dinero (ingresado|recibido|acreditado)|ingres\w* .{0,25}(a|en) (tu|su) cuenta|(a|en) tu cuenta/,
  /transfer\w* (recibid|entrante)|recibiste|recibid[ao]|acreditad[ao]|acreditacion/,
  /\bcobraste\b|cobro de sueldo|sueldo acreditado|haberes|dep[o]sito recibido|deposito recibido|transferencia de\b|\bcobro\b/,
];
const OUTGOING_RE = /enviad[ao]|enviaste|transferiste|pagaste|pago (realizado|enviado)|compra en|debito|retiro/;
const SALARY_RE = /sueldo|haberes|salario|nomina|remuneracion/;
/** ¿El texto indica que entró plata? extra = tus frases (Ajustes), siempre ganan. */
export function incomingMatch(text, extra = []) {
  const t = normalize(text);
  if (extra.some((w) => w && t.includes(normalize(w)))) return 'strong';
  return INCOMING_PHRASES.some((r) => r.test(t)) ? 'normal' : '';
}
const outgoingMatch = (text) => OUTGOING_RE.test(normalize(text));

function parseReceipt(text, sparseText = '', opts = {}) {
  const L = lines(text);
  const all = [text, sparseText].join('\n');
  const dt = all.match(/(\d{2})\/(\d{2})\/(\d{4}|\d{2})[^\n]{0,8}?(\d{2}):(\d{2})(?::(\d{2}))?/);
  const dOnly = all.match(DATE);
  const opm = text.match(/operaci[oó]n\s*\n?\s*(\d{6,})/i);
  // importe principal: el primero que aparece antes de "De:"/"Medio de pago"/"operación" (así no toma impuestos)
  const cut = text.search(/\bDe:|Medio de pago|n.{0,2}\s*de\s+operaci[oó]n/i);
  const head = cut > 0 ? text.slice(0, cut) : text;
  const am = head.match(AMOUNT) || (sparseText && sparseText.slice(0, sparseText.search(/\bDe:|Medio de pago/i) > 0 ? sparseText.search(/\bDe:|Medio de pago/i) : undefined).match(AMOUNT)) || sparseText.match(AMOUNT);
  const isPP = /personal\s*pay/i.test(text) && !/banco galicia/i.test(text);
  const compra = text.match(/compra en\s*\n?\s*(.*)/i);
  const nextAfter = (label) => { const i = L.findIndex((l) => new RegExp(`^${label}`, 'i').test(l)); return i >= 0 ? (L[i].replace(new RegExp(`^${label}\\s*`, 'i'), '') || L[i + 1] || '') : ''; };
  const cuentas = [...text.matchAll(/cuenta en\s+(.+)/gi)].map((x) => x[1].trim());
  const fromName = nextAfter('De:').replace(/\s+/g, ' ').trim(), toName = nextAfter('Para:').replace(/\s+/g, ' ').trim();
  // ¿entró o salió plata? primero por las palabras del encabezado, después por tu nombre aprendido
  const top = L.slice(0, 8).join(' ');
  const im = incomingMatch(top, opts.incomeWords), inc = !!im, out = outgoingMatch(top) || !!compra;
  const mine = (opts.myNames || []).map(normalize);
  let sign = '-', uncertain = false;
  if (im === 'strong') sign = '+';
  else if (inc && !out) sign = '+';
  else if (out && !inc) sign = '-';
  else if (mine.includes(normalize(toName)) && !mine.includes(normalize(fromName))) sign = '+';
  else if (mine.includes(normalize(fromName)) && !mine.includes(normalize(toName))) sign = '-';
  else uncertain = true;
  const transf = /transferencia|transfer/i.test(top) || (!compra && (fromName || toName));
  let title = compra ? `Compra en ${(compra[1] || '').trim() || nextAfter('Comercio')}` : transf ? (sign === '+' ? 'Transferencia recibida' : 'Transferencia enviada') : (L.find((l) => /pago|retiro|dep[oó]sito|cobro/i.test(l)) || 'Movimiento');
  const counterparty = sign === '+' ? fromName : toName;
  const own = !!(fromName && normalize(fromName) === normalize(toName));
  const enviada = sign === '-', recibida = sign === '+';
  if (!am) return { receipt: true, needsSparse: true, items: [] };
  const item = {
    amount: cents(am[2]), sign, title, counterparty: counterparty.replace(/\s+/g, ' ').trim(), fromName, toName, uncertain: uncertain && !compra, sub: nextAfter('Medio de pago'),
    externalId: opm ? opm[1] : null, concept: nextAfter('Concepto'), method: compra ? methodFrom(nextAfter('Medio de pago')) : 'Transferencia',
    ts: dt ? toISO(year(dt[3]), +dt[2], +dt[1], +dt[4], +dt[5], +(dt[6] || 0), isPP) : dOnly ? toISO(year(dOnly[3]), +dOnly[2], +dOnly[1]) : new Date().toISOString(),
    utcAdjusted: !!(dt && isPP), receipt: true,
  };
  item.type = item.sign === '+' ? 'income' : 'expense';
  classify(item); if (own) { item.kind = 'own_transfer'; item.type = 'transfer'; }
  item.description = describe(item);
  const hintFrom = enviada ? cuentas[0] : cuentas[1] || cuentas[0];
  return { receipt: true, accountHint: hintFrom || (isPP ? 'Personal Pay' : ''), items: [item] };
}

/** Lista de movimientos (pantallas "Movimientos" / "Actividad"). */
function parseList(text, opts = {}) {
  const L = lines(text), items = [];
  for (let i = 0; i < L.length; i++) {
    const am = L[i].match(AMOUNT); if (!am) continue;
    const before = L[i].slice(0, am.index).trim();
    let title = before.replace(/^(?:\S{1,2}\s+)+(?=\p{L}{3})/u, '').trim();
    let ti = i;
    if (title.length < 3) { // el título está en la línea anterior (formato Galicia)
      let j = i - 1; while (j >= 0 && (L[j].length <= 2 || DATE.test(L[j]) && L[j].length < 12 || MERCHANT_NOISE.test(L[j]))) j--;
      if (j < 0 || AMOUNT.test(L[j])) continue; title = L[j].replace(/^(?:\S{1,2}\s+)+(?=\p{L}{3})/u, '').trim(); ti = j;
    }
    let date = null, sub = '';
    for (let k = i; k <= Math.min(L.length - 1, i + 2); k++) {
      const dm = L[k].match(DATE);
      if (dm) { date = dm; sub = L[k].replace(DATE, '').replace(/^[^\p{L}]{1,3}\s+/u, '').trim(); break; }
    }
    if (!date && !opts.allowUndated) continue; // sin fecha: no es un movimiento (p. ej. saldo)
    const sign = am[1] ? (am[1] === '+' ? '+' : '-') : incomingMatch(`${title} ${sub}`, opts.incomeWords) || /rendimiento|ingreso|cobro|acredit/i.test(title) ? '+' : '-';
    const item = { amount: cents(am[2]), sign, title, sub, ts: date ? toISO(year(date[3]), +date[2], +date[1]) : new Date().toISOString(), method: /compra/i.test(title) ? methodFrom(sub) : 'Transferencia', counterparty: '', receipt: false };
    const cp = sub.match(/^A\s+(.{3,})$/); if (cp && /transferencia/i.test(title)) item.counterparty = cp[1].trim();
    const fr = sub.match(/^De\s+(.{3,})$/); if (fr && /transferencia/i.test(title)) item.counterparty = fr[1].trim();
    item.type = sign === '+' ? 'income' : 'expense';
    classify(item); item.description = describe(item);
    items.push(item);
  }
  return items;
}

const NOTIF_RE = /compraste|realizaste una compra|compra (aprobada|en|de)|pagaste|pago (aprobado|de|en)|consumo|debit|te (envio|transfirio|deposito|pago)|cobraste|recibiste/;
/** Punto de entrada. sparseText es una segunda lectura (modo disperso) usada si al comprobante le falta el importe. */
export function parseScreenText(text, sparseText = '', opts = {}) {
  if (isReceipt(text)) return parseReceipt(text, sparseText, opts);
  let items = parseList(text, opts);
  if (!items.length && NOTIF_RE.test(normalize(text))) items = parseList(text, { ...opts, allowUndated: true }).filter((i) => NOTIF_RE.test(normalize(`${i.title} ${i.sub}`)));
  const hint = /actividad|personal pay|con dinero/i.test(text) ? 'Personal Pay' : /ctas propias|transferencia a terceros|movimientos/i.test(text) ? 'Galicia' : '';
  return { receipt: false, accountHint: hint, items };
}

// ---------------- CSV ----------------
function splitCSV(text, delim) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true;
    else if (c === delim) { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}
function parseDateAny(s) {
  s = String(s).trim();
  let m = s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})(?:[ T](\d{1,2}):(\d{2}))?/);
  if (m) return toISO(year(m[3]), +m[2], +m[1], +(m[4] || 12), +(m[5] || 0));
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
  if (m) return toISO(+m[1], +m[2], +m[3], +(m[4] || 12), +(m[5] || 0));
  return null;
}
/** CSV genérico con detección de columnas por nombre. Devuelve {items} o {error, headers}. */
export function parseCSV(text) {
  text = text.replace(/^﻿/, '');
  const first = text.split(/\r?\n/).find((l) => l.trim()) || '';
  const delim = [';', ',', '\t'].map((d) => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = splitCSV(text, delim);
  // la fila de encabezado es la primera que tenga una columna de fecha
  const hi = rows.findIndex((r) => r.some((c) => /fecha|date/i.test(normalize(c))));
  if (hi < 0) return { error: 'No encontré una columna de fecha en el archivo.', headers: (rows[0] || []).slice(0, 12) };
  const H = rows[hi].map((c) => normalize(c));
  const idx = (re) => H.findIndex((h) => re.test(h));
  const c = { date: idx(/fecha|date/), desc: idx(/descripcion|concepto|detalle|movimiento|referencia|operacion|comercio|tipo/), amt: idx(/^(importe|monto|valor|amount)/), deb: idx(/debito|egreso|salida|debit/), cre: idx(/credito|ingreso|entrada|credit/), id: idx(/numero de operacion|n de operacion|id de operacion|^id$|nro|comprobante|referencia id/) };
  if (c.amt < 0 && c.deb < 0 && c.cre < 0) return { error: 'No encontré una columna de importe.', headers: rows[hi].slice(0, 12) };
  const items = [];
  for (const r of rows.slice(hi + 1)) {
    const ts = parseDateAny(r[c.date] || ''); if (!ts) continue;
    let amt = NaN, sign = '-';
    if (c.amt >= 0 && String(r[c.amt]).trim()) { amt = parseMoney(r[c.amt]); sign = /^\s*[-−(]/.test(r[c.amt]) ? '-' : '+'; }
    else { const d = c.deb >= 0 ? parseMoney(r[c.deb]) : NaN, cr = c.cre >= 0 ? parseMoney(r[c.cre]) : NaN; if (d > 0) { amt = d; sign = '-'; } else if (cr > 0) { amt = cr; sign = '+'; } }
    if (!(amt > 0)) continue;
    const title = (r[c.desc] || '').trim();
    if (c.amt >= 0 && !/^\s*[-−(+]/.test(r[c.amt])) sign = /compra|pago|retiro|debito|enviada|egreso|impuesto/i.test(title) ? '-' : '+';
    const item = { amount: amt, sign, title, sub: '', ts, method: 'Otro', counterparty: '', receipt: false, externalId: c.id >= 0 && r[c.id] ? String(r[c.id]).trim() : null, type: sign === '+' ? 'income' : 'expense' };
    classify(item); item.description = title; items.push(item);
  }
  return { items, headers: rows[hi] };
}

/** Une dos lecturas del mismo texto: toma cada movimiento la mayor cantidad de veces que aparece en cualquiera de ellas. */
export function mergeReadings(a, b) {
  const key = (i) => `${i.ts.slice(0, 10)}|${i.amount}|${i.sign}`;
  const cnt = (arr) => arr.reduce((m, i) => ((m[key(i)] = (m[key(i)] || 0) + 1), m), {});
  const ca = cnt(a), cb = cnt(b), out = [], seen = {};
  for (const i of [...a, ...b]) {
    const k = key(i); seen[k] = (seen[k] || 0) + 1;
    if (seen[k] <= Math.max(ca[k] || 0, cb[k] || 0)) out.push({ ...i, single: !(ca[k] && cb[k]) });
  }
  return out.sort((x, y) => y.ts.localeCompare(x.ts));
}
/** Lee dos textos OCR (modo normal y disperso) de una misma imagen. */
export function parseReadings(textA, textB = '', opts = {}) {
  const A = parseScreenText(textA, textB, opts);
  if (A.receipt) return A;
  const B = textB ? parseScreenText(textB, '', opts) : { items: [] };
  return { ...A, accountHint: A.accountHint || B.accountHint, items: mergeReadings(A.items, B.items) };
}

// ---------------- Atajos de iOS: líneas "FIN|tipo|monto|descripcion|cuenta|fecha" ----------------
export const isQuick = (text) => /^\s*FIN\s*\|/im.test(text);
/** Una línea por movimiento. tipo: gasto/egreso/g o ingreso/i. fecha opcional "yyyy-MM-dd HH:mm" (hora local). Devuelve {groups:[{hint, items}]}. */
export function parseQuick(text) {
  const by = new Map();
  for (const raw of text.split(/\r?\n/)) {
    if (!/^\s*FIN\s*\|/i.test(raw)) continue;
    const f = raw.trim().split('|').map((x) => x.trim());
    const [, tipo = '', monto = '', desc = '', cuenta = '', fecha = ''] = f;
    const amount = parseMoney(monto); if (!(amount > 0)) continue;
    const income = /^(i|ingreso|cobro)/i.test(tipo);
    const ts = parseDateAny(fecha) || new Date().toISOString();
    const item = { amount, sign: income ? '+' : '-', title: desc, sub: '', description: desc || (income ? 'Ingreso' : 'Gasto'), ts, method: 'Otro', counterparty: '', receipt: false, externalId: null, type: income ? 'income' : 'expense', quick: true };
    classify(item); item.description = item.description || desc;
    if (!by.has(cuenta)) by.set(cuenta, []); by.get(cuenta).push(item);
  }
  return { groups: [...by].map(([hint, items]) => ({ hint, items })) };
}

/** Todos los importes "$ x" de un texto (sin repetir), para capturas de saldo. Devuelve centavos. */
export function findAmounts(text) {
  const out = [];
  for (const m of text.matchAll(new RegExp(AMOUNT.source, 'g'))) { const c = parseMoney(m[2]); if (c > 0 && !out.includes(c)) out.push(c); }
  return out;
}
/** Cuenta probable de una captura de saldo según palabras de la pantalla. */
export function balanceHint(text) {
  if (/fima|fondos? comun|inversiones/i.test(text)) return 'Fima';
  if (/caja de ahorro|galicia|n[°º*]\s*\d{6,}/i.test(text)) return 'Galicia';
  if (/personal pay|alias\s*\/?\s*cvu|billetera/i.test(text)) return 'Personal Pay';
  return '';
}

// ---------------- Detectar cuál importe es el SALDO (usa tamaño y posición del texto) ----------------
const NEG_CTX = /prestamo|pedi\b|comprar|vender|dolar|usd|beneficio|promo|cuota|ahora|hasta|ver mas|cashback|reintegro|limite|oferta|descuento|tasa|\btna\b|\btea\b|cotizacion/;
const POS_CTX = /pesos|caja de ahorro|cuenta|saldo|disponible|dinero|total/;
/** lines: [{text, bbox:{y0,y1}}] de la lectura OCR. Devuelve [{amount, score}] de mayor a menor probabilidad de ser el saldo. */
export function rankAmounts(lines, imgH = 0) {
  const L = lines.map((l) => ({ raw: l.text, t: normalize(l.text), h: l.bbox.y1 - l.bbox.y0, y0: l.bbox.y0, y1: l.bbox.y1 })).sort((a, b) => a.y0 - b.y0);
  const best = new Map();
  L.forEach((l, i) => {
    const amts = findAmounts(l.raw); if (!amts.length) return;
    const prev = L.slice(Math.max(0, i - 2), i).filter((p) => l.y0 - p.y1 < 140).map((p) => p.t).join(' ');
    const own = l.t.replace(/[\d.,$ ]+/g, ' ');
    let score = l.h;
    if (POS_CTX.test(prev) || POS_CTX.test(own)) score *= 1.5;
    if (NEG_CTX.test(l.t) || NEG_CTX.test(prev)) score *= 0.2;
    if (imgH && l.y0 > imgH * 0.7) score *= 0.7;
    for (const a of amts) if (!best.has(a) || best.get(a) < score) best.set(a, score);
  });
  return [...best].map(([amount, score]) => ({ amount, score })).sort((a, b) => b.score - a.score);
}
/** ¿El primero es claramente el saldo? (bastante más probable que el segundo) */
export const rankIsClear = (r) => r.length === 1 || (r.length > 1 && r[0].score >= r[1].score * 1.35);
