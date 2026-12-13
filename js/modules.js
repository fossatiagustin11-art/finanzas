// Etapa 2: deudas, vencimientos y ahorros.
import * as DB from './db.js';
import * as E from './engine.js';
import { money, esc, monthLabel, MONTHS } from './format.js';

const $ = (s, r = document) => r.querySelector(s);
let ctx;
export const init = (c) => { ctx = c; };
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const dlabel = (d) => { const [, m, day] = d.split('-').map(Number); return `${day} ${MONTHS[m - 1].slice(0, 3)}`; };
const accOpts = () => ctx.state.accounts.filter((a) => a.type !== 'invest').map((a) => `<option value="${a.id}">${esc(a.name)}</option>`).join('');
const go = (h) => (location.hash = h);
const dueWhen = (d) => (d.overdue ? `<span class="exp">Atrasada ${-d.inDays} d</span>` : d.inDays === 0 ? '<b>Hoy</b>' : d.inDays === 1 ? 'Mañana' : `En ${d.inDays} días`);

export function dueRow(d) {
  const k = E.DEBT_KINDS[d.kind];
  return `<div class="row" data-debt="${d.debtId}"><span class="dot">${k.icon}</span><span class="grow"><div class="t">${esc(d.name)}${d.n ? ` <small class="muted">cuota ${d.n}/${d.of}</small>` : ''}</div><small class="muted">${dlabel(d.date)} · ${dueWhen(d)}</small></span><span class="amt ${d.direction === 'pay' ? 'exp' : 'inc'}">${d.direction === 'pay' ? '−' : '+'}${money(d.amount)}</span></div>`;
}
const bindDue = (root) => root.querySelectorAll('[data-debt]').forEach((r) => r.onclick = () => go(`#/deuda?id=${r.dataset.debt}`));
export { bindDue };

// ---------- Deudas ----------
export function deudas() {
  const { debts } = ctx.state, { view } = ctx;
  const t = E.debtTotals(debts), open = debts.filter((d) => !d.closed), closed = debts.filter((d) => d.closed);
  const row = (d) => {
    const k = E.DEBT_KINDS[d.kind], rem = E.debtRemaining(d), pct = d.principal ? (E.debtPaid(d) / d.principal) * 100 : 0;
    const nd = E.debtDues(d, '9999-12-31')[0];
    return `<div class="row" data-d="${d.id}" style="align-items:flex-start"><span class="dot">${k.icon}</span><span class="grow"><div class="t">${esc(d.name)}</div><small class="muted">${k.name}${nd ? ` · vence ${dlabel(nd.date)}` : ''}${d.rate ? ` · ${d.rate}% mensual` : ''}</small><div class="bar"><i style="width:${pct}%"></i></div></span><span class="amt">${money(rem)}</span></div>`;
  };
  view.innerHTML = `<h1>Deudas</h1><div class="grid"><div class="card"><small class="muted">Yo debo</small><div class="big exp">${money(t.owe)}</div></div><div class="card"><small class="muted">Me deben</small><div class="big inc">${money(t.owed)}</div></div></div>
  <div style="margin:12px 0"><button style="width:100%" id="new">＋ Agregar deuda</button></div>
  <div class="card">${open.length ? open.map(row).join('') : '<div class="empty">No tenés deudas cargadas 🎉<br><small>Agregá tarjetas, cuotas, préstamos o plata que te deben.</small></div>'}</div>
  ${closed.length ? `<h2>Saldadas</h2><div class="card">${closed.map(row).join('')}</div>` : ''}`;
  $('#new').onclick = () => go('#/deuda-form');
  view.querySelectorAll('[data-d]').forEach((r) => r.onclick = () => go(`#/deuda?id=${r.dataset.d}`));
}

export function deudaForm(params) {
  const { view } = ctx, d = ctx.state.debts.find((x) => x.id === params.get('id'));
  const v = d || { kind: 'owe', name: '', principal: 0, rate: '', dueDate: '', installmentAmount: 0, installmentsTotal: 0 };
  view.innerHTML = `<h1>${d ? 'Editar deuda' : 'Nueva deuda'}</h1><form id="f">
  <label>Tipo</label><select id="kind">${Object.entries(E.DEBT_KINDS).map(([k, o]) => `<option value="${k}" ${k === v.kind ? 'selected' : ''}>${o.icon} ${o.name}</option>`).join('')}</select>
  <label>Nombre (persona, tarjeta o producto)</label><input id="name" required value="${esc(v.name)}" placeholder="Ej: Visa Galicia, Juan, Heladera">
  <label>Monto total pendiente ($)</label><input id="principal" inputmode="decimal" required value="${v.principal ? v.principal / 100 : ''}">
  <label>Interés mensual % (opcional)</label><input id="rate" inputmode="decimal" value="${v.rate || ''}" placeholder="0">
  <label>Próximo vencimiento (o primera cuota)</label><input type="date" id="due" value="${v.dueDate || ''}">
  <div id="inst"><label>Monto de cada cuota ($, opcional)</label><input id="iamt" inputmode="decimal" value="${v.installmentAmount ? v.installmentAmount / 100 : ''}">
  <label>Cantidad de cuotas restantes (opcional)</label><input id="icnt" inputmode="numeric" value="${v.installmentsTotal || ''}"></div>
  <div style="display:flex;gap:10px;margin-top:20px"><button style="flex:1">Guardar</button>${d ? '<button type="button" class="danger" id="del">Eliminar</button>' : ''}</div></form>`;
  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    const principal = E.parseMoney($('#principal').value);
    if (!(principal > 0)) return ctx.toast('Ingresá un monto válido');
    const iamt = E.parseMoney($('#iamt').value) || 0, icnt = parseInt($('#icnt').value, 10) || 0;
    if ((iamt && !icnt) || (!iamt && icnt)) return ctx.toast('Completá monto y cantidad de cuotas');
    await DB.put('debts', { payments: [], closed: false, createdAt: new Date().toISOString(), ...(d || { id: DB.uid() }), kind: $('#kind').value, name: $('#name').value.trim(), principal, rate: parseFloat(String($('#rate').value).replace(',', '.')) || 0, dueDate: $('#due').value, installmentAmount: iamt, installmentsTotal: icnt });
    await ctx.refresh(); go(d ? `#/deuda?id=${d.id}` : '#/deudas'); ctx.toast('Deuda guardada ✔');
  };
  const del = $('#del'); if (del) del.onclick = async () => { if (confirm('¿Eliminar esta deuda y sus pagos registrados? (los movimientos ya creados se conservan)')) { await DB.del('debts', d.id); await ctx.refresh(); go('#/deudas'); } };
}

export function deuda(params) {
  const { view } = ctx, d = ctx.state.debts.find((x) => x.id === params.get('id'));
  if (!d) return deudas();
  const k = E.DEBT_KINDS[d.kind], rem = E.debtRemaining(d), nd = E.debtDues(d, '9999-12-31')[0], pay = k.dir === 'pay';
  const pct = d.principal ? (E.debtPaid(d) / d.principal) * 100 : 0;
  view.innerHTML = `<h1>${k.icon} ${esc(d.name)}</h1>
  <div class="card"><small class="muted">${k.name}${d.closed ? ' · saldada ✔' : ''}</small><div class="big">${money(rem)}</div><div class="bar"><i style="width:${pct}%"></i></div>
  <small class="muted">Pagado ${money(E.debtPaid(d))} de ${money(d.principal)}${d.rate ? ` · interés estimado ${money(E.debtMonthlyInterest(d))}/mes` : ''}${nd ? `<br>Próximo vencimiento: ${dlabel(nd.date)} · ${money(nd.amount)}` : ''}</small></div>
  ${d.closed ? '' : `<h2>${pay ? 'Registrar pago' : 'Registrar cobro'}</h2><form class="card" id="pf"><input class="amount" id="pamt" inputmode="decimal" placeholder="$ 0" value="${nd ? nd.amount / 100 : ''}" required>
  <label>${pay ? 'Pagué desde' : 'Cobré en'}</label><select id="pacc">${accOpts()}</select>
  <label style="display:flex;gap:10px;align-items:center;color:var(--text)"><input type="checkbox" id="pmov" checked style="width:auto"> Registrar también como movimiento en la cuenta</label>
  <button style="width:100%;margin-top:14px">${pay ? 'Registrar pago' : 'Registrar cobro'}</button></form>`}
  <h2>Historial</h2><div class="card">${(d.payments || []).length ? [...d.payments].reverse().map((p) => `<div class="row"><span class="grow">${new Date(p.ts).toLocaleDateString('es-AR')}<br><small class="muted">${esc(ctx.accName(p.accountId))}${p.txId ? ' · con movimiento' : ''}</small></span><span class="amt">${money(p.amount, true)}</span><button class="sm sec" data-rm="${p.id}">✕</button></div>`).join('') : '<div class="empty">Sin pagos todavía</div>'}</div>
  <div style="display:flex;gap:10px"><button class="sec" style="flex:1" id="edit">Editar</button><button class="sec" style="flex:1" id="back">Volver</button></div>`;
  $('#back').onclick = () => go('#/deudas'); $('#edit').onclick = () => go(`#/deuda-form?id=${d.id}`);
  const pf = $('#pf');
  if (pf) pf.onsubmit = async (e) => {
    e.preventDefault();
    const amount = E.parseMoney($('#pamt').value);
    if (!(amount > 0)) return ctx.toast('Importe inválido');
    if (amount > rem && !confirm(`El monto supera lo pendiente (${money(rem)}). ¿Registrar igual?`)) return;
    const accountId = $('#pacc').value, now = new Date().toISOString(); let txId = null;
    if ($('#pmov').checked) {
      txId = DB.uid();
      await DB.put('transactions', { id: txId, type: pay ? 'expense' : 'income', amount, ts: now, accountId, toAccountId: null, categoryId: pay ? 'deudas' : 'cobro_deuda', description: `${pay ? 'Pago' : 'Cobro'}: ${d.name}`, method: 'Transferencia', status: 'verified', source: 'manual', createdAt: now });
    }
    const upd = { ...d, payments: [...(d.payments || []), { id: DB.uid(), ts: now, amount, accountId, txId }] };
    upd.closed = E.debtRemaining(upd) <= 0;
    await DB.put('debts', upd); await ctx.refresh(); ctx.toast(upd.closed ? '¡Deuda saldada! 🎉' : 'Pago registrado ✔');
  };
  view.querySelectorAll('[data-rm]').forEach((b) => b.onclick = async () => {
    if (!confirm('¿Quitar este pago? También se elimina el movimiento asociado.')) return;
    const p = d.payments.find((x) => x.id === b.dataset.rm); if (p.txId) await DB.del('transactions', p.txId);
    const upd = { ...d, payments: d.payments.filter((x) => x.id !== p.id) }; upd.closed = E.debtRemaining(upd) <= 0;
    await DB.put('debts', upd); await ctx.refresh();
  });
}

// ---------- Vencimientos ----------
let calYM = null;
export function vencimientos() {
  const { view } = ctx, t = today(); calYM ||= t.slice(0, 7);
  const [y, m] = calYM.split('-').map(Number);
  const dim = new Date(Date.UTC(y, m, 0)).getUTCDate(), off = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const end = `${calYM}-${String(dim).padStart(2, '0')}`;
  const month = ctx.state.debts.flatMap((d) => E.debtDues(d, end)).filter((d) => d.date.startsWith(calYM)).sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => ({ ...d, inDays: E.daysBetween(t, d.date), overdue: d.date < t }));
  const byDay = {}; month.forEach((d) => (byDay[+d.date.slice(8)] ||= []).push(d));
  let cells = ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((x) => `<b class="muted" style="font-size:11px">${x}</b>`).join('') + '<i></i>'.repeat(off);
  for (let i = 1; i <= dim; i++) {
    const ds = byDay[i], isT = `${calYM}-${String(i).padStart(2, '0')}` === t;
    cells += `<div class="cal ${isT ? 'today' : ''}">${i}${ds ? `<span class="pip ${ds.some((x) => x.direction === 'pay') ? 'exp' : 'inc'}"></span>` : ''}</div>`;
  }
  const next = E.upcomingDues(ctx.state.debts.filter((d) => !d.closed), t, 60);
  view.innerHTML = `<h1>Vencimientos</h1><div class="card"><div style="display:flex;justify-content:space-between;align-items:center"><button class="sm sec" id="pm">‹</button><b>${monthLabel(calYM)}</b><button class="sm sec" id="nm">›</button></div><div class="calgrid">${cells}</div></div>
  <h2>En ${monthLabel(calYM)}</h2><div class="card">${month.length ? month.map(dueRow).join('') : '<div class="empty">Sin vencimientos este mes</div>'}</div>
  <button class="sec" style="width:100%" id="ics" ${next.length ? '' : 'disabled'}>📅 Agregar próximos 60 días al Calendario del iPhone (con recordatorios)</button>
  <p class="muted"><small>Se descarga un archivo .ics: al abrirlo, iOS te pregunta si querés agregar los eventos a Calendario, con aviso el día anterior y el mismo día.</small></p>`;
  const shift = (n) => { calYM = E.addMonths(calYM + '-01', n).slice(0, 7); vencimientos(); };
  $('#pm').onclick = () => shift(-1); $('#nm').onclick = () => shift(1);
  bindDue(view);
  $('#ics').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([E.duesToICS(next)], { type: 'text/calendar' })); a.download = 'vencimientos.ics'; a.click(); };
}

// ---------- Ahorros ----------
export function ahorros() {
  const { view } = ctx, t = today(), { goals } = ctx.state;
  const total = goals.reduce((s, g) => s + E.goalSaved(g), 0);
  view.innerHTML = `<h1>Ahorros</h1><div class="card hero"><small>Total ahorrado en objetivos</small><div class="big">${money(total)}</div><small>Este dinero no se cuenta como disponible</small></div>
  <button style="width:100%;margin-bottom:12px" id="new">＋ Nuevo objetivo</button>
  ${goals.length ? goals.map((g) => { const p = E.goalProgress(g, t); return `<div class="card" data-g="${g.id}"><div style="display:flex;justify-content:space-between"><b>${esc(g.icon || '🎯')} ${esc(g.name)}</b><span class="amt">${money(p.saved)} / ${money(g.target)}</span></div><div class="bar"><i style="width:${p.pct}%"></i></div>
  <small class="muted">${p.done ? '¡Objetivo cumplido! 🎉' : p.perWeek !== null ? (p.daysLeft < 0 ? 'Fecha vencida' : `Ahorrá ${money(p.perWeek)} por semana (${money(p.perMonth)} por mes) · faltan ${p.daysLeft} días`) : `Faltan ${money(p.remaining)}`}</small></div>`; }).join('') : '<div class="empty">Creá tu primer objetivo: fondo de emergencia, dólares, vehículo…</div>'}`;
  $('#new').onclick = () => go('#/ahorro-form');
  view.querySelectorAll('[data-g]').forEach((r) => r.onclick = () => go(`#/ahorro?id=${r.dataset.g}`));
}
export function ahorroForm(params) {
  const { view } = ctx, g = ctx.state.goals.find((x) => x.id === params.get('id')), v = g || { name: '', target: 0, deadline: '', icon: '🎯' };
  view.innerHTML = `<h1>${g ? 'Editar objetivo' : 'Nuevo objetivo'}</h1><form id="f">
  <label>Ícono</label><select id="icon">${['🎯', '🛟', '💵', '🚗', '🏠', '✈️', '🎓', '💻'].map((i) => `<option ${i === v.icon ? 'selected' : ''}>${i}</option>`).join('')}</select>
  <label>Nombre</label><input id="name" required value="${esc(v.name)}" placeholder="Ej: Fondo de emergencia, Dólares, Auto">
  <label>Meta en pesos ($)</label><input id="target" inputmode="decimal" required value="${v.target ? v.target / 100 : ''}">
  <label>Fecha objetivo (opcional)</label><input type="date" id="deadline" value="${v.deadline || ''}">
  <div style="display:flex;gap:10px;margin-top:20px"><button style="flex:1">Guardar</button>${g ? '<button type="button" class="danger" id="del">Eliminar</button>' : ''}</div></form>`;
  $('#f').onsubmit = async (e) => {
    e.preventDefault(); const target = E.parseMoney($('#target').value);
    if (!(target > 0)) return ctx.toast('Meta inválida');
    await DB.put('goals', { contributions: [], ...(g || { id: DB.uid() }), name: $('#name').value.trim(), icon: $('#icon').value, target, deadline: $('#deadline').value });
    await ctx.refresh(); go('#/ahorros'); ctx.toast('Objetivo guardado ✔');
  };
  const del = $('#del'); if (del) del.onclick = async () => { if (confirm('¿Eliminar objetivo? El dinero ahorrado vuelve a estar disponible.')) { await DB.del('goals', g.id); await ctx.refresh(); go('#/ahorros'); } };
}
export function ahorro(params) {
  const { view } = ctx, g = ctx.state.goals.find((x) => x.id === params.get('id'));
  if (!g) return ahorros();
  const p = E.goalProgress(g, today());
  view.innerHTML = `<h1>${esc(g.icon || '🎯')} ${esc(g.name)}</h1><div class="card"><div class="big">${money(p.saved)}</div><small class="muted">de ${money(g.target)} · ${Math.round(p.pct)}%</small><div class="bar"><i style="width:${p.pct}%"></i></div>
  <p class="muted" style="margin-bottom:0">${p.done ? '¡Cumplido! 🎉' : p.perWeek !== null ? `Para llegar el ${dlabel(g.deadline)}: <b>${money(p.perWeek)}</b> por semana o <b>${money(p.perMonth)}</b> por mes.` : `Te faltan ${money(p.remaining)}. Agregá una fecha para calcular cuánto ahorrar por semana.`}</p></div>
  <form class="card" id="cf"><input class="amount" id="camt" inputmode="decimal" placeholder="$ 0" required><div style="display:flex;gap:10px"><button style="flex:1" data-s="1">Agregar ahorro</button><button type="button" class="sec" style="flex:1" id="out">Retirar</button></div></form>
  <h2>Movimientos del objetivo</h2><div class="card">${(g.contributions || []).length ? [...g.contributions].reverse().map((c) => `<div class="row"><span class="grow">${new Date(c.ts).toLocaleDateString('es-AR')}</span><span class="amt ${c.amount < 0 ? 'exp' : 'inc'}">${c.amount < 0 ? '−' : '+'}${money(Math.abs(c.amount), true)}</span></div>`).join('') : '<div class="empty">Todavía no ahorraste para este objetivo</div>'}</div>
  <div style="display:flex;gap:10px"><button class="sec" style="flex:1" id="edit">Editar</button><button class="sec" style="flex:1" id="back">Volver</button></div>`;
  const add = async (sign) => {
    const a = E.parseMoney($('#camt').value); if (!(a > 0)) return ctx.toast('Importe inválido');
    if (sign < 0 && a > p.saved) return ctx.toast('No podés retirar más de lo ahorrado');
    await DB.put('goals', { ...g, contributions: [...(g.contributions || []), { id: DB.uid(), ts: new Date().toISOString(), amount: sign * a }] });
    await ctx.refresh(); ctx.toast(sign > 0 ? 'Ahorro agregado ✔' : 'Retiro registrado');
  };
  $('#cf').onsubmit = (e) => { e.preventDefault(); add(1); }; $('#out').onclick = () => add(-1);
  $('#back').onclick = () => go('#/ahorros'); $('#edit').onclick = () => go(`#/ahorro-form?id=${g.id}`);
}

// ---------- Más ----------
export function mas() {
  const item = (h, i, t, s) => `<a class="row" href="${h}" style="text-decoration:none;color:inherit"><span class="dot">${i}</span><span class="grow">${t}<br><small class="muted">${s}</small></span><span class="muted">›</span></a>`;
  ctx.view.innerHTML = `<h1>Más</h1><div class="card">${item('#/escanear', '📷', 'Escanear / importar', 'Capturas, comprobantes y archivos CSV')}${item('#/pegar', '📋', 'Pegar movimiento', 'Desde tu Atajo de iOS o un comprobante')}${item('#/informes', '📊', 'Informes', 'En qué gastás, comparación de meses y patrimonio')}${item('#/presupuestos', '🧮', 'Presupuestos', 'Límites por categoría con avisos')}${item('#/fijos', '🔁', 'Gastos fijos y suscripciones', 'Pagos que se repiten, detectados solos')}${item('#/salud', '❤️', 'Salud financiera', 'Tu puntaje y qué mejorar')}${item('#/ahorros', '🎯', 'Ahorros y objetivos', 'Metas, progreso y cuánto ahorrar')}${item('#/vencimientos', '📅', 'Calendario de vencimientos', 'Cuotas, tarjetas y cobros')}${item('#/cuentas', '🏦', 'Cuentas', 'Mercado Pago, Galicia, Personal Pay, efectivo')}${item('#/ajustes', '⚙️', 'Ajustes y copias de seguridad', 'Tema, empleador, exportar')}</div>`;
}
