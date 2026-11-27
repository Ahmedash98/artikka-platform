import { useEffect, useMemo, useState } from 'react';
import { useApp, useLoad } from '../lib/store';
import { api } from '../lib/api';
import { todayStr, initial } from '../lib/util';
import Icon from './icons';
import { Sprig } from './flora';

export const LEVELS = {
  normal: { label: 'عادي', cls: 'lv-normal' },
  important: { label: 'مهم', cls: 'lv-important' },
  urgent: { label: 'عاجل', cls: 'lv-urgent' },
};
const RANK = { urgent: 0, important: 1, normal: 2 };

export function ago(ts) {
  const m = Math.round((Date.now() - new Date(ts).getTime()) / 60000);
  if (m < 1) return 'دلوقتي';
  if (m < 60) return `من ${m} دقيقة`;
  const h = Math.round(m / 60); if (h < 24) return `من ${h} ساعة`;
  const d = Math.round(h / 24); return d === 1 ? 'امبارح' : `من ${d} يوم`;
}

// التعميمات الشغالة + مين قراها + اللي لسه فيه موظف مقراهوش
// me = اسم الموظفة لو داخلة بحسابها: وقتها التنبيه يخص اللي هي لسه مقرتهوش بس
export function useAnnouncements(me = null) {
  const { settings } = useApp();
  const q = useLoad(async () => {
    const [list, reads] = await Promise.all([api.announcements(), api.announcementReads()]);
    return { list, reads };
  }, []);
  return useMemo(() => {
    const emps = settings?.employees || [];
    const today = todayStr();
    const live = (q.data?.list || []).filter((a) => a.active && (!a.expires_at || a.expires_at >= today))
      .sort((a, b) => (b.pinned - a.pinned) || (RANK[a.level] - RANK[b.level]) || b.created_at.localeCompare(a.created_at));
    const readBy = {};
    (q.data?.reads || []).forEach((r) => ((readBy[r.announcement_id] ||= {})[r.reader] = r.read_at));
    const pending = me ? live.filter((a) => !readBy[a.id]?.[me]) : live.filter((a) => emps.some((e) => !readBy[a.id]?.[e]));
    return { all: q.data?.list || [], live, readBy, pending, emps, me, loading: q.loading, reload: q.reload };
  }, [q.data, q.loading, settings, me]); // eslint-disable-line react-hooks/exhaustive-deps
}

const SEEN = 'artikka-ann-seen';
const seen = () => { try { return JSON.parse(sessionStorage.getItem(SEEN) || '[]'); } catch { return []; } };

// بيفتح لوحده أول ما الموظف يدخل، ولما ينزل تعميم جديد وهو فاتح
export function useAnnounceGate(ann) {
  const [open, setOpen] = useState(false);
  const key = ann.pending.map((a) => a.id).join(',');
  useEffect(() => {
    if (ann.pending.some((a) => !seen().includes(a.id))) setOpen(true);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const close = () => { sessionStorage.setItem(SEEN, JSON.stringify([...new Set([...seen(), ...ann.pending.map((a) => a.id)])])); setOpen(false); };
  return { open, show: () => setOpen(true), close };
}

export function AnnounceOverlay({ ann, onClose }) {
  const { toast, fail } = useApp();
  const [busy, setBusy] = useState('');
  const list = ann.live;
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  const confirm = async (a, name) => {
    setBusy(a.id + name);
    try { await api.confirmRead(a.id, name); toast(`✔ ${name} قرا التعميم`); ann.reload(); } catch (e) { fail(e); } finally { setBusy(''); }
  };
  return (
    <div className="ann-overlay" role="dialog" aria-modal="true" aria-label="تعميمات الإدارة">
      <div className="ann-sheet">
        <header className="ann-head">
          <Sprig className="ann-sprig" />
          <span className="ann-ic"><Icon name="announce" size={26} /></span>
          <div><h2>تعميمات من الإدارة</h2><p>اقرا التعميم وأكد إنك قريته باسمك</p></div>
        </header>
        <div className="ann-list">
          {list.length ? list.map((a, i) => (
            <article key={a.id} className={`ann-card ${LEVELS[a.level].cls}`} style={{ '--i': i }}>
              <div className="ann-meta">
                <span className={`lv ${LEVELS[a.level].cls}`}>{LEVELS[a.level].label}</span>
                {a.pinned && <span className="ann-pin"><Icon name="pin" size={14} /> مثبّت</span>}
                <time>{ago(a.created_at)}</time>
              </div>
              <h3>{a.title}</h3>
              {a.body && <p className="ann-body">{a.body}</p>}
              <div className="ann-reads">
                <span className="hint">قريته:</span>
                {ann.emps.map((n) => {
                  const done = ann.readBy[a.id]?.[n];
                  return (
                    <button type="button" key={n} disabled={!!done || busy === a.id + n || (ann.me && n !== ann.me)} className={`read-chip ${done ? 'done' : ''} ${ann.me && n !== ann.me && !done ? 'other' : ''}`} onClick={() => confirm(a, n)}>
                      <span className="av sm">{done ? <Icon name="check" size={14} /> : initial(n)}</span>{n}
                    </button>
                  );
                })}
              </div>
            </article>
          )) : <p className="empty">مفيش تعميمات دلوقتي</p>}
        </div>
        <footer className="ann-foot"><button type="button" className="btn primary big" onClick={onClose}>تمام، كمّل للشغل</button></footer>
      </div>
    </div>
  );
}

export function Bell({ count, onClick }) {
  return (
    <button type="button" className={`bell ${count ? 'ring' : ''}`} onClick={onClick} aria-label={`التعميمات${count ? ` — ${count} محتاجة تأكيد` : ''}`}>
      <Icon name="bell" size={20} />
      {count > 0 && <span className="bell-dot num">{count}</span>}
    </button>
  );
}
