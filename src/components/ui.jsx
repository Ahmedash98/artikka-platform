import { useEffect, useRef } from 'react';
import { fmt, monthLabel } from '../lib/util';
import { Bloom, Sprig } from './flora';

export function Modal({ title, onClose, children, wide }) {
  const ref = useRef();
  useEffect(() => {
    const prev = document.activeElement;
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    setTimeout(() => ref.current?.querySelector('input:not([type=date]),select,textarea,button')?.focus(), 30);
    return () => { document.removeEventListener('keydown', onKey); prev?.focus?.(); };
  }, [onClose]);
  return (
    <div className="modal" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal-box ${wide ? 'wide' : ''}`} ref={ref} role="dialog" aria-modal="true" aria-label={title}>
        {title && <h3 className="modal-title">{title}</h3>}
        {children}
      </div>
    </div>
  );
}

const methodClass = (m) => (m === 'درج' ? 'm-drawer' : m === 'إنستا باي' ? 'm-insta' : 'm-wallet');
export const MethodTag = ({ m }) => <span className={`tag ${methodClass(m)}`}>{m}</span>;
export const methodColor = (m) => `var(--${methodClass(m)})`;

export function Seg({ options, value, onChange, big }) {
  return (
    <div className={`seg ${big ? 'big' : ''}`} role="radiogroup">
      {options.map((o) => (
        <button type="button" key={o} role="radio" aria-checked={value === o} className={value === o ? 'on' : ''} onClick={() => onChange(o)}>{o}</button>
      ))}
    </div>
  );
}

export function MonthPicker({ months, value, onChange }) {
  return (
    <select className="select" value={value} onChange={(e) => onChange(e.target.value)} aria-label="الشهر">
      {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
    </select>
  );
}

export function Diff({ v }) {
  if (v == null) return <span className="muted">—</span>;
  if (Math.abs(v) < 0.005) return <b className="good">مظبوط ✔</b>;
  return v < 0 ? <b className="bad num">عجز {fmt(-v)}</b> : <b className="good num">زيادة {fmt(v)}</b>;
}

export function PageHead({ title, sub, children }) {
  return (
    <header className="page-head">
      <div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>
      {children && <div className="tools">{children}</div>}
    </header>
  );
}

export const Loading = () => <div className="center-pad" aria-busy="true"><Bloom /></div>;
export const Empty = ({ children }) => <div className="empty-state"><Sprig flowers={2} /><p>{children}</p></div>;
