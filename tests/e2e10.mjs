// Seguridad: PIN con bloqueo, copia cifrada (exportar y restaurar) y recordatorio de copia.
import { createRequire } from 'node:module'; const { chromium, devices } = createRequire(import.meta.url)('playwright');
import assert from 'node:assert/strict'; import fs from 'node:fs';
const base = process.env.BASE || 'http://localhost:8080/';
const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 14'], acceptDownloads: true });
const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
let promptAnswers = []; p.on('dialog', (d) => (d.type() === 'prompt' ? d.accept(promptAnswers.shift() ?? '') : d.accept()));
await p.goto(base); await p.waitForSelector('#total');

// datos de ejemplo (20 movimientos) → aparece el recordatorio de copia
await p.evaluate(async () => { const DB = await import('./js/db.js'); const a = (await DB.all('accounts'))[0];
  for (let i = 0; i < 20; i++) await DB.put('transactions', { id: DB.uid(), type: 'expense', amount: 10000 + i, ts: new Date().toISOString(), accountId: a.id, categoryId: 'otros', description: 'Gasto secreto ' + i, method: 'QR', status: 'verified', source: 'manual', createdAt: new Date().toISOString() }); });
await p.reload(); await p.waitForSelector('#total');
assert.match(await p.textContent('#view'), /Todavía no hiciste una copia/);

// PIN: validaciones y activación
await p.goto(base + '#/ajustes'); await p.waitForSelector('#pinon');
await p.fill('#pin1', '12'); await p.fill('#pin2', '12'); await p.click('#pinon'); assert.match(await p.textContent('#toast'), /entre 4 y 8/);
await p.fill('#pin1', '4321'); await p.fill('#pin2', '1234'); await p.click('#pinon'); assert.match(await p.textContent('#toast'), /no coinciden/);
await p.fill('#pin1', '4321'); await p.fill('#pin2', '4321'); await p.click('#pinon'); await p.waitForSelector('#pinoff');
const stored = await p.evaluate(async () => JSON.stringify(await (await import('./js/db.js')).getSetting('pin')));
assert.ok(!stored.includes('4321'), 'el PIN no se guarda en claro'); assert.match(stored, /"hash"/);

// al reabrir la app pide el PIN y no deja ver nada detrás
await p.reload(); await p.waitForSelector('#lock');
assert.equal(await p.isVisible('#seccard'), false, 'nada visible detrás del bloqueo');
const tap = async (s) => { for (const k of s) await p.click(`#lock [data-k="${k}"]`); };
await tap('1111'); await p.waitForFunction(() => /incorrecto/.test(document.querySelector('#lkmsg')?.textContent || '')); assert.ok(await p.$('#lock'));
await tap('4321'); await p.waitForSelector('#lock', { state: 'detached' }); assert.equal(await p.isVisible('#seccard'), true);

// bloqueo automático al volver tras salir de la app (aviso inmediato configurado)
await p.goto(base + '#/ajustes'); await p.waitForSelector('#lockafter'); await p.selectOption('#lockafter', '0');
await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
await p.waitForTimeout(50);
await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
await p.waitForSelector('#lock'); await tap('4321'); await p.waitForSelector('#lock', { state: 'detached' });

// copia cifrada: exportar con contraseña, no contiene datos legibles
await p.goto(base + '#/ajustes'); await p.waitForSelector('#encjson');
promptAnswers = ['abc', ]; await p.click('#encjson'); assert.match(await p.textContent('#toast'), /al menos 6/);
promptAnswers = ['clave-fuerte', 'otra-distinta']; await p.click('#encjson'); await p.waitForTimeout(200); assert.match(await p.textContent('#toast'), /no coinciden/);
promptAnswers = ['clave-fuerte', 'clave-fuerte'];
const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#encjson')]);
const path = await dl.path(); const raw = fs.readFileSync(path, 'utf8');
assert.ok(dl.suggestedFilename().endsWith('.finanzas')); assert.ok(!raw.includes('Gasto secreto') && !raw.includes('Mercado Pago'), 'la copia cifrada no debe tener texto legible');
assert.match(raw, /finanzas-cifrado/);
await p.waitForTimeout(300); const lb = await p.evaluate(async () => (await import('./js/db.js')).getSetting('lastBackup')); assert.ok(lb, 'se registra la fecha de la copia');
await p.goto(base + '#/'); await p.waitForSelector('#total'); assert.ok(!/Todavía no hiciste una copia/.test(await p.textContent('#view')), 'el recordatorio desaparece');

// restaurar: contraseña incorrecta falla y no toca los datos; la correcta restaura
await p.evaluate(async () => { const DB = await import('./js/db.js'); for (const t of (await DB.all('transactions'))) await DB.del('transactions', t.id); });
await p.goto(base + '#/ajustes'); await p.waitForSelector('#file', { state: 'attached' });
promptAnswers = ['mala-clave']; await p.setInputFiles('#file', path); await p.waitForFunction(() => /incorrecta/.test(document.querySelector('#toast').textContent));
assert.equal(await p.evaluate(async () => (await (await import('./js/db.js')).all('transactions')).length), 0);
promptAnswers = ['clave-fuerte']; await p.setInputFiles('#file', path); await p.waitForFunction(() => /restaurada/.test(document.querySelector('#toast').textContent));
assert.equal(await p.evaluate(async () => (await (await import('./js/db.js')).all('transactions')).length), 20);

// quitar el PIN exige el PIN actual
await p.goto(base + '#/ajustes'); await p.waitForSelector('#pinoff');
promptAnswers = ['0000']; await p.click('#pinoff'); await p.waitForTimeout(200); assert.ok(await p.$('#pinoff'));
promptAnswers = ['4321']; await p.click('#pinoff'); await p.waitForSelector('#pinon');
assert.deepEqual(errs, []); console.log('E2E10 OK'); await b.close();
