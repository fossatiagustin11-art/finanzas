import test from 'node:test';
import assert from 'node:assert/strict';
import * as I from '../js/insights.js';

const C = (n) => Math.round(n * 100);
let n = 0;
const tx = (type, amount, ts, description = '', categoryId = 'otros', extra = {}) => ({ id: 't' + n++, type, amount: C(amount), ts, description, categoryId, accountId: 'a1', status: 'verified', ...extra });

test('presupuesto: estados ok / pace / warn / over', () => {
  const txs = [tx('expense', 90000, '2026-12-05T10:00:00Z', 'Coto', 'alimentacion'), tx('expense', 30000, '2026-12-06T10:00:00Z', 'Cine', 'entretenimiento'), tx('expense', 120000, '2026-12-07T10:00:00Z', 'Edenor', 'servicios')];
  const b = I.budgetStatus(txs, { alimentacion: C(100000), entretenimiento: C(100000), servicios: C(100000), salud: C(50000) }, '2026-12', '2026-12-10');
  const by = Object.fromEntries(b.map((x) => [x.categoryId, x]));
  assert.equal(by.alimentacion.status, 'warn');
  assert.equal(by.servicios.status, 'over');
  assert.equal(by.entretenimiento.status, 'ok'); // 30k en 10 días → ~93k proyectados: no llega al límite
});
test('presupuesto: ritmo que supera el límite se marca pace; el que no, ok', () => {
  const txs = [tx('expense', 40000, '2026-12-03T10:00:00Z', 'Cine', 'entretenimiento')];
  const b = I.budgetStatus(txs, { entretenimiento: C(100000) }, '2026-12', '2026-12-10')[0];
  assert.equal(b.status, 'pace'); assert.equal(b.projected, C(124000));
  const ok = I.budgetStatus([tx('expense', 20000, '2026-12-03T10:00:00Z', 'Cine', 'entretenimiento')], { entretenimiento: C(100000) }, '2026-12', '2026-12-10')[0];
  assert.equal(ok.status, 'ok');
  assert.equal(ok.perDayLeft, Math.floor(C(80000) / 22));
});
test('presupuesto: gastar justo el límite es advertencia, no "superado"', () => {
  const b = I.budgetStatus([tx('expense', 25000, '2026-12-03T10:00:00Z', 'YPF', 'combustible')], { combustible: C(25000) }, '2026-12', '2026-12-10')[0];
  assert.equal(b.status, 'warn'); assert.equal(b.remaining, 0);
});
test('presupuesto: las transferencias y los ingresos no cuentan', () => {
  const txs = [tx('transfer', 50000, '2026-12-02T10:00:00Z', '', 'alimentacion', { toAccountId: 'a2' }), tx('income', 50000, '2026-12-02T10:00:00Z', '', 'alimentacion')];
  assert.equal(I.budgetStatus(txs, { alimentacion: C(1000) }, '2026-12', '2026-12-10')[0].spent, 0);
});
test('sugerir presupuestos: promedio redondeado hacia arriba a $1.000', () => {
  const txs = [tx('expense', 41000, '2026-09-10T10:00:00Z', 'Coto', 'alimentacion'), tx('expense', 52500, '2026-10-10T10:00:00Z', 'Coto', 'alimentacion'), tx('expense', 47000, '2026-11-10T10:00:00Z', 'Coto', 'alimentacion'), tx('expense', 9000, '2026-11-12T10:00:00Z', 'x', 'salud')];
  const s = I.suggestBudgets(txs, '2026-12');
  assert.equal(s.alimentacion, C(47000)); assert.equal(s.salud, undefined);
});

function monthly(desc, amount, start = '2026-06-05', count = 6, cat = 'servicios', type = 'expense') {
  return Array.from({ length: count }, (_, i) => { const d = new Date(Date.parse(start + 'T12:00:00Z')); d.setUTCMonth(d.getUTCMonth() + i); return tx(type, amount, d.toISOString(), desc, cat); });
}
test('recurrentes: detecta suscripción mensual y calcula costo mensual y próxima fecha', () => {
  const r = I.detectRecurring(monthly('Netflix', 8000), '2026-12-08');
  assert.equal(r.length, 1); assert.equal(r[0].interval, 30); assert.equal(r[0].monthlyCost, C(8000)); assert.equal(r[0].nextDate, '2026-12-05'); assert.equal(r[0].late, true);
});
test('recurrentes: ignora gastos de monto variable (supermercado) y los que dejaron de repetirse', () => {
  const sup = [10, 24, 3, 18, 31, 45].map((d, i) => tx('expense', 5000 + i * 7000, `2026-${String(7 + Math.floor(i / 1)).padStart(2, '0')}-1${i}T10:00:00Z`.replace(/^2026-1[3-9]/, '2026-12'), 'Coto', 'alimentacion'));
  assert.equal(I.detectRecurring(sup, '2026-12-20').length, 0);
  assert.equal(I.detectRecurring(monthly('Spotify', 3000, '2026-01-05', 4), '2026-12-08').length, 0);
});
test('recurrentes: gasto de categoría variable (súper, salidas) solo es fijo si el importe es casi idéntico', () => {
  const varied = monthly('Carrefour', 50000, '2026-06-09', 6, 'alimentacion'); varied.forEach((t, i) => { t.amount = C(50000 + [0, 9000, -7000, 12000, -10000, 6000][i]); });
  assert.equal(I.detectRecurring(varied, '2026-12-08').length, 0);
  assert.equal(I.detectRecurring(monthly('Gimnasio', 30000, '2026-06-09', 6, 'entretenimiento'), '2026-12-08').length, 1);
});
test('recurrentes: detecta aumento de precio y sueldo mensual (ingresos)', () => {
  const m = monthly('Netflix', 8000); m[m.length - 1].amount = C(9600);
  assert.ok(Math.abs(I.detectRecurring(m, '2026-12-08')[0].change - 0.2) < 1e-9);
  const s = I.detectRecurring(monthly('Sueldo Acme', 900000, '2026-07-01', 6, 'sueldo', 'income'), '2026-12-08', 'income');
  assert.equal(s.length, 1); assert.equal(s[0].amount, C(900000));
});
test('recurrentes: semanal y anual', () => {
  const w = Array.from({ length: 5 }, (_, i) => tx('expense', 2500, new Date(Date.parse('2026-11-02T12:00:00Z') + i * 7 * 864e5).toISOString(), 'Club futbol', 'entretenimiento'));
  assert.equal(I.detectRecurring(w, '2026-12-08')[0].interval, 7);
  const y = [tx('expense', 90000, '2024-03-10T10:00:00Z', 'Seguro auto', 'seguros'), tx('expense', 95000, '2025-03-10T10:00:00Z', 'Seguro auto', 'seguros'), tx('expense', 99000, '2026-03-10T10:00:00Z', 'Seguro auto', 'seguros')];
  const r = I.detectRecurring(y, '2026-12-08'); assert.equal(r[0].interval, 365); assert.equal(r[0].monthlyCost, Math.round(C(95000) * 30.44 / 365));
});

test('informes: participación por categoría y comparación con el mes anterior', () => {
  const txs = [tx('expense', 300, '2026-12-02T10:00:00Z', 'a', 'alimentacion'), tx('expense', 100, '2026-12-03T10:00:00Z', 'b', 'servicios'), tx('expense', 200, '2026-11-03T10:00:00Z', 'b', 'alimentacion'), tx('income', 1000, '2026-12-01T10:00:00Z', 's', 'sueldo')];
  const sh = I.categoryShares(txs, '2026-12'); assert.equal(sh[0].categoryId, 'alimentacion'); assert.equal(sh[0].share, 0.75);
  const c = I.compareMonths(txs, '2026-12'); assert.equal(c.prevYm, '2026-11'); assert.equal(c.expenseChange, 1); assert.equal(c.movers[0].categoryId, 'alimentacion'); assert.equal(c.incomeChange, null);
  assert.equal(I.savingsRate({ income: 1000, expense: 400 }), 0.6); assert.equal(I.savingsRate({ income: 0, expense: 5 }), null);
});
test('patrimonio por mes: inicial + movimientos hasta fin de cada mes', () => {
  const acc = [{ id: 'a1', initialBalance: C(1000) }, { id: 'a2', initialBalance: 0 }];
  const txs = [tx('income', 500, '2026-11-10T10:00:00Z'), tx('expense', 200, '2026-12-02T10:00:00Z'), tx('transfer', 100, '2026-12-03T10:00:00Z', '', null, { toAccountId: 'a2' })];
  assert.deepEqual(I.netWorthSeries(acc, txs, ['2026-10', '2026-11', '2026-12']).map((x) => x.total), [C(1000), C(1500), C(1300)]);
});
test('top comercios agrupa por concepto', () => {
  const txs = [tx('expense', 100, '2026-12-02T10:00:00Z', 'Compra en Coto'), tx('expense', 50, '2026-12-03T10:00:00Z', 'Coto'), tx('expense', 80, '2026-12-03T10:00:00Z', 'YPF')];
  const t = I.topMerchants(txs, '2026-12'); assert.equal(t[0].amount, C(150)); assert.equal(t[0].count, 2);
});

test('proyección: suma cobros, resta cuotas, fijos y gasto variable sin duplicar', () => {
  const rec = I.detectRecurring(monthly('Netflix', 8000, '2026-07-20', 5), '2026-12-10'); // último 20/11 → próxima 20/12
  const debts = [{ id: 'd1', kind: 'installment', name: 'Cuota moto', principal: C(100000), installmentAmount: C(25000), installmentsTotal: 4, dueDate: '2026-12-15', payments: [] }];
  const txs = [tx('expense', 30000, '2026-12-01T10:00:00Z', 'Coto', 'alimentacion'), ...monthly('Netflix', 8000, '2026-07-20', 5)];
  const f = I.forecastEndOfMonth(C(500000), txs, debts, '2026-12-10', rec, []);
  assert.equal(f.daysLeft, 21); assert.equal(f.duesPay, C(25000)); assert.equal(f.fixedPay, C(8000));
  assert.equal(f.variablePerDay, Math.round(C(30000) / 30)); // Netflix no entra en el variable
  assert.equal(f.projected, C(500000) - C(25000) - C(8000) - C(21000));
});

test('salud financiera: perfil sano vs. en riesgo y componentes sin datos', () => {
  const healthy = []; for (const m of ['2026-09', '2026-10', '2026-11']) { healthy.push(tx('income', 1000000, `${m}-01T10:00:00Z`, '', 'sueldo'), tx('expense', 600000, `${m}-10T10:00:00Z`, 'x', 'alimentacion')); }
  const a = I.healthScore({ txs: healthy, ym: '2026-12', liquid: C(4000000), debtDue: 0, budgets: [{ status: 'ok' }, { status: 'ok' }] });
  assert.ok(a.score >= 85, 'score ' + a.score); assert.equal(a.level, 'excelente'); assert.equal(a.complete, true);
  const risky = []; for (const m of ['2026-09', '2026-10', '2026-11']) { risky.push(tx('income', 500000, `${m}-01T10:00:00Z`, '', 'sueldo'), tx('expense', 600000, `${m}-10T10:00:00Z`, 'x', 'alimentacion')); }
  const b = I.healthScore({ txs: risky, ym: '2026-12', liquid: C(100000), debtDue: C(300000), budgets: [{ status: 'over' }] });
  assert.ok(b.score < 20, 'score ' + b.score); assert.equal(b.level, 'en riesgo');
  const empty = I.healthScore({ txs: [], ym: '2026-12', liquid: 0, debtDue: 0 });
  assert.equal(empty.score, null); assert.equal(empty.level, 'sin datos');
});

test('búsqueda: texto sin tildes, cuenta, categoría, fechas, importes', () => {
  const txs = [tx('expense', 1500, '2026-12-02T10:00:00Z', 'Farmacia Café Martínez', 'salud', { accountId: 'a2' }), tx('expense', 25000, '2026-11-20T10:00:00Z', 'Coto', 'alimentacion'), tx('income', 900, '2026-12-05T10:00:00Z', 'Sueldo', 'sueldo')];
  const names = { a1: 'Galicia', a2: 'Mercado Pago' };
  assert.equal(I.searchTxs(txs, { q: 'cafe martinez' }, names).length, 1);
  assert.equal(I.searchTxs(txs, { q: 'mercado pago' }, names).length, 1);
  assert.equal(I.searchTxs(txs, { q: 'salud' }, names).length, 1);
  assert.equal(I.searchTxs(txs, { from: '2026-12-01', to: '2026-12-31' }, names).length, 2);
  assert.equal(I.searchTxs(txs, { min: C(10000) }, names).length, 1);
  assert.equal(I.searchTxs(txs, { type: 'income' }, names).length, 1);
  assert.equal(I.searchTxs(txs, { q: '25000' }, names).length, 1);
  const t = I.totalsOf(txs); assert.equal(t.expense, C(26500)); assert.equal(t.income, C(900));
});

import * as E from '../js/engine.js';
test('monedas: saldo en dólares, transferencia con monto recibido y total en pesos', () => {
  const accs = [{ id: 'a1', initialBalance: C(100000), currency: 'ARS' }, { id: 'u1', initialBalance: C(500), currency: 'USD' }];
  const txs = [tx('transfer', 150000, '2026-12-02T10:00:00Z', '', null, { toAccountId: 'u1', toAmount: C(100) })];
  const b = E.balances(accs, txs);
  assert.equal(b.a1, C(100000) - C(150000)); assert.equal(b.u1, C(600));
  assert.equal(I.totalArs(accs, b, 1500), C(-50000) + C(600) * 1500);
  assert.equal(I.totalArs(accs, b, 0), C(-50000)); // sin cotización los dólares no suman (no se inventa un valor)
});
test('monedas: movimientos de cuentas en dólares se convierten a pesos para informes', () => {
  const accs = [{ id: 'a1', currency: 'ARS' }, { id: 'u1', currency: 'USD' }];
  const txs = [tx('expense', 10, '2026-12-02T10:00:00Z', 'Netflix US', 'servicios', { accountId: 'u1' }), tx('expense', 1000, '2026-12-02T10:00:00Z', 'Coto', 'alimentacion')];
  const conv = I.convertTxs(txs, accs, 1500);
  assert.equal(conv[0].amount, C(10) * 1500); assert.equal(conv[0].native, C(10)); assert.equal(conv[1].amount, C(1000));
  assert.equal(E.monthSummary(conv, '2026-12').expense, C(15000) + C(1000));
  assert.equal(txs[0].amount, C(10)); // no muta el original
});
test('monedas: patrimonio mensual convierte las cuentas en dólares', () => {
  const accs = [{ id: 'u1', initialBalance: C(100), currency: 'USD' }];
  assert.deepEqual(I.netWorthSeries(accs, [], ['2026-12'], 1200).map((x) => x.total), [C(100) * 1200]);
});
