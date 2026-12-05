// أدوات التاريخ والأرقام — كل التواريخ بتوقيت مصر وبصيغة YYYY-MM-DD
export const TZ = 'Africa/Cairo';
export const DAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
export const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
export const OWNER = 'المدير';
// مسار الملفات العامة (الموقع ممكن يشتغل من فولدر فرعي زي GitHub Pages)
export const asset = (file) => `${import.meta.env.BASE_URL}${file}`;

export const todayStr = () => new Date().toLocaleDateString('en-CA', { timeZone: TZ });
export const dayName = (d) => (d ? DAYS[new Date(d + 'T00:00:00').getDay()] : '');
export const num = (v) => { const n = parseFloat(String(v ?? '').replace(/,/g, '')); return Number.isNaN(n) ? 0 : n; };
export const fmt = (n) => num(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
export const dmy = (d) => (d ? d.split('-').reverse().join('/') : '');
export const sum = (arr, f) => arr.reduce((a, x) => a + f(x), 0);
export const monthOf = (d) => d.slice(0, 7);
export const monthLabel = (m) => { const [y, mo] = m.split('-'); return `${MONTHS[+mo - 1]} ${y}`; };
export const addDays = (d, n) => { const x = new Date(d + 'T00:00:00'); x.setDate(x.getDate() + n); return x.toLocaleDateString('en-CA'); };
export const monthDays = (m) => { const [y, mo] = m.split('-').map(Number); const n = new Date(y, mo, 0).getDate(); return Array.from({ length: n }, (_, i) => `${m}-${String(i + 1).padStart(2, '0')}`); };
export const monthRange = (m) => { const d = monthDays(m); return [d[0], d[d.length - 1]]; };
export const minDate = (a, b) => (a < b ? a : b);
export const nextMonth = (m) => { const [y, mo] = m.split('-').map(Number); return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`; };
export function monthsBetween(from, to) {
  const out = []; let m = monthOf(from); const last = monthOf(to);
  while (m <= last) { out.push(m); m = nextMonth(m); }
  return out.reverse();
}

export const lineQty = (l) => num(l.qty) || 1;
export const lineTotal = (l) => lineQty(l) * num(l.price);
export const saleSub = (s) => sum(s.lines || [], lineTotal);
export const saleTotal = (s) => (s.total != null && s.id ? num(s.total) : Math.max(0, saleSub(s) - num(s.discount)));
export const purTotal = (p) => (num(p.qty) || 1) * num(p.price);
export const initial = (name) => (String(name || '').trim()[0] || '؟');

// شكل يومية الدرج: [{date, m: {method: {...}}, all: {...}}]
const FLOW = ['sales', 'funding', 'expenses', 'purchases', 'staff', 'withdraw', 'transfer_in', 'transfer_out'];
export function shapeJournal(rows) {
  const byDay = new Map();
  for (const r of rows || []) {
    if (!byDay.has(r.day)) byDay.set(r.day, { date: r.day, m: {} });
    const o = { open: num(r.open), close: num(r.close) };
    FLOW.forEach((k) => (o[k] = num(r[k])));
    o.in = o.sales + o.funding + o.transfer_in;
    o.out = o.expenses + o.purchases + o.staff + o.withdraw + o.transfer_out;
    byDay.get(r.day).m[r.method] = o;
  }
  const days = [...byDay.values()];
  days.forEach((d) => {
    const ms = Object.values(d.m); const all = {};
    ['open', 'close', 'in', 'out', ...FLOW].forEach((k) => (all[k] = sum(ms, (x) => x[k])));
    // في الإجمالي: التحويلات حركة داخلية، اللي بيخرج فعلًا هو الرسوم بس
    all.in = all.sales + all.funding;
    all.out = all.expenses + all.purchases + all.staff + all.withdraw + (all.transfer_out - all.transfer_in);
    d.all = all;
  });
  return days;
}
// كل طرق الدفع اللي ظاهرة: الإعدادات الأول، وبعدين أي طريقة قديمة عليها حركات
export function journalMethods(days, settingsMethods) {
  const set = new Set(settingsMethods || []);
  days.forEach((d) => Object.keys(d.m).forEach((m) => set.add(m)));
  return [...set];
}

export function downloadFile(name, content, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
export function toCSV(head, rows) {
  const q = (v) => { v = String(v ?? ''); return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
  return '﻿' + [head, ...rows].map((r) => r.map(q).join(',')).join('\r\n');
}
