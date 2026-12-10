// Escanear capturas/comprobantes (OCR en el dispositivo) e importar CSV, con revisión antes de guardar.
import * as DB from './db.js';
import * as E from './engine.js';
import * as S from './scan.js';
import { money, esc } from './format.js';
import { VERSION } from './version.js';

const $ = (s, r = document) => r.querySelector(s);
let ctx, groups = [], balances = [], busy = false;
export const init = (c) => { ctx = c; };
const dayDiff = (a, b) => Math.abs(Date.parse(a.slice(0, 10)) - Date.parse(b.slice(0, 10))) / 864e5;
const fmtD = (iso) => new Date(iso).toLocaleDateString('es-AR', { day: '2-digit', month: 'short' });

// ---------- OCR ----------
let tessPromise;
function loadTesseract() {
  return (tessPromise ||= new Promise((res, rej) => {
    if (window.Tesseract) return res(window.Tesseract);
    const s = document.createElement('script'); s.src = new URL('../vendor/ocr/tesseract.min.js', import.meta.url).href;
    s.onload = () => res(window.Tesseract); s.onerror = () => rej(new Error('No pude cargar el lector de texto')); document.head.append(s);
  }));
}
async function downscale(file, maxW = 1700) {
  try {
    const bmp = await createImageBitmap(file);
    if (bmp.width <= maxW) return file;
    const c = document.createElement('canvas'); c.width = maxW; c.height = Math.round(bmp.height * maxW / bmp.width);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise((r) => c.toBlob(r, 'image/png'));
  } catch { return file; }
}
async function inverted(file) {
  const bmp = await createImageBitmap(file), c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
  const x = c.getContext('2d'); x.drawImage(bmp, 0, 0); const d = x.getImageData(0, 0, c.width, c.height), px = d.data;
  for (let i = 0; i < px.length; i += 4) { const g = 255 - (px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11); px[i] = px[i + 1] = px[i + 2] = g; }
  x.putImageData(d, 0, 0); return await new Promise((r) => c.toBlob(r, 'image/png'));
}
const withTimeout = (p, ms, msg) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(msg)), ms))]);
async function readImages(files, onStatus) {
  const T = await loadTesseract(), base = new URL('../vendor/ocr/', import.meta.url).href;
  onStatus('Preparando el lector (la primera vez tarda unos segundos)…');
  const worker = await T.createWorker('spa', 1, { workerPath: base + 'worker.min.js', corePath: base, langPath: base, gzip: true, workerBlobURL: false,
    logger: (m) => { if (m.status === 'recognizing text') onStatus(`Leyendo… ${Math.round(m.progress * 100)}%`); } });
  const out = [];
  try {
    for (let i = 0; i < files.length; i++) {
      onStatus(`Captura ${i + 1} de ${files.length}…`);
      const img = await downscale(files[i]);
      await worker.setParameters({ tessedit_pageseg_mode: T.PSM.AUTO });
      const pool = [], grab = (r) => pool.push(...(r.data.lines || []).map((l) => ({ text: l.text, bbox: l.bbox })));
      let imgH = 0; try { imgH = (await createImageBitmap(img)).height; } catch { /* sin alto */ }
      const ra = await worker.recognize(img, {}, { blocks: true }); grab(ra); const a = ra.data.text;
      await worker.setParameters({ tessedit_pageseg_mode: T.PSM.SPARSE_TEXT });
      const rb = await worker.recognize(img, {}, { blocks: true }); grab(rb); const b = rb.data.text;
      const parsed = S.parseReadings(a, b, scanOpts()); let text = a + '\n' + b;
      if (!parsed.items.length) { // quizá sea una pantalla de saldo (texto claro sobre color): tercera lectura invertida
        onStatus(`Captura ${i + 1} de ${files.length}: probando otra lectura…`);
        await worker.setParameters({ tessedit_pageseg_mode: T.PSM.AUTO });
        try { const rc = await worker.recognize(await inverted(img), {}, { blocks: true }); grab(rc); text += '\n' + rc.data.text; } catch { /* sigue con lo leído */ }
      }
      out.push({ name: files[i].name, parsed, text, pool, imgH, raw: a + (b && b !== a ? '\n--- 2ª lectura ---\n' + b : '') });
    }
  } finally { await worker.terminate(); }
  return out;
}

// ---------- candidatos ----------
const norm = E.normalize;
const scanOpts = (extra = {}) => ({ myNames: ctx.state.settings.myNames || [], incomeWords: ctx.state.settings.incomeWords || [], ...extra });
function matchAccount(hint) {
  if (!hint) return null;
  const h = norm(hint);
  return ctx.state.accounts.find((a) => a.type !== 'invest' && (norm(a.name).includes(h) || h.includes(norm(a.name)) || (/galicia/.test(h) && /galicia/.test(norm(a.name))))) || null;
}
const otherAccounts = (id, pred = () => true) => ctx.state.accounts.filter((a) => a.id !== id && pred(a));
function defaultDest(c, accountId) {
  if (c.item.kind === 'invest_in' || c.item.kind === 'invest_out') return otherAccounts(accountId, (a) => a.type === 'invest')[0]?.id || '';
  return otherAccounts(accountId, (a) => a.type !== 'invest')[0]?.id || '';
}
function makeCandidate(item, accountId) {
  const type = item.type;
  const cat = type === 'transfer' ? { categoryId: null, confidence: 1 } : item.catHint ? { categoryId: item.catHint, confidence: 0.9 } : E.categorize({ description: item.description, type }, ctx.state.rules, ctx.state.settings);
  return { item, include: true, categoryId: cat.categoryId, confidence: cat.confidence, touched: false, destId: type === 'transfer' ? defaultDest({ item }, accountId) : '', note: '' };
}
function addGroup(name, parsed) {
  const acc = matchAccount(parsed.accountHint);
  const g = { name, hint: parsed.accountHint || '', accountId: acc?.id || ctx.state.accounts.find((a) => a.type !== 'invest')?.id, items: [] };
  g.items = parsed.items.map((it) => makeCandidate(it, g.accountId));
  groups.push(g);
}
/** Marca duplicados contra lo ya guardado y contra comprobantes del mismo lote. */
function markDuplicates() {
  const used = new Set();
  for (const g of groups) for (const c of g.items) { c.note = ''; c.dup = false; c.superseded = false; }
  // un comprobante reemplaza al renglón equivalente de una lista
  for (const g of groups) for (const r of g.items.filter((c) => c.item.receipt)) {
    for (const g2 of groups) for (const l of g2.items) {
      if (l.item.receipt || l.superseded || g2.accountId !== g.accountId || l.item.amount !== r.item.amount || l.item.sign !== r.item.sign || dayDiff(l.item.ts, r.item.ts) > 1) continue;
      l.superseded = true; l.note = 'Ya incluida en el comprobante'; l.include = false; break;
    }
  }
  for (const g of groups) for (const c of g.items) {
    if (c.superseded) continue;
    const it = c.item;
    const ex = ctx.state.txs.find((e) => !used.has(e.id) && ((it.externalId && e.externalId === it.externalId) ||
      (e.amount === it.amount && dayDiff(e.ts, it.ts) <= 1 && (e.accountId === g.accountId || e.toAccountId === g.accountId))));
    if (ex) { used.add(ex.id); c.dup = true; c.include = false; c.note = `Parece ya registrada: ${ex.description || 'movimiento'}`; }
  }
}

// ---------- vista ----------
export function escanear() {
  const { view } = ctx;
  if (!groups.length && !balances.length) {
    view.innerHTML = `<h1>Escanear o importar</h1>
    <div class="card"><p style="margin-top:0">Elegí <b>capturas de pantalla o comprobantes</b> (de Galicia, Personal Pay u otra app) o un archivo <b>CSV</b>.</p>
    <p class="muted"><small>🔒 El texto se lee en tu iPhone. Las imágenes no se suben a ningún servidor.</small></p>
    <label class="btn" style="display:block;text-align:center;margin-top:12px">📷 Elegir imágenes o CSV<input id="file" type="file" multiple accept="image/*,.csv,text/csv,text/plain" hidden></label>
    <p id="status" class="muted" style="margin-top:14px"></p></div>
    <p class="muted"><small>Consejos: sacá la captura con la lista completa de movimientos; no hace falta recortar. Los comprobantes individuales traen número de operación y hora exacta, así que son los más precisos. Para Excel: abrilo y guardalo como CSV.</small></p>
    <p class="muted" style="text-align:center"><small>Versión ${VERSION}</small></p>`;
    $('#file').onchange = (e) => { const f = [...e.target.files]; e.target.value = ''; run(f); };
    return;
  }
  markDuplicates();
  const balHTML = balances.map(balCard).join('');
  const accOpt = (sel, list) => list.map((a) => `<option value="${a.id}" ${a.id === sel ? 'selected' : ''}>${esc(a.name)}</option>`).join('');
  const total = groups.reduce((n, g) => n + g.items.filter((c) => c.include).length, 0);
  view.innerHTML = `<h1>${groups.length ? 'Revisar movimientos' : 'Captura de saldo'}</h1>` + balHTML + groups.map((g, gi) => `<h2>${esc(g.name)}</h2>
  <div class="card">${g.raw ? `<details style="margin-bottom:8px"><summary class="muted"><small>Ver texto leído</small></summary><pre style="white-space:pre-wrap;font-size:11px">${esc(g.raw)}</pre></details>` : ''}<label style="margin-top:0">Cuenta de estos movimientos</label><select data-g="${gi}" class="gacc">${accOpt(g.accountId, ctx.state.accounts)}</select>
  ${g.items.length ? g.items.map((c, ci) => row(g, gi, c, ci)).join('') : '<div class="empty">No encontré movimientos en esta imagen.<br><small>Probá con una captura más nítida o del listado completo.</small></div>'}</div>`).join('') +
  (groups.length ? `<div style="display:flex;gap:10px"><button id="save" style="flex:1" ${total ? '' : 'disabled'}>Guardar ${total} movimiento${total === 1 ? '' : 's'}</button><button class="sec" id="cancel">Cancelar</button></div>
  <p class="muted"><small>Los marcados con ⚠️ se leyeron una sola vez: verificá el importe. Los que dicen "ya registrada" están desmarcados para no duplicar.</small></p>` : '<button class="sec" id="cancel" style="width:100%">Listo</button>');
  view.querySelectorAll('.gacc').forEach((s) => s.onchange = () => { const g = groups[+s.dataset.g]; g.accountId = s.value; g.items.forEach((c) => { if (c.item.type === 'transfer') c.destId = defaultDest(c, g.accountId); }); escanear(); });
  view.querySelectorAll('[data-chk]').forEach((el) => el.onchange = () => { const [gi, ci] = el.dataset.chk.split('.'); groups[+gi].items[+ci].include = el.checked; escanear(); });
  view.querySelectorAll('[data-cat]').forEach((el) => el.onchange = () => { const [gi, ci] = el.dataset.cat.split('.'); const c = groups[+gi].items[+ci]; c.categoryId = el.value; c.touched = true; c.confidence = 1; });
  view.querySelectorAll('[data-dest]').forEach((el) => el.onchange = () => { const [gi, ci] = el.dataset.dest.split('.'); groups[+gi].items[+ci].destId = el.value; });
  view.querySelectorAll('[data-desc]').forEach((el) => el.onchange = () => { const [gi, ci] = el.dataset.desc.split('.'); groups[+gi].items[+ci].item.description = el.value; });
  view.querySelectorAll('[data-flip]').forEach((el) => el.onclick = () => {
    const [gi, ci] = el.dataset.flip.split('.'); const g = groups[+gi], c = g.items[+ci], it = c.item;
    it.sign = it.sign === '+' ? '-' : '+'; it.uncertain = false;
    if (it.type !== 'transfer') { it.type = it.sign === '+' ? 'income' : 'expense'; const cat = E.categorize({ description: it.description, type: it.type }, ctx.state.rules, ctx.state.settings); c.categoryId = cat.categoryId; c.confidence = cat.confidence; c.touched = false; }
    else c.destId = defaultDest(c, g.accountId);
    if (it.receipt && /^Transferencia (a|de) /i.test(it.description)) { const cp = it.sign === '+' ? it.fromName : it.toName; if (cp) it.description = `Transferencia ${it.sign === '+' ? 'de' : 'a'} ${cp}`; }
    escanear();
  });
  $('#cancel').onclick = () => { groups = []; balances = []; location.hash = '#/'; };
  if ($('#save')) $('#save').onclick = save;
  bindBalances();
}
const fmtAmt = (c) => (c % 100 ? money(c, true) : money(c));
function balCard(b, bi) {
  const accs = ctx.state.accounts, h = norm(b.hint), sel = accs.find((a) => h && (norm(a.name).includes(h) || h.includes(norm(a.name))))?.id || accs[0]?.id;
  return `<h2>${esc(b.name)}</h2><div class="card"><details style="margin-bottom:10px"><summary class="muted"><small>Ver texto leído</small></summary><pre style="white-space:pre-wrap;font-size:11px">${esc(b.raw || '')}</pre></details><p style="margin-top:0">No hay movimientos acá: parece una pantalla de <b>saldo</b>.</p>
  ${b.best ? `<div class="banner" style="display:block"><b>Detecté este saldo: ${fmtAmt(b.best)}</b><br><small>${b.clear ? 'Es el importe más grande y está junto a la etiqueta de la cuenta.' : 'Creo que es este, pero hay otros parecidos: revisalo.'}</small></div>` : ''}
  <small class="muted">${b.best ? 'Otros importes que vi (tocá si el saldo es otro):' : 'Tocá el importe que es el saldo:'}</small>
  <div class="chips" style="flex-wrap:wrap;margin:6px 0 10px">${b.amounts.map((a) => `<button type="button" class="${a === b.best ? '' : 'sec'}" data-chip="${bi}.${a}">${fmtAmt(a)}</button>`).join('')}</div>
  <label style="margin-top:0">Saldo que muestra la captura</label><input id="bal-${bi}" inputmode="decimal" placeholder="$ 0,00">
  <p class="muted" style="margin:6px 4px"><small>Los centavitos chicos a veces no se leen: corregí el número si hace falta.</small></p>
  <label>Cuenta</label><select id="balacc-${bi}">${accs.map((a) => `<option value="${a.id}" ${a.id === sel ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select>
  <div id="cmp-${bi}" class="banner" style="margin:14px 0 0;display:block"></div>
  <div style="display:flex;gap:10px;margin-top:14px"><button type="button" style="flex:1" data-setbal="${bi}" id="setbtn-${bi}">Ajustar saldo</button><button type="button" class="sec" data-skipbal="${bi}">Descartar</button></div></div>`;
}
function updateCmp(bi) {
  const box = $(`#cmp-${bi}`); if (!box) return;
  const acc = ctx.state.accounts.find((a) => a.id === $(`#balacc-${bi}`).value), cur = E.balances(ctx.state.accounts, ctx.state.txs)[acc.id] || 0;
  const target = E.parseMoney($(`#bal-${bi}`).value), btn = $(`#setbtn-${bi}`);
  box.className = 'banner'; box.style.display = 'block';
  if (!(target >= 0)) { box.innerHTML = `En la app, <b>${esc(acc.name)}</b> tiene <b>${money(cur, true)}</b>. Elegí el importe de la captura para compararlo.`; btn.textContent = 'Ajustar saldo'; return; }
  const diff = target - cur;
  if (Math.abs(diff) < 100) { box.innerHTML = `✔ <b>Coincide</b>: la app tiene ${money(cur, true)} y la captura ${money(target, true)} (centavos aparte).`; btn.textContent = 'Todo bien'; btn.dataset.ok = '1'; return; }
  btn.dataset.ok = ''; btn.textContent = cur === 0 && acc.initialBalance === 0 ? 'Cargar este saldo' : 'Ajustar saldo en la app';
  box.classList.add('alert');
  box.innerHTML = `⚠️ <b>No coincide.</b> En la app: ${money(cur, true)} · En la captura: ${money(target, true)}<br>Diferencia: <b>${diff > 0 ? '+' : '−'}${money(Math.abs(diff), true)}</b>${diff < 0 ? ' (la app tiene de más: puede faltar cargar un gasto)' : ' (a la app le falta plata: puede faltar un ingreso)'}. Si el saldo de la captura es el real, ajustá.`;
}
function bindBalances() {
  const { view } = ctx;
  balances.forEach((b, bi) => {
    const accEl = $(`#balacc-${bi}`); if (!accEl) return;
    const cur = E.balances(ctx.state.accounts, ctx.state.txs)[accEl.value] || 0;
    const near = [...b.amounts].sort((x, y) => Math.abs(x - cur) - Math.abs(y - cur))[0];
    const pick = b.best || (cur > 0 && near && Math.abs(near - cur) / cur < 0.25 ? near : null);
    if (pick) $(`#bal-${bi}`).value = (pick / 100).toString().replace('.', ',');
    accEl.onchange = () => updateCmp(bi); $(`#bal-${bi}`).oninput = () => updateCmp(bi); updateCmp(bi);
  });
  view.querySelectorAll('[data-chip]').forEach((el) => el.onclick = () => { const [bi, a] = el.dataset.chip.split('.'); $(`#bal-${bi}`).value = (+a / 100).toString().replace('.', ','); updateCmp(+bi); });
  view.querySelectorAll('[data-skipbal]').forEach((el) => el.onclick = () => { balances.splice(+el.dataset.skipbal, 1); escanear(); });
  view.querySelectorAll('[data-setbal]').forEach((el) => el.onclick = async () => {
    const bi = +el.dataset.setbal, target = E.parseMoney($(`#bal-${bi}`).value);
    if (!(target >= 0)) return ctx.toast('Elegí o escribí el saldo');
    if (el.dataset.ok) { balances.splice(bi, 1); ctx.toast('Saldo verificado ✔'); if (balances.length || groups.length) escanear(); else location.hash = '#/'; return; }
    const acc = ctx.state.accounts.find((a) => a.id === $(`#balacc-${bi}`).value), cur = E.balances(ctx.state.accounts, ctx.state.txs)[acc.id] || 0;
    if (!confirm(`Saldo actual en la app: ${money(cur, true)}. ¿Ajustar "${acc.name}" a ${money(target, true)}?`)) return;
    await DB.put('accounts', { ...acc, initialBalance: acc.initialBalance + (target - cur) });
    balances.splice(bi, 1); await ctx.refresh(); ctx.toast('Saldo ajustado ✔'); if (balances.length || groups.length) escanear(); else location.hash = '#/cuentas';
  });
}
function row(g, gi, c, ci) {
  const it = c.item, id = `${gi}.${ci}`, dim = c.dup || c.superseded;
  const sign = it.sign === '+' ? '+' : '−';
  const catOpts = E.CATEGORIES.filter((x) => x.kind === (it.type === 'income' ? 'income' : 'expense')).map((x) => `<option value="${x.id}" ${x.id === c.categoryId ? 'selected' : ''}>${x.icon} ${x.name}</option>`).join('');
  const destList = ctx.state.accounts.filter((a) => a.id !== g.accountId);
  const lbl = it.kind === 'invest_in' ? 'Inversión en' : it.kind === 'invest_out' ? 'Rescate desde' : it.sign === '+' ? 'Viene de' : 'Va a la cuenta';
  return `<div style="padding:12px 0;border-bottom:1px solid var(--line);${dim ? 'opacity:.6' : ''}">
  <div style="display:flex;gap:10px;align-items:center"><input type="checkbox" style="width:22px;height:22px" data-chk="${id}" ${c.include ? 'checked' : ''}>
  <input value="${esc(it.description)}" data-desc="${id}" style="padding:8px;flex:1;min-width:0"><span class="amt ${it.sign === '+' ? 'inc' : 'exp'}">${sign}${money(it.amount, true)}</span></div>
  <small class="muted">${fmtD(it.ts)}${it.receipt ? ' · comprobante' : ''}${it.externalId ? ` · op. ${esc(it.externalId)}` : ''}${it.utcAdjusted ? ' · hora ajustada' : ''}${c.single ? ' · ⚠️ verificá el importe' : ''}${it.uncertain ? ' · ⚠️ ¿entró o salió plata? Revisá' : ''}${c.note ? ` · ${esc(c.note)}` : ''}</small>
  <div style="margin-top:6px"><button type="button" class="sm sec" data-flip="${id}">⇄ ${it.type === 'transfer' ? 'Cambiar sentido' : it.sign === '+' ? 'No, es un gasto' : 'No, es un ingreso'}</button></div>
  ${it.type === 'transfer' ? `<div style="margin-top:6px"><small class="muted">${lbl}</small><select data-dest="${id}" style="padding:8px"><option value="">— elegir —</option>${destList.map((a) => `<option value="${a.id}" ${a.id === c.destId ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></div>`
    : `<select data-cat="${id}" style="padding:8px;margin-top:6px">${catOpts}</select>${c.confidence < E.CONFIDENCE_THRESHOLD ? '<small class="muted"> ¿Qué categoría es? Lo recuerdo para la próxima.</small>' : ''}`}</div>`;
}

async function save() {
  let n = 0, review = 0;
  for (const g of groups) for (const c of g.items) {
    if (!c.include) continue;
    const it = c.item;
    if (it.type === 'transfer' && !c.destId) { ctx.toast('Elegí la cuenta de las transferencias propias'); return; }
  }
  for (const g of groups) for (const c of g.items) {
    if (!c.include) continue;
    const it = c.item, now = new Date().toISOString();
    const base = { id: DB.uid(), amount: it.amount, ts: it.ts, description: it.description, method: it.method && it.method !== 'Otro' ? it.method : (ctx.state.accounts.find((a) => a.id === g.accountId)?.type === 'cash' ? 'Efectivo' : 'Otro'), source: it.quick ? 'shortcut' : it.csv ? 'csv' : 'scan', externalId: it.externalId || null, createdAt: now };
    let tx;
    if (it.type === 'transfer') {
      const out = it.sign === '+';
      tx = { ...base, type: 'transfer', accountId: out ? c.destId : g.accountId, toAccountId: out ? g.accountId : c.destId, categoryId: null, status: 'verified' };
    } else {
      tx = { ...base, type: it.type, accountId: g.accountId, toAccountId: null, categoryId: c.categoryId, status: c.confidence >= E.CONFIDENCE_THRESHOLD ? 'verified' : 'review' };
      if (c.touched) { const key = E.ruleKey(it.description); if (key.length > 2) await DB.put('rules', { id: key, keyword: key, categoryId: c.categoryId }); }
    }
    if (it.receipt && !it.kind) { const me = it.sign === '-' ? it.fromName : it.toName; const mine = ctx.state.settings.myNames || []; if (me && !mine.some((x) => norm(x) === norm(me))) { mine.push(me); ctx.state.settings.myNames = mine; await DB.setSetting('myNames', mine); } }
    if (tx.status === 'review') review++;
    await DB.put('transactions', tx); n++;
  }
  groups = []; await ctx.refresh(); ctx.toast(`${n} movimiento${n === 1 ? '' : 's'} guardado${n === 1 ? '' : 's'} ✔`);
  location.hash = review ? '#/movimientos?f=review' : '#/';
}

function ingestText(name, text, pasted = false) {
  if (S.isQuick(text)) { for (const g of S.parseQuick(text).groups) addGroup(`${name}${g.hint ? ' · ' + g.hint : ''}`, { items: g.items, accountHint: g.hint }); return null; }
  const first = text.split('\n')[0] || '';
  if (/\$/.test(text) && (pasted || /\d{2}\/\d{2}\/\d{2,4}/.test(text)) && first.split(/[;,\t]/).length < 3) { addGroup(name, S.parseReadings(text, '', scanOpts({ allowUndated: true }))); return null; }
  const r = S.parseCSV(text);
  if (r.error) return `${name}: ${r.error} Columnas que vi: ${(r.headers || []).join(' | ')}. Mandame una muestra y lo adapto.`;
  r.items.forEach((i) => (i.csv = true)); addGroup(name, { items: r.items, accountHint: '' }); return null;
}

export function pegar() {
  const { view } = ctx; groups = []; balances = [];
  view.innerHTML = `<h1>Pegar movimiento</h1><div class="card"><p style="margin-top:0">Pegá acá lo que copió tu <b>Atajo de iOS</b> (líneas que empiezan con <code>FIN|</code>) o el texto de un comprobante.</p>
  <button id="clip" style="width:100%">📋 Leer del portapapeles</button>
  <label>…o pegalo a mano</label><textarea id="txt" rows="5" style="width:100%;font:inherit;background:var(--card);color:var(--text);border:1px solid var(--line);border-radius:12px;padding:12px" placeholder="FIN|gasto|1500|Kiosco|Efectivo|2026-12-10 14:30"></textarea>
  <button class="sec" id="go" style="width:100%;margin-top:10px">Procesar</button><p id="status" class="muted"></p></div>`;
  const proc = (t) => { const err = ingestText('Pegado', t, true); if (err) $('#status').textContent = err; else if (!groups.length || !groups.some((g) => g.items.length)) { groups = []; $('#status').textContent = 'No encontré movimientos en ese texto.'; } else escanear(); };
  $('#go').onclick = () => proc($('#txt').value);
  $('#clip').onclick = async () => { try { const t = await navigator.clipboard.readText(); $('#txt').value = t; if (t.trim()) proc(t); else $('#status').textContent = 'El portapapeles está vacío.'; } catch { $('#status').textContent = 'iOS no me dejó leer el portapapeles. Mantené apretado en el cuadro de abajo y tocá Pegar.'; } };
}

async function run(files) {
  if (busy || !files.length) return; busy = true;
  const st = $('#status'), say = (t) => { if ($('#status')) $('#status').textContent = t; };
  try {
    const imgs = files.filter((f) => f.type.startsWith('image/')), csvs = files.filter((f) => !f.type.startsWith('image/'));
    for (const f of csvs) { const err = ingestText(f.name, await f.text()); if (err) { say(err); if (!imgs.length && !groups.length) { busy = false; return; } } }
    if (imgs.length) for (const r of await withTimeout(readImages(imgs, say), 180000, 'Tardó demasiado en leer. Probá con una captura por vez y con buena conexión la primera vez.')) {
      if (r.parsed.items.length) { addGroup(r.name, r.parsed); groups[groups.length - 1].raw = r.raw; }
      else { const amounts = S.findAmounts(r.text); if (amounts.length) { const ranked = S.rankAmounts(r.pool || [], r.imgH); const ordered = ranked.length ? ranked.map((x) => x.amount).concat(amounts.filter((a) => !ranked.some((x) => x.amount === a))) : amounts; balances.push({ name: r.name, amounts: ordered.slice(0, 8), best: ranked[0]?.amount || null, clear: ranked.length ? S.rankIsClear(ranked) : false, hint: S.balanceHint(r.text), raw: r.raw }); } else say(`${r.name}: no encontré texto ni importes. Probá con una captura más nítida.`); }
    }
    if (!groups.length && !balances.length) { if (!$('#status')?.textContent.includes('no encontré')) say('No encontré movimientos ni importes en esas imágenes.'); return; }
    escanear();
  } catch (e) { say('No pude terminar de leer: ' + (e.message || e) + ' · Tocá Elegir de nuevo para reintentar.'); } finally { busy = false; }
}
