// Fixtures con datos INVENTADOS (el repositorio es público).
import test from 'node:test'; import assert from 'node:assert/strict';
import * as S from '../js/scan.js'; import * as E from '../js/engine.js';

const GALICIA_LIST = `11:43 ul
< Movimientos
Transf. ctas propias -$150.000,00
09/12/26
Transferencia a terceros

-$10.000,00
09/12/26
Transferencia a terceros -$5.200,00
09/12/26
Suscripcion fima -$350.000,00
04/12/26`;
const PP_LIST = `< Actividad
Hoy
O Rendimiento diario +$6,71
Por saldo invertido en FCI 09/12/26
Compra en TIENDA.COM/BILL -$ 3.395,28
a
Con tarjeta VISA Personal Pay 09/12/26
N Transferencia enviada -$ 5.200
A Juana Perez Ejemplo 08/12/26
gn Compra en Hiper ChangoMas -$ 6.279
9% Con dinero Personal Pay 07/12/26`;
const PP_RECEIPT = `(Y personal pay
Compra en
TIENDA.COM/BILL
$ 45.731
09/12/26 0) 00:04:14

NO de operación
1111111111
Comercio
TIENDA.COM/BILL
Medio de pago
Tarjeta Visa Personal Pay ****0000
IVA
$0
RG4815
$ 9.870`;
const GAL_RECEIPT = `Transferencia enviada
04/12/2026 - 19:28 h
De:
PERSONA UNO
Cuenta en Banco Galicia
Para:
Persona Dos Ejemplo
CVU 0000000000000000000000
Cuenta en OTRA ENTIDAD
Concepto
Varios
N* de operación
99999999999`;

test('lista Galicia: clasifica propias, inversión y terceros', () => {
  const r = S.parseScreenText(GALICIA_LIST);
  assert.equal(r.accountHint, 'Galicia'); assert.equal(r.items.length, 4);
  assert.equal(r.items[0].kind, 'own_transfer'); assert.equal(r.items[0].type, 'transfer'); assert.equal(r.items[0].amount, 15000000);
  assert.equal(r.items[1].amount, 1000000); assert.equal(r.items[1].type, 'expense');
  assert.equal(r.items[3].kind, 'invest_in'); assert.equal(r.items[3].ts.slice(0, 10) <= '2026-12-05', true);
});
test('lista Personal Pay: rendimiento, compras, método y destinatario', () => {
  const r = S.parseScreenText(PP_LIST);
  assert.equal(r.items.length, 4);
  assert.deepEqual([r.items[0].kind, r.items[0].sign, r.items[0].amount], ['yield', '+', 671]);
  assert.equal(r.items[1].description, 'TIENDA.COM/BILL'); assert.equal(r.items[1].method, 'Débito'); assert.equal(r.items[1].amount, 339528);
  assert.equal(r.items[2].description, 'Transferencia a Juana Perez Ejemplo');
  assert.equal(r.items[3].method, 'QR'); assert.equal(r.items[3].description, 'Hiper ChangoMas');
});
test('comprobante Personal Pay: importe principal (no impuestos), n° de operación y hora UTC', () => {
  const r = S.parseScreenText(PP_RECEIPT); const i = r.items[0];
  assert.equal(i.amount, 4573100); assert.equal(i.externalId, '1111111111'); assert.equal(i.description, 'TIENDA.COM/BILL');
  assert.equal(i.ts, '2026-12-09T00:04:14.000Z'); assert.equal(r.accountHint, 'Personal Pay');
});
test('comprobante Galicia: sin importe usa la segunda lectura', () => {
  const a = S.parseScreenText(GAL_RECEIPT); assert.equal(a.needsSparse, true);
  const r = S.parseReadings(GAL_RECEIPT, '$ 280.000\n04/12/2026 - 19:28 h'); const i = r.items[0];
  assert.equal(i.amount, 28000000); assert.equal(i.description, 'Transferencia a Persona Dos Ejemplo'); assert.equal(i.externalId, '99999999999');
  assert.equal(r.accountHint, 'Banco Galicia');
});
test('transferencia a uno mismo en comprobante = cuenta propia', () => {
  const r = S.parseScreenText(GAL_RECEIPT.replace('Persona Dos Ejemplo', 'PERSONA UNO').replace('Transferencia enviada', 'Transferencia enviada\n$ 100.000'));
  assert.equal(r.items[0].kind, 'own_transfer');
});
test('unión de lecturas no duplica y marca las de una sola lectura', () => {
  const a = [{ ts: '2026-12-09T12:00:00Z', amount: 100, sign: '-' }], b = [...a, { ts: '2026-12-09T12:00:00Z', amount: 100, sign: '-' }, { ts: '2026-12-08T12:00:00Z', amount: 5, sign: '+' }];
  const m = S.mergeReadings(a, b); assert.equal(m.length, 3); assert.equal(m.filter((x) => x.single).length, 1);
});
test('CSV con ; y columnas débito/crédito', () => {
  const r = S.parseCSV('Fecha;Descripcion;Debito;Credito\n05/12/2026;"Pago YPF";15.000,50;\n06/12/2026;Sueldo;;800.000,00\n');
  assert.equal(r.items.length, 2); assert.deepEqual([r.items[0].sign, r.items[0].amount], ['-', 1500050]); assert.deepEqual([r.items[1].sign, r.items[1].amount], ['+', 80000000]);
});
test('CSV con importe con signo y error de columnas', () => {
  const r = S.parseCSV('fecha,concepto,monto\n2026-12-01,Compra super,-2500.5\n2026-12-02,Transferencia recibida,1000\n');
  assert.equal(r.items[0].sign, '-'); assert.equal(r.items[1].sign, '+');
  assert.ok(S.parseCSV('a,b\n1,2').error);
});
test('ruleKey ignora prefijos genéricos', () => {
  assert.equal(E.ruleKey('Compra en Hiper ChangoMas'), 'hiper changomas');
  assert.equal(E.ruleKey('Transferencia a terceros'), '');
  assert.equal(E.ruleKey('Transferencia a Juana Perez Ejemplo'), 'juana perez');
});

const RECIBIDA = (title) => `${title}\n$ 15.000\n05/12/2026 - 10:15 h\nDe:\nJuana Remitente Ejemplo\nCuenta en Otra Entidad\nPara:\nPedro Destinatario Ejemplo\nCuenta en Banco Galicia\nConcepto\nVarios\nN* de operación\n12345678901`;
test('transferencia recibida: varias redacciones entran como ingreso', () => {
  for (const t of ['Transferencia recibida', 'Recibiste una transferencia', 'Te transfirieron dinero', 'Dinero recibido']) {
    const i = S.parseScreenText(RECIBIDA(t)).items[0];
    assert.equal(i.sign, '+', t); assert.equal(i.type, 'income', t); assert.equal(i.description, 'Transferencia de Juana Remitente Ejemplo', t);
  }
});
test('comprobante sin palabras claras: usa tu nombre aprendido o avisa que no está seguro', () => {
  const txt = RECIBIDA('Comprobante de transferencia');
  const a = S.parseScreenText(txt, '', { myNames: ['pedro destinatario ejemplo'] }).items[0]; assert.equal(a.sign, '+'); assert.equal(a.uncertain, false);
  const b = S.parseScreenText(txt, '', { myNames: ['Juana Remitente Ejemplo'] }).items[0]; assert.equal(b.sign, '-');
  const c = S.parseScreenText(txt).items[0]; assert.equal(c.uncertain, true);
});
test('el hint de cuenta de una transferencia recibida es la cuenta de destino', () => {
  assert.match(S.parseScreenText(RECIBIDA('Transferencia recibida')).accountHint, /Galicia/);
});

test('frases de ingreso del usuario y notificaciones', () => {
  const frases = ['Juana Ejemplo te envió dinero $ 5.000', 'Ingresó dinero a tu cuenta $ 5.000', 'Transferencia recibida $ 5.000', 'Cobraste tu sueldo $ 5.000', 'Transfere recibida $ 5.000'];
  for (const f of frases) {
    const i = S.parseScreenText(f, '', { allowUndated: true }).items[0];
    assert.equal(i.sign, '+', f); assert.equal(i.type, 'income', f); assert.equal(i.amount, 500000, f);
  }
  const s = S.parseScreenText('Cobraste tu sueldo $ 800.000', '', { allowUndated: true }).items[0]; assert.equal(s.catHint, 'sueldo');
  assert.equal(S.parseScreenText('Juana Ejemplo te envió dinero $ 5.000', '', { allowUndated: true }).items[0].description, 'Transferencia de Juana Ejemplo');
  // sin allowUndated (captura de saldo) no inventa movimientos
  assert.equal(S.parseScreenText('Pesos $ 26.501').items.length, 0);
});
test('comprobante con frase propia gana sobre palabras de egreso', () => {
  const txt = 'Comprobante enviado por el banco\n$ 3.000\n01/12/2026 - 10:00 h\nDe:\nA B\nPara:\nC D\nN* de operación\n12345678';
  assert.equal(S.parseScreenText(txt).items[0].sign, '-');
  assert.equal(S.parseScreenText(txt, '', { incomeWords: ['comprobante enviado'] }).items[0].sign, '+');
});

test('ranking de saldo: el grande junto a la etiqueta gana; préstamos y cotizaciones se descartan', () => {
  const ln = (text, y0, y1) => ({ text, bbox: { y0, y1 } });
  const pp = [ln('Pesos', 705, 730), ln('$ 26.50128 >', 760, 820), ln('Préstamo ¡Pedí $300.000 ahora!', 1650, 1687)];
  const r = S.rankAmounts(pp, 2532); assert.equal(r[0].amount, 2650100); assert.equal(S.rankIsClear(r), true);
  const gal = [ln('Caja de ahorro en pesos', 380, 410), ln('$ 258.113', 440, 540), ln('COMPRAR A DÓLAR VENDER A', 950, 985), ln('$1.655,00 $1.595,00', 1010, 1050)];
  assert.equal(S.rankAmounts(gal, 2532)[0].amount, 25811300);
  // dos importes parecidos: no es "claro"
  const dud = [ln('$ 1.000', 100, 140), ln('$ 2.000', 300, 340)];
  assert.equal(S.rankIsClear(S.rankAmounts(dud, 2532)), false);
});

test('captura de una notificación (sin fecha): compra de hoy', () => {
  const r = S.parseScreenText('Personal Pay\nCompra aprobada\nRealizaste una compra en SHELL BOX por $ 35.000,50\nahora');
  assert.equal(r.items.length, 1); const i = r.items[0];
  assert.equal(i.amount, 3500050); assert.equal(i.sign, '-'); assert.equal(i.description, 'SHELL BOX');
  assert.equal(i.ts.slice(0, 10), new Date().toISOString().slice(0, 10));
  assert.equal(E.categorize({ description: i.description, type: 'expense' }).categoryId, 'combustible');
  // una pantalla de saldo/publicidad NO se toma como notificación
  assert.equal(S.parseScreenText('Pesos\n$ 26.501\nPréstamo ¡Pedí $300.000 ahora!').items.length, 0);
});
