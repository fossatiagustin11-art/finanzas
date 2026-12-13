// Presupuestos, gastos fijos, informes, salud financiera, buscador y proyección (datos de varios meses).
import { createRequire } from 'node:module'; const { chromium, devices } = createRequire(import.meta.url)('playwright');
import assert from 'node:assert/strict';
const base = process.env.BASE || 'http://localhost:8080/';
const shots = process.env.SHOTS;
const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 14'] });
const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
p.on('dialog', (d) => d.accept()); await p.goto(base); await p.waitForSelector('#total');

// datos: 5 meses de sueldo + gastos + Netflix mensual + supermercado variable
await p.evaluate(async () => {
  const DB = await import('./js/db.js'); const accs = await DB.all('accounts'); const mp = accs[0].id, ef = accs.find((a) => a.type === 'cash').id;
  const now = new Date(); const mk = (mAgo, day, type, amount, description, categoryId, accountId = mp) => {
    const d = new Date(now.getFullYear(), now.getMonth() - mAgo, day, 12, 0, 0); if (mAgo === 0 && d > now) return null;
    return { id: DB.uid(), type, amount: amount * 100, ts: d.toISOString(), accountId, categoryId, description, method: 'Transferencia', status: 'verified', source: 'manual', createdAt: d.toISOString() };
  };
  const rows = [];
  for (let m = 5; m >= 0; m--) {
    rows.push(mk(m, 1, 'income', 1000000, 'Sueldo Acme', 'sueldo'), mk(m, 3, 'expense', 8000 + (m === 0 ? 1600 : 0), 'Netflix', 'servicios'), mk(m, 4, 'expense', 120000, 'Edesur', 'servicios'),
      mk(m, 6, 'expense', [150000, 60000, 210000, 90000, 130000, 40000][m], 'Coto', 'alimentacion'), mk(m, 9, 'expense', 60000 - m * 3000, 'Carrefour', 'alimentacion'), mk(m, 12, 'expense', 25000, 'YPF', 'combustible'), mk(m, 15, 'expense', 40000 + m * 1000, 'Cine y salidas', 'entretenimiento', ef));
  }
  for (const r of rows.filter(Boolean)) await DB.put('transactions', r);
});
await p.reload(); await p.waitForSelector('#total');
const home = await p.textContent('#view');
assert.match(home, /Cómo cerrás el mes/); assert.match(home, /Salud financiera/);

// presupuestos: sugerir, guardar, ver
await p.goto(base + '#/presupuestos'); await p.waitForSelector('#edit'); assert.match(await p.textContent('#view'), /Todavía no definiste presupuestos/);
await p.click('#edit'); await p.waitForSelector('#sug'); await p.click('#sug');
const sugg = await p.inputValue('#b_alimentacion'); assert.ok(Number(sugg) >= 100000, 'sugerencia alimentación ' + sugg);
await p.fill('#b_entretenimiento', '30000'); await p.click('#f button'); await p.waitForSelector('.hero');
const pres = await p.textContent('#view'); assert.match(pres, /Alimentación/); assert.match(pres, /Entretenimiento/); assert.match(pres, /Superado/);
if (shots) await p.screenshot({ path: shots + '/presupuestos.png', fullPage: true });

// gastos fijos: Netflix detectado con aumento, sueldo como ingreso regular
await p.goto(base + '#/fijos'); await p.waitForSelector('h1');
const fijos = await p.textContent('#view'); assert.match(fijos, /Netflix/); assert.match(fijos, /subió 20%/); assert.ok(!/Carrefour/.test(fijos), "el súper no es un gasto fijo"); assert.match(fijos, /Ingresos regulares/); assert.match(fijos, /Sueldo Acme/);
assert.ok(!/Coto/.test(fijos), 'el súper (monto variable) no es un gasto fijo');
if (shots) await p.screenshot({ path: shots + '/fijos.png', fullPage: true });

// informes: mes actual, navegación al mes anterior, gráficos
await p.goto(base + '#/informes'); await p.waitForSelector('svg[aria-label="Gastos por categoría"]');
assert.ok(await p.$('svg[aria-label="Evolución de tu patrimonio"]'));
const m1 = await p.textContent('#view'); await p.click('#prev'); await p.waitForTimeout(150); assert.notEqual(await p.textContent('#view'), m1);
if (shots) await p.screenshot({ path: shots + '/informes.png', fullPage: true });

// salud
await p.goto(base + '#/salud'); await p.waitForSelector('svg[aria-label="Puntaje de salud financiera"]');
const salud = await p.textContent('#view'); assert.match(salud, /Ahorro/); assert.match(salud, /Colchón/); assert.match(salud, /Deudas/); assert.match(salud, /Control/);
if (shots) await p.screenshot({ path: shots + '/salud.png', fullPage: true });

// buscador de movimientos
await p.goto(base + '#/movimientos'); await p.waitForSelector('#q');
const total = await p.locator('#res .row').count(); assert.ok(total > 10);
await p.fill('#q', 'netflix'); assert.equal(await p.locator('#res .row').count(), 6);
await p.fill('#q', 'CAFÉ-inexistente'); assert.match(await p.textContent('#res'), /No hay movimientos/);
await p.fill('#q', ''); await p.click('[data-f="adv"]'); await p.selectOption('#f-cat', 'combustible'); assert.equal(await p.locator('#res .row').count(), 6);
await p.click('#f-clear'); assert.ok((await p.locator('#res .row').count()) > 10);
if (shots) await p.screenshot({ path: shots + '/movimientos.png', fullPage: true });
const homeShot = async () => { await p.goto(base + '#/'); await p.waitForSelector('#total'); await p.screenshot({ path: shots + '/home.png', fullPage: true }); }; if (shots) await homeShot();
assert.deepEqual(errs, []); console.log('E2E8 OK'); await b.close();
