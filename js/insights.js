// Motor de análisis: funciones puras (sin DOM ni base de datos). Dinero en centavos enteros.
// Presupuestos, gastos fijos/suscripciones, informes, proyección, salud financiera y búsqueda.
import { monthSummary, monthKey, lastMonths, ruleKey, normalize, daysBetween, isoDate, addMonths, catById, upcomingDues } from './engine.js';

const dim = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
const sum = (a) => a.reduce((s, x) => s + x, 0);
const median = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); const h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const day = (iso) => iso.slice(0, 10);

// ---------- Monedas (pesos y dólares) ----------
export const currencyOf = (a) => a?.currency || 'ARS';
/** Pasa centavos de una cuenta a pesos. rate = pesos por dólar. */
export const toArs = (cents, currency, rate) => (currency === 'USD' ? Math.round(cents * (rate > 0 ? rate : 0)) : cents);
/** Copia de los movimientos con el importe en pesos (para totales, informes y presupuestos). Guarda el original en `native`. */
export function convertTxs(txs, accounts, rate) {
  const cur = Object.fromEntries(accounts.map((a) => [a.id, currencyOf(a)]));
  return txs.map((t) => (cur[t.accountId] === 'USD' ? { ...t, amount: toArs(t.amount, 'USD', rate), native: t.amount } : t));
}
/** Suma de saldos de varias cuentas expresada en pesos. */
export function totalArs(accounts, bal, rate) { return sum(accounts.map((a) => toArs(bal[a.id] || 0, currencyOf(a), rate))); }

// ---------- Presupuestos ----------
/**
 * Estado de cada presupuesto mensual por categoría.
 * status: ok | pace (va a pasarse al ritmo actual) | warn (≥80% o justo en el límite) | over (superado)
 */
export function budgetStatus(txs, budgets, ym, today) {
  const spentBy = monthSummary(txs, ym).byCat;
  const days = dim(ym);
  const current = today.slice(0, 7) === ym;
  const dom = current ? Number(today.slice(8, 10)) : days;
  return Object.entries(budgets || {}).filter(([, limit]) => limit > 0).map(([categoryId, limit]) => {
    const spent = spentBy[categoryId] || 0;
    const pct = spent / limit;
    const projected = current ? Math.round((spent / dom) * days) : spent;
    let status = 'ok';
    if (spent > limit) status = 'over'; else if (pct >= 0.8) status = 'warn'; else if (current && projected > limit && dom >= 5) status = 'pace';
    const perDayLeft = current ? Math.max(0, Math.floor((limit - spent) / Math.max(1, days - dom + 1))) : 0;
    return { categoryId, limit, spent, pct, projected, remaining: limit - spent, status, perDayLeft };
  }).sort((a, b) => b.pct - a.pct);
}
export function budgetTotals(list) {
  const limit = sum(list.map((b) => b.limit)), spent = sum(list.map((b) => b.spent));
  return { limit, spent, pct: limit ? spent / limit : 0, remaining: limit - spent };
}
/** Sugiere un límite por categoría: promedio de los últimos meses con gasto, redondeado hacia arriba a $1.000. */
export function suggestBudgets(txs, ym, lookback = 3) {
  const prev = lastMonths(ym, lookback + 1).slice(0, lookback).map((m) => monthSummary(txs, m).byCat);
  const cats = new Set(prev.flatMap((p) => Object.keys(p)));
  const out = {};
  for (const c of cats) {
    const vals = prev.map((p) => p[c] || 0).filter((v) => v > 0);
    if (vals.length >= 2) out[c] = Math.ceil(sum(vals) / vals.length / 100000) * 100000;
  }
  return out;
}

// ---------- Gastos fijos y suscripciones ----------
// Categorías de gasto naturalmente variable: solo cuentan como "fijo" si el importe es casi idéntico cada vez.
const VARIABLE_CATS = new Set(['alimentacion', 'combustible', 'transporte', 'compras', 'entretenimiento', 'otros', 'trabajo']);
const INTERVALS = [[6, 8, 7], [13, 16, 14], [26, 35, 30], [360, 372, 365]];
/**
 * Detecta pagos periódicos (mensual, semanal, quincenal, anual) por comercio/concepto con importe estable.
 * type: 'expense' (suscripciones y gastos fijos) o 'income' (sueldo y cobros regulares).
 */
export function detectRecurring(txs, today, type = 'expense') {
  const groups = new Map();
  for (const t of txs) {
    if (t.type !== type) continue;
    if (type === 'income' && t.categoryId === 'cobro_deuda') continue;
    const k = ruleKey(t.description) || t.categoryId;
    if (!k) continue;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(t);
  }
  const out = [];
  for (const [key, list] of groups) {
    if (list.length < 3) continue;
    const s = [...list].sort((a, b) => a.ts.localeCompare(b.ts));
    const gaps = []; for (let i = 1; i < s.length; i++) gaps.push(daysBetween(day(s[i - 1].ts), day(s[i].ts)));
    const med = median(gaps);
    const iv = INTERVALS.find(([lo, hi]) => med >= lo && med <= hi)?.[2];
    if (!iv) continue;
    if (gaps.filter((g) => Math.abs(g - med) <= Math.max(3, med * 0.2)).length / gaps.length < 0.7) continue;
    const amts = s.map((t) => t.amount), am = median(amts);
    const tol = type === 'expense' && VARIABLE_CATS.has(s[s.length - 1].categoryId) ? 0.08 : 0.25;
    if (amts.filter((a) => Math.abs(a - am) <= am * tol).length / amts.length < 0.6) continue;
    const last = s[s.length - 1], lastDate = day(last.ts);
    const sinceLast = daysBetween(lastDate, today);
    if (sinceLast > iv * 2 + 3) continue; // dejó de repetirse
    const nextDate = iv === 30 ? addMonths(lastDate, 1) : isoDate(new Date(Date.parse(lastDate) + iv * 864e5));
    const prevAmt = s.length > 1 ? s[s.length - 2].amount : last.amount;
    out.push({
      key, name: last.description || catById(last.categoryId)?.name || key, categoryId: last.categoryId, type,
      amount: Math.round(am), lastAmount: last.amount, interval: iv, monthlyCost: Math.round(iv === 30 ? am : (am * 30.44) / iv),
      lastDate, nextDate, count: s.length, late: nextDate < today,
      change: prevAmt ? (last.amount - prevAmt) / prevAmt : 0,
    });
  }
  return out.sort((a, b) => b.monthlyCost - a.monthlyCost);
}

// ---------- Informes ----------
export function categoryShares(txs, ym) {
  const by = monthSummary(txs, ym).byCat, total = sum(Object.values(by));
  return Object.entries(by).map(([categoryId, amount]) => ({ categoryId, amount, share: total ? amount / total : 0 })).sort((a, b) => b.amount - a.amount);
}
/** Compara un mes con el anterior: totales y categorías que más cambiaron. */
export function compareMonths(txs, ym) {
  const prevYm = lastMonths(ym, 2)[0];
  const cur = monthSummary(txs, ym), prev = monthSummary(txs, prevYm);
  const cats = new Set([...Object.keys(cur.byCat), ...Object.keys(prev.byCat)]);
  const movers = [...cats].map((c) => ({ categoryId: c, cur: cur.byCat[c] || 0, prev: prev.byCat[c] || 0, delta: (cur.byCat[c] || 0) - (prev.byCat[c] || 0) }))
    .filter((m) => m.delta !== 0).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  const pct = (a, b) => (b ? (a - b) / b : null);
  return { prevYm, cur, prev, expenseChange: pct(cur.expense, prev.expense), incomeChange: pct(cur.income, prev.income), movers };
}
/** Tasa de ahorro = (ingresos − gastos) / ingresos. null si no hay ingresos. */
export const savingsRate = (s) => (s.income > 0 ? (s.income - s.expense) / s.income : null);
/** Patrimonio al cierre de cada mes (todas las cuentas). */
export function netWorthSeries(accounts, txs, months, rate = 0) {
  return months.map((ym) => {
    const b = Object.fromEntries(accounts.map((a) => [a.id, a.initialBalance || 0]));
    for (const t of txs) {
      if (monthKey(t.ts) > ym) continue;
      if (t.type === 'income' && t.accountId in b) b[t.accountId] += t.amount;
      else if (t.type === 'expense' && t.accountId in b) b[t.accountId] -= t.amount;
      else if (t.type === 'transfer') { if (t.accountId in b) b[t.accountId] -= t.amount; if (t.toAccountId in b) b[t.toAccountId] += (t.toAmount ?? t.amount); }
    }
    return { ym, total: sum(accounts.map((a) => toArs(b[a.id], currencyOf(a), rate))) };
  });
}
/** Comercios/conceptos donde más gastaste en el mes. */
export function topMerchants(txs, ym, n = 5) {
  const m = new Map();
  for (const t of txs) {
    if (t.type !== 'expense' || monthKey(t.ts) !== ym) continue;
    const k = ruleKey(t.description) || '(sin detalle)';
    const e = m.get(k) || { key: k, name: t.description || k, amount: 0, count: 0 };
    e.amount += t.amount; e.count++; m.set(k, e);
  }
  return [...m.values()].sort((a, b) => b.amount - a.amount).slice(0, n);
}

// ---------- Proyección de fin de mes ----------
/**
 * Estima cuánto vas a tener a fin de mes: hoy + cobros esperados − pagos fijos que faltan − gasto variable al ritmo reciente.
 * El gasto variable excluye lo que ya cuenta como fijo (suscripciones) o como deuda, para no sumarlo dos veces.
 */
export function forecastEndOfMonth(total, txs, debts, today, recurringExpense = [], recurringIncome = []) {
  const ym = today.slice(0, 7), days = dim(ym), dom = Number(today.slice(8, 10)), left = days - dom;
  const endOfMonth = `${ym}-${String(days).padStart(2, '0')}`;
  const dues = upcomingDues(debts.filter((d) => !d.closed), today, left).filter((d) => d.date <= endOfMonth);
  const duesPay = sum(dues.filter((d) => d.direction === 'pay').map((d) => d.amount));
  const duesIn = sum(dues.filter((d) => d.direction === 'collect').map((d) => d.amount));
  const inMonth = (r) => r.nextDate > today && r.nextDate <= endOfMonth;
  const fixedKeys = new Set(recurringExpense.map((r) => r.key));
  const fixedPay = sum(recurringExpense.filter(inMonth).map((r) => r.amount));
  const incomeIn = sum(recurringIncome.filter(inMonth).map((r) => r.amount));
  const since = isoDate(new Date(Date.parse(today) - 29 * 864e5));
  const variable = sum(txs.filter((t) => t.type === 'expense' && day(t.ts) >= since && day(t.ts) <= today && t.categoryId !== 'deudas' && !fixedKeys.has(ruleKey(t.description))).map((t) => t.amount));
  const variablePerDay = variable / 30;
  const variableLeft = Math.round(variablePerDay * left);
  const projected = total + duesIn + incomeIn - duesPay - fixedPay - variableLeft;
  return { projected, daysLeft: left, duesPay, duesIn, fixedPay, incomeIn, variableLeft, variablePerDay: Math.round(variablePerDay) };
}

// ---------- Salud financiera ----------
/**
 * Puntaje 0–100 con cuatro componentes explicables: ahorro, colchón, deudas y control del gasto.
 * liquid = plata disponible en cuentas (sin inversiones); debtDue = cuotas a pagar en 30 días.
 */
export function healthScore({ txs, ym, liquid, debtDue, budgets = [] }) {
  const months = lastMonths(ym, 4).slice(0, 3).filter((m) => { const s = monthSummary(txs, m); return s.income > 0 || s.expense > 0; });
  const sums = months.map((m) => monthSummary(txs, m));
  const inc = months.length ? sum(sums.map((s) => s.income)) / months.length : 0;
  const exp = months.length ? sum(sums.map((s) => s.expense)) / months.length : 0;
  const parts = [];
  // 1) ahorro
  const rate = inc > 0 ? (inc - exp) / inc : null;
  parts.push({ key: 'ahorro', label: 'Ahorro', weight: 30,
    score: rate === null ? null : Math.round(100 * clamp01(rate / 0.2)),
    detail: rate === null ? 'Faltan ingresos para calcularlo' : `Ahorrás ${Math.round(rate * 100)}% de lo que ganás`,
    tip: rate === null || rate < 0.2 ? 'Apuntá a guardar al menos el 20% de tus ingresos apenas cobrás.' : 'Muy bien: mantené ese ritmo.' });
  // 2) colchón
  const cushion = exp > 0 ? liquid / exp : null;
  parts.push({ key: 'colchon', label: 'Colchón', weight: 30,
    score: cushion === null ? null : Math.round(100 * clamp01(cushion / 6)),
    detail: cushion === null ? 'Faltan gastos para calcularlo' : `Tenés ${cushion.toFixed(1).replace('.', ',')} meses de gastos cubiertos`,
    tip: cushion === null || cushion < 3 ? 'Armá un fondo de emergencia de 3 a 6 meses de gastos.' : cushion < 6 ? 'Vas bien: seguí hasta cubrir 6 meses.' : 'Tu colchón es sólido.' });
  // 3) deudas
  const dti = inc > 0 ? debtDue / inc : null;
  parts.push({ key: 'deudas', label: 'Deudas', weight: 20,
    score: dti === null ? null : Math.round(100 * clamp01(1 - Math.max(0, dti - 0.1) / 0.4)),
    detail: dti === null ? 'Faltan ingresos para calcularlo' : debtDue ? `Las cuotas del mes son el ${Math.round(dti * 100)}% de tus ingresos` : 'Sin cuotas a pagar este mes',
    tip: dti !== null && dti > 0.3 ? 'Tus cuotas pesan mucho: priorizá cancelar primero las de mayor interés.' : 'Mantené las cuotas por debajo del 30% de tus ingresos.' });
  // 4) control del gasto (presupuestos si hay; si no, regularidad del gasto)
  let ctl, ctlDetail, ctlTip;
  if (budgets.length) {
    const ok = budgets.filter((b) => b.status !== 'over').length;
    ctl = Math.round((100 * ok) / budgets.length); ctlDetail = `${ok} de ${budgets.length} presupuestos bajo control`;
    ctlTip = ok < budgets.length ? 'Revisá las categorías en rojo: ajustá el gasto o el límite.' : 'Estás cumpliendo todos tus presupuestos.';
  } else { ctl = null; ctlDetail = 'Sin presupuestos definidos'; ctlTip = 'Definí presupuestos por categoría para controlar mejor el gasto.'; }
  parts.push({ key: 'control', label: 'Control', weight: 20, score: ctl, detail: ctlDetail, tip: ctlTip });
  const known = parts.filter((p) => p.score !== null);
  const w = sum(known.map((p) => p.weight));
  const score = w ? Math.round(sum(known.map((p) => p.score * p.weight)) / w) : null;
  const level = score === null ? 'sin datos' : score >= 80 ? 'excelente' : score >= 60 ? 'buena' : score >= 40 ? 'a mejorar' : 'en riesgo';
  return { score, level, parts, complete: known.length === parts.length, monthsUsed: months.length };
}

// ---------- Búsqueda y filtros de movimientos ----------
/** Filtra por texto (descripción, categoría, cuenta, importe), tipo, cuenta, categoría, fechas, importes y estado. */
export function searchTxs(txs, f = {}, names = {}) {
  const q = normalize(f.q || '');
  const terms = q ? q.split(' ') : [];
  return txs.filter((t) => {
    if (f.type && f.type !== 'all' && t.type !== f.type) return false;
    if (f.status && t.status !== f.status) return false;
    if (f.accountId && t.accountId !== f.accountId && t.toAccountId !== f.accountId) return false;
    if (f.categoryId && t.categoryId !== f.categoryId) return false;
    const d = day(t.ts);
    if (f.from && d < f.from) return false;
    if (f.to && d > f.to) return false;
    if (f.min != null && t.amount < f.min) return false;
    if (f.max != null && t.amount > f.max) return false;
    if (terms.length) {
      const hay = normalize(`${t.description || ''} ${catById(t.categoryId)?.name || ''} ${names[t.accountId] || ''} ${(t.amount / 100).toString().replace('.', ',')} ${t.method || ''}`);
      if (!terms.every((w) => hay.includes(w))) return false;
    }
    return true;
  });
}
export function totalsOf(txs) {
  let income = 0, expense = 0;
  for (const t of txs) { if (t.type === 'income' && t.categoryId !== 'cobro_deuda') income += t.amount; else if (t.type === 'expense') expense += t.amount; }
  return { income, expense, net: income - expense, count: txs.length };
}
