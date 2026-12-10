import { createRequire } from 'node:module'; const { chromium, devices } = createRequire(import.meta.url)('playwright');
import assert from 'node:assert/strict';
const base = process.env.BASE || 'http://localhost:8080/', shots = '/tmp/claude-0/s/531567055037/scratchpad/';
const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 14'], colorScheme: 'light', acceptDownloads: true });
const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
p.on('dialog', (d) => d.accept(d.type() === 'prompt' ? d.defaultValue() : undefined));
await p.goto(base); await p.waitForSelector('#total');
const iso = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
// saldo inicial: poner 1.000.000 en Mercado Pago editando cuenta
await p.evaluate(async () => { const m = await import('./js/db.js'); const a = (await m.all('accounts')).find((x) => x.name === 'Mercado Pago'); a.initialBalance = 100000000; await m.put('accounts', a); });
await p.goto(base + '#/deuda-form'); await p.selectOption('#kind', 'installment');
await p.fill('#name', 'Heladera'); await p.fill('#principal', '600000'); await p.fill('#rate', '3'); await p.fill('#due', iso(2)); await p.fill('#iamt', '100000'); await p.fill('#icnt', '6');
await p.click('form button:not([type])'); await p.waitForSelector('[data-d]');
await p.goto(base + '#/deuda-form'); await p.fill('#name', 'Juan'); await p.selectOption('#kind', 'owed'); await p.fill('#principal', '50000'); await p.fill('#due', iso(10));
await p.click('form button:not([type])'); await p.waitForSelector('[data-d]');
// objetivo de ahorro
await p.goto(base + '#/ahorro-form'); await p.fill('#name', 'Fondo de emergencia'); await p.fill('#target', '1000000'); await p.fill('#deadline', iso(28));
await p.click('form button:not([type])'); await p.waitForSelector('[data-g]');
await p.click('[data-g]'); await p.fill('#camt', '300000'); await p.click('#cf button[data-s]'); await p.waitForTimeout(300);
const gtxt = await p.textContent('#view'); assert.match(gtxt, /175\.000/); // 700000 / 4 semanas
// panel: total 1.000.000, ahorrado 300.000, comprometido 100.000 (cuota en 2 días)
await p.goto(base + '#/'); await p.waitForSelector('#total');
const home = (await p.textContent('#view')).replace(/\s/g, '');
console.log(home.match(/Disponibleparagastar[^🟠]*/)?.[0]);
assert.match(home, /Disponibleparagastar\$600\.000/); assert.match(home, /Comprometido\(próx\.30días\)\$100\.000/); assert.match(home, /Ahorradoenobjetivos\$300\.000/);
assert.match(home, /Venceen2d:Heladera/);
// pagar la cuota registrando movimiento
await p.goto(base + '#/deudas'); await p.click('[data-d] >> nth=0'); await p.waitForSelector('#pf');
const nm = await p.textContent('h1'); console.log(nm);
if (!/Heladera/.test(nm)) { await p.goto(base + '#/deudas'); await p.click('[data-d]:has-text("Heladera")'); await p.waitForSelector('#pf'); }
await p.selectOption('#pacc', { label: 'Mercado Pago' }); await p.click('#pf button'); await p.waitForTimeout(400);
const st = await p.evaluate(() => ({ tx: window.__app.state.txs.map((t) => [t.type, t.amount, t.categoryId]), d: window.__app.state.debts.map((d) => [d.name, d.payments.length]) }));
console.log(JSON.stringify(st));
assert.deepEqual(st.tx[0], ['expense', 10000000, 'deudas']);
await p.goto(base + '#/'); await p.waitForSelector('#total');
const home2 = (await p.textContent('#view')).replace(/\s/g, '');
assert.match(home2, /Disponibleparagastar\$600\.000/); // pagó 100.000 -> total 900.000 - ahorro 300.000 - 0 comprometido (próxima cuota en 1 mes)
await p.screenshot({ path: shots + 'home2.png', fullPage: true });
// cobrar deuda de Juan: no debe contar como ingreso
await p.goto(base + '#/deudas'); await p.click('[data-d]:has-text("Juan")'); await p.waitForSelector('#pf'); await p.click('#pf button'); await p.waitForTimeout(300);
const ms = await p.evaluate(async () => { const e = await import('./js/engine.js'); return e.monthSummary(window.__app.state.txs, new Date().toISOString().slice(0, 7)).income; });
assert.equal(ms, 0);
// calendario + ics
await p.goto(base + '#/vencimientos'); await p.waitForSelector('.calgrid'); await p.screenshot({ path: shots + 'venc.png' });
await p.goto(base + '#/deudas'); await p.screenshot({ path: shots + 'deudas.png' });
await p.goto(base + '#/ahorros'); await p.screenshot({ path: shots + 'ahorros.png' });
await p.goto(base + '#/vencimientos'); await p.waitForSelector('#ics');
const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#ics:not([disabled])')]); console.log('ics', dl.suggestedFilename());
// persistencia + respaldo incluye deudas/metas
const bk = await p.evaluate(async () => { const m = await import('./js/db.js'); const x = await m.exportAll(); return [x.debts.length, x.goals.length]; });
assert.deepEqual(bk, [2, 1]);
assert.deepEqual(errs, []); console.log('E2E2 OK'); await b.close();
