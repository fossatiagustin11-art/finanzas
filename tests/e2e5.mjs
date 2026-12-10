// Capturas de saldo reales (IMG_DIR con bal_galicia.png, bal_pp.png)
import { createRequire } from 'node:module'; const { chromium, devices } = createRequire(import.meta.url)('playwright');
import assert from 'node:assert/strict'; import fs from 'node:fs';
const dir = process.env.IMG_DIR; if (!dir || !fs.existsSync(dir)) { console.log('IMG_DIR no definido: se omite'); process.exit(0); }
const base = process.env.BASE || 'http://localhost:8080/';
const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 14'] });
const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
p.on('dialog', (d) => d.accept()); await p.goto(base); await p.waitForSelector('#total');
await p.goto(base + '#/escanear'); await p.waitForSelector('#file', { state: 'attached' });
await p.setInputFiles('#file', [`${dir}/bal_galicia.png`, `${dir}/bal_pp.png`]); await p.waitForSelector('[data-setbal]', { timeout: 150000 });
const chips = await p.evaluate(() => [...document.querySelectorAll('[data-chip]')].map((e) => e.textContent)); console.log(chips);
const accs = await p.evaluate(() => [0, 1].map((i) => document.querySelector(`#balacc-${i}`)?.selectedOptions[0].text)); console.log(accs);
assert.ok(chips.some((c) => /258\.113/.test(c)));
const pre = await p.evaluate(() => [0, 1].map((i) => document.querySelector(`#bal-${i}`).value)); console.log('preseleccionado', pre);
assert.equal(pre[0], '258113'); assert.equal(pre[1], '26501');
assert.match(await p.textContent('#view'), /Detecté este saldo/);
await p.click('[data-chip$=".25811300"]');
const cmp0 = await p.textContent('#cmp-0'); console.log(cmp0); assert.match(cmp0, /No coincide/);
await p.fill('#bal-0', '258113,45'); await p.click('[data-setbal="0"]'); await p.waitForTimeout(500);
const bal = await p.evaluate(async () => { const e = await import('./js/engine.js'); const s = window.__app.state; const a = s.accounts.find((x) => /Galicia/.test(x.name)); return e.balances(s.accounts, s.txs)[a.id]; });
assert.equal(bal, 25811345);
// verificar de nuevo: ahora debe coincidir
await p.click('#cancel'); await p.goto(base + '#/escanear'); await p.waitForSelector('#file', { state: 'attached' }); await p.setInputFiles('#file', [`${dir}/bal_galicia.png`]); await p.waitForSelector('[data-setbal]', { timeout: 150000 });
await p.waitForFunction(() => /Coincide/.test(document.querySelector('#cmp-0').textContent), null, { timeout: 5000 }); console.log('verifica OK'); assert.deepEqual(errs, []); console.log('E2E5 OK', accs); await b.close();
