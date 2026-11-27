import { useEffect, useRef, useState } from 'react';
import { fmt } from '../lib/util';

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
// ألوان من إكليل اللوجو: ورد بمبي، وردي غامق، أخضر العنوان، أوراق الكافور، أبيض
const PETAL_COLORS = ['#F3B9C8', '#D9789A', '#A6D6A0', '#FFFFFF', '#9CC5B4', '#F7D9E0'];

/* بتلات ورد بتطلع من نقطة — بتظهر لما فاتورة تتحفظ */
export function burstPetals(x, y, count = 18) {
  if (reduced()) return;
  const layer = document.createElement('div');
  layer.className = 'petal-layer';
  for (let i = 0; i < count; i++) {
    const p = document.createElement('span');
    const ang = (Math.PI * 2 * i) / count + Math.random() * 0.5;
    const dist = 70 + Math.random() * 90;
    p.className = 'petal burst';
    p.style.cssText = `left:${x}px;top:${y}px;--dx:${Math.cos(ang) * dist}px;--dy:${Math.sin(ang) * dist - 40}px;` +
      `--rot:${Math.random() * 540 - 270}deg;--c:${PETAL_COLORS[i % PETAL_COLORS.length]};--s:${0.7 + Math.random() * 0.7};animation-delay:${Math.random() * 60}ms`;
    layer.appendChild(p);
  }
  document.body.appendChild(layer);
  setTimeout(() => layer.remove(), 1400);
}
export function burstFrom(el) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  burstPetals(r.left + r.width / 2, r.top + r.height / 2);
}

/* بتلات بتنزل بهدوء — خلفية شاشة الدخول */
export function FallingPetals({ count = 14 }) {
  const [items] = useState(() => Array.from({ length: count }, (_, i) => ({
    left: Math.random() * 100, delay: -Math.random() * 14, dur: 10 + Math.random() * 8,
    s: 0.6 + Math.random() * 0.8, c: PETAL_COLORS[i % PETAL_COLORS.length], sway: 30 + Math.random() * 60,
  })));
  return (
    <div className="petal-rain" aria-hidden="true">
      {items.map((p, i) => (
        <span key={i} className="petal fall" style={{ left: `${p.left}%`, animationDuration: `${p.dur}s`, animationDelay: `${p.delay}s`, '--c': p.c, '--s': p.s, '--sway': `${p.sway}px` }} />
      ))}
    </div>
  );
}

/* غصن ورد مرسوم بخط — زخرفة هادية في الأركان */
export function Sprig({ className = '', flowers = 3 }) {
  return (
    <svg className={`sprig ${className}`} viewBox="0 0 220 260" fill="none" aria-hidden="true">
      <path className="stem" d="M110 255 C 112 200, 96 170, 104 128 S 132 70, 120 18" />
      <path className="stem" d="M104 150 C 80 140, 62 118, 52 92" />
      <path className="stem" d="M112 96 C 138 90, 160 72, 170 48" />
      <path className="leaf" d="M106 200 c -26 -4 -40 -22 -42 -40 c 22 2 38 18 42 40z" />
      <path className="leaf" d="M108 176 c 24 -8 36 -26 36 -44 c -20 6 -34 24 -36 44z" />
      <path className="leaf" d="M100 120 c -22 -2 -34 -16 -38 -32 c 20 2 34 14 38 32z" />
      {[[120, 18], [52, 92], [170, 48]].slice(0, flowers).map(([cx, cy], i) => (
        <g key={i} className="bloom" transform={`translate(${cx} ${cy})`} style={{ animationDelay: `${i * 0.35}s` }}>
          {[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx="0" cy="-9" rx="6" ry="10" transform={`rotate(${a})`} />)}
          <circle r="4.5" className="core" />
        </g>
      ))}
    </svg>
  );
}

/* لودر على شكل وردة بتفتح */
export function Bloom({ size = 44 }) {
  return (
    <span className="bloom-loader" style={{ width: size, height: size }} role="status" aria-label="بيحمّل">
      {[0, 72, 144, 216, 288].map((a, i) => <i key={a} style={{ '--a': `${a}deg`, '--d': `${i * 90}ms` }} />)}
      <b />
    </span>
  );
}

/* رقم بيعد لحد القيمة الجديدة */
export function CountUp({ value, className = '' }) {
  const [shown, setShown] = useState(value || 0);
  const from = useRef(value || 0);
  useEffect(() => {
    const to = Number(value) || 0, start = from.current;
    if (reduced() || start === to) { setShown(to); from.current = to; return; }
    let raf; const t0 = performance.now(), dur = 650;
    const tick = (t) => {
      const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      setShown(start + (to - start) * e);
      if (k < 1) raf = requestAnimationFrame(tick); else from.current = to;
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); from.current = to; };
  }, [value]);
  return <span className={`num ${className}`}>{fmt(Math.round(shown * 100) / 100)}</span>;
}
