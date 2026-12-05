import { useApp, useLoad } from '../lib/store';
import { api } from '../lib/api';
import { fmt, num, sum, dmy, monthRange, monthLabel, minDate, todayStr, shapeJournal, journalMethods, purTotal, lineTotal, lineQty } from '../lib/util';
import { PageHead, MonthPicker, MethodTag, Loading } from '../components/ui';
import { useMonths } from './shared';

export default function Summary() {
  const { settings, fail, toast } = useApp();
  const { months, month, setMonth } = useMonths();
  const { data, loading, reload } = useLoad(async () => {
    const [from, end] = monthRange(month); const to = minDate(end, todayStr());
    const [sales, expenses, purchases, staff, personal, j, fixed, transfers] = await Promise.all([
      api.range('sales', from, end), api.range('expenses', from, end), api.range('purchases', from, end),
      api.range('staff_withdrawals', from, end), api.range('personal', from, end), api.journal(from, to), api.fixed(month), api.range('transfers', from, end)]);
    return { sales, expenses, purchases, staff, personal, transfers, days: shapeJournal(j), fixed };
  }, [month]);
  if (!data || !settings) return <Loading />;

  const { sales, expenses, purchases, staff, personal, days } = data;
  const fx = { rent: data.fixed?.rent ?? settings.rent, elec: data.fixed?.elec ?? settings.elec, ads: data.fixed?.ads ?? settings.ads };
  const tSales = sum(sales, (s) => num(s.total)), tPur = sum(purchases, purTotal), tExp = sum(expenses, (e) => num(e.amount));
  const emps = [...new Set([...settings.employees, ...staff.map((s) => s.emp)])];
  const tStaff = sum(staff, (s) => num(s.amount));
  const tFixed = num(fx.rent) + num(fx.elec) + num(fx.ads);
  const tFees = sum(data.transfers || [], (t) => num(t.fee));   // رسوم التحويلات بين المحافظ
  const totalExp = tExp + tFixed + tStaff + tFees, gross = tSales - tPur, net = gross - totalExp;
  const fund = sum(personal.filter((p) => p.type !== 'سحب'), (p) => num(p.amount)), wd = sum(personal.filter((p) => p.type === 'سحب'), (p) => num(p.amount));
  const openBal = days[0]?.all.open || 0, closeBal = days[days.length - 1]?.all.close || 0, book = openBal + net + fund - wd;
  const maxDay = Math.max(1, ...days.map((d) => d.all.sales));
  const best = days.reduce((a, d) => (d.all.sales > (a?.all.sales || 0) ? d : a), null);
  const group = (list, key, val) => { const m = {}; list.forEach((x) => { const k = key(x) || 'بدون فئة'; m[k] = (m[k] || 0) + val(x); }); return Object.entries(m).sort((a, b) => b[1] - a[1]); };
  const lines = sales.flatMap((s) => s.lines);
  const cats = group(lines, (l) => l.cat, lineTotal), ecats = group(expenses, (e) => e.cat, (e) => num(e.amount));
  const items = group(lines, (l) => l.name, lineTotal).slice(0, 8);
  const qtyOf = (n) => sum(lines.filter((l) => l.name === n), lineQty);
  const M = journalMethods(days, settings.methods);

  const saveFixed = async (k, v) => {
    try { await api.saveFixed(month, { ...fx, [k]: num(v) }); toast('✔ اتحفظ'); reload(); } catch (e) { fail(e); }
  };
  const row = (l, v, cls = '') => <tr className={cls}><td>{l}</td><td className="num">{v}</td></tr>;
  const fin = (k) => <input className="input sm num" type="number" step="any" defaultValue={fx[k]} key={`${month}-${k}-${fx[k]}`} onBlur={(e) => num(e.target.value) !== num(fx[k]) && saveFixed(k, e.target.value)} aria-label={k} />;
  const Bars = ({ list, color }) => { const mx = Math.max(1, ...list.map((x) => x[1])); return list.length ? list.map(([k, v]) => (
    <div className="hbar" key={k}><span>{k}</span><div className="track"><div style={{ width: `${(v / mx) * 100}%`, background: color }} /></div><b className="num">{fmt(v)}</b></div>)) : <div className="empty">—</div>; };

  return (
    <>
      <PageHead title="الملخص الشهري" sub={monthLabel(month)}>
        <MonthPicker months={months} value={month} onChange={setMonth} />
        <button type="button" className="btn" onClick={() => window.print()}>🖨 طباعة</button>
      </PageHead>
      {loading && <div className="refreshing" />}

      <div className="kpis">
        <div className="kpi hero"><span className="kpi-label">صافي الربح</span><b className={`num ${net < 0 ? 'bad' : ''}`}>{fmt(net)}</b><small>بعد المشتريات وكل المصروفات</small></div>
        <div className="kpi" style={{ '--accent': 'var(--leaf)' }}><span className="kpi-label">إجمالي المبيعات</span><b className="num">{fmt(tSales)}</b><small>{sales.length} فاتورة · متوسط {fmt(sales.length ? Math.round(tSales / sales.length) : 0)}</small></div>
        <div className="kpi" style={{ '--accent': 'var(--rust)' }}><span className="kpi-label">المصروفات + المشتريات</span><b className="num">{fmt(totalExp + tPur)}</b></div>
        <div className="kpi" style={{ '--accent': 'var(--sage-700)' }}><span className="kpi-label">الرصيد آخر الشهر</span><b className="num">{fmt(closeBal)}</b><small>{best?.all.sales ? `أعلى يوم ${dmy(best.date).slice(0, 5)} (${fmt(best.all.sales)})` : '—'}</small></div>
      </div>

      <div className="split">
        <section className="card">
          <div className="card-head"><h3>قائمة الدخل</h3></div>
          <table className="stmt"><tbody>
            {row('إجمالي المبيعات', fmt(tSales))}{row('(−) المشتريات (بضاعة)', fmt(tPur))}{row('مجمل الربح', fmt(gross), 'sub')}
            <tr className="sec"><td colSpan={2}>المصروفات</td></tr>
            {row('المصروفات النثرية', fmt(tExp))}{tFees > 0 && row('رسوم التحويلات', fmt(tFees))}{row('الإيجار', fin('rent'))}{row('الكهرباء', fin('elec'))}{row('دعاية وتسويق', fin('ads'))}
            {emps.map((e) => <tr key={e}><td>رواتب ومسحوبات — {e}</td><td className="num">{fmt(sum(staff.filter((s) => s.emp === e), (s) => num(s.amount)))}</td></tr>)}
            {row('إجمالي المصروفات', fmt(totalExp), 'sub')}
            {row('صافي الربح', <span className={net < 0 ? 'bad' : ''}>{fmt(net)}</span>, 'hl')}
            <tr className="sec"><td colSpan={2}>حركة رأس المال</td></tr>
            {row('رصيد بداية الشهر (كل الطرق)', fmt(openBal))}{row('(+) تمويل خارجي', fmt(fund))}{row('(−) سحب شخصي', fmt(wd))}
            {row('الرصيد الدفتري آخر الشهر', fmt(book), 'sub')}{row('الرصيد الفعلي من كشف الدرج', fmt(closeBal))}
            {row(<>الفرق <small className="muted">(غالبًا مصروفات ثابتة اتدفعت من برّه الدرج)</small></>, fmt(closeBal - book))}
          </tbody></table>
          <p className="hint">الإيجار والكهرباء والدعاية بتتعدل هنا للشهر ده بس. الافتراضي في الإعدادات.</p>
        </section>
        <div className="stack">
          <section className="card">
            <div className="card-head"><h3>المبيعات اليومية</h3></div>
            <div className="bars" role="img" aria-label="رسم المبيعات اليومية">
              {days.map((d) => <div key={d.date} className="bar" style={{ height: `${(d.all.sales / maxDay) * 100}%` }} title={`${dmy(d.date)}: ${fmt(d.all.sales)}`} />)}
            </div>
            <div className="bar-x">{days.map((d) => <span key={d.date}>{+d.date.slice(8) % 5 === 1 ? +d.date.slice(8) : ''}</span>)}</div>
          </section>
          <section className="card"><div className="card-head"><h3>المبيعات حسب الفئة</h3></div><Bars list={cats} color="var(--kraft)" /></section>
        </div>
      </div>

      <div className="grid3">
        <section className="card"><div className="card-head"><h3>أعلى الأصناف إيرادًا</h3></div>
          <ol className="rank">{items.map(([n, v]) => <li key={n}><span>{n} <small className="muted num">×{qtyOf(n)}</small></span><b className="num">{fmt(v)}</b></li>)}</ol></section>
        <section className="card"><div className="card-head"><h3>المصروفات حسب البند</h3></div><Bars list={ecats} color="var(--rust)" /></section>
        <section className="card"><div className="card-head"><h3>المبيعات حسب طريقة الدفع</h3></div>
          <ul className="rows">{M.map((m) => <li key={m}><MethodTag m={m} /><b className="num">{fmt(sum(sales.filter((s) => s.method === m), (s) => num(s.total)))}</b></li>)}</ul></section>
      </div>
    </>
  );
}
