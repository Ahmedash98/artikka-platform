import { useEffect, useState } from 'react';
import { useApp } from '../lib/store';
import { burstPetals } from './flora';
import { asset } from '../lib/util';

// أنيميشن الترحيب بعد تسجيل الدخول: دايرة بتفتح من النص، اللوجو بيطلع، وبتلات ورد بتنطلق
let armed = null;
export const playWelcome = {
  arm: (who) => { armed = who || 'staff'; },
  disarm: () => { armed = null; },
};

const greeting = () => {
  const h = Number(new Date().toLocaleString('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', hour12: false }));
  return h >= 5 && h < 12 ? 'صباح الورد' : h < 17 ? 'نهارك سعيد' : 'مساء الورد';
};
const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export default function Welcome() {
  const { session, profile } = useApp();
  const [show, setShow] = useState(null);     // null | 'in' | 'out'
  const [who, setWho] = useState('staff');

  useEffect(() => {
    if (!session || !profile || !armed) return;
    const w = profile.role === 'admin' ? 'admin' : 'staff';
    armed = null;
    if (reduced()) return;
    setWho(w); setShow('in');
    const t1 = setTimeout(() => burstPetals(window.innerWidth / 2, window.innerHeight / 2 - 40, 36), 520);
    const t2 = setTimeout(() => setShow('out'), 1900);
    const t3 = setTimeout(() => setShow(null), 2500);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
  }, [session, profile]);

  if (!show) return null;
  const name = profile?.full_name;
  return (
    <div className={`welcome ${show}`} onClick={() => setShow('out')} role="status" aria-live="polite">
      <div className="welcome-bloom">
        <span className="welcome-ring" />
        <img src={asset('logo.webp')} alt="" width="180" height="180" />
      </div>
      <h2>{who === 'admin' ? `أهلًا بيك${name ? ` يا ${name}` : ''} 🌸` : `${greeting()} 🌸`}</h2>
      <p>{who === 'admin' ? 'كل حاجة جاهزة قدامك' : 'يلا نبدأ يوم حلو وبيع كتير'}</p>
    </div>
  );
}
