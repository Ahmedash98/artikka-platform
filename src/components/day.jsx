import { useState } from 'react';
import { useApp, useLoad } from '../lib/store';
import { api } from '../lib/api';
import { fmt, num, sum, shapeJournal, journalMethods, purTotal } from '../lib/util';
import { Diff, MethodTag, methodColor } from './ui';
import { CountUp, Sprig } from './flora';

// كل بيانات يوم واحد: اليومية + الحركات + الجرد
export function useDay(date) {
  const { isAdmin } = useApp();
  return useLoad(async () => {
    const [j, sales, expenses, staff, counts, purchases, personal, transfers] = await Promise.all([
      api.journal(date, date), api.range('sales', date, date), api.range('expenses', date, date),
      api.range('staff_withdrawals', date, date), api.counts(date, date),
      isAdmin ? api.range('purchases', date, date) : [], isAdmin ? api.range('personal', date, date) : [], api.range('transfers', date, date),
    ]);
    const day = shapeJournal(j)[0] || null;
    const cnt = {}; counts.forEach((c) => (cnt[c.method] = num(c.amount)));
    return { day, sales, expenses, staff, purchases, personal, transfers, counts: cnt };
  }, [date, isAdmin]);
}

export function DayKpis({ data }) {
  const { settings } = useApp();
  const sales = data?.sales || []; const tot = sum(sales, (s) => num(s.total));
  const methods = journalMethods(data?.day ? [data.day] : [], settings?.methods);
  return (
    <div className="kpis">
      <div className="kpi hero">
        <Sprig className="kpi-sprig" />
        <span className="kpi-label">مبيعات النهارده</span>
        <b><CountUp value={tot} /></b>
        <small>{sales.length} فاتورة · متوسط <span className="num">{fmt(sales.length ? Math.round(tot / sales.length) : 0)}</span></small>
      </div>
      {methods.map((m) => (
        <div className="kpi" key={m} style={{ '--accent': methodColor(m) }}>
          <span className="kpi-label">رصيد {m}</span>
          <b><CountUp value={data?.day?.m[m]?.close || 0} /></b>
          <small>بيع النهارده <span className="num">{fmt(sum(sales.filter((s) => s.method === m), (s) => num(s.total)))}</span></small>
        </div>
      ))}
    </div>
  );
}

export function DayJournal({ date, data, onChanged, children }) {
  const { settings, fail, toast } = useApp();
  const [draft, setDraft] = useState({});
  const day = data?.day;
  if (!day) return <section className="card"><div className="card-head"><h3>يومية اليوم</h3></div><div className="empty">اليوم ده قبل تاريخ بداية الحسابات</div></section>;
  const methods = journalMethods([day], settings?.methods);
  const counts = data.counts || {};
  const counted = methods.filter((m) => counts[m] !== undefined);
  const commit = async (m) => {
    if (draft[m] === undefined) return;
    try { await api.setCount(date, m, draft[m]); setDraft((d) => { const x = { ...d }; delete x[m]; return x; }); toast('✔ اتسجل الجرد'); onChanged?.(); }
    catch (e) { fail(e); }
  };
  return (
    <section className="card">
      <div className="card-head"><h3>يومية اليوم</h3>{children}</div>
      <div className="table-scroll">
        <table className="journal">
          <thead><tr><th /><th>افتتاحي</th><th>داخل</th><th>خارج</th><th>آخر اليوم</th><th>الجرد الفعلي</th><th>الفرق</th></tr></thead>
          <tbody>
            {methods.map((m) => {
              const o = day.m[m] || { open: 0, in: 0, out: 0, close: 0 };
              const c = counts[m];
              return (
                <tr key={m}>
                  <td><MethodTag m={m} /></td>
                  <td className="num">{fmt(o.open)}</td>
                  <td className="num good">{fmt(o.in)}</td>
                  <td className="num bad">{fmt(o.out)}</td>
                  <td className="num strong">{fmt(o.close)}</td>
                  <td><input className="input sm num count" type="number" step="any" inputMode="decimal" aria-label={`جرد ${m}`} placeholder="—"
                    value={draft[m] ?? (c ?? '')} onChange={(e) => setDraft({ ...draft, [m]: e.target.value })}
                    onBlur={() => commit(m)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} /></td>
                  <td>{c !== undefined && <Diff v={c - o.close} />}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot><tr>
            <td>الإجمالي</td><td className="num">{fmt(day.all.open)}</td><td className="num">{fmt(day.all.in)}</td>
            <td className="num">{fmt(day.all.out)}</td><td className="num">{fmt(day.all.close)}</td>
            <td className="num">{counted.length ? <>{fmt(sum(counted, (m) => counts[m]))}{counted.length < methods.length && <small className="muted block">{counted.length} من {methods.length}</small>}</> : ''}</td>
            <td>{counted.length ? <Diff v={sum(counted, (m) => counts[m] - (day.m[m]?.close || 0))} /> : ''}</td>
          </tr></tfoot>
        </table>
      </div>
      <p className="hint">آخر اليوم اكتب اللي في الدرج فعلًا، ورصيد المحفظة وإنستا باي من التطبيق.</p>
    </section>
  );
}

export function DaySales({ data, onOpen, actions }) {
  const sales = data?.sales || [];
  return (
    <section className="card">
      <div className="card-head"><h3>فواتير اليوم</h3><span className="hint num">{sales.length} فاتورة · {fmt(sum(sales, (s) => num(s.total)))}</span></div>
      {sales.length ? (
        <ul className="rows">
          {sales.map((s) => (
            <li key={s.id}>
              <button type="button" className="row-main" onClick={() => onOpen(s)}>
                <b><span className="num">#{s.no}</span> {s.lines.map((l) => l.name).join(' + ')}</b>
                <small>{s.by_name || 'غير محدد'}{s.customer ? ` · ${s.customer}` : ''} · <MethodTag m={s.method} />{s.note ? ` · ${s.note}` : ''}</small>
              </button>
              <b className="num">{fmt(s.total)}</b>
              {actions?.(s)}
            </li>
          ))}
        </ul>
      ) : <div className="empty">لسه مفيش فواتير النهارده</div>}
    </section>
  );
}

export function DayOthers({ data, actions }) {
  const rows = [
    ...(data?.expenses || []).map((x) => ({ t: 'مصروف', d: [x.cat, x.descr].filter(Boolean).join(' — '), a: -num(x.amount), x, tb: 'expenses' })),
    ...(data?.purchases || []).map((x) => ({ t: 'مشتريات', d: x.item, a: -purTotal(x), x, tb: 'purchases' })),
    ...(data?.staff || []).map((x) => ({ t: 'سحب موظف', d: x.emp, a: -num(x.amount), x, tb: 'staff_withdrawals' })),
    ...(data?.transfers || []).map((x) => ({ t: 'تحويل', d: `${x.from_method} ← ${x.to_method}${num(x.fee) ? ` (رسوم ${fmt(x.fee)})` : ''}`, a: num(x.amount), x, tb: 'transfers', neutral: true })),
    ...(data?.personal || []).map((x) => ({ t: x.type === 'سحب' ? 'سحب شخصي' : 'تمويل', d: x.note, a: x.type === 'سحب' ? -num(x.amount) : num(x.amount), x, tb: 'personal' })),
  ];
  if (!rows.length) return null;
  return (
    <section className="card">
      <div className="card-head"><h3>حركات تانية النهارده</h3></div>
      <ul className="rows">
        {rows.map((r) => (
          <li key={r.x.id}>
            <div className="row-main"><b>{r.t}{r.d ? ` — ${r.d}` : ''}</b><small>{r.x.by_name || '—'}{r.x.method ? <> · <MethodTag m={r.x.method} /></> : ''}</small></div>
            <b className={`num ${r.neutral ? '' : r.a < 0 ? 'bad' : 'good'}`}>{r.neutral ? '⇄ ' : ''}{fmt(r.a)}</b>
            {actions?.(r)}
          </li>
        ))}
      </ul>
    </section>
  );
}
