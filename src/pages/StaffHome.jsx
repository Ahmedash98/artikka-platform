import { useState } from 'react';
import { useApp } from '../lib/store';
import { api } from '../lib/api';
import { num, todayStr, initial } from '../lib/util';
import { Seg } from '../components/ui';
import Topbar from '../components/Topbar';
import Icon from '../components/icons';
import PushCard from '../components/PushCard';
import { useAnnouncements, useAnnounceGate, AnnounceOverlay } from '../components/announce';
import { WhoPicker, PosCard, InvoiceModal } from '../components/sale';
import { useDay, DayKpis, DayJournal, DaySales, DayOthers } from '../components/day';

// شاشة الموظفين: تسجيل فاتورة / مصروف / سحب + يومية النهارده
export default function StaffHome() {
  const { settings, toast, fail, profile } = useApp();
  const me = profile?.full_name || null;        // حساب شخصي: اسم الموظفة ثابت على كل تسجيل
  const date = todayStr();
  const day = useDay(date);
  const ann = useAnnouncements(me);
  const gate = useAnnounceGate(ann);
  const [who, setWho] = useState(me);
  const [shake, setShake] = useState(0);
  const [tab, setTab] = useState('sale');
  const [open, setOpen] = useState(null);
  const needWho = () => { toast('اختار اسمك الأول', 'err'); setShake((x) => x + 1); document.getElementById('who')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
  const done = () => { setWho(me); day.reload(); };

  return (
    <div className="staff">
      <Topbar logo bellCount={ann.pending.length} onBell={gate.show} />
      <main className="main page-enter">
      {ann.live.length > 0 && (
        <button type="button" className={`ann-strip ${ann.live[0].level}`} onClick={gate.show}>
          <Icon name="announce" size={18} /><b>{ann.live[0].title}</b>
          {ann.live.length > 1 && <span className="num">+{ann.live.length - 1}</span>}<span className="ann-strip-cta">اقرا</span>
        </button>
      )}

      <PushCard />
      <DayKpis data={day.data} />

      <div className="split">
        <div className="stack">
          {me ? (
            <section className="card who-card who-me"><span className="av">{initial(me)}</span><div><b>بتسجلي باسم {me}</b><small>أي فاتورة أو مصروف أو سحب هيتسجل باسمك تلقائي</small></div></section>
          ) : <WhoPicker value={who} onChange={setWho} shakeKey={shake} />}
          <div className="tabs" role="tablist">
            {[['sale', 'فاتورة بيع'], ['expense', 'مصروف'], ['transfer', 'تحويل'], ['withdraw', 'سحب موظف']].map(([k, l]) => (
              <button type="button" role="tab" aria-selected={tab === k} key={k} className={`tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{l}</button>
            ))}
          </div>
          {tab === 'sale' && <PosCard date={date} who={who} needWho={needWho} onSaved={done} />}
          {tab === 'expense' && <QuickExpense who={who} needWho={needWho} onSaved={done} settings={settings} toast={toast} fail={fail} />}
          {tab === 'transfer' && <QuickTransfer who={who} needWho={needWho} onSaved={done} settings={settings} toast={toast} fail={fail} day={day.data?.day} />}
          {tab === 'withdraw' && <QuickWithdraw who={who} needWho={needWho} onSaved={done} settings={settings} toast={toast} fail={fail} />}
        </div>
        <div className="stack">
          <DayJournal date={date} data={day.data} onChanged={day.reload} />
          <DaySales data={day.data} onOpen={setOpen} />
          <DayOthers data={day.data} />
          <p className="hint">لو سجلت حاجة غلط بلّغ المدير يعدّلها.</p>
        </div>
      </div>
      </main>
      {open && <InvoiceModal sale={open} onClose={() => setOpen(null)} />}
      {gate.open && <AnnounceOverlay ann={ann} onClose={gate.close} />}
    </div>
  );
}

function QuickExpense({ who, needWho, onSaved, settings, toast, fail }) {
  const [f, setF] = useState({ cat: settings.expense_cats[0] || '', descr: '', amount: '', method: settings.methods[0], note: '' });
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    if (num(f.amount) <= 0) return toast('اكتب المبلغ', 'err');
    if (!who) return needWho();
    setBusy(true);
    try { await api.insert('expenses', { ...f, amount: num(f.amount), date: todayStr(), by_name: who }); toast(`✔ مصروف ${f.amount} باسم ${who}`); setF({ ...f, descr: '', amount: '', note: '' }); onSaved(); }
    catch (err) { fail(err); } finally { setBusy(false); }
  };
  return (
    <form className="card" onSubmit={save}>
      <div className="card-head"><h3>تسجيل مصروف</h3></div>
      <div className="form-grid">
        <div className="field"><label htmlFor="xc">البند</label><select id="xc" className="select" value={f.cat} onChange={(e) => setF({ ...f, cat: e.target.value })}>{settings.expense_cats.map((c) => <option key={c}>{c}</option>)}</select></div>
        <div className="field"><label htmlFor="xa">المبلغ *</label><input id="xa" className="input num" type="number" step="any" inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} placeholder="0" /></div>
        <div className="field full"><label htmlFor="xd">التفاصيل</label><input id="xd" className="input" value={f.descr} onChange={(e) => setF({ ...f, descr: e.target.value })} placeholder="مثال: شحن رصيد خط المحل" /></div>
        <div className="field full"><label>اتدفع من</label><Seg options={settings.methods} value={f.method} onChange={(v) => setF({ ...f, method: v })} /></div>
        <div className="field full"><label htmlFor="xn">ملاحظة</label><input id="xn" className="input" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></div>
      </div>
      <div className="form-actions"><button className="btn primary big" disabled={busy}>✔ حفظ المصروف</button></div>
    </form>
  );
}

// تحويل بين طرق الدفع (مثلًا من محفظة كاش للدرج)
function QuickTransfer({ who, needWho, onSaved, settings, toast, fail, day }) {
  const ms = settings.methods;
  const [f, setF] = useState({ from: ms[1] || ms[0], to: ms[0], amount: '', fee: '', note: '' });
  const [busy, setBusy] = useState(false);
  const pick = (k, v) => setF((x) => {
    const n = { ...x, [k]: v };
    if (n.from === n.to) n[k === 'from' ? 'to' : 'from'] = ms.find((m) => m !== v);   // ميبقوش نفس الطريقة
    return n;
  });
  const bal = (m) => day?.m?.[m]?.close;
  const save = async (e) => {
    e.preventDefault();
    if (num(f.amount) <= 0) return toast('اكتب المبلغ', 'err');
    if (f.from === f.to) return toast('اختار طريقتين مختلفتين', 'err');
    if (!who) return needWho();
    setBusy(true);
    try {
      await api.insert('transfers', { from_method: f.from, to_method: f.to, amount: num(f.amount), fee: num(f.fee), note: f.note, date: todayStr(), by_name: who });
      toast(`✔ اتحول ${f.amount} من ${f.from} لـ ${f.to}`); setF({ ...f, amount: '', fee: '', note: '' }); onSaved();
    } catch (err) { fail(err); } finally { setBusy(false); }
  };
  return (
    <form className="card" onSubmit={save}>
      <div className="card-head"><h3>تحويل بين طرق الدفع</h3><span className="hint">مش بيغير إجمالي الفلوس — بينقلها بس</span></div>
      <div className="transfer-flow">
        <div className="field"><label>من</label><Seg options={ms} value={f.from} onChange={(v) => pick('from', v)} />
          {bal(f.from) !== undefined && <small className="hint">الرصيد دلوقتي: <b className="num">{bal(f.from).toLocaleString('en-US')}</b></small>}</div>
        <button type="button" className="swap" aria-label="اعكس الاتجاه" onClick={() => setF({ ...f, from: f.to, to: f.from })}>⇅</button>
        <div className="field"><label>إلى</label><Seg options={ms.filter((m) => m !== f.from)} value={f.to} onChange={(v) => pick('to', v)} />
          {bal(f.to) !== undefined && <small className="hint">الرصيد دلوقتي: <b className="num">{bal(f.to).toLocaleString('en-US')}</b></small>}</div>
      </div>
      <div className="form-grid">
        <div className="field"><label htmlFor="ta">المبلغ *</label><input id="ta" className="input num" type="number" step="any" inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} placeholder="0" /></div>
        <div className="field"><label htmlFor="tf">رسوم التحويل <i>لو فيه</i></label><input id="tf" className="input num" type="number" step="any" inputMode="decimal" value={f.fee} onChange={(e) => setF({ ...f, fee: e.target.value })} placeholder="0" /></div>
        <div className="field full"><label htmlFor="tn">ملاحظة</label><input id="tn" className="input" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="مثال: سحب من فودافون كاش" /></div>
      </div>
      {num(f.amount) > 0 && bal(f.from) !== undefined && num(f.amount) + num(f.fee) > bal(f.from) && <p className="form-err">⚠️ المبلغ أكبر من رصيد {f.from} المسجل ({bal(f.from).toLocaleString('en-US')}). اتأكد من الرقم، أو إن فيه حاجة متسجلتش.</p>}
      {num(f.amount) > 0 && <p className="hint transfer-sum">هيخرج <b className="num">{(num(f.amount) + num(f.fee)).toLocaleString('en-US')}</b> من {f.from}، ويدخل <b className="num">{num(f.amount).toLocaleString('en-US')}</b> {f.to}{num(f.fee) ? ` (والرسوم ${num(f.fee)} مصروف)` : ''}.</p>}
      <div className="form-actions"><button className="btn primary big" disabled={busy}>🔄 حفظ التحويل</button></div>
    </form>
  );
}

function QuickWithdraw({ who, needWho, onSaved, settings, toast, fail }) {
  const [f, setF] = useState({ amount: '', method: settings.methods[0], note: '' });
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    if (num(f.amount) <= 0) return toast('اكتب المبلغ', 'err');
    if (!who) return needWho();
    setBusy(true);
    try { await api.insert('staff_withdrawals', { ...f, amount: num(f.amount), emp: who, date: todayStr(), by_name: who }); toast(`✔ سحب ${f.amount} لـ ${who}`); setF({ ...f, amount: '', note: '' }); onSaved(); }
    catch (err) { fail(err); } finally { setBusy(false); }
  };
  return (
    <form className="card" onSubmit={save}>
      <div className="card-head"><h3>تسجيل سحب موظف</h3></div>
      <p className="hint">السحب هيتسجل باسم الموظف اللي اختار نفسه فوق{who ? <>: <b>{who}</b></> : '.'}</p>
      <div className="form-grid">
        <div className="field"><label htmlFor="wa">المبلغ *</label><input id="wa" className="input num" type="number" step="any" inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} placeholder="0" /></div>
        <div className="field"><label htmlFor="wn">ملاحظة</label><input id="wn" className="input" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></div>
        <div className="field full"><label>اتسحب من</label><Seg options={settings.methods} value={f.method} onChange={(v) => setF({ ...f, method: v })} /></div>
      </div>
      <div className="form-actions"><button className="btn primary big" disabled={busy}>✔ حفظ السحب</button></div>
    </form>
  );
}
