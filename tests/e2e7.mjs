import { createRequire } from 'node:module'; const { chromium, devices } = createRequire(import.meta.url)('playwright');
import assert from 'node:assert/strict';
const base = process.env.BASE || 'http://localhost:8080/';
const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 14'] });
const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
p.on('dialog', (d) => d.accept()); await p.goto(base); await p.waitForSelector('#total');
await p.goto(base + '#/pegar'); await p.fill('#txt', 'Cobraste tu sueldo $ 800.000\nJuana Ejemplo te envió dinero $ 5.000\nIngresó dinero a tu cuenta $ 2.500'); await p.click('#go'); await p.waitForSelector('#save');
// una sola línea por frase: se leen los 3 como positivos
const signs = await p.evaluate(() => [...document.querySelectorAll('.amt')].map((e) => e.textContent.trim()[0])); console.log(signs);
assert.deepEqual(signs, ['+', '+', '+']);
await p.click('#save'); await p.waitForTimeout(500);
const st = await p.evaluate(() => window.__app.state.txs.map((t) => [t.type, t.amount / 100, t.categoryId])); console.log(JSON.stringify(st));
assert.ok(st.every((t) => t[0] === 'income')); assert.ok(st.find((t) => t[1] === 800000 && t[2] === 'sueldo'));
// frase propia desde Ajustes
await p.goto(base + '#/ajustes'); await p.fill('#incwords', 'acreditamos tu premio'); await p.press('#incwords', 'Tab'); await p.waitForTimeout(300);
await p.goto(base + '#/pegar'); await p.fill('#txt', 'Acreditamos tu premio $ 1.000'); await p.click('#go'); await p.waitForSelector('#save');
assert.match(await p.textContent('#view'), /\+\$\s?1\.000,00/);
assert.deepEqual(errs, []); console.log('E2E7 OK'); await b.close();
