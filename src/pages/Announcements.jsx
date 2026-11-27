import { useState } from 'react';
import { useApp } from '../lib/store';
import { api } from '../lib/api';
import { dmy, todayStr, initial } from '../lib/util';
import { PageHead, Seg, Empty } from '../components/ui';
import { Bloom } from '../components/flora';
import Icon from '../components/icons';
import { useAnnouncements, LEVELS, ago } from '../components/announce';

const LV_KEYS = Object.keys(LEVELS);
const blank = { title: '', body: '', level: 'normal', pinned: false, expires_at: '' };

export default function Announcements() {
  const { toast, fail } = useApp();
  const ann = useAnnouncements();
  const [f, setF] = useState(blank);
  const [busy, setBusy] = useState(false);

  const publish = async (e) => {
    e.preventDefault();
    if (!f.title.trim()) return toast('اكتب عنوان التعميم', 'err');
    setBusy(true);
    try {
      await api.insert('announcements', { ...f, title: f.title.trim(), body: f.body.trim(), expires_at: f.expires_at || null });
      toast('📣 التعميم اتنشر — هيظهر للموظفين حالًا'); setF(blank); ann.reload();
    } catch (err) { fail(err); } finally { setBusy(false); }
  };
  const patch = async (a, p, msg) => { try { await api.update('announcements', a.id, p); toast(msg); ann.reload(); } catch (e) { fail(e); } };
  const del = async (a) => { if (!confirm(`حذف التعميم «${a.title}» نهائيًا؟`)) return; try { await api.remove('announcements', a.id); toast('اتحذف'); ann.reload(); } catch (e) { fail(e); } };
  const status = (a) => (!a.active ? 'موقوف' : a.expires_at && a.expires_at < todayStr() ? 'انتهى' : 'شغال');

  return (
    <>
      <PageHead title="التعميمات" sub="اللي تكتبه هنا بيظهر للموظفين أول ما يفتحوا المنصة، وكل واحد بيأكد إنه قراه" />
      <div className="split ann-admin">
        <form className="card compose" onSubmit={publish}>
          <div className="card-head"><h3>تعميم جديد</h3></div>
          <div className="field"><label htmlFor="an-t">العنوان *</label>
            <input id="an-t" className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="مثال: مواعيد العيد" maxLength={120} /></div>
          <div className="field"><label htmlFor="an-b">التفاصيل</label>
            <textarea id="an-b" className="input" rows={6} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} placeholder="اكتب التعميم هنا…" /></div>
          <div className="form-grid">
            <div className="field"><label>الأهمية</label>
              <Seg options={LV_KEYS.map((k) => LEVELS[k].label)} value={LEVELS[f.level].label} onChange={(v) => setF({ ...f, level: LV_KEYS.find((k) => LEVELS[k].label === v) })} /></div>
            <div className="field"><label htmlFor="an-x">يفضل ظاهر لحد <i>اختياري</i></label>
              <input id="an-x" className="input" type="date" min={todayStr()} value={f.expires_at} onChange={(e) => setF({ ...f, expires_at: e.target.value })} /></div>
          </div>
          <label className="check"><input type="checkbox" checked={f.pinned} onChange={(e) => setF({ ...f, pinned: e.target.checked })} /> تثبيت فوق باقي التعميمات</label>
          <div className="preview-note"><Icon name="announce" size={16} /> هيظهر في شاشة الموظفين أول ما يفتحوا، ولو فاتحين هيظهرلهم في ساعتها.</div>
          <div className="form-actions"><button className="btn primary big" disabled={busy}>{busy ? 'بينشر…' : '📣 نشر التعميم'}</button></div>
        </form>

        <div className="stack">
          {ann.loading && !ann.all.length ? <div className="center-pad"><Bloom /></div> : !ann.all.length ? <Empty>لسه مفيش تعميمات</Empty> : ann.all.map((a, i) => {
            const st = status(a); const readers = ann.readBy[a.id] || {};
            const n = ann.emps.filter((e) => readers[e]).length;
            return (
              <article key={a.id} className={`card ann-item ${LEVELS[a.level].cls} ${st !== 'شغال' ? 'off' : ''}`} style={{ '--i': i }}>
                <div className="ann-meta">
                  <span className={`lv ${LEVELS[a.level].cls}`}>{LEVELS[a.level].label}</span>
                  {a.pinned && <span className="ann-pin"><Icon name="pin" size={14} /> مثبّت</span>}
                  <span className={`state ${st === 'شغال' ? 'on' : ''}`}>{st}</span>
                  <time>{ago(a.created_at)}{a.expires_at ? ` · لحد ${dmy(a.expires_at)}` : ''}</time>
                </div>
                <h3>{a.title}</h3>
                {a.body && <p className="ann-body">{a.body}</p>}
                <div className="read-status">
                  <div className="read-bar"><div style={{ width: `${ann.emps.length ? (n / ann.emps.length) * 100 : 0}%` }} /></div>
                  <span className="num">{n} من {ann.emps.length} قروه</span>
                </div>
                <ul className="readers">
                  {ann.emps.map((e) => (
                    <li key={e} className={readers[e] ? 'done' : ''}>
                      <span className="av sm">{readers[e] ? <Icon name="check" size={13} /> : initial(e)}</span>{e}
                      <small>{readers[e] ? new Date(readers[e]).toLocaleString('en-GB', { timeZone: 'Africa/Cairo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'لسه'}</small>
                    </li>
                  ))}
                </ul>
                <div className="ann-actions">
                  <button type="button" className="btn sm" onClick={() => patch(a, { active: !a.active }, a.active ? 'اتوقف' : 'اتفعّل تاني')}>{a.active ? 'إيقاف' : 'تفعيل'}</button>
                  <button type="button" className="btn sm" onClick={() => patch(a, { pinned: !a.pinned }, a.pinned ? 'اتشال التثبيت' : 'اتثبت')}>{a.pinned ? 'شيل التثبيت' : 'تثبيت'}</button>
                  <button type="button" className="btn sm ghost danger" onClick={() => del(a)}>حذف</button>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </>
  );
}
