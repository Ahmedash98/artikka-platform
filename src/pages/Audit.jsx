import { useLoad } from '../lib/store';
import { api } from '../lib/api';
import { fmt, dmy } from '../lib/util';
import { PageHead, Loading, Empty } from '../components/ui';

const T = { sales: 'فاتورة', expenses: 'مصروف', purchases: 'مشتريات', staff_withdrawals: 'سحب موظف', personal: 'معاملة شخصية' };
const describe = (tbl, r) => {
  if (!r) return '';
  if (tbl === 'sales') return `#${r.no} — ${(r.lines || []).map((l) => l.name).join(' + ')} — ${fmt(r.total)}`;
  if (tbl === 'purchases') return `${r.item} — ${fmt(r.qty * r.price)}`;
  return [r.cat, r.descr, r.emp, r.type, fmt(r.amount)].filter(Boolean).join(' — ');
};

export default function Audit() {
  const { data, loading } = useLoad(() => api.audit(300), []);
  return (
    <>
      <PageHead title="سجل التعديلات" sub="أي تعديل أو حذف في الفواتير والحركات بيتسجل هنا تلقائي" />
      {loading && !data ? <Loading /> : !data?.length ? <Empty>مفيش تعديلات لحد دلوقتي</Empty> : (
        <div className="table-card"><table className="data">
          <thead><tr><th>الوقت</th><th>مين</th><th>العملية</th><th>النوع</th><th>قبل</th><th>بعد</th></tr></thead>
          <tbody>{data.map((a) => {
            const at = new Date(a.at);
            return (
              <tr key={a.id}>
                <td className="num">{dmy(at.toLocaleDateString('en-CA'))} {at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Cairo' })}</td>
                <td dir="ltr" className="muted">{a.user_email || '—'}</td>
                <td><span className={`tag ${a.action === 'DELETE' ? 'm-out' : 'm-open'}`}>{a.action === 'DELETE' ? 'حذف' : 'تعديل'}</span></td>
                <td>{T[a.tbl] || a.tbl}</td>
                <td className="muted">{describe(a.tbl, a.old_row)}</td>
                <td>{describe(a.tbl, a.new_row)}</td>
              </tr>
            );
          })}</tbody>
        </table></div>
      )}
    </>
  );
}
