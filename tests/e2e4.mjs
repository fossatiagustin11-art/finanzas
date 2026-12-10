import { createRequire } from 'node:module'; const { chromium, devices } = createRequire(import.meta.url)('playwright');
import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const base = process.env.BASE || 'http://localhost:8080/';
const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 14'] });
const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
p.on('dialog', (d) => d.accept()); await p.goto(base); await p.waitForSelector('#total');
// pegar texto del Atajo: gasto en efectivo + gasto en Personal Pay + ingreso
await p.goto(base + '#/pegar'); await p.waitForSelector('#txt');
await p.fill('#txt', 'FIN|gasto|1.500,50|Kiosco don Pepe|Efectivo|2026-12-10 14:30\nFIN|gasto|20000|YPF Estación de Servicio|Personal Pay|2026-12-10 09:00\nFIN|ingreso|5000|Changa|Efectivo|2026-12-09 18:00\nruido');
await p.click('#go'); await p.waitForSelector('#save');
assert.equal((await p.$$('[data-desc]')).length, 3);
await p.click('#save'); await p.waitForTimeout(500);
const st = await p.evaluate(() => window.__app.state.txs.map((t) => [t.type, t.amount, t.categoryId, t.method, t.source, t.status]));
console.log(JSON.stringify(st));
assert.ok(st.find((t) => t[1] === 150050 && t[0] === 'expense' && t[3] === 'Efectivo'));
assert.ok(st.find((t) => t[1] === 2000000 && t[2] === 'combustible'));
// un archivo .txt de la cola (Atajo "agregar a archivo") se importa igual y no duplica lo ya cargado
const f = path.join(os.tmpdir(), 'cola.txt'); fs.writeFileSync(f, 'FIN|gasto|1500,50|Kiosco don Pepe|Efectivo|2026-12-10 14:30\nFIN|gasto|800|Pan|Efectivo|2026-12-10 15:00\n');
await p.goto(base + '#/escanear'); await p.waitForSelector('#file', { state: 'attached' }); await p.setInputFiles('#file', f); await p.waitForSelector('#save');
const chk = await p.evaluate(() => [...document.querySelectorAll('[data-chk]')].map((e) => e.checked)); console.log(chk);
assert.deepEqual(chk, [false, true]);
assert.deepEqual(errs, []); console.log('E2E4 OK'); await b.close();
