import { createRequire } from 'node:module'; const { chromium, devices } = createRequire(import.meta.url)('playwright');
import assert from 'node:assert/strict';
const base = process.env.BASE || 'http://localhost:8080/';
const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 14'] });
const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
p.on('dialog', (d) => d.accept()); await p.goto(base); await p.waitForSelector('#total');
const R = (title, op) => `${title}\n$ 15.000\n05/12/2026 - 10:15 h\nDe:\nJuana Remitente Ejemplo\nCuenta en Otra Entidad\nPara:\nPedro Destinatario Ejemplo\nCuenta en Banco Galicia\nConcepto\nVarios\nN* de operación\n${op}`;
// 1) texto claro: entra como ingreso sin tocar nada
await p.goto(base + '#/pegar'); await p.fill('#txt', R('Transferencia recibida', '11111111111')); await p.click('#go'); await p.waitForSelector('#save');
assert.match(await p.textContent('#view'), /\+\$\s?15\.000,00/);
await p.click('#save'); await p.waitForTimeout(400);
let st = await p.evaluate(() => [window.__app.state.txs[0].type, window.__app.state.settings.myNames]); console.log(st);
assert.equal(st[0], 'income'); assert.deepEqual(st[1], ['Pedro Destinatario Ejemplo']);
// 2) redacción rara: ahora la reconoce por el nombre aprendido
await p.goto(base + '#/pegar'); await p.fill('#txt', R('Comprobante de transferencia', '22222222222').replace('15.000', '9.000')); await p.click('#go'); await p.waitForSelector('#save');
assert.match(await p.textContent('#view'), /\+\$\s?9\.000,00/); assert.doesNotMatch(await p.textContent('#view'), /¿entró o salió/);
// 3) redacción rara con nombre desconocido: avisa y permite cambiar
await p.evaluate(async () => { const m = await import('./js/db.js'); await m.setSetting('myNames', []); });
await p.reload(); await p.goto(base + '#/pegar'); await p.fill('#txt', R('Comprobante de transferencia', '33333333333').replace('15.000', '7.000')); await p.click('#go'); await p.waitForSelector('#save');
assert.match(await p.textContent('#view'), /¿entró o salió/); assert.match(await p.textContent('#view'), /−\$\s?7\.000,00/);
await p.click('[data-flip]'); assert.match(await p.textContent('#view'), /\+\$\s?7\.000,00/);
await p.click('#save'); await p.waitForTimeout(400);
st = await p.evaluate(() => window.__app.state.txs.find((t) => t.amount === 700000)); assert.equal(st.type, 'income'); assert.equal(st.description, 'Transferencia de Juana Remitente Ejemplo');
assert.deepEqual(errs, []); console.log('E2E6 OK'); await b.close();
