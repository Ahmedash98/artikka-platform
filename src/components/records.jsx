import { useState } from 'react';
import { useApp } from '../lib/store';
import { api } from '../lib/api';
import { num, purTotal, todayStr, OWNER } from '../lib/util';
import { Modal } from './ui';

// تعريف كل جدول: الحقول + طريقة حساب المبلغ
const F = {
  date: { k: 'date', l: 'التاريخ', t: 'date', req: true },
  method: { k: 'method', l: 'طريقة الدفع', t: 'select', src: (s) => s.methods, req: true },
  note: { k: 'note', l: 'ملاحظات', t: 'text', full: true },
  amount: { k: 'amount', l: 'المبلغ', t: 'number', req: true },
  by: { k: 'by_name', l: 'سجّلها', t: 'select', src: (s) => [...s.employees, OWNER], def: OWNER },
};
export const TABLES = {
  transfers: { title: 'التحويلات', one: 'تحويل', icon: '🔄', amt: (r) => num(r.amount),
    fields: [F.date, { k: 'from_method', l: 'من', t: 'select', src: (s) => s.methods, req: true, tag: true }, { k: 'to_method', l: 'إلى', t: 'select', src: (s) => s.methods, req: true, tag: true },
      F.amount, { k: 'fee', l: 'رسوم التحويل', t: 'number', def: 0 }, F.by, F.note],
    validate: (r) => (r.from_method === r.to_method ? 'اختار طريقتين مختلفتين' : null),
    defaults: (s) => ({ from_method: s.methods[1] || s.methods[0], to_method: s.methods[0] }) },
  expenses: { title: 'المصروفات', one: 'مصروف', icon: '💸', amt: (r) => num(r.amount),
    fields: [F.date, { k: 'cat', l: 'البند', t: 'list', src: (s) => s.expense_cats, req: true }, { k: 'descr', l: 'التفاصيل', t: 'text' }, F.amount, F.method, F.by, F.note] },
  purchases: { title: 'المشتريات', one: 'مشتريات', icon: '📦', amt: purTotal, totalCol: true,
    fields: [F.date, { k: 'supplier', l: 'المورد', t: 'list', src: (s) => s.suppliers }, { k: 'invoice', l: 'رقم فاتورة المورد', t: 'text' },
      { k: 'item', l: 'الصنف', t: 'text', req: true, full: true }, { k: 'qty', l: 'العدد', t: 'number', def: 1 }, { k: 'price', l: 'سعر الوحدة', t: 'number', req: true }, F.method, F.note] },
  staff_withdrawals: { title: 'مسحوبات الموظفين', one: 'سحب موظف', icon: '👥', amt: (r) => num(r.amount),
    fields: [F.date, { k: 'emp', l: 'الموظف', t: 'select', src: (s) => s.employees, req: true }, F.amount, F.method, F.by, F.note] },
  personal: { title: 'المعاملات الشخصية', one: 'تمويل / سحب شخصي', icon: '🤝', amt: (r) => (r.type === 'سحب' ? -num(r.amount) : num(r.amount)),
    fields: [F.date, { k: 'type', l: 'النوع', t: 'select', src: () => ['تمويل', 'سحب'], req: true }, F.amount, F.method, F.note] },
  notes: { title: 'ملاحظات وحجوزات', one: 'ملاحظة', icon: '📝', amt: null,
    fields: [F.date, { k: 'type', l: 'النوع', t: 'select', src: () => ['طلب عميل', 'حجز', 'نقص بضاعة', 'ملاحظة عامة'] },
      { k: 'status', l: 'الحالة', t: 'select', src: () => ['مفتوح', 'تم'], def: 'مفتوح' }, { k: 'body', l: 'الملاحظة', t: 'textarea', req: true, full: true }] },
};

export function RecordForm({ table, record, defaultDate, onClose, onSaved }) {
  const { settings, toast, fail } = useApp();
  const C = TABLES[table];
  const [r, setR] = useState(() => {
    if (record) return { ...record };
    const o = { date: defaultDate || todayStr(), ...(C.defaults?.(settings) || {}) };
    C.fields.forEach((f) => { if (f.def != null) o[f.k] = f.def; if (f.t === 'select' && f.req && o[f.k] == null) o[f.k] = f.src(settings)[0]; });
    return o;
  });
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const row = {};
    for (const f of C.fields) {
      let v = r[f.k] ?? '';
      if (f.t === 'number') v = v === '' ? (f.def ?? null) : num(v); else if (typeof v === 'string') v = v.trim();
      if (f.req && (v === '' || v == null)) return toast(`اكتب ${f.l}`, 'err');
      row[f.k] = v;
    }
    const bad = C.validate?.(row); if (bad) return toast(bad, 'err');
    setBusy(true);
    try {
      record ? await api.update(table, record.id, row) : await api.insert(table, row);
      toast(record ? '✔ اتعدل' : `✔ اتسجل ${C.one}`); onSaved?.(); onClose();
    } catch (err) { fail(err); } finally { setBusy(false); }
  };

  const input = (f) => {
    const v = r[f.k] ?? ''; const set = (x) => setR({ ...r, [f.k]: x }); const id = `f-${f.k}`;
    if (f.t === 'select') return <select id={id} className="select" value={v} onChange={(e) => set(e.target.value)}>{!f.req && <option value="" />}{f.src(settings).map((o) => <option key={o}>{o}</option>)}</select>;
    if (f.t === 'list') return <><input id={id} className="input" list={`dl-${f.k}`} autoComplete="off" value={v} onChange={(e) => set(e.target.value)} /><datalist id={`dl-${f.k}`}>{f.src(settings).map((o) => <option key={o} value={o} />)}</datalist></>;
    if (f.t === 'textarea') return <textarea id={id} className="input" rows={3} value={v} onChange={(e) => set(e.target.value)} />;
    return <input id={id} className={`input ${f.t === 'number' ? 'num' : ''}`} type={f.t === 'number' ? 'number' : f.t === 'date' ? 'date' : 'text'} step="any" value={v} onChange={(e) => set(e.target.value)} />;
  };

  return (
    <Modal title={`${record ? 'تعديل' : 'إضافة'} ${C.one}`} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="form-grid">
          {C.fields.map((f) => (
            <div key={f.k} className={`field ${f.full ? 'full' : ''}`}><label htmlFor={`f-${f.k}`}>{f.l}{f.req && ' *'}</label>{input(f)}</div>
          ))}
        </div>
        <div className="modal-actions">
          <button className="btn primary" disabled={busy}>{busy ? 'بيحفظ…' : 'حفظ'}</button>
          <button type="button" className="btn ghost" onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Modal>
  );
}
