import { useState } from 'react';
import { useApp, useLoad } from '../lib/store';
import { api } from '../lib/api';
import { fmt, num, sum, dayName, dmy, monthRange, monthLabel, minDate, todayStr, shapeJournal, journalMethods } from '../lib/util';
import { PageHead, MonthPicker, Diff, Loading, methodColor } from '../components/ui';
import { useMonths } from './shared';

export default function Drawer() {
  const { settings, fail, toast } = useApp();
  const { months, month, setMonth } = useMonths();
  const [tab, setTab] = useState('all');
  const { data, loading, reload } = useLoad(async () => {
    const [from, end] = monthRange(month); const to = minDate(end, todayStr());
    const [j, c] = await Promise.all([api.journal(from, to), api.counts(from, to)]);
    const counts = {}; c.forEach((x) => ((counts[x.date] ||= {})[x.method] = num(x.amount)));
    return { days: shapeJournal(j), counts };
  }, [month]);

  const days = data?.days || [], counts = data?.counts || {};
  const M = journalMethods(days, settings?.methods);
  const t = tab === 'all' || M.includes(tab) ? tab : 'all';
  const pick = (d) => (t === 'all' ? d.all : d.m[t] || { open: 0, close: 0, in: 0, out: 0 });
  const tot = (k) => sum(days, (d) => pick(d)[k] || 0);
  const first = days[0], last = days[days.length - 1];
  const dayDiff = (d) => {
    const ms = (t === 'all' ? M : [t]).filter((m) => counts[d.date]?.[m] !== undefined);
    return ms.length ? sum(ms, (m) => counts[d.date][m] - (d.m[m]?.close || 0)) : null;
  };
  const diffs = days.map(dayDiff).filter((v) => v != null);
  const setCount = async (date, m, v) => {
    try { await api.setCount(date, m, v); toast('✔ اتسجل الجرد'); reload(); } catch (e) { fail(e); }
  };

  return (
    <>
      <PageHead title="كشف الدرج" sub={`${t === 'all' ? 'اليومية الإجمالية — كل الفلوس' : `يومية ${t}`} — ${monthLabel(month)}`}>
        <MonthPicker months={months} value={month} onChange={setMonth} />
        <button type="button" className="btn" onClick={() => window.print()}>🖨 طباعة</button>
      </PageHead>

      <div className="ledger-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={t === 'all'} className={`ledger-tab ${t === 'all' ? 'on' : ''}`} style={{ '--accent': 'var(--kraft)' }} onClick={() => setTab('all')}>
          <span>الإجمالي</span><b className="num">{fmt(last?.all.close || 0)}</b></button>
        {M.map((m) => (
          <button type="button" role="tab" aria-selected={t === m} key={m} className={`ledger-tab ${t === m ? 'on' : ''}`} style={{ '--accent': methodColor(m) }} onClick={() => setTab(m)}>
            <span>{m}{!settings?.methods.includes(m) && ' (قديمة)'}</span><b className="num">{fmt(last?.m[m]?.close || 0)}</b></button>
        ))}
      </div>

      <div className="kpis five">
        <div className="kpi"><span className="kpi-label">أول الشهر</span><b className="num">{fmt(first ? pick(first).open : 0)}</b></div>
        <div className="kpi" style={{ '--accent': 'var(--leaf)' }}><span className="kpi-label">(+) داخل</span><b className="num">{fmt(tot('in'))}</b><small>مبيعات {fmt(tot('sales'))} · تمويل {fmt(tot('funding'))}</small></div>
        <div className="kpi" style={{ '--accent': 'var(--rust)' }}><span className="kpi-label">(−) خارج</span><b className="num">{fmt(tot('out'))}</b><small>مصروفات · مشتريات · موظفين · سحب</small></div>
        <div className="kpi hero"><span className="kpi-label">الرصيد دلوقتي</span><b className="num">{fmt(last ? pick(last).close : 0)}</b><small>{last ? `لحد ${dmy(last.date)}` : ''}</small></div>
        <div className="kpi"><span className="kpi-label">عجز / زيادة الشهر</span><b className="num"><Diff v={diffs.length ? sum(diffs, (v) => v) : null} /></b><small>{diffs.length} يوم متجرد</small></div>
      </div>

      {loading && !data ? <Loading /> : (
        <div className="table-card"><table className="data ledger">
          <thead><tr><th>التاريخ</th><th>اليوم</th><th>افتتاحي</th><th>(+) مبيعات</th><th>(+) تمويل</th><th>(−) مصروفات</th><th>(−) مشتريات</th><th>(−) موظفين</th><th>(−) سحب شخصي</th><th>(⇄) تحويلات</th>
            {t === 'all' ? <>{M.map((m) => <th key={m}>ختامي {m}</th>)}<th>الإجمالي آخر اليوم</th><th>عجز / زيادة</th></> : <><th>ختامي</th><th>الجرد الفعلي</th><th>عجز / زيادة</th></>}</tr></thead>
          <tbody>{days.length ? days.map((d) => {
            const o = pick(d); const quiet = !o.in && !o.out;
            return (
              <tr key={d.date} className={quiet ? 'quiet' : ''}>
                <td className="num">{dmy(d.date)}</td><td>{dayName(d.date)}</td><td className="num">{fmt(o.open)}</td>
                <td className="num good">{fmt(o.sales)}</td><td className="num">{fmt(o.funding)}</td><td className="num">{fmt(o.expenses)}</td>
                <td className="num">{fmt(o.purchases)}</td><td className="num">{fmt(o.staff)}</td><td className="num">{fmt(o.withdraw)}</td><td className="num">{o.transfer_in || o.transfer_out ? fmt(o.transfer_in - o.transfer_out) : fmt(0)}</td>
                {t === 'all' ? <>
                  {M.map((m) => <td key={m} className="num">{fmt(d.m[m]?.close || 0)}</td>)}
                  <td className="num strong col-hl">{fmt(o.close)}</td><td><Diff v={dayDiff(d)} /></td>
                </> : <>
                  <td className="num strong col-hl">{fmt(o.close)}</td>
                  <td><CountInput value={counts[d.date]?.[t]} onCommit={(v) => setCount(d.date, t, v)} label={`جرد ${t} ${dmy(d.date)}`} /></td>
                  <td>{counts[d.date]?.[t] !== undefined && <Diff v={counts[d.date][t] - o.close} />}</td>
                </>}
              </tr>
            );
          }) : <tr><td colSpan={20} className="empty">الشهر ده قبل تاريخ بداية الحسابات</td></tr>}</tbody>
          {days.length > 0 && <tfoot><tr><td colSpan={2}>إجمالي الشهر</td><td className="num">{fmt(pick(first).open)}</td>
            <td className="num">{fmt(tot('sales'))}</td><td className="num">{fmt(tot('funding'))}</td><td className="num">{fmt(tot('expenses'))}</td>
            <td className="num">{fmt(tot('purchases'))}</td><td className="num">{fmt(tot('staff'))}</td><td className="num">{fmt(tot('withdraw'))}</td><td className="num">{fmt(tot('transfer_in') - tot('transfer_out'))}</td>
            {t === 'all' ? <>{M.map((m) => <td key={m} className="num">{fmt(last.m[m]?.close || 0)}</td>)}<td className="num">{fmt(last.all.close)}</td><td /></> : <><td className="num">{fmt(pick(last).close)}</td><td colSpan={2} /></>}
          </tr></tfoot>}
        </table></div>
      )}
      <p className="hint">{t === 'all' ? 'افتتاحي + الداخل − الخارج = آخر اليوم. الجرد بيتكتب في تبويب كل طريقة دفع.' : `اكتب في «الجرد الفعلي» رصيد ${t} آخر اليوم، والفرق بيظهر لوحده.`}</p>
    </>
  );
}

function CountInput({ value, onCommit, label }) {
  const [v, setV] = useState(null);
  return <input className="input sm num count" type="number" step="any" aria-label={label} placeholder="—" value={v ?? (value ?? '')}
    onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    onBlur={() => { if (v !== null && String(v) !== String(value ?? '')) onCommit(v); setV(null); }} />;
}
