// Artikka — سيرفر الإشعارات (Supabase Edge Function)
// قاعدة البيانات بتبعتله الحدث (فاتورة / مصروف / سحب / عجز / تعميم)، وهو بيبعت الإشعار للموبايلات.
// كمان التطبيق بيكلمه عشان: init (يجهز مفاتيح التشفير أول مرة) و test (إشعار تجربة).
// اتنشر بـ «Verify JWT» مقفول، لأن الحماية هنا: سر بيعرفه قاعدة البيانات بس، أو جلسة مستخدم حقيقية.
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const fmt = (n: unknown) => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });

// مفاتيح التشفير بتتعمل مرة واحدة وتتحفظ في قاعدة البيانات — محدش بيشوفها
async function config() {
  let { data: cfg } = await db.from('push_config').select('*').eq('id', 1).single();
  if (!cfg.vapid_public) {
    const k = webpush.generateVAPIDKeys();
    await db.from('push_config').update({ vapid_public: k.publicKey, vapid_private: k.privateKey }).eq('id', 1).is('vapid_public', null);
    ({ data: cfg } = await db.from('push_config').select('*').eq('id', 1).single());
  }
  webpush.setVapidDetails(cfg.subject, cfg.vapid_public, cfg.vapid_private);
  return cfg;
}

type Sub = { id: string; user_id: string; endpoint: string; p256dh: string; auth: string };
async function deliver(subs: Sub[], payload: Record<string, unknown>) {
  let sent = 0;
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify(payload), { TTL: 6 * 3600, urgency: 'high' });
      sent++;
    } catch (e) {
      // الجهاز لغى الإشعارات أو اتمسح — نشيله
      if (e?.statusCode === 404 || e?.statusCode === 410) await db.from('push_subscriptions').delete().eq('id', s.id);
      else console.error('push failed', e?.statusCode, e?.body);
    }
  }));
  return sent;
}
async function subsFor(role: 'admin' | 'staff', exceptUser?: string) {
  const { data } = await db.from('push_subscriptions')
    .select('id, user_id, endpoint, p256dh, auth, profiles!inner(role)').eq('profiles.role', role);
  return ((data || []) as Sub[]).filter((s) => s.user_id !== exceptUser);
}

// نص الإشعار لكل حدث
function message(table: string, r: Record<string, any>, deficit?: number, by?: string) {
  const who = r.by_name ? ` — ${r.by_name}` : '';
  switch (table) {
    case 'sales': {
      const items = (r.lines || []).map((l: any) => l.name).filter(Boolean);
      return { to: 'admin', title: `🧾 فاتورة #${r.no} — ${fmt(r.total)} ج`, body: `${items.slice(0, 3).join(' + ')}${items.length > 3 ? '…' : ''}${who} · ${r.method}`, url: 'sales', tag: `sale-${r.id}` };
    }
    case 'expenses':
      return { to: 'admin', title: `💸 مصروف ${fmt(r.amount)} ج`, body: `${[r.cat, r.descr].filter(Boolean).join(' — ')}${who} · ${r.method}`, url: 'expenses', tag: `exp-${r.id}` };
    case 'staff_withdrawals':
      return { to: 'admin', title: `👥 سحب ${fmt(r.amount)} ج — ${r.emp}`, body: `من ${r.method}${r.note ? ` · ${r.note}` : ''}`, url: 'withdrawals', tag: `wd-${r.id}` };
    case 'transfers':
      return { to: 'admin', title: `🔄 تحويل ${fmt(r.amount)} ج`, body: `${r.from_method} ← ${r.to_method}${Number(r.fee) ? ` · رسوم ${fmt(r.fee)}` : ''}${who}`, url: 'transfers', tag: `tr-${r.id}` };
    case 'counts':
      return { to: 'admin', title: `⚠️ عجز ${fmt(deficit)} ج في ${r.method}`, body: `الجرد الفعلي ${fmt(r.amount)} ج${by ? ` — جرد ${by}` : ''}`, url: 'drawer', tag: `count-${r.date}-${r.method}` };
    case 'announcements':
      return { to: 'staff', title: `📣 ${r.level === 'urgent' ? 'تعميم عاجل' : 'تعميم جديد'}: ${r.title}`, body: (r.body || '').slice(0, 140) || 'افتح المنصة واقرا التعميم', url: '', tag: `ann-${r.id}` };
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const cfg = await config();
  const body = await req.json().catch(() => ({}));

  // 1) حدث جاي من قاعدة البيانات
  const secret = req.headers.get('x-webhook-secret');
  if (secret !== null) {
    if (secret !== cfg.webhook_secret) return json({ error: 'forbidden' }, 403);
    const m = message(body.table, body.record || {}, body.deficit, body.by);
    if (!m) return json({ ignored: true });
    // اللي سجّل الحاجة بنفسه مش محتاج إشعار عنها
    const subs = await subsFor(m.to as 'admin' | 'staff', body.record?.created_by ?? body.record?.updated_by);
    const sent = await deliver(subs, { title: m.title, body: m.body, url: m.url, tag: m.tag });
    return json({ sent });
  }

  // 2) طلب من التطبيق: لازم مستخدم مسجل دخول
  const token = (req.headers.get('Authorization') || '').replace('Bearer ', '');
  const { data: { user } } = await db.auth.getUser(token);
  if (!user) return json({ error: 'unauthorized' }, 401);
  if (body.action === 'test') {
    const { data } = await db.from('push_subscriptions').select('id, user_id, endpoint, p256dh, auth').eq('user_id', user.id);
    const sent = await deliver((data || []) as Sub[], { title: '🌸 الإشعارات شغالة', body: 'كده هيوصلك أي جديد في أرتيكا حتى والمنصة مقفولة', url: '', tag: 'test' });
    return json({ sent });
  }
  return json({ publicKey: cfg.vapid_public });   // init
});
