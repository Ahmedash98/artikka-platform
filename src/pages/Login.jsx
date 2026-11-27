import { useEffect, useState } from 'react';
import { supabase, ACCOUNTS } from '../lib/supabase';
import { api, errMsg } from '../lib/api';
import { dayName, dmy, todayStr, initial, asset } from '../lib/util';
import { FallingPetals, Sprig } from '../components/flora';
import { playWelcome } from '../components/Welcome';
import Icon from '../components/icons';

const OPTIONS = [
  { key: 'staff', ic: '🧾', title: 'دخول الموظفين', sub: 'تسجيل الفواتير والمصروفات والسحب' },
  { key: 'admin', ic: '🔐', title: 'دخول المدير', sub: 'اللوحة الكاملة والتحليلات' },
];

export default function Login() {
  const [as, setAsRaw] = useState(null);        // 'staff' | 'admin' | 'email'
  const [moved, setMoved] = useState(false);    // بعد أول تنقل: الكارت يتبدل بحركة سريعة من غير تأخير الدخول الأول
  const setAs = (v) => { setMoved(true); setAsRaw(v); };
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [names, setNames] = useState([]);       // الموظفين اللي ليهم حسابات شخصية
  const [pick, setPick] = useState(null);       // الموظف اللي اختار اسمه
  useEffect(() => { api.loginNames().then((n) => setNames(n || [])).catch(() => {}); }, []);
  const staffEnabled = names.length > 0 || !!ACCOUNTS.staff;

  const submit = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    const em = as === 'email' ? email.trim() : as === 'staff' ? (pick?.email || ACCOUNTS.staff) : (ACCOUNTS.admin || email.trim());
    playWelcome.arm(as);                          // تجهيز أنيميشن الترحيب قبل ما الجلسة تتغير
    const { error } = await supabase.auth.signInWithPassword({ email: em, password: pass });
    setBusy(false);
    if (error) { playWelcome.disarm(); setErr(errMsg(error)); setPass(''); }
  };
  const back = () => { if (pick && names.length) { setPick(null); setMoved(true); } else setAs(null); setErr(''); setPass(''); };
  const choosingName = as === 'staff' && names.length > 0 && !pick;

  return (
    <div className="login">
      <FallingPetals count={18} />
      <Sprig className="login-sprig a" /><Sprig className="login-sprig b" flowers={2} />

      <div className="login-col">
        <div className="login-mark">
          <span className="mark-ring" aria-hidden="true" />
          <span className="mark-orbit" aria-hidden="true">{Array.from({ length: 6 }, (_, i) => <i key={i} style={{ '--k': i }} />)}</span>
          <img src={asset('logo.webp')} alt="Artikka Gifts Store" width="200" height="200" />
        </div>

        <div className="login-head">
          <h1>أهلًا بيك في أرتيكا</h1>
          <p className="num">{dayName(todayStr())}، {dmy(todayStr())}</p>
        </div>

        <div className={`login-sheet ${moved ? 'step' : ''}`} key={`${as || 'choose'}-${pick?.email || ''}`}>
          {!as ? (
            <>
              <p className="sheet-title">اختار نوع الدخول</p>
              {OPTIONS.map((o, i) => (
                <button type="button" key={o.key} className="login-option" style={{ '--i': i }} onClick={() => setAs(o.key)} disabled={o.key === 'staff' && !staffEnabled}>
                  <span className="lo-ic" aria-hidden="true">{o.ic}</span>
                  <span className="lo-txt"><b>{o.title}</b><small>{o.sub}</small></span>
                  <span className="lo-go" aria-hidden="true">‹</span>
                </button>
              ))}
              <button type="button" className="link" onClick={() => setAs('email')}>دخول بإيميل تاني</button>
            </>
          ) : choosingName ? (
            <>
              <button type="button" className="sheet-back" onClick={back}><Icon name="close" size={16} /> رجوع</button>
              <p className="sheet-title">🧾 مين انتي؟</p>
              <div className="name-grid">
                {names.map((n, i) => (
                  <button type="button" key={n.email} className="name-card" style={{ '--i': i }} onClick={() => setPick(n)}>
                    <span className="av lg">{initial(n.name)}</span><b>{n.name}</b>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <form onSubmit={submit} className={err ? 'shake' : ''} key={err}>
              <button type="button" className="sheet-back" onClick={back}><Icon name="close" size={16} /> رجوع</button>
              <p className="sheet-title">{as === 'admin' ? '🔐 دخول المدير' : as === 'staff' ? (pick ? `🌸 أهلًا يا ${pick.name}` : '🧾 دخول الموظفين') : 'دخول بالإيميل'}</p>
              {(as === 'email' || (as === 'admin' && !ACCOUNTS.admin)) && <input className="input" type="email" dir="ltr" autoComplete="username" placeholder="الإيميل" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />}
              <input className="input pin" type="password" autoComplete="current-password" placeholder="الرقم السري" value={pass}
                onChange={(e) => setPass(e.target.value)} required autoFocus={as === 'staff' || (as === 'admin' && !!ACCOUNTS.admin)} aria-label="الرقم السري" />
              {err && <p className="form-err" role="alert">{err}</p>}
              <button className="btn primary big login-go" disabled={busy}>{busy ? <span className="dots"><i /><i /><i /></span> : 'دخول'}</button>
            </form>
          )}
        </div>

        <p className="login-foot">كل هدية حكاية 🎁</p>
      </div>
    </div>
  );
}

export function NotConfigured() {
  return (
    <div className="login"><div className="login-col">
      <div className="login-mark"><img src={asset('logo.webp')} alt="Artikka" width="200" height="200" /></div>
      <div className="login-sheet">
        <p className="sheet-title">المنصة لسه مش متوصلة بقاعدة البيانات</p>
        <p className="hint">اعمل ملف <code>.env</code> من <code>.env.example</code> وحط فيه بيانات Supabase، أو ضيفها في إعدادات Vercel. الخطوات في <code>README.md</code>.</p>
      </div>
    </div></div>
  );
}
