import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';

test('parseMoney formatos argentinos', () => {
  assert.equal(E.parseMoney('1.234,56'), 123456);
  assert.equal(E.parseMoney('$ 1234.5'), 123450);
  assert.equal(E.parseMoney('12.500'), 1250000);
  assert.equal(E.parseMoney('-500'), 50000);
  assert.equal(E.parseMoney('1,234.56'), 123456);
  assert.equal(E.parseMoney('4500,5'), 450050);
  assert.ok(Number.isNaN(E.parseMoney('abc')));
});

test('categoriza combustible, empleador y duda', () => {
  assert.equal(E.categorize({ description: 'YPF Estación de Servicio Ruta 9', type: 'expense' }).categoryId, 'combustible');
  assert.equal(E.categorize({ description: 'Pago Carrefour', type: 'expense' }).categoryId, 'alimentacion');
  const s = { employers: ['Acme SA'] };
  const r = E.categorize({ description: 'Transferencia de ACME S.A.', type: 'income' }, [], { employers: ['Acme S.A.'] });
  assert.equal(r.categoryId, 'sueldo');
  assert.ok(E.categorize({ description: 'Pago xyz', type: 'expense' }).confidence < E.CONFIDENCE_THRESHOLD);
  assert.equal(E.categorize({ description: 'Pago xyz', type: 'expense' }, [{ keyword: 'xyz', categoryId: 'salud' }]).categoryId, 'salud');
  assert.equal(s.employers.length, 1);
});

const base = { type: 'expense', amount: 500000, accountId: 'a1', description: 'YPF', ts: '2026-12-01T10:00:00.000Z' };
test('duplicados', () => {
  assert.equal(E.findDuplicates({ ...base, id: 'n', ts: '2026-12-01T10:05:00.000Z' }, [{ ...base, id: 'x' }]).length, 1);
  assert.equal(E.findDuplicates({ ...base, id: 'n', ts: '2026-12-01T20:00:00.000Z', description: 'Otra' }, [{ ...base, id: 'x' }]).length, 0);
  assert.equal(E.findDuplicates({ ...base, id: 'n', amount: 1 }, [{ ...base, id: 'x' }]).length, 0);
  assert.equal(E.findDuplicates({ ...base, id: 'n', ts: '2026-12-05T00:00:00.000Z', externalId: 'Z' }, [{ ...base, id: 'x', externalId: 'Z' }]).length, 1);
});

test('transferencias propias no cuentan como ingreso/gasto y saldos cuadran', () => {
  const accounts = [{ id: 'mp', initialBalance: 0 }, { id: 'gal', initialBalance: 100000 }];
  const txs = [
    { id: '1', type: 'income', amount: 1000000, accountId: 'gal', categoryId: 'sueldo', ts: '2026-12-01T10:00:00Z' },
    { id: '2', type: 'transfer', amount: 300000, accountId: 'gal', toAccountId: 'mp', ts: '2026-12-02T10:00:00Z' },
    { id: '3', type: 'expense', amount: 50000, accountId: 'mp', categoryId: 'combustible', ts: '2026-12-03T10:00:00Z' },
  ];
  const b = E.balances(accounts, txs);
  assert.equal(b.gal, 800000); assert.equal(b.mp, 250000);
  const m = E.monthSummary(txs, '2026-12');
  assert.equal(m.income, 1000000); assert.equal(m.expense, 50000);
});

test('sugiere pares de transferencia', () => {
  const pairs = E.suggestTransferPairs([
    { id: 'o', type: 'expense', amount: 100, accountId: 'gal', ts: '2026-12-01T10:00:00Z' },
    { id: 'i', type: 'income', amount: 100, accountId: 'mp', ts: '2026-12-01T10:02:00Z' },
    { id: 'j', type: 'income', amount: 100, accountId: 'gal', ts: '2026-12-01T10:02:00Z' },
  ]);
  assert.equal(pairs.length, 1); assert.equal(pairs[0][1].id, 'i');
});

test('meses y gasto excesivo', () => {
  assert.deepEqual(E.lastMonths('2026-02', 3), ['2025-12', '2026-01', '2026-02']);
  const mk = (ym, amt) => ({ id: ym, type: 'expense', amount: amt, categoryId: 'combustible', accountId: 'a', ts: ym + '-10T10:00:00Z' });
  const o = E.overspendingCategories([mk('2026-09', 1e6), mk('2026-10', 1e6), mk('2026-11', 1e6), mk('2026-12', 2e6)], '2026-12');
  assert.equal(o[0].categoryId, 'combustible');
});

test('cobro de deuda no cuenta como ingreso', () => {
  const m = E.monthSummary([{ id: 'a', type: 'income', amount: 500, categoryId: 'cobro_deuda', ts: '2026-12-01T00:00:00Z' }, { id: 'b', type: 'income', amount: 700, categoryId: 'sueldo', ts: '2026-12-01T00:00:00Z' }], '2026-12');
  assert.equal(m.income, 700);
});
test('addMonths ajusta fin de mes', () => {
  assert.equal(E.addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(E.addMonths('2026-11-15', 3), '2027-02-15');
});
test('cuotas: próxima cuota, restante e intereses', () => {
  const d = { id: 'd', kind: 'installment', name: 'Heladera', principal: 600000, rate: 5, dueDate: '2026-12-15', installmentAmount: 100000, installmentsTotal: 6, payments: [{ amount: 200000 }] };
  assert.equal(E.debtRemaining(d), 400000);
  assert.equal(E.debtMonthlyInterest(d), 20000);
  const dues = E.upcomingDues([d], '2026-12-10', 120);
  assert.equal(dues[0].date, '2027-02-15'); assert.equal(dues[0].n, 3);
  assert.equal(dues.length, 2);
  assert.equal(E.upcomingDues([d], '2027-02-20', 30)[0].overdue, true);
});
test('deuda simple, atrasada y cerrada', () => {
  const d = { id: 'x', kind: 'owe', name: 'Juan', principal: 50000, dueDate: '2026-12-01', payments: [] };
  assert.equal(E.upcomingDues([d], '2026-12-10')[0].overdue, true);
  assert.equal(E.upcomingDues([{ ...d, payments: [{ amount: 50000 }] }], '2026-12-10').length, 0);
});
test('ahorro: por semana/mes y disponible real', () => {
  const g = { target: 1000000, deadline: '2027-01-07', contributions: [{ amount: 300000 }] };
  const p = E.goalProgress(g, '2026-12-10');
  assert.equal(p.remaining, 700000); assert.equal(p.perWeek, 175000); assert.equal(p.pct, 30);
  const debts = [{ id: 'a', kind: 'owe', name: 'Luz', principal: 80000, dueDate: '2026-12-20', payments: [] }, { id: 'b', kind: 'owed', name: 'Ana', principal: 50000, dueDate: '2026-12-22', payments: [] }];
  const a = E.availability(2000000, [g], debts, '2026-12-10');
  assert.equal(a.saved, 300000); assert.equal(a.committed, 80000); assert.equal(a.toCollect, 50000); assert.equal(a.available, 1620000);
  assert.equal(E.debtTotals(debts).owe, 80000); assert.equal(E.debtTotals(debts).owed, 50000);
});
test('ics', () => {
  const ics = E.duesToICS(E.upcomingDues([{ id: 'a', kind: 'owe', name: 'Luz', principal: 80000, dueDate: '2026-12-20', payments: [] }], '2026-12-10'));
  assert.match(ics, /DTSTART;VALUE=DATE:20261220/); assert.match(ics, /TRIGGER:-P1D/); assert.match(ics, /BEGIN:VCALENDAR/);
});
