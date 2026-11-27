import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp, useLoad } from '../lib/store';
import { api } from '../lib/api';
import { fmt, num, sum, dayName, dmy, monthRange, monthLabel, lineQty, toCSV, downloadFile, saleTotal } from '../lib/util';
import { PageHead, MonthPicker, MethodTag, Loading, Empty } from '../components/ui';
import { InvoiceModal } from '../components/sale';
import { useMonths } from './shared';

export default function Sales() {
  const { toast, fail } = useApp();
  const { months, month, setMonth } = useMonths();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null);
  const nav = useNavigate();
  const { data, loading, reload } = useLoad(() => api.range('sales', ...monthRange(month)), [month]);

  const rows = useMemo(() => (data || []).filter((s) => !q.trim() ||
    [s.no, s.customer, s.note, s.by_name, ...s.lines.map((l) => `${l.name} ${l.cat}`)].join(' ').includes(q.trim())), [data, q]);
  const byDay = useMemo(() => { const m = new Map(); rows.forEach((s) => { if (!m.has(s.date)) m.set(s.date, []); m.get(s.date).push(s); }); return [...m]; }, [rows]);

  const exportCSV = () => {
    const head = ['رقم الفاتورة', 'التاريخ', 'اليوم', 'العميل', 'الصنف', 'الفئة', 'الكمية', 'سعر الوحدة', 'إجمالي السطر', 'خصم', 'إجمالي الفاتورة', 'طريقة الدفع', 'الموظف', 'ملاحظات'];
    const body = [...rows].reverse().flatMap((s) => s.lines.map((l, i) => [s.no, s.date, dayName(s.date), s.customer, l.name, l.cat, lineQty(l), l.price, lineQty(l) * num(l.price), i ? '' : s.discount, i ? '' : s.total, s.method, s.by_name, s.note]));
    downloadFile(`Artikka - المبيعات - ${month}.csv`, toCSV(head, body), 'text/csv;charset=utf-8');
  };
  const del = async (s) => {
    if (!confirm(`حذف فاتورة #${s.no} (${fmt(s.total)} جنيه)؟`)) return;
    try { await api.remove('sales', s.id); toast('اتحذفت'); setOpen(null); reload(); } catch (e) { fail(e); }
  };

  return (
    <>
      <PageHead title="المبيعات" sub={<>{rows.length} فاتورة — {monthLabel(month)} — الإجمالي <b className="num">{fmt(sum(rows, saleTotal))}</b></>}>
        <MonthPicker months={months} value={month} onChange={setMonth} />
        <input className="input" type="search" placeholder="دوّر على صنف أو عميل أو موظف…" value={q} onChange={(e) => setQ(e.target.value)} />
        <button type="button" className="btn" onClick={exportCSV}>⬇ Excel</button>
      </PageHead>
      {loading && !data ? <Loading /> : !rows.length ? <Empty>مفيش مبيعات في الشهر ده</Empty> : byDay.map(([d, list]) => (
        <section key={d} className="day-group">
          <div className="day-head"><b>{dayName(d)}، {dmy(d)}</b><span>{list.length} فاتورة · <b className="num">{fmt(sum(list, saleTotal))}</b></span></div>
          <div className="inv-grid">
            {list.map((s) => (
              <button type="button" key={s.id} className="inv-card" onClick={() => setOpen(s)}>
                <div className="inv-card-top"><b>فاتورة <span className="num">#{s.no}</span></b><MethodTag m={s.method} /></div>
                <ul>{s.lines.slice(0, 3).map((l, i) => <li key={i}><span>{l.name}{lineQty(l) > 1 && <i> ×{lineQty(l)}</i>}</span><span className="num">{fmt(lineQty(l) * num(l.price))}</span></li>)}
                  {s.lines.length > 3 && <li className="more">+ {s.lines.length - 3} صنف كمان…</li>}</ul>
                <div className="inv-card-bot"><small>{s.by_name || 'غير محدد'} · {s.lines.length} صنف{s.customer ? ` · ${s.customer}` : ''}</small><b className="num">{fmt(s.total)}</b></div>
              </button>
            ))}
          </div>
        </section>
      ))}
      {open && <InvoiceModal sale={open} onClose={() => setOpen(null)} onDelete={del} onEdit={() => { setOpen(null); nav('/', { state: { editSale: open } }); }} />}
    </>
  );
}
