import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useApp } from '../lib/store';
import { api } from '../lib/api';
import { addDays, dayName, dmy, fmt, todayStr } from '../lib/util';
import { PageHead } from '../components/ui';
import { WhoPicker, PosCard, InvoiceModal } from '../components/sale';
import { useDay, DayKpis, DayJournal, DaySales, DayOthers } from '../components/day';
import { RecordForm, TABLES } from '../components/records';
import PushCard from '../components/PushCard';

export default function AdminToday() {
  const { toast, fail } = useApp();
  const incoming = useLocation().state?.editSale;   // فاتورة جاية من صفحة المبيعات للتعديل
  const [date, setDate] = useState(incoming?.date || todayStr());
  const day = useDay(date);
  const [who, setWho] = useState(incoming?.by_name || null);
  const [shake, setShake] = useState(0);
  const [open, setOpen] = useState(null);
  const [edit, setEdit] = useState(incoming || null);
  const [form, setForm] = useState(null);   // {table, record}
  const isToday = date === todayStr();
  const needWho = () => { toast('اختار مين بيسجل الأول', 'err'); setShake((x) => x + 1); };

  const delSale = async (s) => {
    if (!confirm(`حذف فاتورة #${s.no} (${fmt(s.total)} جنيه)؟ هتتسجل في سجل التعديلات.`)) return;
    try { await api.remove('sales', s.id); toast('اتحذفت'); setOpen(null); day.reload(); } catch (e) { fail(e); }
  };
  const delRow = async (r) => {
    if (!confirm('حذف السطر ده؟')) return;
    try { await api.remove(r.tb, r.x.id); toast('اتحذف'); day.reload(); } catch (e) { fail(e); }
  };

  return (
    <>
      <PageHead title={`${dayName(date)}، ${dmy(date)}`} sub={isToday ? 'النهارده' : 'بتسجل على يوم غير النهارده'}>
        <button type="button" className="btn sm" onClick={() => setDate(addDays(date, -1))}>→ اللي قبله</button>
        <input type="date" className="input" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="اليوم" />
        <button type="button" className="btn sm" onClick={() => setDate(addDays(date, 1))}>اللي بعده ←</button>
        {!isToday && <button type="button" className="btn sm accent" onClick={() => setDate(todayStr())}>النهارده</button>}
      </PageHead>

      <PushCard />
      <DayKpis data={day.data} />

      <div className="split">
        <div className="stack">
          <WhoPicker value={who} onChange={setWho} shakeKey={shake} />
          <PosCard date={date} who={who} needWho={needWho} editSale={edit} onCancelEdit={() => setEdit(null)}
            onSaved={() => { setWho(null); setEdit(null); day.reload(); }} />
        </div>
        <div className="stack">
          <section className="card">
            <div className="card-head"><h3>تسجيل سريع</h3></div>
            <div className="quick">
              {['transfers', 'expenses', 'purchases', 'staff_withdrawals', 'personal', 'notes'].map((t) => (
                <button type="button" key={t} className="btn" onClick={() => setForm({ table: t })}>{TABLES[t].icon} {TABLES[t].one}</button>
              ))}
              <Link className="btn" to="/drawer">🗄️ كشف الدرج</Link>
            </div>
          </section>
          <DayJournal date={date} data={day.data} onChanged={day.reload}><Link className="btn sm" to="/drawer">الكشف الكامل</Link></DayJournal>
          <DaySales data={day.data} onOpen={setOpen} />
          <DayOthers data={day.data} actions={(r) => (
            <span className="row-acts">
              <button type="button" className="icon-btn" aria-label="تعديل" onClick={() => setForm({ table: r.tb, record: r.x })}>✎</button>
              <button type="button" className="icon-btn danger" aria-label="حذف" onClick={() => delRow(r)}>✕</button>
            </span>)} />
        </div>
      </div>

      {open && <InvoiceModal sale={open} onClose={() => setOpen(null)} onDelete={delSale}
        onEdit={(s) => { setEdit(s); setWho(s.by_name || null); setOpen(null); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />}
      {form && <RecordForm table={form.table} record={form.record} defaultDate={date} onClose={() => setForm(null)} onSaved={day.reload} />}
    </>
  );
}
