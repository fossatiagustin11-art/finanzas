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
