// Motor financiero: funciones puras (sin DOM ni base de datos). Dinero en centavos enteros.

export const CATEGORIES = [
  { id: 'alimentacion', name: 'Alimentación', icon: '🛒', kind: 'expense' },
  { id: 'combustible', name: 'Combustible', icon: '⛽', kind: 'expense' },
  { id: 'transporte', name: 'Transporte', icon: '🚌', kind: 'expense' },
  { id: 'servicios', name: 'Servicios', icon: '💡', kind: 'expense' },
  { id: 'salud', name: 'Salud', icon: '💊', kind: 'expense' },
  { id: 'trabajo', name: 'Trabajo', icon: '💼', kind: 'expense' },
  { id: 'estudios', name: 'Estudios', icon: '📚', kind: 'expense' },
  { id: 'entretenimiento', name: 'Entretenimiento', icon: '🎬', kind: 'expense' },
  { id: 'seguros', name: 'Seguros', icon: '🛡️', kind: 'expense' },
  { id: 'impuestos', name: 'Impuestos y monotributo', icon: '🧾', kind: 'expense' },
  { id: 'deudas', name: 'Deudas y cuotas', icon: '💳', kind: 'expense' },
  { id: 'compras', name: 'Compras personales', icon: '🛍️', kind: 'expense' },
  { id: 'otros', name: 'Otros', icon: '📦', kind: 'expense' },
  { id: 'sueldo', name: 'Sueldo', icon: '🏢', kind: 'income' },
  { id: 'extra', name: 'Trabajos adicionales', icon: '🛠️', kind: 'income' },
  { id: 'transf_recibida', name: 'Transferencias recibidas', icon: '📥', kind: 'income' },
  { id: 'ocasional', name: 'Ingresos ocasionales', icon: '🎁', kind: 'income' },
  { id: 'otros_ingresos', name: 'Otros ingresos', icon: '➕', kind: 'income' },
  { id: 'rendimientos', name: 'Rendimientos de inversión', icon: '📈', kind: 'income' },
  { id: 'cobro_deuda', name: 'Cobro de deuda (no es ingreso)', icon: '🤝', kind: 'income' },
];
export const catById = (id) => CATEGORIES.find((c) => c.id === id);

// Palabras clave integradas (se comparan sobre texto normalizado, sin tildes).
const BUILTIN_RULES = [
  ['combustible', ['ypf', 'shell', 'axion', 'puma energy', 'estacion de servicio', 'est serv', 'nafta', 'gnc', 'combustible', 'petrobras']],
  ['alimentacion', ['carrefour', 'coto', 'disco', 'jumbo', 'dia %', 'supermercado', 'super ', 'verduleria', 'carniceria', 'panaderia', 'almacen', 'kiosco', 'rappi', 'pedidosya', 'mcdonald', 'burger', 'restaurante', 'cafe', 'la anonima', 'changomas', 'walmart']],
  ['transporte', ['sube', 'uber', 'cabify', 'didi', 'peaje', 'autopista', 'estacionamiento', 'colectivo', 'subte', 'tren ']],
  ['servicios', ['edenor', 'edesur', 'metrogas', 'aysa', 'telecentro', 'fibertel', 'movistar', 'claro', 'personal flow', 'internet', 'luz ', 'gas ', 'agua ', 'expensas', 'abl', 'netflix', 'spotify']],
  ['salud', ['farmacia', 'farmacity', 'medico', 'osde', 'swiss medical', 'galeno', 'obra social', 'clinica', 'hospital', 'dentista', 'laboratorio']],
  ['estudios', ['universidad', 'facultad', 'curso', 'udemy', 'colegio', 'libreria', 'cuota colegio']],
  ['entretenimiento', ['cine', 'hoyts', 'steam', 'playstation', 'disney', 'hbo', 'youtube premium', 'cinemark', 'teatro', 'bar ', 'boliche']],
  ['seguros', ['seguro', 'sancor', 'zurich', 'federacion patronal', 'la caja', 'rio uruguay seguros', 'mapfre', 'allianz']],
  ['impuestos', ['afip', 'arca', 'monotributo', 'arba', 'agip', 'rentas', 'impuesto', 'patente', 'iibb']],
  ['deudas', ['cuota', 'prestamo', 'visa', 'mastercard', 'tarjeta', 'resumen tarjeta', 'naranja', 'cuotas']],
  ['compras', ['mercado libre', 'mercadolibre', 'amazon', 'shein', 'zara', 'falabella', 'garbarino', 'fravega', 'compra']],
  ['trabajo', ['herramienta', 'ferreteria', 'insumo', 'sodimac', 'easy ']],
];
const BUILTIN_INCOME = [
  ['sueldo', ['sueldo', 'haberes', 'salario', 'liquidacion', 'nomina', 'remuneracion']],
  ['extra', ['honorarios', 'trabajo', 'servicio prestado', 'factura', 'changa']],
];

export function normalize(s = '') {
  return String(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9% ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Parseo de importes argentinos: "1.234,56", "$ 1234.5", "-500" -> centavos (siempre positivo). */
export function parseMoney(input) {
  if (typeof input === 'number') return Math.round(Math.abs(input) * 100);
  let s = String(input ?? '').replace(/[^\d.,-]/g, '');
  if (!s) return NaN;
  const lastComma = s.lastIndexOf(','), lastDot = s.lastIndexOf('.');
  if (lastComma > -1 && lastDot > -1) {
    const dec = lastComma > lastDot ? ',' : '.';
    const th = dec === ',' ? '.' : ',';
    s = s.split(th).join('').replace(dec, '.');
  } else if (lastComma > -1) {
    s = /,\d{1,2}$/.test(s) ? s.replace(',', '.') : s.replace(/,/g, '');
  } else if (lastDot > -1) {
    // "1.234" => miles; "12.5" => decimal
    if (!/\.\d{1,2}$/.test(s)) s = s.replace(/\./g, '');
  }
  const n = parseFloat(s);
  return Number.isFinite(n) ? Math.round(Math.abs(n) * 100) : NaN;
}

/**
 * Clasifica un movimiento. userRules: [{keyword, categoryId}] aprendidas de tus correcciones.
 * settings.employers: nombres de empleadores para detectar sueldo.
 * Devuelve {categoryId, confidence 0..1, reason}.
 */
export function categorize({ description = '', type }, userRules = [], settings = {}) {
  const text = normalize(description);
  if (!text) return { categoryId: type === 'income' ? 'otros_ingresos' : 'otros', confidence: 0, reason: 'sin descripción' };

  for (const r of userRules) {
    const k = normalize(r.keyword);
    if (k && text.includes(k)) return { categoryId: r.categoryId, confidence: 0.95, reason: `regla aprendida "${r.keyword}"` };
  }
  if (type === 'income') {
    for (const e of settings.employers || []) {
      const k = normalize(e);
      if (k && text.includes(k)) return { categoryId: 'sueldo', confidence: 0.9, reason: `empleador "${e}"` };
    }
    for (const [cat, kws] of BUILTIN_INCOME) {
      const kw = kws.find((k) => text.includes(k));
      if (kw) return { categoryId: cat, confidence: 0.7, reason: `palabra "${kw}"` };
    }
    if (/rendimiento|intereses ganados/.test(text)) return { categoryId: 'rendimientos', confidence: 0.9, reason: 'rendimiento' };
    if (/transfer|recibid|cvu|cbu/.test(text)) return { categoryId: 'transf_recibida', confidence: 0.55, reason: 'transferencia recibida' };
    return { categoryId: 'otros_ingresos', confidence: 0.2, reason: 'sin coincidencias' };
  }
  for (const [cat, kws] of BUILTIN_RULES) {
    const kw = kws.find((k) => text.includes(k.replace('%', '').trim()) && k.trim().length > 2);
    if (kw) return { categoryId: cat, confidence: 0.8, reason: `palabra "${kw.trim()}"` };
  }
  return { categoryId: 'otros', confidence: 0.2, reason: 'sin coincidencias' };
}

export const CONFIDENCE_THRESHOLD = 0.6;

/** Duplicados: mismo tipo/importe/cuenta y (misma referencia externa, o ≤ windowMin minutos, o mismo día + descripción similar). */
export function findDuplicates(tx, existing, windowMin = 10) {
  const t = new Date(tx.ts).getTime();
  return existing.filter((e) => {
    if (e.id === tx.id) return false;
    if (e.type !== tx.type || e.amount !== tx.amount || e.accountId !== tx.accountId) return false;
    if (tx.externalId && e.externalId && tx.externalId === e.externalId) return true;
    const dt = Math.abs(new Date(e.ts).getTime() - t) / 60000;
    if (dt <= windowMin) return true;
    const sameDay = e.ts.slice(0, 10) === tx.ts.slice(0, 10);
    return sameDay && normalize(e.description) !== '' && normalize(e.description) === normalize(tx.description);
  });
}

/**
 * Detecta posibles transferencias entre cuentas propias: un egreso en A y un ingreso en B
 * del mismo importe en menos de `hours` horas. Devuelve pares [egreso, ingreso].
 */
export function suggestTransferPairs(txs, hours = 24) {
  const outs = txs.filter((t) => t.type === 'expense');
  const ins = txs.filter((t) => t.type === 'income');
  const used = new Set(), pairs = [];
  for (const o of outs.sort((a, b) => a.ts.localeCompare(b.ts))) {
    const cand = ins
      .filter((i) => !used.has(i.id) && i.amount === o.amount && i.accountId !== o.accountId &&
        Math.abs(new Date(i.ts) - new Date(o.ts)) <= hours * 3600e3)
      .sort((a, b) => Math.abs(new Date(a.ts) - new Date(o.ts)) - Math.abs(new Date(b.ts) - new Date(o.ts)))[0];
    if (cand) { used.add(cand.id); pairs.push([o, cand]); }
  }
  return pairs;
}

/** Saldo por cuenta = saldo inicial + ingresos - egresos + transferencias entrantes - salientes. */
export function balances(accounts, txs) {
  const b = Object.fromEntries(accounts.map((a) => [a.id, a.initialBalance || 0]));
  for (const t of txs) {
    if (t.type === 'income' && t.accountId in b) b[t.accountId] += t.amount;
    else if (t.type === 'expense' && t.accountId in b) b[t.accountId] -= t.amount;
    else if (t.type === 'transfer') {
      if (t.accountId in b) b[t.accountId] -= t.amount;
      if (t.toAccountId in b) b[t.toAccountId] += (t.toAmount ?? t.amount); // toAmount: lo recibido si la otra cuenta es de otra moneda
    }
  }
  return b;
}

export const monthKey = (iso) => iso.slice(0, 7);

/** Resumen de un mes (YYYY-MM). Las transferencias propias NO cuentan como ingreso ni gasto. */
export function monthSummary(txs, ym) {
  let income = 0, expense = 0;
  const byCat = {}, incByCat = {};
  for (const t of txs) {
    if (monthKey(t.ts) !== ym) continue;
    if (t.type === 'income' && t.categoryId === 'cobro_deuda') continue; // recuperar plata prestada no es ganar plata
    if (t.type === 'income') { income += t.amount; incByCat[t.categoryId] = (incByCat[t.categoryId] || 0) + t.amount; }
    else if (t.type === 'expense') { expense += t.amount; byCat[t.categoryId] = (byCat[t.categoryId] || 0) + t.amount; }
  }
  return { income, expense, balance: income - expense, byCat, incByCat };
}

export function lastMonths(ym, n) {
  const [y, m] = ym.split('-').map(Number);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - (n - 1 - i), 1));
    return d.toISOString().slice(0, 7);
  });
}

/** Gasto promedio diario / semanal / mensual proyectado y gasto de hoy / últimos 7 días. */
export function spendingRates(txs, now = new Date()) {
  const day = now.toISOString().slice(0, 10);
  const ym = day.slice(0, 7);
  const exp = txs.filter((t) => t.type === 'expense');
  const today = exp.filter((t) => t.ts.slice(0, 10) === day).reduce((s, t) => s + t.amount, 0);
  const since = new Date(now.getTime() - 6 * 864e5).toISOString().slice(0, 10);
  const week = exp.filter((t) => t.ts.slice(0, 10) >= since && t.ts.slice(0, 10) <= day).reduce((s, t) => s + t.amount, 0);
  const month = exp.filter((t) => monthKey(t.ts) === ym).reduce((s, t) => s + t.amount, 0);
  const dom = now.getUTCDate();
  const dim = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
  const perDay = month / dom;
  return { today, week, month, perDay, perWeek: perDay * 7, projectedMonth: perDay * dim };
}

/** Categorías que subieron mucho frente al promedio de los meses previos. */
export function overspendingCategories(txs, ym, lookback = 3, factor = 1.3) {
  const cur = monthSummary(txs, ym).byCat;
  const prev = lastMonths(ym, lookback + 1).slice(0, lookback).map((m) => monthSummary(txs, m).byCat);
  const out = [];
  for (const [cat, amt] of Object.entries(cur)) {
    const vals = prev.map((p) => p[cat] || 0).filter((v) => v > 0);
    if (!vals.length) continue;
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    if (amt > avg * factor && amt - avg > 100 * 100) out.push({ categoryId: cat, amount: amt, average: avg, ratio: amt / avg });
  }
  return out.sort((a, b) => b.ratio - a.ratio);
}

// ================= Etapa 2: deudas, vencimientos, ahorros =================
export const DEBT_KINDS = {
  owe: { name: 'Debo', icon: '📤', dir: 'pay' },
  owed: { name: 'Me deben', icon: '📥', dir: 'collect' },
  card: { name: 'Tarjeta de crédito', icon: '💳', dir: 'pay' },
  installment: { name: 'Cuotas / préstamo', icon: '🧮', dir: 'pay' },
};
const pad = (n) => String(n).padStart(2, '0');
export const isoDate = (d) => d.toISOString().slice(0, 10);

/** Suma meses a 'YYYY-MM-DD' ajustando el día al fin de mes (31 ene + 1 mes = 28/29 feb). */
export function addMonths(date, n) {
  const [y, m, d] = date.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1 + n, 1));
  const dim = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return `${first.getUTCFullYear()}-${pad(first.getUTCMonth() + 1)}-${pad(Math.min(d, dim))}`;
}
export const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

export const debtPaid = (d) => (d.payments || []).reduce((s, p) => s + p.amount, 0);
export const debtRemaining = (d) => Math.max(0, d.principal - debtPaid(d));
export const debtMonthlyInterest = (d) => Math.round(debtRemaining(d) * (d.rate || 0) / 100);
const isInstallments = (d) => d.installmentAmount > 0 && d.installmentsTotal > 0 && d.dueDate;

/** Todas las cuotas/vencimientos pendientes de una deuda hasta `toDate`. */
export function debtDues(d, toDate) {
  if (d.closed || debtRemaining(d) <= 0 || !d.dueDate) return [];
  const dir = DEBT_KINDS[d.kind]?.dir || 'pay';
  const base = { debtId: d.id, name: d.name, direction: dir, kind: d.kind };
  if (!isInstallments(d)) return [{ ...base, date: d.dueDate, amount: debtRemaining(d) }];
  const out = [];
  let left = debtRemaining(d);
  const paidCount = Math.floor(debtPaid(d) / d.installmentAmount);
  for (let i = paidCount; i < d.installmentsTotal && left > 0; i++) {
    const date = addMonths(d.dueDate, i);
    const amount = Math.min(d.installmentAmount, left);
    left -= amount;
    if (date > toDate && out.length) break;
    out.push({ ...base, date, amount, n: i + 1, of: d.installmentsTotal });
    if (date > toDate) break;
  }
  return out;
}

/** Vencimientos de los próximos `days` días (más el próximo atrasado de cada deuda). */
export function upcomingDues(debts, today, days = 30) {
  const to = isoDate(new Date(Date.parse(today) + days * 864e5));
  const out = [];
  for (const d of debts) for (const due of debtDues(d, to)) {
    if (due.date <= to) out.push({ ...due, overdue: due.date < today, inDays: daysBetween(today, due.date) });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export function goalSaved(g) { return (g.contributions || []).reduce((s, c) => s + c.amount, 0); }
/** Progreso y cuánto ahorrar por semana/mes para llegar a la fecha objetivo. */
export function goalProgress(g, today) {
  const saved = goalSaved(g), remaining = Math.max(0, g.target - saved);
  const pct = g.target ? Math.min(100, (saved / g.target) * 100) : 0;
  let perWeek = null, perMonth = null, daysLeft = null;
  if (g.deadline && remaining > 0) {
    daysLeft = daysBetween(today, g.deadline);
    const weeks = Math.max(1, Math.ceil(daysLeft / 7));
    perWeek = Math.ceil(remaining / weeks);
    perMonth = Math.ceil(remaining / Math.max(1, daysLeft / 30.44));
  }
  return { saved, remaining, pct, perWeek, perMonth, daysLeft, done: remaining === 0 };
}

/**
 * Disponible real = total en cuentas − ahorrado en objetivos − comprometido (a pagar en 30 días, incluye atrasado).
 */
export function availability(totalCents, goals, debts, today, days = 30) {
  const saved = goals.reduce((s, g) => s + goalSaved(g), 0);
  const dues = upcomingDues(debts, today, days);
  const committed = dues.filter((d) => d.direction === 'pay').reduce((s, d) => s + d.amount, 0);
  const toCollect = dues.filter((d) => d.direction === 'collect').reduce((s, d) => s + d.amount, 0);
  return { total: totalCents, saved, committed, toCollect, available: totalCents - saved - committed };
}
export function debtTotals(debts) {
  let owe = 0, owed = 0;
  for (const d of debts) { if (d.closed) continue; (DEBT_KINDS[d.kind]?.dir === 'collect' ? (owed += debtRemaining(d)) : (owe += debtRemaining(d))); }
  return { owe, owed };
}

/** Archivo .ics con avisos (1 día antes y el mismo día) para importar al Calendario del iPhone. */
export function duesToICS(dues) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const ev = dues.map((d) => {
    const day = d.date.replace(/-/g, '');
    const next = isoDate(new Date(Date.parse(d.date) + 864e5)).replace(/-/g, '');
    const label = `${d.direction === 'pay' ? 'Pagar' : 'Cobrar'}: ${d.name}${d.n ? ` (cuota ${d.n}/${d.of})` : ''}`;
    return ['BEGIN:VEVENT', `UID:${d.debtId}-${day}-${d.n || 0}@finanzas`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${day}`, `DTEND;VALUE=DATE:${next}`,
      `SUMMARY:${label.replace(/[,;\\]/g, ' ')}`, `DESCRIPTION:Monto $${Math.round(d.amount / 100)}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Vencimiento mañana', 'TRIGGER:-P1D', 'END:VALARM',
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Vence hoy', 'TRIGGER:PT9H', 'END:VALARM', 'END:VEVENT'].join('\r\n');
  });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Finanzas//ES', 'CALSCALE:GREGORIAN', ...ev, 'END:VCALENDAR'].join('\r\n');
}

/** Clave para aprender reglas: el comercio/persona, sin prefijos genéricos como "Compra en" o "Transferencia a". */
export function ruleKey(description = '') {
  let t = normalize(description)
    .replace(/^(transferencia( enviada| recibida)?( a| de)?( terceros)?|compra en|pago (a|en|de)|debito (a|en)|pago)\s*/, '')
    .trim();
  return t.split(' ').slice(0, 2).join(' ');
}
