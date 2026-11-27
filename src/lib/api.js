import { supabase } from './supabase';

const ok = ({ data, error }) => { if (error) throw error; return data; };

export const api = {
  // الإعدادات
  getSettings: async () => ok(await supabase.from('settings').select('*').eq('id', 1).single()),
  saveSettings: async (patch) => ok(await supabase.from('settings').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', 1).select().single()),
  getProfile: async (id) => ok(await supabase.from('profiles').select('*').eq('id', id).maybeSingle()),

  // CRUD عام
  range: async (table, from, to) => ok(await supabase.from(table).select('*').gte('date', from).lte('date', to)
    .order('date', { ascending: false }).order('created_at', { ascending: false })),
  insert: async (table, row) => ok(await supabase.from(table).insert(row).select().single()),
  insertMany: async (table, rows) => ok(await supabase.from(table).insert(rows)),
  update: async (table, id, patch) => ok(await supabase.from(table).update(patch).eq('id', id).select().single()),
  remove: async (table, id) => ok(await supabase.from(table).delete().eq('id', id)),

  // يومية الدرج والجرد
  journal: async (from, to) => ok(await supabase.rpc('journal', { p_from: from, p_to: to })),
  topItems: async () => ok(await supabase.rpc('top_items', { p_limit: 14 })),
  counts: async (from, to) => ok(await supabase.from('counts').select('*').gte('date', from).lte('date', to)),
  setCount: async (date, method, amount) => (amount === '' || amount == null
    ? ok(await supabase.from('counts').delete().match({ date, method }))
    : ok(await supabase.from('counts').upsert({ date, method, amount: Number(amount), updated_at: new Date().toISOString() }))),

  // المصروفات الثابتة لكل شهر
  fixed: async (month) => (await supabase.from('fixed_costs').select('*').eq('month', month).maybeSingle()).data,
  saveFixed: async (month, patch) => ok(await supabase.from('fixed_costs').upsert({ month, ...patch })),

  // أسماء الموظفين اللي ليهم حسابات (بتشتغل قبل تسجيل الدخول)
  loginNames: async () => ok(await supabase.rpc('login_names')),

  // التعميمات
  announcements: async () => ok(await supabase.from('announcements').select('*').order('created_at', { ascending: false })),
  announcementReads: async () => ok(await supabase.from('announcement_reads').select('*')),
  // ignoreDuplicates = ON CONFLICT DO NOTHING (محتاج صلاحية إضافة بس، مش تعديل)
  confirmRead: async (announcement_id, reader) => ok(await supabase.from('announcement_reads')
    .upsert({ announcement_id, reader }, { onConflict: 'announcement_id,reader', ignoreDuplicates: true })),

  audit: async (limit = 200) => ok(await supabase.from('audit_log').select('*').order('at', { ascending: false }).limit(limit)),
};

// رسالة خطأ مفهومة
export function errMsg(e) {
  const m = String(e?.message || e || '');
  if (/row-level security|permission denied/i.test(m)) return 'مش مسموح لك تعمل العملية دي';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'مفيش اتصال بالإنترنت — حاول تاني';
  if (/Invalid login credentials/i.test(m)) return 'الرقم السري غلط';
  return m || 'حصل خطأ';
}
