// Bienvenida, pagos fijos próximos, accesos directos del manifest y accesibilidad.
import { createRequire } from 'node:module'; const { chromium, devices } = createRequire(import.meta.url)('playwright');
import assert from 'node:assert/strict';
const base = process.env.BASE || 'http://localhost:8080/';
const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 14'] });
const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await p.goto(base); await p.waitForSelector('#total');
assert.match(await p.textContent('#view'), /Empezá en 3 pasos/);
const man = await (await p.request.get(base + 'manifest.webmanifest')).json();
assert.ok(man.shortcuts.length >= 3 && man.shortcuts.every((s) => s.url.startsWith('./#/')));
assert.equal(await p.getAttribute('#tabs a[data-tab=home]', 'aria-current'), 'page');
assert.equal(await p.getAttribute('#tabs', 'aria-label'), 'Navegación principal');
// Netflix mensual con próximo cobro en pocos días
await p.evaluate(async () => {
  const DB = await import('./js/db.js'); const mp = (await DB.all('accounts'))[0].id; const now = new Date();
  for (let m = 3; m >= 1; m--) { const d = new Date(now.getFullYear(), now.getMonth() - m, now.getDate() + 3, 12); await DB.put('transactions', { id: DB.uid(), type: 'expense', amount: 800000, ts: d.toISOString(), accountId: mp, categoryId: 'servicios', description: 'Netflix', method: 'Débito', status: 'verified', source: 'manual', createdAt: d.toISOString() }); }
});
await p.reload(); await p.waitForSelector('#total');
const t = await p.textContent('#view'); assert.match(t, /Pagos fijos que vienen/); assert.match(t, /Netflix/); assert.ok(!/Empezá en 3 pasos/.test(t));
for (const h of ['#/nuevo', '#/pegar', '#/presupuestos']) { await p.goto(base + h); await p.waitForSelector('h1'); }
assert.deepEqual(errs, []); await b.close(); console.log('E2E11 OK');
