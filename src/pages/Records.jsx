import { useMemo, useState } from 'react';
import { useApp, useLoad } from '../lib/store';
import { api } from '../lib/api';
import { fmt, num, sum, dayName, dmy, monthRange, monthLabel, monthOf, todayStr, toCSV, downloadFile } from '../lib/util';
import { PageHead, MonthPicker, MethodTag, Loading } from '../components/ui';
import { RecordForm, TABLES } from '../components/records';
import { useMonths } from './shared';

// صفحة عامة: المصروفات / المشتريات / مسحوبات الموظفين / المعاملات الشخصية / الملاحظات
export default function Records({ table }) {
  const C = TABLES[table];
  const { settings, toast, fail } = useApp();
  const { months, month, setMonth } = useMonths();
  const [q, setQ] = useState('');
  const [form, setForm] = useState(null);
  const { data, loading, reload } = useLoad(() => api.range(table, ...monthRange(month)), [table, month]);
  const rows = useMemo(() => (data || []).filter((r) => !q.trim() || Object.values(r).join(' ').includes(q.trim())), [data, q]);

  const del = async (r) => {
    if (!confirm('حذف السطر ده؟ هيتسجل في سجل التعديلات.')) return;
    try { await api.remove(table, r.id); toast('اتحذف'); reload(); } catch (e) { fail(e); }
  };
  const toggle = async (r) => { try { await api.update(table, r.id, { status: r.status === 'تم' ? 'مفتوح' : 'تم' }); reload(); } catch (e) { fail(e); } };
  const exportCSV = () => {
    const head = C.fields.flatMap((f) => (f.t === 'date' ? [f.l, 'اليوم'] : [f.l])).concat(C.totalCol ? ['الإجمالي'] : []);
    const body = [...rows].reverse().map((r) => C.fields.flatMap((f) => (f.t === 'date' ? [r.date, dayName(r.date)] : [r[f.k] ?? ''])).concat(C.totalCol ? [C.amt(r)] : []));
    downloadFile(`Artikka - ${C.title} - ${month}.csv`, toCSV(head, body), 'text/csv;charset=utf-8');
  };
  const cell = (f, r) => {
    const v = r[f.k];
    if (f.t === 'date') return [<td key="d" className="num">{dmy(v)}</td>, <td key="dn">{dayName(v)}</td>];
    if (f.k === 'method' || f.tag) return <td key={f.k}><MethodTag m={v} /></td>;
    if (f.k === 'type' && table === 'personal') return <td key={f.k}><span className={`tag ${v === 'سحب' ? 'm-out' : 'm-in'}`}>{v}</span></td>;
    if (f.k === 'status') return <td key={f.k}><button type="button" className={`tag btn-tag ${v === 'تم' ? 'm-in' : 'm-open'}`} onClick={() => toggle(r)}>{v}</button></td>;
    if (f.t === 'number') return <td key={f.k} className="num">{v == null || v === '' ? '' : fmt(v)}</td>;
    return <td key={f.k}>{v || <span className="muted">—</span>}</td>;
  };
  const cols = C.fields.length + 1 + (C.totalCol ? 1 : 0) + 1;

  return (
    <>
      <PageHead title={C.title} sub={`${rows.length} سطر — ${monthLabel(month)}`}>
        <MonthPicker months={months} value={month} onChange={setMonth} />
        <input className="input" type="search" placeholder="بحث…" value={q} onChange={(e) => setQ(e.target.value)} />
        <button type="button" className="btn" onClick={exportCSV}>⬇ Excel</button>
        <button type="button" className="btn primary" onClick={() => setForm({})}>+ {C.one}</button>
      </PageHead>

      {table === 'staff_withdrawals' && settings && (
        <div className="kpis">{settings.employees.map((e) => (
          <div className="kpi" key={e}><span className="kpi-label">{e} — مسحوبات الشهر</span><b className="num">{fmt(sum(rows.filter((r) => r.emp === e), (r) => num(r.amount)))}</b></div>))}</div>
      )}

      {loading && !data ? <Loading /> : (
        <div className="table-card"><table className="data">
          <thead><tr>{C.fields.flatMap((f) => (f.t === 'date' ? [<th key="d">{f.l}</th>, <th key="dn">اليوم</th>] : [<th key={f.k}>{f.l}</th>]))}{C.totalCol && <th>الإجمالي</th>}<th /></tr></thead>
          <tbody>{rows.length ? rows.map((r) => (
            <tr key={r.id}>{C.fields.map((f) => cell(f, r))}{C.totalCol && <td className="num strong">{fmt(C.amt(r))}</td>}
              <td className="row-acts"><button type="button" className="icon-btn" aria-label="تعديل" onClick={() => setForm({ record: r })}>✎</button>
                <button type="button" className="icon-btn danger" aria-label="حذف" onClick={() => del(r)}>✕</button></td></tr>
          )) : <tr><td colSpan={cols} className="empty">مفيش بيانات في الشهر ده</td></tr>}</tbody>
          {C.amt && rows.length > 0 && <tfoot><tr><td colSpan={cols}>{table === 'personal' ? 'صافي الشهر (تمويل − سحب)' : 'إجمالي الشهر'}: <b className="num">{fmt(sum(rows, C.amt))}</b></td></tr></tfoot>}
        </table></div>
      )}
      {form && <RecordForm table={table} record={form.record} defaultDate={monthOf(todayStr()) === month ? todayStr() : `${month}-01`} onClose={() => setForm(null)} onSaved={reload} />}
    </>
  );
}
