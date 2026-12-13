import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../js/secure.js';

test('PIN: se guarda solo un hash con sal; verifica bien y rechaza el incorrecto', async () => {
  const rec = await S.hashPin('1234');
  assert.ok(rec.hash && rec.salt && !JSON.stringify(rec).includes('1234'));
  assert.equal(await S.verifyPin('1234', rec), true);
  assert.equal(await S.verifyPin('1235', rec), false);
  assert.equal(await S.verifyPin('', rec), false);
  const rec2 = await S.hashPin('1234'); assert.notEqual(rec.salt, rec2.salt); assert.notEqual(rec.hash, rec2.hash); // sal distinta
  assert.equal(await S.verifyPin('cualquiera', null), true); // sin PIN configurado no bloquea
});
test('PIN: formato válido (4 a 8 dígitos)', () => {
  assert.equal(S.validPin('1234'), true); assert.equal(S.validPin('12345678'), true);
  for (const bad of ['123', '123456789', 'abcd', '12 34', '']) assert.equal(S.validPin(bad), false);
});
test('copia cifrada: ida y vuelta con la contraseña correcta; falla con otra', async () => {
  const data = { app: 'finanzas', accounts: [{ id: 'a', name: 'Ñandú 🏦' }], transactions: Array.from({ length: 3000 }, (_, i) => ({ id: i, amount: i * 100, description: 'Compra ' + i })) };
  const f = await S.encryptBackup(data, 'clave-segura');
  assert.equal(S.isEncrypted(f), true); assert.ok(!JSON.stringify(f).includes('Ñandú'));
  assert.deepEqual(await S.decryptBackup(f, 'clave-segura'), data);
  await assert.rejects(S.decryptBackup(f, 'otra-clave'), /Contraseña incorrecta/);
  const tampered = { ...f, data: f.data.slice(0, -8) + 'AAAAAAAA' };
  await assert.rejects(S.decryptBackup(tampered, 'clave-segura'), /incorrecta o archivo dañado/);
  await assert.rejects(S.encryptBackup(data, '123'), /al menos 6/);
  await assert.rejects(S.decryptBackup({ app: 'finanzas' }, 'x'), /no es una copia cifrada/);
});
test('copia cifrada: dos cifrados del mismo contenido no coinciden (sal e IV aleatorios)', async () => {
  const a = await S.encryptBackup({ x: 1 }, 'secreto1'), b = await S.encryptBackup({ x: 1 }, 'secreto1');
  assert.notEqual(a.data, b.data); assert.notEqual(a.iv, b.iv);
});
