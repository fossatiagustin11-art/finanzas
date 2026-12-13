// Cuentas en dólares: cotización, total en pesos, transferencia entre monedas y actualización por internet (simulada).
import { createRequire } from 'node:module'; const { chromium, devices } = createRequire(import.meta.url)('playwright');
import assert from 'node:assert/strict';
const base = process.env.BASE || 'http://localhost:8080/';
const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 14'] });
const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && !/dolarapi|Failed to load resource/.test(m.text()) && errs.push(m.text()));
p.on('dialog', (d) => d.accept());
await p.route('https://dolarapi.com/v1/dolares', (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify([{ casa: 'oficial', nombre: 'Oficial', compra: 1400, venta: 1450 }, { casa: 'bolsa', nombre: 'Bolsa', compra: 1500, venta: 1520 }]) }));
await p.goto(base); await p.waitForSelector('#total');

// cuenta en dólares con saldo inicial US$ 1.000
await p.goto(base + '#/cuenta-form'); await p.fill('#name', 'Dólares colchón'); await p.selectOption('#cur', 'USD'); await p.fill('#init', '1000'); await p.click('#f button'); await p.waitForSelector('#add');
assert.match(await p.textContent('#view'), /Dólares colchón/); assert.match(await p.textContent('#view'), /US\$\s?1\.000,00/);

// sin cotización: aviso y los dólares no se suman a ciegas
await p.goto(base + '#/'); await p.waitForSelector('#total');
assert.match(await p.textContent('#view'), /cargá la cotización/); assert.match(await p.textContent('#total'), /\$\s?0$/);

// cotización manual 1.450 → total = 1.450.000
await p.goto(base + '#/ajustes'); await p.fill('#usd', '1450'); await p.press('#usd', 'Tab'); await p.waitForTimeout(300);
await p.goto(base + '#/'); await p.waitForSelector('#total');
assert.match(await p.textContent('#total'), /1\.450\.000/); assert.ok(!/cargá la cotización/.test(await p.textContent('#view')));
assert.match(await p.textContent('#view'), /≈\s*\$\s?1\.450\.000/);

// actualizar desde internet (simulado): MEP compra 1.500 → total = 1.500.000
await p.goto(base + '#/ajustes'); await p.selectOption('#usdsrc', 'bolsa'); await p.selectOption('#usdside', 'compra'); await p.click('#usdfetch'); await p.waitForFunction(() => /Actualizado/.test(document.querySelector('#usdinfo').textContent));
assert.equal(await p.inputValue('#usd'), '1500');
await p.goto(base + '#/'); await p.waitForSelector('#total'); assert.match(await p.textContent('#total'), /1\.500\.000/);

// efectivo en pesos y transferencia a dólares: 300.000 pesos → US$ 200 (monto recibido sugerido)
await p.evaluate(async () => { const DB = await import('./js/db.js'); const a = (await DB.all('accounts')).find((x) => x.type === 'cash'); await DB.put('accounts', { ...a, initialBalance: 50000000 }); });
await p.goto(base + '#/nuevo'); await p.waitForSelector('#seg'); await p.click('[data-t="transfer"]');
const names = await p.$$eval('#acc option', (o) => o.map((x) => [x.value, x.textContent]));
const cash = names.find((n) => n[1] === 'Efectivo')[0], usdA = names.find((n) => n[1] === 'Dólares colchón')[0];
await p.selectOption('#acc', cash); await p.selectOption('#to', usdA);
assert.equal(await p.isVisible('#toamt-wrap'), true);
await p.fill('#amount', '300000'); assert.equal(await p.inputValue('#toamt'), '200');
await p.click('#f button:not([type])'); await p.waitForSelector('#total');
const st = await p.evaluate(async () => { const DB = await import('./js/db.js'); const t = (await DB.all('transactions'))[0]; return [t.type, t.amount, t.toAmount]; });
assert.deepEqual(st, ['transfer', 30000000, 20000]);
// saldo en dólares = 1000 + 200; efectivo = 500.000 − 300.000
await p.goto(base + '#/cuentas'); const ct = await p.textContent('#view'); assert.match(ct, /US\$\s?1\.200,00/); assert.match(ct, /\$\s?200\.000,00/);
// total = 200.000 + 1.200 × 1.500 = 2.000.000
await p.goto(base + '#/'); await p.waitForSelector('#total'); assert.match(await p.textContent('#total'), /2\.000\.000/);

// una transferencia entre monedas sin monto recibido no se guarda
await p.goto(base + '#/nuevo'); await p.click('[data-t="transfer"]'); await p.selectOption('#acc', cash); await p.selectOption('#to', usdA); await p.fill('#amount', '1000'); await p.fill('#toamt', ''); await p.click('#f button:not([type])');
assert.match(await p.textContent('#toast'), /cuánto recibe/);
// la cuenta con movimientos no puede cambiar de moneda
await p.goto(base + `#/cuenta-form?id=${usdA}`); assert.equal(await p.isDisabled('#cur'), true);
assert.deepEqual(errs, []); console.log('E2E9 OK'); await b.close();
