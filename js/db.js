// Capa de datos local: IndexedDB. Los datos quedan en tu iPhone.
const DB_NAME = 'finanzas', VERSION = 2;
const STORES = ['accounts', 'transactions', 'rules', 'settings', 'debts', 'goals'];
let dbp;

function open() {
  return (dbp ||= new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, VERSION);
    r.onupgradeneeded = () => {
      for (const s of STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: s === 'settings' ? 'key' : 'id' });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
}
const wrap = (req) => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });
async function store(name, mode = 'readonly') { return (await open()).transaction(name, mode).objectStore(name); }

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
export const all = async (n) => wrap((await store(n)).getAll());
export const put = async (n, v) => wrap((await store(n, 'readwrite')).put(v));
export const del = async (n, id) => wrap((await store(n, 'readwrite')).delete(id));
export async function getSetting(key, def) { const r = await wrap((await store('settings')).get(key)); return r ? r.value : def; }
export const setSetting = (key, value) => put('settings', { key, value });

export async function exportAll() {
  const out = { app: 'finanzas', version: 1, exportedAt: new Date().toISOString() };
  for (const s of STORES) out[s] = await all(s);
  return out;
}
export async function importAll(data) {
  if (data?.app !== 'finanzas') throw new Error('Archivo de respaldo no válido');
  for (const s of STORES) {
    const st = await store(s, 'readwrite');
    await wrap(st.clear());
    for (const v of data[s] || []) await put(s, v);
  }
}
export async function seedIfEmpty() {
  if ((await all('accounts')).length) return;
  const defs = [
    ['Mercado Pago', 'wallet', '#009ee3'], ['Banco Galicia', 'bank', '#ff6a00'],
    ['Personal Pay', 'wallet', '#6c4cf1'], ['Efectivo', 'cash', '#2ea36b'],
  ];
  for (const [name, type, color] of defs) await put('accounts', { id: uid(), name, type, color, initialBalance: 0, archived: false });
}
