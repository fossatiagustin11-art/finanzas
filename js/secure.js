// Seguridad: PIN (hash con sal) y copias de seguridad cifradas (AES-GCM, clave derivada con PBKDF2). Todo local, WebCrypto.
const enc = new TextEncoder(), dec = new TextDecoder();
const subtle = () => globalThis.crypto.subtle;
export function b64(buf) { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); }
export const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const rand = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));
const PIN_ITER = 150000, BACKUP_ITER = 250000;

async function base(secret) { return subtle().importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveBits', 'deriveKey']); }

/** Guarda solo un hash con sal del PIN, nunca el PIN. */
export async function hashPin(pin, saltB64) {
  const salt = saltB64 ? unb64(saltB64) : rand(16);
  const bits = await subtle().deriveBits({ name: 'PBKDF2', salt, iterations: PIN_ITER, hash: 'SHA-256' }, await base(pin), 256);
  return { salt: b64(salt), hash: b64(bits), iter: PIN_ITER };
}
export async function verifyPin(pin, rec) {
  if (!rec?.hash) return true;
  const { hash } = await hashPin(String(pin), rec.salt);
  let d = 0; const a = unb64(hash), b = unb64(rec.hash); // comparación en tiempo constante
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0 && a.length === b.length;
}
export const validPin = (p) => /^\d{4,8}$/.test(p);

async function aesKey(pass, salt, iter, usage) {
  return subtle().deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, await base(pass), { name: 'AES-GCM', length: 256 }, false, usage);
}
export const isEncrypted = (o) => o?.app === 'finanzas-cifrado';
/** Cifra la copia de seguridad con una contraseña. Sin la contraseña no hay forma de recuperarla. */
export async function encryptBackup(obj, pass) {
  if (!pass || pass.length < 6) throw new Error('La contraseña debe tener al menos 6 caracteres');
  const salt = rand(16), iv = rand(12);
  const ct = await subtle().encrypt({ name: 'AES-GCM', iv }, await aesKey(pass, salt, BACKUP_ITER, ['encrypt']), enc.encode(JSON.stringify(obj)));
  return { app: 'finanzas-cifrado', v: 1, kdf: 'PBKDF2-SHA256', iter: BACKUP_ITER, salt: b64(salt), iv: b64(iv), data: b64(ct), at: new Date().toISOString() };
}
export async function decryptBackup(file, pass) {
  if (!isEncrypted(file)) throw new Error('El archivo no es una copia cifrada');
  try {
    const pt = await subtle().decrypt({ name: 'AES-GCM', iv: unb64(file.iv) }, await aesKey(pass, unb64(file.salt), file.iter, ['decrypt']), unb64(file.data));
    return JSON.parse(dec.decode(pt));
  } catch { throw new Error('Contraseña incorrecta o archivo dañado'); }
}
