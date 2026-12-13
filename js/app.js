import * as DB from './db.js';
import * as E from './engine.js';
import * as M from './modules.js';
import * as I from './importer.js';
import * as F from './features.js';
import * as S from './insights.js';
import * as SEC from './secure.js';
import { VERSION } from './version.js';
import { money, moneyC, esc, monthLabel, dateLabel, toLocalInput, fromLocalInput } from './format.js';

const $ = (s, r = document) => r.querySelector(s);
const view = $('#view');
const state = { accounts: [], allAccounts: [], txs: [], txsA: [], rules: [], debts: [], goals: [], settings: { employers: [] } };
const ICON = { cash: '💵', bank: '🏦', wallet: '📱', invest: '📈' };
const METHODS = ['Transferencia', 'Débito', 'Crédito', 'QR', 'Efectivo', 'Otro'];
const SOURCES = { manual: 'Manual', csv: 'CSV', scan: 'Captura/comprobante', shortcut: 'Atajo iOS', email: 'Correo' };

function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 2600); }
async function load() {
  state.allAccounts = await DB.all('accounts');
  state.accounts = state.allAccounts.filter((a) => !a.archived);
  state.txs = (await DB.all('transactions')).sort((a, b) => b.ts.localeCompare(a.ts));
  state.rules = await DB.all('rules');
  state.debts = await DB.all('debts');
  state.goals = await DB.all('goals');
  state.settings.employers = await DB.getSetting('employers', []);
  state.settings.myNames = await DB.getSetting('myNames', []);
  state.settings.incomeWords = await DB.getSetting('incomeWords', []);
  state.settings.budgets = await DB.getSetting('budgets', {});
  state.settings.lastBackup = await DB.getSetting('lastBackup', null);
  state.settings.usdRate = await DB.getSetting('usdRate', 0);
  state.settings.usdRateInfo = await DB.getSetting('usdRateInfo', null);
  state.txsA = S.convertTxs(state.txs, state.allAccounts, state.settings.usdRate); // importes en pesos, para totales e informes
}
const acc = (id) => state.accounts.find((a) => a.id === id);
const curOf = (id) => S.currencyOf(state.allAccounts.find((a) => a.id === id));
const rate = () => state.settings.usdRate || 0;
const hasUsd = () => state.accounts.some((a) => S.currencyOf(a) === 'USD');
const accName = (id) => state.allAccounts.find((a) => a.id === id)?.name || '—';
const nowYM = () => toLocalInput().slice(0, 7);
function applyTheme(t) { if (t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.dataset.theme = t; }

// ---------- gráfico SVG ----------
function barsChart(months, data) {
  const W = 320, H = 150, pad = 18, max = Math.max(1, ...data.flatMap((d) => [d.income, d.expense]));
  const bw = (W - pad * 2) / months.length;
  let s = `<svg class="svgchart" viewBox="0 0 ${W} ${H + 18}" width="100%" role="img" aria-label="Ingresos y gastos por mes">`;
  data.forEach((d, i) => {
    const x = pad + i * bw, h1 = (d.income / max) * H, h2 = (d.expense / max) * H;
    s += `<rect x="${x + bw * 0.12}" y="${H - h1}" width="${bw * 0.34}" height="${h1}" rx="3" fill="var(--inc)"/>`;
    s += `<rect x="${x + bw * 0.52}" y="${H - h2}" width="${bw * 0.34}" height="${h2}" rx="3" fill="var(--exp)"/>`;
    s += `<text x="${x + bw / 2}" y="${H + 13}" text-anchor="middle">${monthLabel(months[i], true)}</text>`;
  });
  return s + '</svg><div class="legend"><span><i style="background:var(--inc)"></i>Ingresos</span><span><i style="background:var(--exp)"></i>Gastos</span></div>';
}

// ---------- vistas ----------
function home() {
  const ym = nowYM();
  const bal = E.balances(state.accounts, state.txs);
  const invested = S.totalArs(state.accounts.filter((a) => a.type === 'invest'), bal, rate());
  const total = S.totalArs(state.accounts, bal, rate()) - invested;
  const ms = E.monthSummary(state.txsA, ym);
  const months = E.lastMonths(ym, 6);
  const series = months.map((m) => E.monthSummary(state.txsA, m));
  const rates = E.spendingRates(state.txsA, new Date());
  const review = state.txs.filter((t) => t.status === 'review').length;
  const pairs = E.suggestTransferPairs(state.txs.filter((t) => t.type !== 'transfer'));
  const over = E.overspendingCategories(state.txsA, ym);
  const topCats = Object.entries(ms.byCat).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const topMax = topCats[0]?.[1] || 1;
  const todayS = toLocalInput().slice(0, 10);
  const av = E.availability(total, state.goals, state.debts, todayS);
  const dues = E.upcomingDues(state.debts.filter((d) => !d.closed), todayS, 30);
  const dt = E.debtTotals(state.debts);
  const urgent = dues.filter((d) => d.direction === 'pay' && d.inDays <= 3);

  let h = `<h1>Hola 👋</h1>
  <div class="card hero"><small>Dinero total disponible</small><div class="big" id="total">${money(total)}</div><small>${invested ? `Más ${money(invested)} invertidos · ` : ''}${monthLabel(ym)}</small></div>`;
  h += `<div style="display:flex;gap:10px;margin:12px 0"><button class="sec" style="flex:1" data-go="#/pegar">📋 Pegar del Atajo</button><button class="sec" style="flex:1" data-go="#/escanear">📷 Escanear</button></div>`;
  const bdays = state.settings.lastBackup ? E.daysBetween(state.settings.lastBackup.slice(0, 10), todayS) : null;
  if (state.txs.length >= 15 && (bdays === null || bdays > 30)) h += `<div class="banner"><span>💾 ${bdays === null ? 'Todavía no hiciste una copia de seguridad.' : `Tu última copia fue hace ${bdays} días.`}</span><button class="sm" data-go="#/ajustes">Hacer copia</button></div>`;
  if (hasUsd() && !rate()) h += `<div class="banner alert"><span>💵 Tenés cuentas en dólares: cargá la cotización para sumarlas a tu total.</span><button class="sm" data-go="#/ajustes">Cargar</button></div>`;
  urgent.slice(0, 3).forEach((d) => { h += `<div class="banner alert"><span>⏰ ${d.overdue ? 'Atrasado' : d.inDays === 0 ? 'Vence hoy' : `Vence en ${d.inDays} d`}: ${esc(d.name)} · ${money(d.amount)}</span><button class="sm" data-go="#/deuda?id=${d.debtId}">Ver</button></div>`; });
  if (review) h += `<div class="banner"><span>❓ ${review} movimiento${review > 1 ? 's' : ''} sin categoría clara</span><button class="sm" data-go="#/movimientos?f=review">Revisar</button></div>`;
  pairs.slice(0, 2).forEach(([o, i]) => {
    h += `<div class="banner"><span>🔁 ¿${money(o.amount)} de ${esc(accName(o.accountId))} a ${esc(accName(i.accountId))} es una transferencia entre tus cuentas?</span><button class="sm" data-pair="${o.id}|${i.id}">Sí</button></div>`;
  });
  over.slice(0, 2).forEach((o) => {
    const c = E.catById(o.categoryId);
    h += `<div class="banner alert"><span>⚠️ ${c.icon} ${c.name}: ${money(o.amount)} este mes (${Math.round(o.ratio * 100 - 100)}% más que tu promedio)</span></div>`;
  });
  h += `<div class="grid" style="margin-top:12px"><div class="card"><small class="muted">Ingresos del mes</small><div class="big inc">${money(ms.income)}</div></div>
  <div class="card"><small class="muted">Gastos del mes</small><div class="big exp">${money(ms.expense)}</div></div></div>
  <div class="card" style="margin-top:12px"><small class="muted">Balance mensual</small><div class="big ${ms.balance < 0 ? 'exp' : 'inc'}">${money(ms.balance)}</div></div>`;
  const seg = (v, c) => `<i style="width:${Math.max(0, v) / Math.max(1, total) * 100}%;background:${c}"></i>`;
  h += `<h2>¿Cuánto tengo realmente?</h2><div class="card"><div class="stack">${seg(av.available, 'var(--inc)')}${seg(av.committed, 'var(--warn)')}${seg(av.saved, '#4c8dff')}</div>
  <div class="row"><span class="grow">🟢 Disponible para gastar</span><span class="amt ${av.available < 0 ? 'exp' : ''}">${money(av.available)}</span></div>
  <div class="row"><span class="grow">🟠 Comprometido (próx. 30 días)</span><span class="amt">${money(av.committed)}</span></div>
  <div class="row"><span class="grow">🔵 Ahorrado en objetivos</span><span class="amt">${money(av.saved)}</span></div>
  ${dt.owe || dt.owed ? `<div class="row"><span class="grow">Deuda total · me deben</span><span class="amt"><span class="exp">${money(dt.owe)}</span> · <span class="inc">${money(dt.owed)}</span></span></div>` : ''}</div>`;
  h += F.homeCards(total);
  h += `<h2>Próximos vencimientos</h2><div class="card">${dues.length ? dues.slice(0, 5).map(M.dueRow).join('') : '<div class="empty">Nada por vencer en 30 días</div>'}</div>`;
  h += `<h2>Por cuenta</h2><div class="card">${state.accounts.map((a) => `<div class="row"><span class="dot" style="background:${a.color}22">${ICON[a.type] || '📱'}</span><span class="grow">${esc(a.name)}</span><span class="amt">${moneyC(bal[a.id] || 0, S.currencyOf(a))}${S.currencyOf(a) === 'USD' && rate() ? `<br><small class="muted">≈ ${money(S.toArs(bal[a.id] || 0, 'USD', rate()))}</small>` : ''}</span></div>`).join('') || '<div class="empty">Agregá tu primera cuenta</div>'}</div>`;
  h += `<h2>Evolución (6 meses)</h2><div class="card">${barsChart(months, series)}</div>`;
  h += `<h2>Ritmo de gasto</h2><div class="grid"><div class="card"><small class="muted">Hoy</small><div class="amt">${money(rates.today)}</div></div><div class="card"><small class="muted">Últimos 7 días</small><div class="amt">${money(rates.week)}</div></div>
  <div class="card"><small class="muted">Promedio diario</small><div class="amt">${money(rates.perDay)}</div></div><div class="card"><small class="muted">Proyección del mes</small><div class="amt">${money(rates.projectedMonth)}</div></div></div>`;
  h += `<h2>Mayores gastos del mes</h2><div class="card">${topCats.length ? topCats.map(([id, v]) => { const c = E.catById(id); return `<div style="margin:8px 0"><div style="display:flex;justify-content:space-between"><span>${c.icon} ${c.name}</span><span class="amt">${money(v)}</span></div><div class="bar"><i style="width:${(v / topMax) * 100}%"></i></div></div>`; }).join('') : '<div class="empty">Todavía no hay gastos este mes</div>'}</div>`;
  view.innerHTML = h;
  view.querySelectorAll('[data-go]').forEach((b) => b.onclick = () => (location.hash = b.dataset.go));
  M.bindDue(view);
  view.querySelectorAll('[data-pair]').forEach((b) => b.onclick = async () => {
    const [oid, iid] = b.dataset.pair.split('|');
    const o = state.txs.find((t) => t.id === oid), i = state.txs.find((t) => t.id === iid);
    await DB.del('transactions', oid); await DB.del('transactions', iid);
    await DB.put('transactions', { id: DB.uid(), type: 'transfer', amount: o.amount, ts: o.ts, accountId: o.accountId, toAccountId: i.accountId, categoryId: null, description: 'Transferencia entre cuentas propias', method: 'Transferencia', status: 'verified', source: o.source, createdAt: new Date().toISOString() });
    toast('Unidas como transferencia propia ✔'); await refresh();
  });
}

function txRow(t) {
  const c = E.catById(t.categoryId);
  const isT = t.type === 'transfer';
  const sign = t.type === 'income' ? '+' : t.type === 'expense' ? '−' : '';
  const cls = t.type === 'income' ? 'inc' : t.type === 'expense' ? 'exp' : '';
  const sub = isT ? `${esc(accName(t.accountId))} → ${esc(accName(t.toAccountId))}` : `${esc(accName(t.accountId))} · ${c ? c.name : ''}`;
  return `<div class="row" data-id="${t.id}"><span class="dot">${isT ? '🔁' : c?.icon || '📦'}</span><span class="grow"><div class="t">${esc(t.description || (isT ? 'Transferencia propia' : c?.name || ''))}${t.status === 'review' ? '<span class="tag rev">revisar</span>' : ''}</div><small class="muted">${dateLabel(t.ts)} · ${sub}</small></span><span class="amt ${cls}">${sign}${moneyC(t.amount, curOf(t.accountId), true)}</span></div>`;
}

const mf = { q: '', type: 'all', status: '', accountId: '', categoryId: '', from: '', to: '', min: '', max: '', limit: 100, adv: false };
function movimientos(params) {
  const f0 = params.get('f');
  if (f0) { mf.status = f0 === 'review' ? 'review' : ''; mf.type = ['income', 'expense', 'transfer'].includes(f0) ? f0 : 'all'; }
  const names = Object.fromEntries(state.allAccounts.map((a) => [a.id, a.name]));
  const chip = (k, l, on) => `<button class="${on ? 'on' : ''}" data-f="${k}">${l}</button>`;
  const filtered = () => S.searchTxs(state.txs, { ...mf, min: mf.min ? E.parseMoney(mf.min) : null, max: mf.max ? E.parseMoney(mf.max) : null }, names);
  const nAdv = ['accountId', 'categoryId', 'from', 'to', 'min', 'max'].filter((k) => mf[k]).length;
  view.innerHTML = `<h1>Movimientos</h1>
  <input id="q" type="search" placeholder="🔎 Buscar comercio, categoría, cuenta o importe" value="${esc(mf.q)}" autocomplete="off" style="margin-bottom:10px">
  <div class="chips" id="chips">${chip('all', 'Todos', mf.type === 'all' && !mf.status)}${chip('review', '❓ Por revisar', mf.status === 'review')}${chip('expense', 'Gastos', mf.type === 'expense')}${chip('income', 'Ingresos', mf.type === 'income')}${chip('transfer', 'Transferencias', mf.type === 'transfer')}${chip('adv', `⚙ Filtros${nAdv ? ` (${nAdv})` : ''}`, mf.adv || nAdv)}</div>
  <div id="advbox" class="card" ${mf.adv ? '' : 'hidden'}>
    <label style="margin-top:0">Cuenta</label><select id="f-acc"><option value="">Todas</option>${state.allAccounts.map((a) => `<option value="${a.id}" ${mf.accountId === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select>
    <label>Categoría</label><select id="f-cat"><option value="">Todas</option>${E.CATEGORIES.map((c) => `<option value="${c.id}" ${mf.categoryId === c.id ? 'selected' : ''}>${c.icon} ${c.name}</option>`).join('')}</select>
    <div class="grid"><div><label>Desde</label><input type="date" id="f-from" value="${mf.from}"></div><div><label>Hasta</label><input type="date" id="f-to" value="${mf.to}"></div>
    <div><label>Importe mínimo</label><input id="f-min" inputmode="decimal" placeholder="$" value="${esc(mf.min)}"></div><div><label>Importe máximo</label><input id="f-max" inputmode="decimal" placeholder="$" value="${esc(mf.max)}"></div></div>
    <div style="display:flex;gap:10px;margin-top:14px"><button class="sec" id="f-clear" style="flex:1">Limpiar filtros</button><button class="sec" id="f-csv" style="flex:1">Exportar resultado</button></div></div>
  <div id="res"></div>`;
  const renderList = () => {
    const list = filtered(), t = S.totalsOf(list), shown = list.slice(0, mf.limit);
    $('#res').innerHTML = `${list.length ? `<div class="card" style="display:flex;justify-content:space-between;gap:8px;font-size:13px"><span><b>${list.length}</b> movimiento${list.length > 1 ? 's' : ''}</span><span class="inc">+${money(t.income)}</span><span class="exp">−${money(t.expense)}</span></div>` : ''}
    <div class="card">${shown.length ? shown.map(txRow).join('') : '<div class="empty">No hay movimientos con esos filtros</div>'}</div>${list.length > shown.length ? `<button class="sec" id="more" style="width:100%">Ver más (${list.length - shown.length} restantes)</button>` : ''}`;
    $('#res').querySelectorAll('.row[data-id]').forEach((r) => r.onclick = () => (location.hash = `#/nuevo?id=${r.dataset.id}`));
    const more = $('#more'); if (more) more.onclick = () => { mf.limit += 100; renderList(); };
  };
  renderList();
  $('#q').oninput = (e) => { mf.q = e.target.value; mf.limit = 100; renderList(); };
  $('#chips').onclick = (e) => {
    const k = e.target.dataset?.f; if (!k) return;
    if (k === 'adv') { mf.adv = !mf.adv; return movimientos(new URLSearchParams()); }
    mf.status = k === 'review' ? 'review' : ''; mf.type = ['income', 'expense', 'transfer'].includes(k) ? k : 'all'; mf.limit = 100;
    movimientos(new URLSearchParams());
  };
  const bind = (id, key) => { $(id).onchange = (e) => { mf[key] = e.target.value; mf.limit = 100; renderList(); }; };
  bind('#f-acc', 'accountId'); bind('#f-cat', 'categoryId'); bind('#f-from', 'from'); bind('#f-to', 'to'); bind('#f-min', 'min'); bind('#f-max', 'max');
  $('#f-clear').onclick = () => { Object.assign(mf, { q: '', type: 'all', status: '', accountId: '', categoryId: '', from: '', to: '', min: '', max: '', limit: 100 }); movimientos(new URLSearchParams()); };
  $('#f-csv').onclick = () => {
    const rows = [['fecha', 'tipo', 'importe', 'cuenta', 'cuenta_destino', 'categoria', 'descripcion']];
    filtered().forEach((t) => rows.push([t.ts, t.type, (t.amount / 100).toFixed(2), accName(t.accountId), t.toAccountId ? accName(t.toAccountId) : '', E.catById(t.categoryId)?.name || '', t.description]));
    download(`movimientos-filtrados-${toLocalInput().slice(0, 10)}.csv`, '\ufeff' + rows.map((r) => r.map(csvCell).join(',')).join('\n'), 'text/csv');
  };
}

function form(params) {
  const editing = state.txs.find((t) => t.id === params.get('id'));
  const t = editing || { type: 'expense', ts: new Date().toISOString(), accountId: state.accounts[0]?.id, method: state.accounts[0]?.type === 'cash' ? 'Efectivo' : 'Transferencia' };
  if (!state.accounts.length) { view.innerHTML = '<h1>Nuevo movimiento</h1><div class="empty">Primero creá una cuenta en la pestaña Cuentas.</div>'; return; }
  let type = t.type;
  const catOpts = (sel) => E.CATEGORIES.filter((c) => c.kind === (type === 'income' ? 'income' : 'expense')).map((c) => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${c.icon} ${c.name}</option>`).join('');
  const accOpts = (sel) => state.accounts.map((a) => `<option value="${a.id}" ${a.id === sel ? 'selected' : ''}>${esc(a.name)}</option>`).join('');
  view.innerHTML = `<h1>${editing ? 'Editar movimiento' : 'Nuevo movimiento'}</h1>
  ${editing ? '' : '<div style="display:flex;gap:10px;margin-bottom:14px"><a class="btn" href="#/escanear" style="flex:1;text-align:center;text-decoration:none">📷 Escanear / CSV</a><a class="btn sec" href="#/pegar" style="flex:1;text-align:center;text-decoration:none">📋 Pegar</a></div>'}
  <form id="f"><div class="seg" id="seg"><button type="button" data-t="expense">Gasto</button><button type="button" data-t="income">Ingreso</button><button type="button" data-t="transfer">Transferencia</button></div>
  <input class="amount" id="amount" inputmode="decimal" placeholder="$ 0" autocomplete="off" required value="${editing ? (t.amount / 100).toString().replace('.', ',') : ''}">
  <label>Descripción</label><input id="desc" placeholder="Ej: YPF, Carrefour, sueldo…" value="${esc(t.description || '')}" autocomplete="off">
  <label id="l-acc">Cuenta</label><select id="acc">${accOpts(t.accountId)}</select>
  <div id="to-wrap"><label>Cuenta destino</label><select id="to">${accOpts(t.toAccountId || state.accounts.find((a) => a.id !== t.accountId)?.id)}</select></div>
  <div id="toamt-wrap" hidden><label id="l-toamt">Monto que recibe</label><input id="toamt" inputmode="decimal" placeholder="0" autocomplete="off" value="${editing?.toAmount ? (editing.toAmount / 100).toString().replace('.', ',') : ''}"><small class="muted" id="toamt-hint"></small></div>
  <div id="cat-wrap"><label>Categoría <span id="hint" class="muted"></span></label><select id="cat"></select></div>
  <label>Método de pago</label><select id="method">${METHODS.map((m) => `<option ${m === t.method ? 'selected' : ''}>${m}</option>`).join('')}</select>
  <label>Fecha y hora</label><input type="datetime-local" id="ts" value="${toLocalInput(new Date(t.ts))}">
  ${editing ? `<p class="muted"><small>Fuente: ${SOURCES[t.source] || t.source} · Estado: ${t.status === 'review' ? 'por revisar' : 'verificado'}</small></p>` : ''}
  <div style="display:flex;gap:10px;margin-top:20px"><button style="flex:1">Guardar</button>${editing ? '<button type="button" class="danger" id="del">Eliminar</button>' : ''}</div></form>`;

  const sync = () => {
    $('#seg').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.t === type));
    $('#to-wrap').hidden = type !== 'transfer'; $('#cat-wrap').hidden = type === 'transfer';
    $('#l-acc').textContent = type === 'transfer' ? 'Cuenta origen' : 'Cuenta';
    const cur = $('#cat').value || t.categoryId;
    $('#cat').innerHTML = catOpts(cur);
    syncCur();
  };
  // monedas: si las cuentas son de distinta moneda, se pide cuánto recibe la cuenta destino
  let toTouched = !!editing?.toAmount;
  const syncCur = () => {
    const from = curOf($('#acc').value), to = curOf($('#to').value), cross = type === 'transfer' && from !== to, sym = (c) => (c === 'USD' ? 'US$' : '$');
    $('#amount').placeholder = `${sym(from)} 0`; $('#toamt-wrap').hidden = !cross;
    if (!cross) return;
    $('#l-toamt').textContent = `Monto que recibe (${sym(to)})`;
    const amt = E.parseMoney($('#amount').value) || 0, r = rate();
    const sugg = r && amt ? (from === 'ARS' ? Math.round(amt / r) : Math.round(amt * r)) : 0;
    $('#toamt-hint').textContent = r ? `Cotización cargada: ${money(Math.round(r * 100))} por dólar${sugg ? ` · sugerido ${moneyC(sugg, to, true)}` : ''}` : 'Cargá la cotización en Ajustes para que te sugiera el monto.';
    if (!toTouched && sugg) $('#toamt').value = (sugg / 100).toString().replace('.', ',');
  };
  sync();
  $('#acc').addEventListener('change', syncCur); $('#to').addEventListener('change', syncCur); $('#amount').addEventListener('input', syncCur); $('#toamt').addEventListener('input', () => { toTouched = true; });
  $('#cat').value = t.categoryId || $('#cat').value;
  if (!editing) $('#acc').onchange = () => { $('#method').value = acc($('#acc').value)?.type === 'cash' ? 'Efectivo' : 'Transferencia'; };
  let manualCat = !!editing;
  $('#cat').onchange = () => { manualCat = true; $('#hint').textContent = ''; };
  $('#seg').onclick = (e) => { if (e.target.dataset.t) { type = e.target.dataset.t; manualCat = false; $('#cat').innerHTML = ''; sync(); suggest(); } };
  const suggest = () => {
    if (manualCat || type === 'transfer') return;
    const r = E.categorize({ description: $('#desc').value, type }, state.rules, state.settings);
    $('#cat').value = r.categoryId;
    $('#hint').textContent = $('#desc').value ? (r.confidence >= E.CONFIDENCE_THRESHOLD ? '· sugerida ✔' : '· ¿seguro?') : '';
  };
  $('#desc').oninput = suggest; if (!editing) suggest();

  $('#f').onsubmit = async (ev) => {
    ev.preventDefault();
    const amount = E.parseMoney($('#amount').value);
    if (!(amount > 0)) return toast('Ingresá un importe válido');
    const description = $('#desc').value.trim();
    const accountId = $('#acc').value, toAccountId = $('#to').value;
    if (type === 'transfer' && accountId === toAccountId) return toast('Elegí cuentas distintas');
    const cross = type === 'transfer' && curOf(accountId) !== curOf(toAccountId);
    const toAmount = cross ? E.parseMoney($('#toamt').value) : null;
    if (cross && !(toAmount > 0)) return toast('Ingresá cuánto recibe la cuenta destino');
    const categoryId = type === 'transfer' ? null : $('#cat').value;
    const conf = type === 'transfer' || manualCat ? 1 : E.categorize({ description, type }, state.rules, state.settings).confidence;
    const tx = { ...(editing || { id: DB.uid(), source: 'manual', createdAt: new Date().toISOString() }), type, amount, description, accountId, toAccountId: type === 'transfer' ? toAccountId : null, toAmount: cross ? toAmount : null, categoryId, method: $('#method').value, ts: fromLocalInput($('#ts').value), status: conf >= E.CONFIDENCE_THRESHOLD ? 'verified' : 'review' };
    if (!editing) {
      const dups = E.findDuplicates(tx, state.txs);
      if (dups.length && !confirm(`⚠️ Parece duplicado de "${dups[0].description || 'otro movimiento'}" (${dateLabel(dups[0].ts)}). ¿Guardar igual?`)) return;
    }
    // aprendizaje: si vos elegís la categoría, la recordamos para ese comercio
    if (manualCat && description && type !== 'transfer') {
      const key = E.ruleKey(description);
      if (key.length > 2) await DB.put('rules', { id: key, keyword: key, categoryId });
    }
    await DB.put('transactions', tx);
    toast(editing ? 'Cambios guardados' : 'Movimiento guardado ✔');
    await refresh(); location.hash = '#/';
  };
  const d = $('#del'); if (d) d.onclick = async () => { if (confirm('¿Eliminar este movimiento?')) { await DB.del('transactions', editing.id); toast('Eliminado'); await refresh(); location.hash = '#/movimientos'; } };
}

function cuentas() {
  const bal = E.balances(state.accounts, state.txs);
  view.innerHTML = `<h1>Cuentas</h1><div class="card">${state.accounts.map((a) => `<div class="row" data-a="${a.id}"><span class="dot" style="background:${a.color}22">${ICON[a.type] || '📱'}</span><span class="grow">${esc(a.name)}${a.type === 'invest' ? '<span class="tag">inversión</span>' : ''}<br><small class="muted">Saldo inicial ${moneyC(a.initialBalance, S.currencyOf(a), true)}${S.currencyOf(a) === 'USD' ? ' · dólares' : ''}</small></span><span class="amt">${moneyC(bal[a.id], S.currencyOf(a), true)}</span></div>`).join('')}</div>
  <button id="add" style="width:100%">＋ Agregar cuenta o fuente de dinero</button>
  <p class="muted"><small>Tocá una cuenta para editarla, cambiar su saldo inicial (lo que tenías antes de usar la app) u ocultarla. Las cuentas de inversión no cuentan como dinero para gastar.</small></p>`;
  $('#add').onclick = () => (location.hash = '#/cuenta-form');
  view.querySelectorAll('[data-a]').forEach((r) => r.onclick = () => (location.hash = `#/cuenta-form?id=${r.dataset.a}`));
}
function cuentaForm(params) {
  const a = state.accounts.find((x) => x.id === params.get('id')), v = a || { name: '', type: 'wallet', initialBalance: 0, color: '#6b7280' };
  view.innerHTML = `<h1>${a ? 'Editar cuenta' : 'Nueva cuenta'}</h1><form id="f"><label>Nombre</label><input id="name" required value="${esc(v.name)}">
  <label>Tipo</label><select id="type">${[['wallet', '📱 Billetera virtual'], ['bank', '🏦 Cuenta bancaria'], ['cash', '💵 Efectivo'], ['invest', '📈 Inversión (no es dinero para gastar)']].map(([k, l]) => `<option value="${k}" ${k === v.type ? 'selected' : ''}>${l}</option>`).join('')}</select>
  <label>Moneda</label><select id="cur" ${a && state.txs.some((t) => t.accountId === a.id || t.toAccountId === a.id) ? 'disabled' : ''}><option value="ARS">🇦🇷 Pesos</option><option value="USD" ${S.currencyOf(v) === 'USD' ? 'selected' : ''}>🇺🇸 Dólares</option></select>
  <label id="l-init">Saldo inicial (lo que tenés hoy)</label><input id="init" inputmode="decimal" value="${(v.initialBalance / 100).toString().replace('.', ',')}">
  <div style="display:flex;gap:10px;margin-top:20px"><button style="flex:1">Guardar</button>${a ? '<button type="button" class="sec" id="arch">Ocultar</button>' : ''}</div></form>`;
  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    await DB.put('accounts', { ...(a || { id: DB.uid(), archived: false }), color: v.color, name: $('#name').value.trim(), type: $('#type').value, currency: $('#cur').value, initialBalance: E.parseMoney($('#init').value || '0') || 0 });
    await refresh(); location.hash = '#/cuentas'; toast('Cuenta guardada ✔');
  };
  const ar = $('#arch'); if (ar) ar.onclick = async () => { if (confirm(`¿Ocultar "${a.name}"? No se borran sus movimientos, pero deja de sumar al total.`)) { await DB.put('accounts', { ...a, archived: true }); await refresh(); location.hash = '#/cuentas'; } };
}

function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

async function ajustes() {
  const theme = await DB.getSetting('theme', 'auto');
  view.innerHTML = `<h1>Ajustes</h1>
  <h2>Apariencia</h2><div class="card"><select id="theme"><option value="auto">Automático</option><option value="light">Claro</option><option value="dark">Oscuro</option></select></div>
  <h2>Detección de sueldo</h2><div class="card"><label style="margin-top:0">Nombres de tus empleadores (separados por coma)</label><input id="emp" placeholder="Ej: Acme S.A., Empresa XYZ" value="${esc(state.settings.employers.join(', '))}"><p class="muted"><small>Una transferencia recibida con ese nombre se clasifica como sueldo.</small></p></div>
  <h2>Frases que significan ingreso</h2><div class="card"><input id="incwords" placeholder="Ej: te hicieron una transferencia, acreditamos" value="${esc((state.settings.incomeWords || []).join(', '))}"><p class="muted"><small>Ya reconoce \"te envió dinero\", \"ingresó dinero a tu cuenta\", \"transferencia recibida\" y \"cobraste tu sueldo\". Acá sumás las tuyas (separadas por coma): si el comprobante las contiene, se carga como ingreso (positivo).</small></p></div>
  <h2>Tu nombre en los comprobantes</h2><div class="card"><input id="mynames" placeholder="Ej: Juan Pérez" value="${esc((state.settings.myNames || []).join(', '))}"><p class="muted"><small>Sirve para saber si una transferencia entró o salió. Se aprende solo de tus comprobantes; podés corregirlo acá (separá con coma).</small></p></div>
  <h2>Cotización del dólar</h2><div class="card"><label style="margin-top:0">Pesos por dólar</label><input id="usd" inputmode="decimal" placeholder="Ej: 1450" value="${state.settings.usdRate ? String(state.settings.usdRate).replace('.', ',') : ''}">
  <div class="grid" style="margin-top:10px"><div><label style="margin-top:0">Tipo de dólar</label><select id="usdsrc">${[['bolsa', 'MEP'], ['blue', 'Blue'], ['oficial', 'Oficial'], ['contadoconliqui', 'CCL'], ['tarjeta', 'Tarjeta']].map(([k, l]) => `<option value="${k}" ${(state.settings.usdRateInfo?.casa || 'bolsa') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
  <div><label style="margin-top:0">Valuar al precio de</label><select id="usdside"><option value="compra" ${(state.settings.usdRateInfo?.side || 'compra') === 'compra' ? 'selected' : ''}>Compra</option><option value="venta" ${state.settings.usdRateInfo?.side === 'venta' ? 'selected' : ''}>Venta</option></select></div></div>
  <button class="sec" id="usdfetch" style="width:100%;margin-top:12px">🔄 Actualizar desde internet</button>
  <p class="muted"><small id="usdinfo">${state.settings.usdRateInfo?.at ? `Última actualización: ${dateLabel(state.settings.usdRateInfo.at)} (${state.settings.usdRateInfo.label || 'manual'})` : 'Se usa para sumar tus cuentas en dólares al total. También podés cargarla a mano.'}</small></p></div>
  <h2>Seguridad</h2><div class="card" id="seccard"></div>
  <h2>Mis datos (privados, solo en este dispositivo)</h2><div class="card" style="display:grid;gap:10px">
  <button class="sec" id="csv">Exportar movimientos (CSV)</button><button class="sec" id="json">Copia de seguridad completa (JSON)</button><button class="sec" id="encjson">🔐 Copia cifrada con contraseña</button>
  <button class="sec" id="imp">Restaurar copia de seguridad</button><input type="file" id="file" accept=".json,.finanzas,application/json" hidden></div>
  <p class="muted"><small>Hacé una copia de seguridad cada tanto y guardala en Archivos › iCloud Drive. Las reglas aprendidas: ${state.rules.length}.</small></p>
  <p class="muted" style="text-align:center"><small>Versión de la app: <b>${VERSION}</b></small></p>`;
  const renderSec = async () => {
    const rec = await DB.getSetting('pin', null), after = await DB.getSetting('lockAfter', 60), box = $('#seccard');
    box.innerHTML = rec ? `<div class="row" style="border:0"><span class="grow">🔒 PIN activo</span><button class="sec sm" id="pinchg">Cambiar</button> <button class="danger sm" id="pinoff">Quitar</button></div>
      <label>Bloquear la app</label><select id="lockafter"><option value="0">Apenas salgo de la app</option><option value="60">Después de 1 minuto</option><option value="300">Después de 5 minutos</option></select>`
      : `<label style="margin-top:0">PIN para abrir la app (4 a 8 dígitos)</label><input id="pin1" type="password" inputmode="numeric" maxlength="8" autocomplete="off" placeholder="PIN"><input id="pin2" type="password" inputmode="numeric" maxlength="8" autocomplete="off" placeholder="Repetir PIN" style="margin-top:8px"><button id="pinon" style="width:100%;margin-top:12px">Activar PIN</button>`;
    box.insertAdjacentHTML('beforeend', '<p class="muted"><small>El PIN impide que otra persona abra la app en este dispositivo. No cifra los datos guardados: para protegerlos fuera del teléfono usá la copia cifrada.</small></p>');
    const setPin = async (pin1, pin2) => {
      if (!SEC.validPin(pin1)) return toast('El PIN debe tener entre 4 y 8 números');
      if (pin1 !== pin2) return toast('Los PIN no coinciden');
      await DB.setSetting('pin', { ...(await SEC.hashPin(pin1)), len: pin1.length }); toast('PIN activado 🔒'); renderSec();
    };
    if (rec) {
      $('#lockafter').value = String(after); $('#lockafter').onchange = async (e) => { await DB.setSetting('lockAfter', Number(e.target.value)); await loadLock(); };
      $('#pinoff').onclick = async () => { const cur = prompt('Ingresá tu PIN actual para quitarlo'); if (cur === null) return; if (await SEC.verifyPin(cur, rec)) { await DB.setSetting('pin', null); toast('PIN desactivado'); renderSec(); } else toast('PIN incorrecto'); };
      $('#pinchg').onclick = async () => { const cur = prompt('PIN actual'); if (cur === null) return; if (!(await SEC.verifyPin(cur, rec))) return toast('PIN incorrecto'); const n1 = prompt('Nuevo PIN (4 a 8 números)'); if (n1 === null) return; const n2 = prompt('Repetí el nuevo PIN'); await setPin(n1, n2); };
    } else $('#pinon').onclick = () => setPin($('#pin1').value, $('#pin2').value);
  };
  renderSec();
  $('#theme').value = theme; $('#theme').onchange = async (e) => { await DB.setSetting('theme', e.target.value); applyTheme(e.target.value); };
  $('#emp').onchange = async (e) => { await DB.setSetting('employers', e.target.value.split(',').map((s) => s.trim()).filter(Boolean)); await load(); toast('Guardado'); };
  $('#incwords').onchange = async (e) => { await DB.setSetting('incomeWords', e.target.value.split(',').map((x) => x.trim()).filter(Boolean)); await load(); toast('Guardado'); };
  $('#mynames').onchange = async (e) => { await DB.setSetting('myNames', e.target.value.split(',').map((x) => x.trim()).filter(Boolean)); await load(); toast('Guardado'); };
  const saveRate = async (value, info) => { await DB.setSetting('usdRate', value); await DB.setSetting('usdRateInfo', info); await load(); };
  $('#usd').onchange = async (e) => {
    const v = parseFloat(String(e.target.value).split('.').join('').replace(',', '.'));
    await saveRate(v > 0 ? v : 0, v > 0 ? { casa: $('#usdsrc').value, side: $('#usdside').value, at: new Date().toISOString(), label: 'manual' } : null); toast('Cotización guardada');
  };
  $('#usdfetch').onclick = async () => {
    try {
      const r = await fetch('https://dolarapi.com/v1/dolares'); if (!r.ok) throw new Error('http ' + r.status);
      const casa = $('#usdsrc').value, side = $('#usdside').value, d = (await r.json()).find((x) => x.casa === casa);
      if (!d || !(d[side] > 0)) throw new Error('sin dato');
      await saveRate(d[side], { casa, side, at: new Date().toISOString(), label: d.nombre || casa });
      $('#usd').value = String(d[side]).replace('.', ','); $('#usdinfo').textContent = `Actualizado: ${d.nombre || casa} ${side} $${d[side]}`; toast('Cotización actualizada ✔');
    } catch { toast('No pude actualizarla (¿sin conexión?). Cargala a mano.'); }
  };
  $('#csv').onclick = () => {
    const rows = [['fecha', 'tipo', 'importe', 'cuenta', 'cuenta_destino', 'categoria', 'descripcion', 'metodo', 'estado', 'fuente']];
    state.txs.forEach((t) => rows.push([t.ts, t.type, (t.amount / 100).toFixed(2), accName(t.accountId), t.toAccountId ? accName(t.toAccountId) : '', E.catById(t.categoryId)?.name || '', t.description, t.method, t.status, t.source]));
    download(`movimientos-${toLocalInput().slice(0, 10)}.csv`, '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\n'), 'text/csv');
  };
  const markBackup = async () => { await DB.setSetting('lastBackup', new Date().toISOString()); await load(); };
  $('#json').onclick = async () => { download(`respaldo-finanzas-${toLocalInput().slice(0, 10)}.json`, JSON.stringify(await DB.exportAll(), null, 1), 'application/json'); await markBackup(); toast('Copia guardada ✔'); };
  $('#encjson').onclick = async () => {
    const a = prompt('Elegí una contraseña para la copia (mínimo 6 caracteres).\nSi la olvidás NO se puede recuperar.'); if (a === null) return;
    if (a.length < 6) return toast('La contraseña debe tener al menos 6 caracteres');
    if (prompt('Repetí la contraseña') !== a) return toast('Las contraseñas no coinciden');
    try { download(`respaldo-finanzas-${toLocalInput().slice(0, 10)}.finanzas`, JSON.stringify(await SEC.encryptBackup(await DB.exportAll(), a)), 'application/json'); await markBackup(); toast('Copia cifrada guardada 🔐'); }
    catch (err) { toast('Error: ' + err.message); }
  };
  $('#imp').onclick = () => $('#file').click();
  $('#file').onchange = async (e) => {
    const input = e.target;
    try {
      if (!confirm('Esto reemplaza todos tus datos actuales. ¿Continuar?')) return;
      let data = JSON.parse(await e.target.files[0].text());
      if (SEC.isEncrypted(data)) { const pw = prompt('Esta copia está cifrada. Ingresá la contraseña:'); if (pw === null) return; data = await SEC.decryptBackup(data, pw); }
      await DB.importAll(data); await refresh(); toast('Copia restaurada ✔');
    }
    catch (err) { toast('Error: ' + err.message); } finally { input.value = ''; } // permite reintentar con el mismo archivo
  };
}


// ---------- bloqueo con PIN ----------
let lockRec = null, lockAfter = 60, hiddenAt = 0, fails = 0, lockedUntil = 0;
async function loadLock() { lockRec = await DB.getSetting('pin', null); lockAfter = await DB.getSetting('lockAfter', 60); }
function showLock() {
  if (!lockRec) return;
  let el = $('#lock');
  if (!el) { el = document.createElement('div'); el.id = 'lock'; document.body.append(el); }
  let pin = '';
  const len = lockRec.len || 4;
  const draw = (msg = '') => {
    el.innerHTML = `<div class="lockbox"><div class="lk-ico">🔒</div><h2 style="margin:6px 0 2px;text-transform:none;letter-spacing:0;font-size:20px;color:var(--text)">Finanzas</h2><div class="lk-msg" id="lkmsg">${msg || 'Ingresá tu PIN'}</div>
    <div class="lk-dots">${Array.from({ length: len }, (_, i) => `<i class="${i < pin.length ? 'on' : ''}"></i>`).join('')}</div>
    <div class="lk-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map((k) => `<button class="${k === '' ? 'ghost' : ''}" data-k="${k}" ${k === '' ? 'disabled' : ''} aria-label="${k === '⌫' ? 'Borrar' : k}">${k}</button>`).join('')}</div></div>`;
    el.querySelectorAll('[data-k]').forEach((b) => b.onclick = async () => {
      if (Date.now() < lockedUntil) return draw(`Esperá ${Math.ceil((lockedUntil - Date.now()) / 1000)} s`);
      const k = b.dataset.k; if (k === '⌫') pin = pin.slice(0, -1); else if (pin.length < len) pin += k;
      if (pin.length < len) return draw();
      if (await SEC.verifyPin(pin, lockRec)) { el.remove(); document.body.classList.remove('locked'); fails = 0; return; }
      fails++; pin = '';
      if (fails >= 5) { lockedUntil = Date.now() + 30000 * Math.min(8, fails - 4); draw('Demasiados intentos. Esperá un momento.'); } else draw(`PIN incorrecto (${5 - fails} intento${5 - fails > 1 ? 's' : ''})`);
      el.querySelector('.lockbox').classList.add('shake');
    });
  };
  document.body.classList.add('locked'); draw();
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') hiddenAt = Date.now();
  else if (lockRec && hiddenAt && (Date.now() - hiddenAt) / 1000 >= lockAfter && !$('#lock')) showLock();
});

// ---------- router ----------
async function route() {
  const [path, q] = (location.hash.slice(1) || '/').split('?');
  const params = new URLSearchParams(q || '');
  const R = { '/': ['home', home], '/movimientos': ['movimientos', movimientos], '/nuevo': ['nuevo', form], '/deudas': ['deudas', M.deudas], '/deuda': ['deudas', M.deuda], '/deuda-form': ['deudas', M.deudaForm],
    '/mas': ['mas', M.mas], '/cuentas': ['mas', cuentas], '/cuenta-form': ['mas', cuentaForm], '/ajustes': ['mas', ajustes], '/ahorros': ['mas', M.ahorros], '/ahorro': ['mas', M.ahorro], '/ahorro-form': ['mas', M.ahorroForm], '/vencimientos': ['mas', M.vencimientos], '/escanear': ['nuevo', I.escanear], '/pegar': ['nuevo', I.pegar],
    '/presupuestos': ['mas', F.presupuestos], '/presupuestos-form': ['mas', F.presupuestosForm], '/fijos': ['mas', F.fijos], '/informes': ['mas', F.informes], '/salud': ['mas', F.salud] };
  const [tab, fn] = R[path] || R['/'];
  document.querySelectorAll('#tabs a').forEach((a) => { a.classList.toggle('on', a.dataset.tab === tab); a.dataset.tab === tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  fn(params);
  scrollTo(0, 0);
}
async function refresh() { await load(); await loadLock(); await route(); }
window.addEventListener('hashchange', route);

(async () => {
  M.init({ state, view, refresh, toast, accName }); I.init({ state, view, refresh, toast, accName }); F.init({ state, view, refresh, toast, accName });
  await DB.seedIfEmpty();
  await loadLock(); showLock();
  applyTheme(await DB.getSetting('theme', 'auto'));
  await load(); await route();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.storage?.persist?.(); // pedir que iOS no borre los datos
  window.__app = { state, showLock, loadLock };
})();
