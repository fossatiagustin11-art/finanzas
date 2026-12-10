// Prueba con capturas reales (no incluidas en el repositorio). Uso: IMG_DIR=/ruta node tests/e2e3.mjs
import { createRequire } from 'node:module'; const { chromium, devices } = createRequire(import.meta.url)('playwright');
import assert from 'node:assert/strict'; import fs from 'node:fs';
const dir = process.env.IMG_DIR; if (!dir || !fs.existsSync(dir)) { console.log('IMG_DIR no definido: se omite'); process.exit(0); }
const base = process.env.BASE || 'http://localhost:8080/', shots = '/tmp/claude-0/s/531567055037/scratchpad/';
const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 14'], colorScheme: 'light' });
const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
p.on('dialog', (d) => d.accept());
await p.goto(base); await p.waitForSelector('#total');
await p.evaluate(async () => { const m = await import('./js/db.js'); const all = await m.all('accounts'); for (const a of all) { if (a.name === 'Mercado Pago' || a.name === 'Efectivo') await m.put('accounts', { ...a, archived: true }); }
  await m.put('accounts', { id: 'fima', name: 'Fondos Fima', type: 'invest', color: '#888', initialBalance: 0, archived: false }); });
await p.goto(base + '#/escanear'); await p.reload(); await p.waitForSelector('#file', { state: 'attached' });
const t0 = Date.now();
await p.setInputFiles('#file', ['galicia_mov.png', 'pp_act.png', 'pp_comp.png', 'galicia_comp.jpg'].map((f) => `${dir}/${f}`));
await p.waitForSelector('#save', { timeout: 180000 }); console.log('OCR segundos:', (Date.now() - t0) / 1000);
const sum = await p.evaluate(() => [...document.querySelectorAll('h2')].map((h) => h.textContent));
const rows = await p.evaluate(() => [...document.querySelectorAll('[data-desc]')].map((e) => [e.value, e.closest('div[style*=padding]').querySelector('[data-chk]').checked]));
console.log(sum, rows.length, JSON.stringify(rows));
await p.screenshot({ path: shots + 'scan.png', fullPage: true });
// reglas: 9 Galicia + 8 PP + 1 comprobante PP + 1 comprobante Galicia = 19 renglones; 2 reemplazados por comprobante
assert.equal(rows.length, 19);
assert.equal(rows.filter((r) => r[1]).length, 17 - 0 /* 19 - 2 reemplazadas */ - 0 - 0 + 0 - 0, 'solo 2 desmarcadas');
// elegir destino de las transferencias propias
const sels = await p.$$('[data-dest]'); for (const s of sels) { const kind = await s.evaluate((e) => e.closest('div[style*=padding]').textContent); await s.selectOption({ index: /fima|Inversi/i.test(kind) ? 0 : 1 }).catch(() => {}); }
await p.evaluate(() => document.querySelectorAll('[data-dest]').forEach((e) => { if (!e.value) { e.value = [...e.options].find((o) => o.value && /Personal|Fima/.test(o.text))?.value || ''; e.dispatchEvent(new Event('change')); } }));
await p.click('#save'); await p.waitForTimeout(1500);
const st = await p.evaluate(() => window.__app.state.txs.map((t) => [t.type, t.amount / 100, t.source, t.externalId ? 'id' : '']));
console.log(st.length, JSON.stringify(st.slice(0, 6)));
assert.equal(st.length, 17); assert.ok(st.every((t) => t[2] === 'scan'));
// volver a escanear lo mismo: todo debe quedar marcado como ya registrado
await p.goto(base + '#/escanear'); await p.waitForSelector('#file', { state: 'attached' });
await p.setInputFiles('#file', [`${dir}/pp_comp.png`, `${dir}/galicia_comp.jpg`]); await p.waitForSelector('#save', { timeout: 120000 });
const dups = await p.evaluate(() => [...document.querySelectorAll('[data-chk]')].map((e) => e.checked)); console.log('segundo escaneo marcados:', dups);
assert.ok(dups.every((x) => !x));
assert.deepEqual(errs, []); console.log('E2E3 OK'); await b.close();
