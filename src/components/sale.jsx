import { useEffect, useRef, useState } from 'react';
import { useApp } from '../lib/store';
import { api } from '../lib/api';
import { fmt, num, dmy, dayName, initial, lineQty, lineTotal, saleSub, saleTotal, OWNER, asset } from '../lib/util';
import { Modal, MethodTag, Seg } from './ui';
import { burstFrom } from './flora';

/* ---------- مين بيسجل ---------- */
export function WhoPicker({ value, onChange, shakeKey }) {
  const { settings, isAdmin } = useApp();
  const names = [...(settings?.employees || []), ...(isAdmin ? [OWNER] : [])];
  return (
    <section className={`card who-card ${shakeKey ? 'shake' : ''}`} key={shakeKey} id="who">
      <div className="card-head"><h3>مين بيسجل؟</h3><span className="hint">اختار اسمك قبل كل تسجيل</span></div>
      <div className="who-list">
        {names.map((n) => (
          <button type="button" key={n} className={`who ${value === n ? 'on' : ''}`} aria-pressed={value === n} onClick={() => onChange(n)}>
            <span className="av">{initial(n)}</span>{n}
          </button>
        ))}
        {!names.length && <span className="muted">مفيش موظفين — المدير يضيفهم من الإعدادات</span>}
      </div>
    </section>
  );
}

/* ---------- الفاتورة ---------- */
const blank = (methods) => ({ customer: '', method: methods?.[0] || 'درج', discount: '', note: '', lines: [] });

export function PosCard({ date, who, needWho, onSaved, editSale, onCancelEdit }) {
  const { settings, toast, fail, version } = useApp();
  const [p, setP] = useState(() => blank(settings?.methods));
  const [item, setItem] = useState({ name: '', cat: '', qty: 1, price: '' });
  const [busy, setBusy] = useState(false);
  const [top, setTop] = useState([]);
  const nameRef = useRef(); const priceRef = useRef(); const tagRef = useRef();

  useEffect(() => { api.topItems().then(setTop).catch(() => {}); }, [version]);
  useEffect(() => {
    if (editSale) setP({ customer: editSale.customer, method: editSale.method, discount: editSale.discount || '', note: editSale.note, lines: editSale.lines.map((l) => ({ ...l, qty: lineQty(l) })) });
  }, [editSale]);

  const set = (k, v) => setP((x) => ({ ...x, [k]: v }));
  const addLine = (name, cat, qty, price) => {
    name = (name || '').trim();
    if (!name) { nameRef.current?.focus(); return toast('اكتب اسم الصنف', 'err'); }
    if (price === '' || price == null) { priceRef.current?.focus(); return toast('اكتب السعر', 'err'); }
    setP((x) => {
      const lines = [...x.lines];
      const ex = lines.findIndex((l) => l.name === name && num(l.price) === num(price));
      if (ex >= 0) lines[ex] = { ...lines[ex], qty: lines[ex].qty + qty };
      else lines.push({ name, cat: cat || '', qty, price: num(price) });
      return { ...x, lines };
    });
    return true;
  };
  const addTyped = () => {
    if (addLine(item.name, item.cat.trim(), Math.max(1, parseInt(item.qty) || 1), item.price)) {
      setItem({ name: '', cat: '', qty: 1, price: '' }); nameRef.current?.focus();
    }
  };
  const setLine = (i, patch) => setP((x) => ({ ...x, lines: x.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)) }));
  const total = Math.max(0, saleSub(p) - num(p.discount));

  const save = async (print) => {
    let lines = p.lines;
    if (item.name.trim() && item.price !== '') {
      lines = [...lines, { name: item.name.trim(), cat: item.cat.trim(), qty: Math.max(1, parseInt(item.qty) || 1), price: num(item.price) }];
      setItem({ name: '', cat: '', qty: 1, price: '' });
    }
    if (!lines.length) return toast('الفاتورة فاضية', 'err');
    if (!who) return needWho();
    const row = { customer: p.customer.trim(), method: p.method, discount: num(p.discount), note: p.note.trim(), lines, by_name: who };
    setBusy(true);
    try {
      const s = editSale ? await api.update('sales', editSale.id, row) : await api.insert('sales', { ...row, date });
      burstFrom(tagRef.current);
      toast(`✔ فاتورة #${s.no} باسم ${s.by_name} — ${fmt(s.total)} جنيه`);
      if (print) printSale(s, settings);
      setP(blank(settings?.methods)); onSaved?.(s);
      nameRef.current?.focus();
    } catch (e) { fail(e); } finally { setBusy(false); }
  };

  return (
    <section className="card pos" aria-label="فاتورة جديدة">
      <div className="card-head"><h3>{editSale ? `تعديل فاتورة #${editSale.no}` : 'فاتورة جديدة'}</h3>
        {editSale && <button type="button" className="btn sm" onClick={() => { setP(blank(settings?.methods)); onCancelEdit?.(); }}>إلغاء التعديل</button>}</div>

      <div className="pos-row top">
        <div className="field"><label>طريقة الدفع</label><Seg options={settings?.methods || []} value={p.method} onChange={(v) => set('method', v)} /></div>
        <div className="field"><label htmlFor="cust">العميل / الموبايل <i>اختياري</i></label>
          <input id="cust" className="input" value={p.customer} onChange={(e) => set('customer', e.target.value)} placeholder="مثال: منى — 010…" /></div>
      </div>

      <div className="pos-row item" onKeyDown={(e) => {
        if (e.key !== 'Enter') return; e.preventDefault();
        if (e.target === priceRef.current) addTyped(); else priceRef.current?.focus();
      }}>
        <div className="field"><label htmlFor="iName">الصنف</label><input id="iName" ref={nameRef} className="input" autoComplete="off" value={item.name} onChange={(e) => setItem({ ...item, name: e.target.value })} placeholder="اكتب اسم الصنف…" /></div>
        <div className="field"><label htmlFor="iCat">الفئة <i>اختياري</i></label><input id="iCat" className="input" autoComplete="off" value={item.cat} onChange={(e) => setItem({ ...item, cat: e.target.value })} /></div>
        <div className="field narrow"><label htmlFor="iQty">الكمية</label><input id="iQty" className="input num" type="number" min="1" inputMode="numeric" value={item.qty} onChange={(e) => setItem({ ...item, qty: e.target.value })} /></div>
        <div className="field mid"><label htmlFor="iPrice">السعر</label><input id="iPrice" ref={priceRef} className="input num" type="number" step="any" inputMode="decimal" placeholder="0" value={item.price} onChange={(e) => setItem({ ...item, price: e.target.value })} /></div>
        <button type="button" className="btn primary add" onClick={addTyped}>+ أضف</button>
      </div>

      {top.length > 0 && <div className="chips" aria-label="الأكتر مبيعًا">
        {top.map((o) => <button type="button" key={o.name} className="chip" onClick={() => addLine(o.name, o.cat, 1, o.price)}>{o.name}<i className="num">{fmt(o.price)}</i></button>)}
      </div>}

      <div className="cart">
        {p.lines.length ? (
          <table><tbody>{p.lines.map((l, i) => (
            <tr key={i}>
              <td><b>{l.name}</b>{l.cat && <small>{l.cat}</small>}</td>
              <td><span className="qty">
                <button type="button" aria-label="قلل" onClick={() => setLine(i, { qty: Math.max(1, l.qty - 1) })}>−</button>
                <b className="num">{l.qty}</b>
                <button type="button" aria-label="زوّد" onClick={() => setLine(i, { qty: l.qty + 1 })}>+</button></span></td>
              <td><input className="input sm num" type="number" step="any" aria-label="السعر" value={l.price} onChange={(e) => setLine(i, { price: e.target.value })} /></td>
              <td className="num strong">{fmt(lineTotal(l))}</td>
              <td><button type="button" className="icon-btn danger" aria-label="شيل الصنف" onClick={() => setP((x) => ({ ...x, lines: x.lines.filter((_, j) => j !== i) }))}>✕</button></td>
            </tr>))}</tbody></table>
        ) : <div className="empty">الفاتورة فاضية — اكتب صنف أو دوس على صنف من فوق</div>}
      </div>

      <div className="pos-row two">
        <div className="field"><label htmlFor="disc">خصم <i>اختياري</i></label><input id="disc" className="input num" type="number" step="any" value={p.discount} onChange={(e) => set('discount', e.target.value)} placeholder="0" /></div>
        <div className="field"><label htmlFor="note">ملاحظة</label><input id="note" className="input" value={p.note} onChange={(e) => set('note', e.target.value)} placeholder="مثال: حجز — يستلم الخميس" /></div>
      </div>

      <div className="pos-foot">
        <div className="gift-tag" ref={tagRef} aria-live="polite"><span>الإجمالي</span><b className="num" key={total}>{fmt(total)}</b><small>{p.lines.length} صنف</small></div>
        <div className="pos-actions">
          <button type="button" className="btn primary big" disabled={busy} onClick={() => save(false)}>{busy ? 'بيحفظ…' : editSale ? '✔ حفظ التعديل' : '✔ حفظ الفاتورة'}</button>
          <button type="button" className="btn big" disabled={busy} onClick={() => save(true)}>حفظ وطباعة</button>
          <button type="button" className="btn ghost danger" onClick={() => setP(blank(settings?.methods))}>مسح</button>
        </div>
      </div>
    </section>
  );
}

/* ---------- تفاصيل الفاتورة ---------- */
export function InvoiceModal({ sale: s, onClose, onEdit, onDelete }) {
  const { settings, isAdmin } = useApp();
  const sub = saleSub(s), disc = num(s.discount);
  return (
    <Modal onClose={onClose}>
      <div className="inv-head">
        <div><h3 className="modal-title">فاتورة #{s.no}</h3><p className="muted">{dayName(s.date)}، {dmy(s.date)}</p></div>
        <MethodTag m={s.method} />
      </div>
      <dl className="inv-meta">
        <div><dt>سجّلها</dt><dd>{s.by_name || 'غير محدد'}</dd></div>
        {s.customer && <div><dt>العميل</dt><dd>{s.customer}</dd></div>}
      </dl>
      <table className="inv-lines">
        <thead><tr><th>#</th><th>الصنف</th><th>الكمية</th><th>السعر</th><th>الإجمالي</th></tr></thead>
        <tbody>{s.lines.map((l, i) => (
          <tr key={i}><td className="muted">{i + 1}</td><td><b>{l.name}</b>{l.cat && <small>{l.cat}</small>}</td>
            <td className="num">{lineQty(l)}</td><td className="num">{fmt(l.price)}</td><td className="num strong">{fmt(lineTotal(l))}</td></tr>))}</tbody>
      </table>
      {disc > 0 && <div className="inv-sum"><span>قبل الخصم</span><span className="num">{fmt(sub)}</span><span>الخصم</span><span className="num bad">−{fmt(disc)}</span></div>}
      <div className="gift-tag wide"><span>الإجمالي</span><b className="num">{fmt(saleTotal(s))}</b><small>{s.lines.length} صنف</small></div>
      {s.note && <p className="inv-note">{s.note}</p>}
      <div className="modal-actions">
        <button type="button" className="btn primary" onClick={() => printSale(s, settings)}>🖨 طباعة</button>
        {isAdmin && onEdit && <button type="button" className="btn" onClick={() => onEdit(s)}>تعديل</button>}
        {isAdmin && onDelete && <button type="button" className="btn danger" onClick={() => onDelete(s)}>حذف</button>}
        <button type="button" className="btn ghost push" onClick={onClose}>إغلاق</button>
      </div>
    </Modal>
  );
}

/* ---------- الإيصال المطبوع ---------- */
export function printSale(s, settings) {
  const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const w = window.open('', '_blank', 'width=380,height=640');
  if (!w) return alert('المتصفح منع نافذة الطباعة — اسمح بالنوافذ المنبثقة');
  const logo = new URL(asset('logo.png'), location.href).href;
  w.document.write(`<!doctype html><html dir="rtl"><head><meta charset="utf-8"><title>فاتورة ${s.no}</title><style>
    body{font-family:Tajawal,"Segoe UI",Tahoma,sans-serif;width:72mm;margin:0 auto;padding:8px;font-size:13px;color:#2c2218}
    img{display:block;width:120px;height:120px;margin:0 auto 6px}.c{text-align:center;color:#6b5a47;font-size:12px}
    table{width:100%;border-collapse:collapse;margin-top:10px}td{padding:5px 0;border-bottom:1px dashed #c9b9a3}td:last-child{text-align:left}
    .t{font-size:18px;font-weight:700;border-top:2px solid #2c2218;margin-top:8px;padding-top:8px;display:flex;justify-content:space-between}
  </style></head><body>
  <img src="${logo}" alt="">${settings?.phone ? `<div class="c">${esc(settings.phone)}</div>` : ''}
  <div class="c">فاتورة رقم ${s.no} — ${dayName(s.date)} ${dmy(s.date)}</div>
  ${s.customer ? `<div class="c">العميل: ${esc(s.customer)}</div>` : ''}${s.by_name ? `<div class="c">الموظف: ${esc(s.by_name)}</div>` : ''}
  <table>${s.lines.map((l) => `<tr><td>${esc(l.name)}${lineQty(l) > 1 ? ` × ${lineQty(l)}` : ''}</td><td>${fmt(lineTotal(l))}</td></tr>`).join('')}
  ${num(s.discount) ? `<tr><td>خصم</td><td>-${fmt(s.discount)}</td></tr>` : ''}</table>
  <div class="t"><span>الإجمالي</span><span>${fmt(saleTotal(s))} ج</span></div>
  <div class="c" style="margin-top:14px">شكرًا لزيارتكم 🎁</div>
  <script>window.onload=()=>{print();setTimeout(()=>close(),300)}<\/script></body></html>`);
  w.document.close();
}
