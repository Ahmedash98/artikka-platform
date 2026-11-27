import { useEffect, useState } from 'react';
import { useApp } from '../lib/store';
import { dayName, dmy, todayStr, TZ, asset } from '../lib/util';
import Icon from './icons';
import { Bell } from './announce';

const hourNow = () => Number(new Date().toLocaleString('en-GB', { timeZone: TZ, hour: '2-digit', hour12: false }));
const greeting = (h) => (h >= 5 && h < 12 ? 'صباح الورد' : h < 17 ? 'نهارك سعيد' : 'مساء الورد');

export default function Topbar({ title, bellCount, onBell, action, onMenu, logo }) {
  const { profile, signOut } = useApp();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 20000); return () => clearInterval(t); }, []);
  const time = now.toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
  const name = profile?.full_name || (profile?.role === 'admin' ? 'المدير' : '');
  return (
    <header className="topbar">
      {onMenu && <button type="button" className="tb-icon menu-btn" aria-label="القائمة" onClick={onMenu}><Icon name="menu" /></button>}
      {logo && <img src={asset('logo.webp')} alt="Artikka" className="tb-logo" width="48" height="48" />}
      <div className="tb-greet">
        <b>{greeting(hourNow())}{name ? `، ${name}` : ''} <span className="wave" aria-hidden="true">🌸</span></b>
        <span>{title || `${dayName(todayStr())} ${dmy(todayStr())}`}</span>
      </div>
      <div className="tb-tools">
        <span className="tb-clock num" aria-label="الساعة">{time}</span>
        {onBell && <Bell count={bellCount} onClick={onBell} />}
        {action}
        <button type="button" className="tb-icon" onClick={signOut} aria-label="خروج" title="خروج"><Icon name="logout" /></button>
      </div>
    </header>
  );
}
