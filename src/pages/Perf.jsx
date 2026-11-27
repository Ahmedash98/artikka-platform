import { useApp, useLoad } from '../lib/store';
import { api } from '../lib/api';
import { fmt, num, sum, dmy, dayName, monthRange, monthLabel, lineQty, initial } from '../lib/util';
import { PageHead, MonthPicker, Loading, Empty } from '../components/ui';
import { useMonths } from './shared';

const NONE = 'غير محدد';

export default function Perf() {
  const { settings, saveSettings } = useApp();
  const { months, month, setMonth } = useMonths();
  const { data } = useLoad(async () => {
    const [from, to] = monthRange(month);
    const [sales, expenses, staff] = await Promise.all([api.range('sales', from, to), api.range('expenses', from, to), api.range('staff_withdrawals', from, to)]);
    return { sales, expenses, staff };
  }, [month]);
  if (!data || !settings) return <Loading />;

  const { sales } = data;
  const pct = num(settings.commission), target = num(settings.target);
  const tSales = sum(sales, (s) => num(s.total));
  const names = [...new Set([...settings.employees, ...sales.map((s) => s.by_name || NONE)])];
  const P = names.map((n) => {
    const mine = sales.filter((s) => (s.by_name || NONE) === n);
    const total = sum(mine, (s) => num(s.total));
    const byDay = {}; mine.forEach((s) => (byDay[s.date] = (byDay[s.date] || 0) + num(s.total)));
    const isEmp = settings.employees.includes(n);
    return { n, isEmp, total, count: mine.length, avg: mine.length ? total / mine.length : 0, share: tSales ? (total / tSales) * 100 : 0,
      items: sum(mine, (s) => sum(s.lines, lineQty)), byDay, days: Object.keys(byDay).length,
      best: Object.entries(byDay).sort((a, b) => b[1] - a[1])[0],
      exp: data.expenses.filter((x) => x.by_name === n).length,
      wd: sum(data.staff.filter((x) => x.emp === n), (x) => num(x.amount)),
      bonus: isEmp ? (Math.max(0, total - target) * pct) / 100 : 0 };
  }).filter((p) => p.isEmp || p.count).sort((a, b) => b.total - a.total);
  const max = Math.max(1, ...P.map((p) => p.total));
  const dayList = [...new Set(sales.map((s) => s.date))].sort();
  const rank = (i) => String(i + 1);

  return (
    <>
      <PageHead title="أداء الموظفين" sub={<>{monthLabel(month)} — إجمالي المحل <b className="num">{fmt(tSales)}</b></>}>
        <MonthPicker months={months} value={month} onChange={setMonth} />
        <button type="button" className="btn" onClick={() => window.print()}>🖨 طباعة</button>
      </PageHead>

      <section className="card bonus-card no-print">
        <div className="card-head"><h3>حساب الحوافز</h3></div>
        <div className="bonus-set">
          <label>نسبة الحافز <input className="input sm num" type="number" min="0" step="any" defaultValue={pct} key={`p${pct}`} onBlur={(e) => num(e.target.value) !== pct && saveSettings({ commission: Math.max(0, num(e.target.value)) })} /> %</label>
          <label>التارجت الشهري لكل موظف <input className="input sm num" type="number" min="0" step="any" defaultValue={target} key={`t${target}`} onBlur={(e) => num(e.target.value) !== target && saveSettings({ target: Math.max(0, num(e.target.value)) })} /> جنيه</label>
          <span className="hint">الحافز = {pct}% × (المبيعات{target ? ` − ${fmt(target)}` : ''}){target ? ' — اللي تحت التارجت مالوش حافز' : ''}</span>
        </div>
      </section>

      {!P.length ? <Empty>لسه مفيش موظفين أو مبيعات</Empty> : (
        <div className="perf-grid">
          {P.map((p, i) => (
            <section className={`card perf ${i === 0 && p.total ? 'lead' : ''}`} key={p.n}>
              <div className="perf-top"><span className="perf-rank">{rank(i)}</span><span className="av lg">{initial(p.n)}</span>
                <div><b>{p.n}</b><small>{p.count} فاتورة · {p.days} يوم</small></div></div>
              <b className="perf-num num">{fmt(p.total)}</b>
              <div className="track"><div style={{ width: `${(p.total / max) * 100}%` }} /></div>
              <div className="perf-meta"><span className="num">{p.share.toFixed(1)}% من المبيعات</span><span>متوسط <span className="num">{fmt(Math.round(p.avg))}</span></span></div>
              {p.isEmp ? <>
                <div className="gift-tag small"><span>الحافز</span><b className="num">{fmt(Math.round(p.bonus))}</b></div>
                {target > 0 && <small className={p.total >= target ? 'good' : 'muted'}>{p.total >= target ? '✔ عدّى التارجت' : `فاضل ${fmt(target - p.total)} على التارجت`}</small>}
              </> : <small className="muted">فواتير من غير اسم موظف</small>}
            </section>
          ))}
        </div>
      )}

      <div className="table-card"><table className="data">
        <thead><tr><th>#</th><th>الموظف</th><th>الفواتير</th><th>القطع</th><th>المبيعات</th><th>متوسط الفاتورة</th><th>النسبة</th><th>أعلى يوم</th><th>مصروفات سجلها</th><th>مسحوباته</th><th>الحافز</th></tr></thead>
        <tbody>{P.map((p, i) => (
          <tr key={p.n}><td>{rank(i)}</td><td><b>{p.n}</b></td><td className="num">{p.count}</td><td className="num">{p.items}</td><td className="num strong">{fmt(p.total)}</td>
            <td className="num">{fmt(Math.round(p.avg))}</td><td className="num">{p.share.toFixed(1)}%</td><td className="num">{p.best ? `${dmy(p.best[0]).slice(0, 5)} (${fmt(p.best[1])})` : '—'}</td>
            <td className="num">{p.exp}</td><td className="num">{fmt(p.wd)}</td><td className="num good">{p.isEmp ? fmt(Math.round(p.bonus)) : '—'}</td></tr>))}</tbody>
        <tfoot><tr><td colSpan={2}>الإجمالي</td><td className="num">{sales.length}</td><td className="num">{sum(P, (p) => p.items)}</td><td className="num">{fmt(tSales)}</td>
          <td className="num">{fmt(sales.length ? Math.round(tSales / sales.length) : 0)}</td><td>100%</td><td /><td /><td className="num">{fmt(sum(P, (p) => p.wd))}</td><td className="num">{fmt(Math.round(sum(P, (p) => p.bonus)))}</td></tr></tfoot>
      </table></div>

      {dayList.length > 0 && <>
        <h2 className="section-title">مبيعات كل موظف يوم بيوم</h2>
        <div className="table-card"><table className="data">
          <thead><tr><th>التاريخ</th><th>اليوم</th>{P.map((p) => <th key={p.n}>{p.n}</th>)}<th>الإجمالي</th></tr></thead>
          <tbody>{dayList.map((d) => (
            <tr key={d}><td className="num">{dmy(d)}</td><td>{dayName(d)}</td>{P.map((p) => <td key={p.n} className="num">{p.byDay[d] ? fmt(p.byDay[d]) : <span className="muted">—</span>}</td>)}
              <td className="num strong">{fmt(sum(P, (p) => p.byDay[d] || 0))}</td></tr>))}</tbody>
        </table></div>
      </>}
    </>
  );
}
