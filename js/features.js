// Pantallas de análisis: presupuestos, gastos fijos y suscripciones, informes, salud financiera y tarjetas del inicio.
import * as DB from './db.js';
import * as E from './engine.js';
import * as I from './insights.js';
import { money, esc, monthLabel, MONTHS } from './format.js';

const $ = (s, r = document) => r.querySelector(s);
let ctx;
export const init = (c) => { ctx = c; };
const go = (h) => (location.hash = h);
const todayStr = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const addDays = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const dlabel = (d) => { const [, m, day] = d.split('-').map(Number); return `${day} ${MONTHS[m - 1].slice(0, 3)}`; };
const pct = (x, d = 0) => `${(x * 100).toFixed(d).replace('.', ',')}%`;
const PALETTE = ['#2ea36b', '#4c8dff', '#f59e0b', '#e5484d', '#a06bff', '#14b8a6', '#ec4899', '#84cc16', '#f97316', '#64748b', '#06b6d4', '#d946ef', '#a3a3a3'];
const catColor = (id) => PALETTE[Math.max(0, E.CATEGORIES.findIndex((c) => c.id === id)) % PALETTE.length];
const STATUS = { ok: ['var(--inc)', 'En orden'], pace: ['var(--warn)', 'Vas a pasarte al ritmo actual'], warn: ['var(--warn)', 'Cerca del límite'], over: ['var(--exp)', 'Superado'] };
const back = (h, label = 'Más') => `<div style="margin:-4px 0 8px"><button class="sec sm" id="back">‹ ${label}</button></div>`;

/** Datos derivados que usan varias pantallas. */
export function derive() {
  const { state } = ctx, today = todayStr(), ym = today.slice(0, 7);
  const budgets = state.settings.budgets || {};
  const recurring = I.detectRecurring(state.txsA, today, 'expense');
  const recurringIncome = I.detectRecurring(state.txsA, today, 'income');
  const bs = I.budgetStatus(state.txsA, budgets, ym, today);
  return { today, ym, budgets, recurring, recurringIncome, bs };
}

// ---------- gráficos ----------
function donut(shares, size = 170) {
  const r = 60, c = 2 * Math.PI * r; let off = 0;
  const segs = shares.slice(0, 8).map((s) => { const len = s.share * c; const el = `<circle cx="80" cy="80" r="${r}" fill="none" stroke="${catColor(s.categoryId)}" stroke-width="26" stroke-dasharray="${len} ${c - len}" stroke-dashoffset="${-off}" />`; off += len; return el; }).join('');
  return `<svg viewBox="0 0 160 160" width="${size}" height="${size}" role="img" aria-label="Gastos por categoría"><g transform="rotate(-90 80 80)"><circle cx="80" cy="80" r="${r}" fill="none" stroke="var(--line)" stroke-width="26"/>${segs}</g></svg>`;
}
function lineChart(series, key = 'total') {
  const W = 320, H = 130, pad = 10, vals = series.map((s) => s[key]), min = Math.min(0, ...vals), max = Math.max(1, ...vals);
  const x = (i) => pad + (i * (W - pad * 2)) / Math.max(1, series.length - 1), y = (v) => H - ((v - min) / (max - min || 1)) * (H - 14) - 4;
  const pts = series.map((s, i) => `${x(i).toFixed(1)},${y(s[key]).toFixed(1)}`).join(' ');
  const area = `${x(0)},${H} ${pts} ${x(series.length - 1)},${H}`;
  const zero = min < 0 ? `<line x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}" stroke="var(--line)" stroke-dasharray="3 3"/>` : '';
  return `<svg class="svgchart" viewBox="0 0 ${W} ${H + 18}" width="100%" role="img" aria-label="Evolución de tu patrimonio"><defs><linearGradient id="lg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".35"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs>${zero}<polygon points="${area}" fill="url(#lg)"/><polyline points="${pts}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>${series.map((s, i) => `<circle cx="${x(i)}" cy="${y(s[key])}" r="3" fill="var(--accent)"/>${i % Math.ceil(series.length / 6) === 0 || i === series.length - 1 ? `<text x="${x(i)}" y="${H + 14}" text-anchor="middle">${monthLabel(s.ym, true)}</text>` : ''}`).join('')}</svg>`;
}
function gauge(score) {
  const r = 52, c = Math.PI * r, v = score === null ? 0 : score / 100;
  const col = score === null ? 'var(--line)' : score >= 80 ? 'var(--inc)' : score >= 60 ? '#84cc16' : score >= 40 ? 'var(--warn)' : 'var(--exp)';
  return `<svg viewBox="0 0 130 78" width="190" role="img" aria-label="Puntaje de salud financiera"><path d="M13 70 A52 52 0 0 1 117 70" fill="none" stroke="var(--line)" stroke-width="12" stroke-linecap="round"/><path d="M13 70 A52 52 0 0 1 117 70" fill="none" stroke="${col}" stroke-width="12" stroke-linecap="round" stroke-dasharray="${c * v} ${c}"/><text x="65" y="64" text-anchor="middle" style="font-size:30px;font-weight:700;fill:var(--text)">${score ?? '—'}</text></svg>`;
}

// ---------- tarjetas del inicio ----------
export function homeCards(total) {
  const { state } = ctx, { today, ym, recurring, recurringIncome, bs } = derive();
  let h = '';
  if (state.txs.length < 3) h += `<div class="card welcome"><b>Empezá en 3 pasos</b><ol><li>Registrá tu primer gasto con <b>＋</b> o pegá un comprobante.</li><li>Poné tus saldos en <a href="#/cuentas">Cuentas</a>.</li><li>Fijá un tope en <a href="#/presupuestos">Presupuestos</a>.</li></ol><small class="muted">Todo queda en tu teléfono. Podés bloquear la app con PIN en Ajustes.</small></div>`;
  const soon = recurring.filter((r) => r.nextDate <= addDays(today, 10)).sort((a, b) => a.nextDate.localeCompare(b.nextDate)).slice(0, 4);
  if (soon.length) h += `<h2>Pagos fijos que vienen</h2><div class="card">${soon.map((r) => { const c = E.catById(r.categoryId) || { icon: '📦' }; return `<div class="row"><span class="dot">${c.icon}</span><span class="grow">${esc(r.name)}<br><small class="muted">${r.late ? 'Debería haber caído' : 'Estimado'} · ${dlabel(r.nextDate)}</small></span><span class="amt">${money(r.amount)}</span></div>`; }).join('')}<div style="margin-top:8px"><button class="sec sm" data-go="#/fijos">Ver gastos fijos</button></div></div>`;
  const fc = I.forecastEndOfMonth(total, state.txsA, state.debts, today, recurring, recurringIncome);
  if (state.txsA.length >= 5) {
    h += `<h2>Cómo cerrás el mes</h2><div class="card"><div class="row" style="border:0;padding-top:0"><span class="grow"><small class="muted">Proyección a fin de ${monthLabel(ym)}</small><div class="big ${fc.projected < 0 ? 'exp' : ''}">${money(fc.projected)}</div></span></div>
    <small class="muted">${fc.daysLeft} días restantes · gasto diario estimado ${money(fc.variablePerDay)}${fc.duesPay + fc.fixedPay ? ` · pagos fijos y cuotas ${money(fc.duesPay + fc.fixedPay)}` : ''}${fc.duesIn + fc.incomeIn ? ` · cobros esperados ${money(fc.duesIn + fc.incomeIn)}` : ''}</small></div>`;
  }
  const bad = bs.filter((b) => b.status !== 'ok');
  if (bs.length) {
    h += `<h2>Presupuestos</h2><div class="card">${(bad.length ? bad : bs).slice(0, 3).map(budgetRow).join('')}<div style="margin-top:8px"><button class="sec sm" data-go="#/presupuestos">Ver todos</button></div></div>`;
  }
  const hs = I.healthScore({ txs: state.txsA, ym, liquid: liquidTotal(), debtDue: dueTotal(today), budgets: bs });
  if (hs.score !== null) h += `<h2>Salud financiera</h2><div class="card" data-go="#/salud" style="display:flex;align-items:center;gap:12px;cursor:pointer"><div>${gauge(hs.score)}</div><div class="grow"><b style="text-transform:capitalize">${hs.level}</b><br><small class="muted">${(() => { const w = hs.parts.filter((p) => p.score !== null).sort((a, b) => a.score - b.score)[0]; return w ? `Para mejorar: ${w.tip}` : ''; })()}</small></div><span class="muted">›</span></div>`;
  return h;
}
const liquidTotal = () => { const { state } = ctx; const b = E.balances(state.accounts, state.txs); return I.totalArs(state.accounts.filter((a) => a.type !== 'invest'), b, state.settings.usdRate || 0); };
const dueTotal = (today) => E.upcomingDues(ctx.state.debts.filter((d) => !d.closed), today, 30).filter((d) => d.direction === 'pay').reduce((s, d) => s + d.amount, 0);

function budgetRow(b) {
  const c = E.catById(b.categoryId) || { icon: '📦', name: b.categoryId }, [col, label] = STATUS[b.status];
  const w = Math.min(100, b.pct * 100);
  return `<div style="margin:12px 0"><div style="display:flex;justify-content:space-between;gap:8px"><span>${c.icon} ${esc(c.name)}</span><span class="amt">${money(b.spent)} <span class="muted">/ ${money(b.limit)}</span></span></div>
  <div class="bar"><i style="width:${w}%;background:${col}"></i></div>
  <small class="muted">${b.status === 'over' ? `Te pasaste ${money(-b.remaining)}` : b.remaining === 0 ? 'Llegaste al límite' : `Te quedan ${money(b.remaining)}${b.perDayLeft ? ` · ${money(b.perDayLeft)} por día` : ''}`}${b.status === 'pace' ? ` · al ritmo actual cerrarías en ${money(b.projected)}` : ''} · <span style="color:${col}">${label}</span></small></div>`;
}

// ---------- Presupuestos ----------
export function presupuestos() {
  const { view } = ctx, { ym, bs } = derive(), t = I.budgetTotals(bs);
  view.innerHTML = `${back('#/mas')}<h1>Presupuestos</h1>
  ${bs.length ? `<div class="card hero"><small>${monthLabel(ym)} · gastado de lo presupuestado</small><div class="big">${money(t.spent)} <small style="font-size:16px">de ${money(t.limit)}</small></div><div class="bar" style="background:rgba(255,255,255,.3)"><i style="width:${Math.min(100, t.pct * 100)}%;background:#fff"></i></div></div>
  <div class="card">${bs.map(budgetRow).join('')}</div>` : '<div class="card"><div class="empty">Todavía no definiste presupuestos.<br><small>Poné un límite mensual por categoría y la app te avisa antes de pasarte.</small></div></div>'}
  <button style="width:100%" id="edit">${bs.length ? '✏️ Editar presupuestos' : '＋ Crear presupuestos'}</button>`;
  $('#back').onclick = () => go('#/mas'); $('#edit').onclick = () => go('#/presupuestos-form');
}
export function presupuestosForm() {
  const { view, state } = ctx, { ym } = derive(), cur = state.settings.budgets || {};
  const cats = E.CATEGORIES.filter((c) => c.kind === 'expense');
  view.innerHTML = `${back('', 'Presupuestos')}<h1>Editar presupuestos</h1><p class="muted"><small>Dejá en blanco las categorías que no quieras limitar. Los límites son mensuales.</small></p>
  <button class="sec" id="sug" style="width:100%;margin-bottom:12px">✨ Sugerir según mis últimos meses</button>
  <form id="f"><div class="card">${cats.map((c) => `<div class="row"><span class="dot">${c.icon}</span><span class="grow">${c.name}</span><input id="b_${c.id}" inputmode="decimal" placeholder="$ sin límite" style="width:130px;text-align:right" value="${cur[c.id] ? cur[c.id] / 100 : ''}"></div>`).join('')}</div><button style="width:100%">Guardar</button></form>`;
  $('#back').onclick = () => go('#/presupuestos');
  $('#sug').onclick = () => {
    const s = I.suggestBudgets(state.txsA, ym);
    if (!Object.keys(s).length) return ctx.toast('Necesito al menos 2 meses de gastos para sugerir');
    for (const c of cats) if (s[c.id]) $(`#b_${c.id}`).value = s[c.id] / 100;
    ctx.toast('Revisá y ajustá los límites antes de guardar');
  };
  $('#f').onsubmit = async (e) => {
    e.preventDefault(); const out = {};
    for (const c of cats) { const v = E.parseMoney($(`#b_${c.id}`).value); if (v > 0) out[c.id] = v; }
    await DB.setSetting('budgets', out); await ctx.refresh(); go('#/presupuestos'); ctx.toast('Presupuestos guardados ✔');
  };
}

// ---------- Gastos fijos y suscripciones ----------
export function fijos() {
  const { view } = ctx, { recurring, recurringIncome, today } = derive();
  const totalM = recurring.reduce((s, r) => s + r.monthlyCost, 0);
  const incM = recurringIncome.reduce((s, r) => s + r.monthlyCost, 0);
  const every = (iv) => (iv === 7 ? 'semanal' : iv === 14 ? 'quincenal' : iv === 365 ? 'anual' : 'mensual');
  const row = (r) => {
    const c = E.catById(r.categoryId), up = r.change > 0.04 ? `<span class="tag rev">subió ${pct(r.change)}</span>` : r.change < -0.04 ? `<span class="tag">bajó ${pct(-r.change)}</span>` : '';
    return `<div class="row"><span class="dot">${c?.icon || '📦'}</span><span class="grow"><div class="t">${esc(r.name)}${up}</div><small class="muted">${every(r.interval)} · ${r.late ? '<span class="exp">esperado ' : 'próximo '}${dlabel(r.nextDate)}${r.late ? '</span>' : ''} · ${r.count} veces</small></span><span class="amt ${r.type === 'income' ? 'inc' : ''}">${money(r.amount)}</span></div>`;
  };
  view.innerHTML = `${back()}<h1>Gastos fijos</h1>
  <div class="grid"><div class="card"><small class="muted">Fijos por mes</small><div class="big exp">${money(totalM)}</div></div><div class="card"><small class="muted">Ingresos fijos</small><div class="big inc">${money(incM)}</div></div></div>
  ${incM > 0 && totalM > 0 ? `<div class="banner"><span>Tus gastos fijos son el <b>${pct(totalM / incM)}</b> de tus ingresos fijos.</span></div>` : ''}
  <h2>Suscripciones y pagos periódicos</h2><div class="card">${recurring.length ? recurring.map(row).join('') : '<div class="empty">Todavía no detecté pagos que se repitan.<br><small>Aparecen solos cuando un mismo comercio se repite 3 veces con un importe parecido.</small></div>'}</div>
  ${recurringIncome.length ? `<h2>Ingresos regulares</h2><div class="card">${recurringIncome.map(row).join('')}</div>` : ''}
  <p class="muted"><small>Se detectan automáticamente a partir de tus movimientos. Calculado al ${dlabel(today)}.</small></p>`;
  $('#back').onclick = () => go('#/mas');
}

// ---------- Informes ----------
let repYM = null;
export function informes(params) {
  const { view, state } = ctx, { ym: nowYm, today } = derive();
  const ym = params.get('m') || repYM || nowYm; repYM = ym;
  const prevYm = E.lastMonths(ym, 2)[0];
  const nextYm = (() => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7); })();
  const sum = E.monthSummary(state.txsA, ym), shares = I.categoryShares(state.txsA, ym), cmp = I.compareMonths(state.txsA, ym);
  const rate = I.savingsRate(sum), merchants = I.topMerchants(state.txsA, ym, 5);
  const months12 = E.lastMonths(nowYm, 12), nw = I.netWorthSeries(state.accounts, state.txs, months12, state.settings.usdRate || 0);
  const arrow = (v, goodDown) => v === null || Math.abs(v) < 0.005 ? '' : `<span class="${(v > 0) === goodDown ? 'exp' : 'inc'}">${v > 0 ? '▲' : '▼'} ${pct(Math.abs(v))}</span>`;
  view.innerHTML = `${back()}<h1>Informes</h1>
  <div class="card" style="display:flex;align-items:center;justify-content:space-between"><button class="sec sm" id="prev">‹</button><b style="text-transform:capitalize">${monthLabel(ym)}</b><button class="sec sm" id="next" ${ym >= nowYm ? 'disabled' : ''}>›</button></div>
  <div class="grid"><div class="card"><small class="muted">Ingresos ${arrow(cmp.incomeChange, false)}</small><div class="big inc">${money(sum.income)}</div></div><div class="card"><small class="muted">Gastos ${arrow(cmp.expenseChange, true)}</small><div class="big exp">${money(sum.expense)}</div></div></div>
  <div class="card" style="margin-top:12px"><small class="muted">Ahorro del mes</small><div class="big ${sum.balance < 0 ? 'exp' : 'inc'}">${money(sum.balance)}</div><small class="muted">${rate === null ? 'Sin ingresos este mes' : `Ahorraste el ${pct(rate)} de tus ingresos`} · comparado con ${monthLabel(prevYm, true)}</small></div>
  <h2>En qué gastaste</h2><div class="card">${shares.length ? `<div style="display:flex;align-items:center;gap:14px"><div style="flex:none">${donut(shares)}</div><div class="grow">${shares.slice(0, 5).map((s) => `<div style="font-size:13px;margin:4px 0"><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${catColor(s.categoryId)};margin-right:6px"></i>${E.catById(s.categoryId)?.name || s.categoryId} <b>${pct(s.share)}</b></div>`).join('')}</div></div>
  <div style="margin-top:8px">${shares.map((s) => { const c = E.catById(s.categoryId) || { icon: '📦', name: s.categoryId }; return `<div class="row"><span class="dot">${c.icon}</span><span class="grow">${c.name}</span><span class="amt">${money(s.amount)}</span></div>`; }).join('')}</div>` : '<div class="empty">Sin gastos en este mes</div>'}</div>
  ${cmp.movers.length ? `<h2>Qué cambió vs. ${monthLabel(prevYm, true)}</h2><div class="card">${cmp.movers.slice(0, 5).map((m) => { const c = E.catById(m.categoryId) || { icon: '📦', name: m.categoryId }; return `<div class="row"><span class="dot">${c.icon}</span><span class="grow">${c.name}<br><small class="muted">${money(m.prev)} → ${money(m.cur)}</small></span><span class="amt ${m.delta > 0 ? 'exp' : 'inc'}">${m.delta > 0 ? '+' : '−'}${money(Math.abs(m.delta))}</span></div>`; }).join('')}</div>` : ''}
  ${merchants.length ? `<h2>Dónde más gastaste</h2><div class="card">${merchants.map((m) => `<div class="row"><span class="grow"><div class="t">${esc(m.name)}</div><small class="muted">${m.count} movimiento${m.count > 1 ? 's' : ''}</small></span><span class="amt">${money(m.amount)}</span></div>`).join('')}</div>` : ''}
  <h2>Tu patrimonio (12 meses)</h2><div class="card">${lineChart(nw)}<small class="muted">Suma de todas tus cuentas al cierre de cada mes: ${money(nw[nw.length - 1].total)}${nw[0].total !== nw[nw.length - 1].total ? ` (${nw[nw.length - 1].total >= nw[0].total ? '+' : '−'}${money(Math.abs(nw[nw.length - 1].total - nw[0].total))} en el período)` : ''}</small></div>`;
  $('#back').onclick = () => go('#/mas');
  $('#prev').onclick = () => go(`#/informes?m=${prevYm}`); const nx = $('#next'); if (!nx.disabled) nx.onclick = () => go(`#/informes?m=${nextYm}`);
}

// ---------- Salud financiera ----------
export function salud() {
  const { view, state } = ctx, { today, ym, bs } = derive();
  const hs = I.healthScore({ txs: state.txsA, ym, liquid: liquidTotal(), debtDue: dueTotal(today), budgets: bs });
  view.innerHTML = `${back()}<h1>Salud financiera</h1>
  <div class="card" style="text-align:center">${gauge(hs.score)}<div style="font-size:20px;font-weight:700;text-transform:capitalize">${hs.level}</div><small class="muted">${hs.score === null ? 'Cargá unos meses de ingresos y gastos para calcularlo' : `Basado en tus últimos ${hs.monthsUsed} mes${hs.monthsUsed > 1 ? 'es' : ''} de movimientos`}</small></div>
  ${hs.parts.map((p) => `<div class="card"><div style="display:flex;justify-content:space-between"><b>${p.label}</b><span class="amt">${p.score === null ? 'sin datos' : `${p.score}/100`}</span></div>
  <div class="bar"><i style="width:${p.score ?? 0}%;background:${p.score === null ? 'transparent' : p.score >= 70 ? 'var(--inc)' : p.score >= 40 ? 'var(--warn)' : 'var(--exp)'}"></i></div>
  <small class="muted">${p.detail}</small><div style="margin-top:6px">💡 ${p.tip}</div></div>`).join('')}
  <p class="muted"><small>Es una guía orientativa calculada con tus datos, que no salen de tu dispositivo. No reemplaza el consejo de un profesional.</small></p>`;
  $('#back').onclick = () => go('#/mas');
}
