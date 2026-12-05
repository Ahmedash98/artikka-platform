import { useEffect, useState } from 'react';
import { useApp } from '../lib/store';
import { errMsg } from '../lib/api';
import { pushState, enablePush, testPush } from '../lib/push';
import Icon from './icons';

const HIDE = 'artikka-push-hidden';

// كارت تفعيل الإشعارات. compact = في الصفحة الرئيسية (بيختفي لو اتفعّلت أو اتقفل)، full = في الإعدادات
export default function PushCard({ full = false }) {
  const { isAdmin, toast } = useApp();
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);
  const [hidden, setHidden] = useState(() => !full && localStorage.getItem(HIDE) === '1');
  useEffect(() => { pushState().then(setState); }, []);

  const what = isAdmin ? 'كل فاتورة ومصروف وسحب، وأي عجز في الجرد' : 'أي تعميم جديد من الإدارة';
  const enable = async () => {
    setBusy(true);
    try { setState(await enablePush()); toast('🔔 الإشعارات اتفعلت'); }
    catch (e) { toast(errMsg(e), 'err'); setState(await pushState()); }
    finally { setBusy(false); }
  };
  const test = async () => {
    setBusy(true);
    try { const n = await testPush(); toast(n ? '✔ اتبعت إشعار تجربة' : 'مفيش جهاز مفعّل الإشعارات', n ? 'ok' : 'err'); }
    catch (e) { toast(errMsg(e), 'err'); }
    finally { setBusy(false); }
  };

  if (!state || state === 'unsupported' && !full) return null;
  if (!full && (state === 'on' || hidden)) return null;

  return (
    <section className={`card push-card ${state}`}>
      <span className="push-ic"><Icon name="bell" size={22} /></span>
      <div className="push-txt">
        {state === 'on' && <><b>الإشعارات شغالة على الجهاز ده ✔</b><small>هيوصلك {what}، حتى والمنصة مقفولة.</small></>}
        {state === 'off' && <><b>فعّل الإشعارات</b><small>يوصلك {what} على الموبايل حتى والمنصة مقفولة.</small></>}
        {state === 'ios-install' && <><b>على الآيفون: ضيف أرتيكا للشاشة الرئيسية الأول</b>
          <small>دوس <b>مشاركة ⬆️</b> تحت ← <b>Add to Home Screen</b>، وافتح أرتيكا من أيقونتها وفعّل الإشعارات من هناك.</small></>}
        {state === 'denied' && <><b>الإشعارات مقفولة من المتصفح</b>
          <small>افتح إعدادات الموقع (🔒 جنب اللينك) ← Notifications ← Allow، وبعدين ارجع هنا.</small></>}
        {state === 'unsupported' && <><b>المتصفح ده مبيدعمش الإشعارات</b><small>جرب Chrome على أندرويد أو الكمبيوتر، أو Safari على آيفون بعد إضافة المنصة للشاشة الرئيسية.</small></>}
      </div>
      <div className="push-acts">
        {state === 'off' && <button type="button" className="btn primary" disabled={busy} onClick={enable}>{busy ? '…' : '🔔 تفعيل'}</button>}
        {state === 'on' && full && <button type="button" className="btn" disabled={busy} onClick={test}>ابعت إشعار تجربة</button>}
        {!full && state !== 'on' && <button type="button" className="icon-btn" aria-label="إخفاء" onClick={() => { localStorage.setItem(HIDE, '1'); setHidden(true); }}>✕</button>}
      </div>
    </section>
  );
}
