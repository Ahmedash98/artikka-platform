import { useEffect, useState } from 'react';
import { BrowserRouter, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from './lib/store';
import Icon from './components/icons';
import Topbar from './components/Topbar';
import { Bloom, Sprig } from './components/flora';
import { useAnnouncements } from './components/announce';
import Login from './pages/Login';
import StaffHome from './pages/StaffHome';
import AdminToday from './pages/AdminToday';
import Sales from './pages/Sales';
import Records from './pages/Records';
import Drawer from './pages/Drawer';
import Summary from './pages/Summary';
import Perf from './pages/Perf';
import Settings from './pages/Settings';
import Audit from './pages/Audit';
import Announcements from './pages/Announcements';
import Welcome from './components/Welcome';
import { asset } from './lib/util';

const NAV = [
  { group: 'الشغل اليومي', items: [['/', 'اليوم', 'today'], ['/sales', 'المبيعات', 'sales'], ['/drawer', 'كشف الدرج', 'drawer'], ['/transfers', 'التحويلات', 'transfer'], ['/announcements', 'التعميمات', 'announce']] },
  { group: 'الحركات', items: [['/expenses', 'المصروفات', 'expenses'], ['/purchases', 'المشتريات', 'purchases'], ['/withdrawals', 'مسحوبات الموظفين', 'staff'], ['/personal', 'المعاملات الشخصية', 'personal'], ['/notes', 'ملاحظات وحجوزات', 'notes']] },
  { group: 'التحليلات', items: [['/summary', 'الملخص الشهري', 'summary'], ['/perf', 'أداء الموظفين', 'perf'], ['/audit', 'سجل التعديلات', 'audit']] },
  { group: '', items: [['/settings', 'الإعدادات', 'settings']] },
];
const TITLES = Object.fromEntries(NAV.flatMap((g) => g.items.map(([to, l]) => [to, l])));

function Shell({ children }) {
  const { settings } = useApp();
  const [open, setOpen] = useState(false);
  const loc = useLocation(); const nav = useNavigate();
  const ann = useAnnouncements();
  useEffect(() => setOpen(false), [loc.pathname]);
  return (
    <div className="shell">
      <aside className={`side ${open ? 'open' : ''}`} aria-label="القائمة">
        <div className="side-brand"><img src={asset('logo.webp')} alt="Artikka Gifts Store" width="132" height="132" /><span>{settings?.shop_name}</span></div>
        <nav>
          {NAV.map((g, i) => (
            <div className="nav-group" key={i}>
              {g.group && <span className="nav-label">{g.group}</span>}
              {g.items.map(([to, label, icon]) => (
                <NavLink key={to} to={to} end={to === '/'} className="nav-link">
                  <Icon name={icon} size={19} /><span>{label}</span>
                  {to === '/announcements' && ann.pending.length > 0 && <span className="nav-badge num">{ann.pending.length}</span>}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <Sprig className="side-sprig" />
      </aside>
      {open && <div className="scrim" onClick={() => setOpen(false)} />}
      <div className="stage">
        <Topbar title={TITLES[loc.pathname]} onMenu={() => setOpen(!open)} bellCount={ann.pending.length} onBell={() => nav('/announcements')}
          action={loc.pathname !== '/' && <button type="button" className="btn primary tb-action" onClick={() => nav('/')}><Icon name="plus" size={18} /> فاتورة</button>} />
        <main className="main page-enter" key={loc.pathname}>{children}</main>
      </div>
    </div>
  );
}

export default function App() {
  return <><Screens /><Welcome /></>;
}

function Screens() {
  const { session, isAdmin, ready } = useApp();
  if (session === undefined || (session && !ready)) return <div className="boot"><img src={asset('logo.webp')} alt="Artikka" width="200" height="200" /><Bloom size={52} /></div>;
  if (!session) return <Login />;
  if (!isAdmin) return <StaffHome />;
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Shell>
        <Routes>
          <Route path="/" element={<AdminToday />} />
          <Route path="/sales" element={<Sales />} />
          <Route path="/drawer" element={<Drawer />} />
          <Route path="/announcements" element={<Announcements />} />
          <Route path="/transfers" element={<Records table="transfers" key="transfers" />} />
          <Route path="/expenses" element={<Records table="expenses" key="expenses" />} />
          <Route path="/purchases" element={<Records table="purchases" key="purchases" />} />
          <Route path="/withdrawals" element={<Records table="staff_withdrawals" key="staff_withdrawals" />} />
          <Route path="/personal" element={<Records table="personal" key="personal" />} />
          <Route path="/notes" element={<Records table="notes" key="notes" />} />
          <Route path="/summary" element={<Summary />} />
          <Route path="/perf" element={<Perf />} />
          <Route path="/audit" element={<Audit />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Shell>
    </BrowserRouter>
  );
}
