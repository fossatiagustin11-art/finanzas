const fmt = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });
const fmt2 = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 2 });
export const money = (c, exact = false) => (exact ? fmt2 : fmt).format(c / 100);
export const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const monthLabel = (ym, short) => { const [y, m] = ym.split('-').map(Number); const n = MONTHS[m - 1]; return short ? n.slice(0, 3) : `${n} ${y}`; };
export const dateLabel = (iso) => new Date(iso).toLocaleString('es-AR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
// <input type=datetime-local> trabaja en hora local
export const toLocalInput = (d = new Date()) => { const o = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return o.toISOString().slice(0, 16); };
export const fromLocalInput = (v) => new Date(v).toISOString();
