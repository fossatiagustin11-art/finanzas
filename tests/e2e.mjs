import { createRequire } from 'node:module'; const { chromium, devices } = createRequire(import.meta.url)('playwright');
import assert from 'node:assert/strict';
const base = process.env.BASE || 'http://localhost:8080/';
const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 14'], colorScheme: 'dark' });
const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
const answers = []; p.on('dialog', (d) => d.accept(d.type() === 'prompt' ? (answers.shift() ?? d.defaultValue()) : undefined));
await p.goto(base); await p.waitForSelector('#total');
const add = async (type, amount, desc, acc, extra = {}) => {
  await p.goto(base + '#/nuevo'); await p.click(`[data-t=${type}]`);
  await p.fill('#amount', amount); await p.fill('#desc', desc); await p.selectOption('#acc', { label: acc });
  if (extra.to) await p.selectOption('#to', { label: extra.to });
  await p.click('form button:not([type])'); await p.waitForSelector('#total');
};
// saldo inicial Galicia
await p.goto(base + '#/cuentas'); await p.click('[data-a]:has-text("Galicia")'); await p.fill('#init', '500000'); await p.click('form button:not([type])'); await p.waitForSelector('[data-a]');
// ocultar Mercado Pago y crear inversión que NO suma al disponible
await p.click('[data-a]:has-text("Efectivo")'); await p.click('#arch'); await p.waitForSelector('[data-a]');
await p.goto(base + '#/cuenta-form'); await p.fill('#name', 'Fondos Fima'); await p.selectOption('#type', 'invest'); await p.fill('#init', '395762,40'); await p.click('form button:not([type])'); await p.waitForSelector('[data-a]');
await add('income', '800000', 'Transferencia ACME SA', 'Banco Galicia');
await add('transfer', '200000', 'a MP', 'Banco Galicia', { to: 'Personal Pay' });
await add('expense', '35.000,50', 'YPF Estación de Servicio', 'Personal Pay');
await add('expense', '12000', 'Pago xyz raro', 'Personal Pay');
await add('expense', '35000,50', 'YPF Estación de Servicio', 'Personal Pay'); // duplicado -> confirm accept
const st = await p.evaluate(() => window.__app.state.txs.map((t) => ({ t: t.type, a: t.amount, c: t.categoryId, s: t.status })));
console.log(JSON.stringify(st));
assert.equal(st.length, 5);
assert.ok(await p.evaluate(() => window.__app.state.allAccounts.find((a) => a.name === 'Efectivo').archived));
assert.ok(st.find((t) => t.c === 'combustible'));
assert.ok(st.find((t) => t.s === 'review' && t.a === 1200000));
await p.goto(base + '#/'); await p.waitForSelector('#total');
const total = await p.textContent('#total'); console.log('total', total);
// 500.000 inicial +800.000 -70.001 -12.000 = 1.217.999 ; la transferencia no cambia el total
assert.match(total.replace(/\s/g, ''), /1\.217\.999/);
await p.screenshot({ path: '/tmp/claude-0/s/531567055037/scratchpad/home.png', fullPage: true });
await p.goto(base + '#/movimientos?f=review'); await p.screenshot({ path: '/tmp/claude-0/s/531567055037/scratchpad/mov.png' });
await p.goto(base + '#/nuevo'); await p.screenshot({ path: '/tmp/claude-0/s/531567055037/scratchpad/form.png' });
assert.deepEqual(errs, []);
console.log('E2E OK'); await b.close();
