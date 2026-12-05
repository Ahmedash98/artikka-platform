import { useRef, useState } from 'react';
import { useApp, useLoad } from '../lib/store';
import { supabase } from '../lib/supabase';
import { api } from '../lib/api';
import { num, todayStr, downloadFile } from '../lib/util';
import { PageHead } from '../components/ui';
import PushCard from '../components/PushCard';

const LISTS = [['employees', 'الموظفين'], ['methods', 'طرق الدفع'], ['sale_cats', 'فئات المبيعات'], ['expense_cats', 'بنود المصروفات'], ['suppliers', 'الموردين']];

export default function Settings() {
  const { settings: s, saveSettings, profile, toast, fail, bump } = useApp();
  const users = useLoad(async () => (await supabase.from('profiles').select('*').order('created_at')).data || [], []);
  const fileRef = useRef();
  const [busy, setBusy] = useState('');
  if (!s) return null;

  const field = (k, label, type = 'text') => (
    <div className="field"><label htmlFor={`s-${k}`}>{label}</label>
      <input id={`s-${k}`} className={`input ${type === 'number' ? 'num' : ''}`} type={type} step="any" defaultValue={s[k]} key={`${k}-${s[k]}`}
        onBlur={(e) => { const v = type === 'number' ? num(e.target.value) : e.target.value; if (String(v) !== String(s[k])) saveSettings({ [k]: v }); }} /></div>
  );
  const saveList = (k, text) => {
    const v = text.split('\n').map((x) => x.trim()).filter(Boolean);
    if (k === 'methods' && !v.length) return toast('لازم طريقة دفع واحدة على الأقل', 'err');
    if (v.join('|') !== s[k].join('|')) saveSettings({ [k]: v });
  };
  const setRole = async (u, role) => {
    try { await supabase.from('profiles').update({ role }).eq('id', u.id).throwOnError(); toast('✔ اتغيرت الصلاحية'); users.reload(); } catch (e) { fail(e); }
  };
  const setName = async (u, full_name) => {
    if ((u.full_name || '') === full_name) return;
    try { await supabase.from('profiles').update({ full_name }).eq('id', u.id).throwOnError(); toast('✔ اتحفظ'); } catch (e) { fail(e); }
  };

  // نسخة احتياطية كاملة
  const backup = async () => {
    setBusy('backup');
    try {
      const all = {};
      for (const t of ['sales', 'expenses', 'purchases', 'staff_withdrawals', 'personal', 'notes', 'counts', 'fixed_costs']) {
        all[t] = (await supabase.from(t).select('*').throwOnError()).data;
      }
      downloadFile(`Artikka backup ${todayStr()}.json`, JSON.stringify({ exported_at: new Date().toISOString(), settings: s, ...all }, null, 1), 'application/json');
      toast('✔ اتنزلت النسخة الاحتياطية');
    } catch (e) { fail(e); } finally { setBusy(''); }
  };

  // استيراد بيانات من البرنامج القديم (ملف HTML)
  const importLegacy = async (file) => {
    if (!file) return;
    let d; try { d = JSON.parse(await file.text()); } catch { return toast('الملف ده مش نسخة احتياطية صحيحة', 'err'); }
    if (!d.settings || !Array.isArray(d.sales)) return toast('الملف ده مش نسخة من البرنامج القديم', 'err');
    const n = ['sales', 'expenses', 'purchases', 'staff', 'personal', 'notes'].reduce((a, k) => a + (d[k]?.length || 0), 0);
    if (!confirm(`هيتضاف ${n} سجل من النسخة القديمة (${d.sales.length} فاتورة) جنب البيانات الموجودة. تكمل؟`)) return;
    setBusy('import');
    try {
      const o = d.settings;
      await api.saveSettings({ shop_name: o.shopName || s.shop_name, phone: o.phone || '', start_date: o.startDate || s.start_date,
        methods: o.methods || s.methods, opening: o.opening || {}, rent: num(o.rent), elec: num(o.elec), ads: num(o.ads),
        employees: o.employees || s.employees, sale_cats: o.saleCats || s.sale_cats, expense_cats: o.expenseCats || s.expense_cats,
        suppliers: o.suppliers || [], commission: num(o.commission), target: num(o.target) });
      const chunk = async (t, rows) => { for (let i = 0; i < rows.length; i += 200) await api.insertMany(t, rows.slice(i, i + 200)); };
      const by = (x) => x.by || null;
      await chunk('sales', [...d.sales].sort((a, b) => a.no - b.no).map((x) => ({ date: x.date, customer: x.customer || '', method: x.method, discount: num(x.discount), note: x.note || '', lines: x.lines || [], by_name: by(x) })));
      await chunk('expenses', (d.expenses || []).map((x) => ({ date: x.date, cat: x.cat || '', descr: x.desc || '', amount: num(x.amount), method: x.method, note: x.note || '', by_name: by(x) })));
      await chunk('purchases', (d.purchases || []).map((x) => ({ date: x.date, supplier: x.supplier || '', invoice: x.invoice || '', item: x.item || 'صنف', qty: num(x.qty) || 1, price: num(x.price), method: x.method, note: x.note || '' })));
      await chunk('staff_withdrawals', (d.staff || []).map((x) => ({ date: x.date, emp: x.emp, amount: num(x.amount), method: x.method, note: x.note || '', by_name: by(x) })));
      await chunk('personal', (d.personal || []).map((x) => ({ date: x.date, type: x.type === 'سحب' ? 'سحب' : 'تمويل', amount: num(x.amount), method: x.method, note: x.note || '' })));
      await chunk('notes', (d.notes || []).map((x) => ({ date: x.date, type: x.type || 'ملاحظة عامة', body: x.text || '', status: x.status === 'تم' ? 'تم' : 'مفتوح' })));
      const counts = [];
      Object.entries(d.counts || {}).forEach(([date, c]) => {
        if (typeof c === 'object') Object.entries(c).forEach(([method, amount]) => counts.push({ date, method, amount: num(amount) }));
        else counts.push({ date, method: (o.methods || s.methods)[0], amount: num(c) });
      });
      if (counts.length) await supabase.from('counts').upsert(counts).throwOnError();
      const fixed = Object.entries(d.fixed || {}).map(([month, f]) => ({ month, rent: f.rent ?? null, elec: f.elec ?? null, ads: f.ads ?? null }));
      if (fixed.length) await supabase.from('fixed_costs').upsert(fixed).throwOnError();
      toast(`✔ اتنقلت ${n} سجل`); bump();
    } catch (e) { fail(e); } finally { setBusy(''); fileRef.current.value = ''; }
  };

  return (
    <>
      <PageHead title="الإعدادات" sub="أي تغيير بيتحفظ أول ما تخرج من الخانة" />
      <div className="settings-grid">
        <section className="card">
          <div className="card-head"><h3>بيانات المحل والأرصدة</h3></div>
          <div className="form-grid">
            {field('shop_name', 'اسم المحل')}{field('phone', 'التليفون (بيظهر في الإيصال)')}
            {field('start_date', 'تاريخ بداية الحسابات', 'date')}
            {s.methods.map((m) => (
              <div className="field" key={m}><label htmlFor={`o-${m}`}>الرصيد الافتتاحي — {m}</label>
                <input id={`o-${m}`} className="input num" type="number" step="any" defaultValue={num(s.opening?.[m])} key={`${m}-${s.opening?.[m]}`}
                  onBlur={(e) => num(e.target.value) !== num(s.opening?.[m]) && saveSettings({ opening: { ...s.opening, [m]: num(e.target.value) } })} /></div>
            ))}
          </div>
        </section>

        <section className="card">
          <div className="card-head"><h3>المصروفات الثابتة (الافتراضي الشهري)</h3></div>
          <div className="form-grid">{field('rent', 'الإيجار', 'number')}{field('elec', 'الكهرباء', 'number')}{field('ads', 'دعاية وتسويق', 'number')}</div>
          <p className="hint">نسبة الحافز والتارجت بيتظبطوا من صفحة «أداء الموظفين».</p>
        </section>

        <section className="card span2">
          <div className="card-head"><h3>القوائم</h3><span className="hint">كل سطر بند</span></div>
          <div className="lists">
            {LISTS.map(([k, l]) => (
              <div className="field" key={k}><label htmlFor={`l-${k}`}>{l}</label>
                <textarea id={`l-${k}`} className="input" rows={7} defaultValue={s[k].join('\n')} key={s[k].join('|')} onBlur={(e) => saveList(k, e.target.value)} /></div>
            ))}
          </div>
        </section>

        <section className="card">
          <div className="card-head"><h3>الحسابات والصلاحيات</h3></div>
          <ul className="rows">{(users.data || []).map((u) => (
            <li key={u.id}>
              <div className="row-main"><input className="input sm" defaultValue={u.full_name || ''} placeholder="الاسم الظاهر" onBlur={(e) => setName(u, e.target.value.trim())} aria-label="الاسم" />
                <small dir="ltr">{u.email}</small></div>
              <select className="select sm" value={u.role} disabled={u.id === profile.id} onChange={(e) => setRole(u, e.target.value)} aria-label="الصلاحية">
                <option value="staff">موظف</option><option value="admin">مدير</option></select>
            </li>))}</ul>
          <p className="hint">الحسابات الجديدة بتتعمل من Supabase → Authentication → Users، وبتظهر هنا بصلاحية «موظف». متقدرش تغيّر صلاحية حسابك انت.</p>
        </section>

        <section className="card span2">
          <div className="card-head"><h3>🔔 الإشعارات</h3></div>
          <PushCard full />
          <p className="hint">كل جهاز (موبايل أو كمبيوتر) بيتفعّل لوحده. رحمة وريتاج يفعّلوها من شاشتهم.</p>
        </section>

        <section className="card">
          <div className="card-head"><h3>النسخ الاحتياطي والنقل</h3></div>
          <p className="hint">البيانات محفوظة على Supabase. خد نسخة كل شهر للاحتياط.</p>
          <div className="btn-row">
            <button type="button" className="btn primary" disabled={!!busy} onClick={backup}>{busy === 'backup' ? 'بينزّل…' : '⬇ نسخة احتياطية كاملة'}</button>
            <button type="button" className="btn" disabled={!!busy} onClick={() => fileRef.current.click()}>{busy === 'import' ? 'بينقل…' : '⬆ نقل بيانات البرنامج القديم'}</button>
            <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => importLegacy(e.target.files[0])} />
          </div>
          <p className="hint">«نقل بيانات البرنامج القديم»: من ملف أرتيكا.html القديم → الإعدادات → نسخة احتياطية، وارفع الملف هنا.</p>
        </section>
      </div>
    </>
  );
}
