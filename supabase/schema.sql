-- =====================================================================
--  Artikka Gifts Shop — قاعدة البيانات
--  شغّل الملف ده مرة واحدة في Supabase → SQL Editor → New query → Run
--  آمن إنك تشغله تاني (idempotent) لو عدّلت حاجة.
-- =====================================================================

-- ---------- أدوات عامة ----------
create extension if not exists pgcrypto;

-- تاريخ النهارده بتوقيت مصر (السيرفر شغال UTC)
create or replace function public.shop_today() returns date
language sql stable as $$ select (now() at time zone 'Africa/Cairo')::date $$;

-- ---------- المستخدمين والصلاحيات ----------
create table if not exists public.profiles (
  id          uuid primary key references auth.users on delete cascade,
  email       text,
  full_name   text,
  role        text not null default 'staff' check (role in ('admin', 'staff')),
  created_at  timestamptz not null default now()
);

-- أي مستخدم جديد يتعمل له profile تلقائي بصلاحية "موظف"
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email) on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
$$;

-- اسم الموظف لو داخل بحسابه الشخصي (null لو حساب مشترك)
create or replace function public.my_name() returns text
language sql stable security definer set search_path = public as $$
  select nullif(full_name, '') from public.profiles where id = auth.uid()
$$;

-- ---------- الإعدادات (صف واحد) ----------
create table if not exists public.settings (
  id            int primary key default 1 check (id = 1),
  shop_name     text not null default 'أرتيكا',
  phone         text not null default '',
  start_date    date not null default public.shop_today(),
  methods       text[] not null default array['درج', 'محفظة كاش', 'إنستا باي'],
  opening       jsonb not null default '{}'::jsonb,       -- {"درج": 0, "محفظة كاش": 0, ...}
  rent          numeric not null default 0,
  elec          numeric not null default 0,
  ads           numeric not null default 0,
  employees     text[] not null default array['نور', 'ياسمين'],
  sale_cats     text[] not null default array['بوكسات وهدايا مجمعة','مجات وبورسلين','برفيوم وإسبلاش','شنط وتغليف ومرسال','بالونات','إكسسوارات وحظاظات','كتب وأقلام','دباديب وألعاب','ديكور','خدمات وطباعة','أخرى'],
  expense_cats  text[] not null default array['نظافة','شحن رصيد','مستلزمات تشغيل','معطر ومستهلكات','مواصلات وشحن','صيانة','رسوم تحويل','أخرى'],
  suppliers     text[] not null default '{}',
  commission    numeric not null default 0,   -- نسبة الحافز %
  target        numeric not null default 0,   -- التارجت الشهري لكل موظف
  updated_at    timestamptz not null default now()
);
insert into public.settings (id) values (1) on conflict (id) do nothing;

-- ---------- الحركات ----------
create table if not exists public.sales (
  id          uuid primary key default gen_random_uuid(),
  no          bigint generated always as identity unique,
  date        date not null default public.shop_today(),
  customer    text not null default '',
  method      text not null,
  discount    numeric not null default 0,
  note        text not null default '',
  lines       jsonb not null default '[]'::jsonb,   -- [{name, cat, qty, price}]
  total       numeric not null default 0,           -- بيتحسب تلقائي
  by_name     text,                                 -- الموظف اللي سجّل
  created_by  uuid default auth.uid() references auth.users on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists sales_date_idx on public.sales (date);

-- إجمالي الفاتورة بيتحسب في قاعدة البيانات عشان محدش يقدر يبعت رقم غلط
create or replace function public.sales_compute_total() returns trigger
language plpgsql as $$
begin
  new.total := greatest(0, coalesce((
    select sum(coalesce(nullif(l->>'qty', '')::numeric, 1) * coalesce(nullif(l->>'price', '')::numeric, 0))
    from jsonb_array_elements(new.lines) l), 0) - coalesce(new.discount, 0));
  return new;
end $$;
drop trigger if exists sales_total on public.sales;
create trigger sales_total before insert or update on public.sales
  for each row execute function public.sales_compute_total();

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  date date not null default public.shop_today(),
  cat text not null default '', descr text not null default '',
  amount numeric not null check (amount >= 0),
  method text not null, note text not null default '', by_name text,
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists expenses_date_idx on public.expenses (date);

create table if not exists public.purchases (
  id uuid primary key default gen_random_uuid(),
  date date not null default public.shop_today(),
  supplier text not null default '', invoice text not null default '',
  item text not null, qty numeric not null default 1, price numeric not null default 0,
  method text not null, note text not null default '', by_name text,
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists purchases_date_idx on public.purchases (date);

create table if not exists public.staff_withdrawals (
  id uuid primary key default gen_random_uuid(),
  date date not null default public.shop_today(),
  emp text not null, amount numeric not null check (amount >= 0),
  method text not null, note text not null default '', by_name text,
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists staff_w_date_idx on public.staff_withdrawals (date);

create table if not exists public.personal (
  id uuid primary key default gen_random_uuid(),
  date date not null default public.shop_today(),
  type text not null check (type in ('تمويل', 'سحب')),
  amount numeric not null check (amount >= 0),
  method text not null, note text not null default '', by_name text,
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists personal_date_idx on public.personal (date);

-- التحويل بين طرق الدفع (مثلًا من محفظة كاش للدرج): مش بيغير إجمالي الفلوس، بيحركها بس
-- الرسوم (لو فيه) بتتخصم من المصدر وبتتحسب مصروف في الملخص
create table if not exists public.transfers (
  id uuid primary key default gen_random_uuid(),
  date date not null default public.shop_today(),
  from_method text not null, to_method text not null,
  amount numeric not null check (amount > 0),
  fee numeric not null default 0 check (fee >= 0),
  note text not null default '', by_name text,
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now(),
  check (from_method <> to_method)
);
create index if not exists transfers_date_idx on public.transfers (date);

create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  date date not null default public.shop_today(),
  type text not null default 'ملاحظة عامة', body text not null,
  status text not null default 'مفتوح' check (status in ('مفتوح', 'تم')),
  by_name text,
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now()
);

-- الجرد الفعلي آخر اليوم لكل طريقة دفع
create table if not exists public.counts (
  date date not null, method text not null, amount numeric not null,
  updated_by uuid default auth.uid() references auth.users on delete set null,
  updated_at timestamptz not null default now(),
  primary key (date, method)
);

-- المصروفات الثابتة لكل شهر (لو اختلفت عن الافتراضي)
create table if not exists public.fixed_costs (
  month text primary key,  -- '2026-11'
  rent numeric, elec numeric, ads numeric
);

-- ---------- سجل التعديلات والحذف ----------
create table if not exists public.audit_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  user_id uuid, user_email text,
  tbl text not null, action text not null,
  old_row jsonb, new_row jsonb
);
create or replace function public.audit_changes() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.audit_log (user_id, user_email, tbl, action, old_row, new_row)
  values (auth.uid(), (select email from public.profiles where id = auth.uid()), tg_table_name, tg_op,
          to_jsonb(old), case when tg_op = 'UPDATE' then to_jsonb(new) end);
  return coalesce(new, old);
end $$;
do $$ declare t text; begin
  foreach t in array array['sales','expenses','purchases','staff_withdrawals','personal','transfers'] loop
    execute format('drop trigger if exists audit_%1$s on public.%1$s', t);
    execute format('create trigger audit_%1$s after update or delete on public.%1$s for each row execute function public.audit_changes()', t);
  end loop;
end $$;

-- =====================================================================
--  الصلاحيات (Row Level Security)
--  المدير: كل حاجة.  الموظف: يسجل ويشوف حركات النهارده بس، ميعدّلش ولا يحذف.
-- =====================================================================
alter table public.profiles          enable row level security;
alter table public.settings          enable row level security;
alter table public.sales             enable row level security;
alter table public.expenses          enable row level security;
alter table public.purchases         enable row level security;
alter table public.staff_withdrawals enable row level security;
alter table public.transfers         enable row level security;
alter table public.personal          enable row level security;
alter table public.notes             enable row level security;
alter table public.counts            enable row level security;
alter table public.fixed_costs       enable row level security;
alter table public.audit_log         enable row level security;

-- امسح السياسات القديمة لو الملف اتشغل قبل كده
do $$ declare r record; begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public' loop
    execute format('drop policy if exists %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

create policy "profiles: own or admin read" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy "profiles: admin write" on public.profiles for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "settings: read" on public.settings for select to authenticated using (true);
create policy "settings: admin write" on public.settings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- جداول الموظف يسجل فيها (مبيعات / مصروفات / سحب موظفين)
do $$ declare t text; begin
  foreach t in array array['sales','expenses','staff_withdrawals','transfers'] loop
    execute format($f$create policy "%1$s: read" on public.%1$s for select to authenticated
      using (public.is_admin() or date = public.shop_today())$f$, t);
    execute format($f$create policy "%1$s: insert" on public.%1$s for insert to authenticated
      with check (public.is_admin() or (date = public.shop_today() and created_by = auth.uid()))$f$, t);
    execute format($f$create policy "%1$s: admin update" on public.%1$s for update to authenticated
      using (public.is_admin()) with check (public.is_admin())$f$, t);
    execute format($f$create policy "%1$s: admin delete" on public.%1$s for delete to authenticated
      using (public.is_admin())$f$, t);
  end loop;
end $$;

-- جداول المدير بس
do $$ declare t text; begin
  foreach t in array array['purchases','personal','notes','fixed_costs'] loop
    execute format($f$create policy "%1$s: admin all" on public.%1$s for all to authenticated
      using (public.is_admin()) with check (public.is_admin())$f$, t);
  end loop;
end $$;

create policy "counts: read" on public.counts for select to authenticated
  using (public.is_admin() or date = public.shop_today());
create policy "counts: write" on public.counts for insert to authenticated
  with check (public.is_admin() or date = public.shop_today());
create policy "counts: update" on public.counts for update to authenticated
  using (public.is_admin() or date = public.shop_today()) with check (public.is_admin() or date = public.shop_today());
create policy "counts: delete" on public.counts for delete to authenticated
  using (public.is_admin() or date = public.shop_today());

create policy "audit: admin read" on public.audit_log for select to authenticated using (public.is_admin());

-- =====================================================================
--  يومية الدرج: رصيد كل طريقة دفع يوم بيوم (بتتحسب في قاعدة البيانات)
--  الموظف بياخد يومية النهارده بس مهما طلب.
-- =====================================================================
drop function if exists public.journal(date, date);   -- عدد الأعمدة اتغير (التحويلات)
create function public.journal(p_from date, p_to date)
returns table (day date, method text, open numeric, sales numeric, funding numeric, expenses numeric,
               purchases numeric, staff numeric, withdraw numeric, transfer_in numeric, transfer_out numeric, close numeric)
language sql stable security definer set search_path = public as $$
  with st as (select * from public.settings where id = 1),
  rng as (
    select greatest(case when public.is_admin() then p_from else public.shop_today() end, st.start_date) as f,
           case when public.is_admin() then p_to else public.shop_today() end as t
    from st
  ),
  mv as (
    select s.date as d, s.method as m, 'sales'::text as k, s.total as amt from public.sales s
    union all select p.date, p.method, case when p.type = 'سحب' then 'withdraw' else 'funding' end, p.amount from public.personal p
    union all select e.date, e.method, 'expenses', e.amount from public.expenses e
    union all select u.date, u.method, 'purchases', coalesce(u.qty, 1) * u.price from public.purchases u
    union all select w.date, w.method, 'staff', w.amount from public.staff_withdrawals w
    union all select t.date, t.from_method, 'transfer_out', t.amount + t.fee from public.transfers t
    union all select t.date, t.to_method, 'transfer_in', t.amount from public.transfers t
  ),
  mvs as (select mv.* from mv, st where mv.d >= st.start_date),
  meths as (select unnest(st.methods) as m from st union select distinct m from mvs),
  fl as (
    select d, m,
      coalesce(sum(amt) filter (where k = 'sales'), 0)     as sales,
      coalesce(sum(amt) filter (where k = 'funding'), 0)   as funding,
      coalesce(sum(amt) filter (where k = 'expenses'), 0)  as expenses,
      coalesce(sum(amt) filter (where k = 'purchases'), 0) as purchases,
      coalesce(sum(amt) filter (where k = 'staff'), 0)     as staff,
      coalesce(sum(amt) filter (where k = 'withdraw'), 0)  as withdraw,
      coalesce(sum(amt) filter (where k = 'transfer_in'), 0)  as transfer_in,
      coalesce(sum(amt) filter (where k = 'transfer_out'), 0) as transfer_out,
      sum(case when k in ('sales', 'funding', 'transfer_in') then amt else -amt end) as net
    from mvs group by d, m
  ),
  days as (select generate_series(rng.f, rng.t, interval '1 day')::date as d from rng where rng.f <= rng.t),
  b0 as (
    select meths.m,
      coalesce((st.opening ->> meths.m)::numeric, 0)
      + coalesce((select sum(fl.net) from fl, rng where fl.m = meths.m and fl.d < rng.f), 0) as b
    from meths, st
  ),
  g as (
    select days.d, b0.m, b0.b,
      coalesce(fl.sales, 0) as sales, coalesce(fl.funding, 0) as funding, coalesce(fl.expenses, 0) as expenses,
      coalesce(fl.purchases, 0) as purchases, coalesce(fl.staff, 0) as staff, coalesce(fl.withdraw, 0) as withdraw,
      coalesce(fl.transfer_in, 0) as transfer_in, coalesce(fl.transfer_out, 0) as transfer_out,
      coalesce(fl.net, 0) as net
    from days cross join b0 left join fl on fl.d = days.d and fl.m = b0.m
  )
  select g.d, g.m,
    g.b + sum(g.net) over w - g.net,
    g.sales, g.funding, g.expenses, g.purchases, g.staff, g.withdraw, g.transfer_in, g.transfer_out,
    g.b + sum(g.net) over w
  from g
  window w as (partition by g.m order by g.d rows between unbounded preceding and current row)
  order by g.d, g.m
$$;

-- الأصناف الأكتر مبيعًا (آخر 90 يوم) — للأزرار السريعة في شاشة البيع
create or replace function public.top_items(p_limit int default 14)
returns table (name text, cat text, price numeric, n numeric)
language sql stable security definer set search_path = public as $$
  select l ->> 'name',
         max(nullif(l ->> 'cat', '')),
         (array_agg(nullif(l ->> 'price', '')::numeric order by s.created_at desc))[1],
         sum(coalesce(nullif(l ->> 'qty', '')::numeric, 1))
  from public.sales s, jsonb_array_elements(s.lines) l
  where s.date >= public.shop_today() - 90 and coalesce(l ->> 'name', '') <> ''
  group by l ->> 'name'
  order by 4 desc
  limit p_limit
$$;

revoke all on function public.journal(date, date) from public, anon;
revoke all on function public.top_items(int) from public, anon;
grant execute on function public.journal(date, date) to authenticated;
grant execute on function public.top_items(int) to authenticated;

-- =====================================================================
--  التعميمات: المدير بيكتب تعميم، والموظفين بيشوفوه أول ما يفتحوا المنصة
--  وكل موظف بيأكد إنه قراه (مين وإمتى بيظهر للمدير)
-- =====================================================================
create table if not exists public.announcements (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  body        text not null default '',
  level       text not null default 'normal' check (level in ('normal', 'important', 'urgent')),
  pinned      boolean not null default false,
  active      boolean not null default true,
  expires_at  date,                                  -- آخر يوم يظهر فيه (اختياري)
  created_by  uuid default auth.uid() references auth.users on delete set null,
  created_at  timestamptz not null default now()
);
create table if not exists public.announcement_reads (
  announcement_id uuid not null references public.announcements on delete cascade,
  reader          text not null,                     -- اسم الموظف اللي أكد القراءة
  read_at         timestamptz not null default now(),
  primary key (announcement_id, reader)
);
alter table public.announcements      enable row level security;
alter table public.announcement_reads enable row level security;

drop policy if exists "ann: read" on public.announcements;
drop policy if exists "ann: admin write" on public.announcements;
drop policy if exists "ann reads: read" on public.announcement_reads;
drop policy if exists "ann reads: confirm" on public.announcement_reads;
drop policy if exists "ann reads: admin delete" on public.announcement_reads;

-- الموظف بيشوف التعميمات الشغالة اللي لسه مخلصتش بس
create policy "ann: read" on public.announcements for select to authenticated
  using (public.is_admin() or (active and (expires_at is null or expires_at >= public.shop_today())));
create policy "ann: admin write" on public.announcements for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "ann reads: read" on public.announcement_reads for select to authenticated using (true);
create policy "ann reads: confirm" on public.announcement_reads for insert to authenticated
  with check (exists (select 1 from public.announcements a where a.id = announcement_id
                      and a.active and (a.expires_at is null or a.expires_at >= public.shop_today()))
              -- الموظف اللي ليه حساب باسمه بيأكد باسمه هو بس
              and (public.is_admin() or public.my_name() is null or reader = public.my_name()));
create policy "ann reads: admin delete" on public.announcement_reads for delete to authenticated using (public.is_admin());

-- =====================================================================
--  حسابات الموظفين الشخصية
--  لو الموظف داخل بحسابه (ليه اسم في profiles.full_name)، اسمه بيتثبت على أي تسجيل
--  غصب عنه — محدش يقدر يسجل باسم زميله، فحسابات الحوافز تبقى مظبوطة.
-- =====================================================================
create or replace function public.force_my_name() returns trigger
language plpgsql security definer set search_path = public as $$
declare n text := public.my_name();
begin
  if not public.is_admin() and n is not null then
    new.by_name := n;
    if tg_table_name = 'staff_withdrawals' then new.emp := n; end if;
  end if;
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['sales','expenses','staff_withdrawals','transfers'] loop
    execute format('drop trigger if exists force_name_%1$s on public.%1$s', t);
    execute format('create trigger force_name_%1$s before insert on public.%1$s for each row execute function public.force_my_name()', t);
  end loop;
end $$;

-- أسماء الموظفين اللي ليهم حسابات — بتظهر في شاشة الدخول (قبل تسجيل الدخول)
create or replace function public.login_names()
returns table (name text, email text)
language sql stable security definer set search_path = public as $$
  select full_name, email from public.profiles
  where role = 'staff' and coalesce(full_name, '') <> '' order by full_name
$$;
revoke all on function public.login_names() from public;
grant execute on function public.login_names() to anon, authenticated;

-- =====================================================================
--  صلاحيات الوصول للجداول (المستخدمين المسجلين بس — والصفوف بتتحكم فيها RLS فوق)
--  مكتوبة صريحة عشان متعتمدش على إعداد «Grant API access» في لوحة Supabase
-- =====================================================================
revoke all on all tables in schema public from anon;
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- =====================================================================
--  إشعارات الموبايل (Web Push) — بتوصل حتى والمنصة مقفولة
--  قاعدة البيانات بتبعت الحدث لسيرفر notify على Supabase، وهو اللي يبعت الإشعار.
--  مفاتيح التشفير (VAPID) والسر بيتعملوا تلقائي ومحدش بيلمسهم.
-- =====================================================================
create extension if not exists pg_net;

create table if not exists public.push_config (
  id              int primary key default 1 check (id = 1),
  function_url    text,                                   -- لينك سيرفر notify (بيتحط مرة واحدة)
  webhook_secret  text not null default encode(gen_random_bytes(24), 'hex'),
  vapid_public    text,                                   -- السيرفر بيعملهم أول ما يشتغل
  vapid_private   text,
  subject         text not null default 'mailto:notifications@artikka.app'
);
insert into public.push_config (id) values (1) on conflict (id) do nothing;
alter table public.push_config enable row level security;   -- مفيش policies = محدش يوصله غير السيرفر
revoke all on public.push_config from anon, authenticated;

-- كل جهاز فعّل الإشعارات
create table if not exists public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  user_agent  text not null default '',
  created_at  timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
drop policy if exists "push: own read" on public.push_subscriptions;
drop policy if exists "push: own add" on public.push_subscriptions;
drop policy if exists "push: claim device" on public.push_subscriptions;
drop policy if exists "push: own remove" on public.push_subscriptions;
create policy "push: own read" on public.push_subscriptions for select to authenticated using (user_id = auth.uid());
create policy "push: own add" on public.push_subscriptions for insert to authenticated with check (user_id = auth.uid());
-- نفس الموبايل ممكن تدخل عليه رحمة وبعدين ريتاج: الجهاز بيتنقل لصاحبة الحساب الحالي
create policy "push: claim device" on public.push_subscriptions for update to authenticated using (true) with check (user_id = auth.uid());
create policy "push: own remove" on public.push_subscriptions for delete to authenticated using (user_id = auth.uid());

-- المفتاح العام بس (التطبيق محتاجه عشان يشترك)
create or replace function public.vapid_public_key() returns text
language sql stable security definer set search_path = public as $$
  select vapid_public from public.push_config where id = 1
$$;
revoke all on function public.vapid_public_key() from public, anon;
grant execute on function public.vapid_public_key() to authenticated;

-- بيبعت الحدث لسيرفر notify. أي مشكلة في الإشعار عمرها ما توقف تسجيل فاتورة.
create or replace function public.push_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare cfg record; payload jsonb; v_deficit numeric;
begin
  select * into cfg from public.push_config where id = 1;
  if cfg.function_url is null then return new; end if;
  if tg_table_name = 'announcements' then   -- متداخلة عشان new.active مش موجود في باقي الجداول
    if not new.active then return new; end if;
  end if;
  if tg_table_name = 'counts' then
    -- عجز = اللي المفروض يكون (من اليومية) أكبر من اللي اتعد فعلًا
    select j.close - new.amount into v_deficit from public.journal(new.date, new.date) j where j.method = new.method;
    if v_deficit is null or v_deficit < 0.01 then return new; end if;
    payload := jsonb_build_object('table', 'counts', 'record', to_jsonb(new), 'deficit', v_deficit, 'by', public.my_name());
  else
    payload := jsonb_build_object('table', tg_table_name, 'record', to_jsonb(new));
  end if;
  perform net.http_post(
    url := cfg.function_url, body := payload,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-webhook-secret', cfg.webhook_secret));
  return new;
exception when others then
  return new;
end $$;

do $$ declare t text; begin
  foreach t in array array['sales','expenses','staff_withdrawals','transfers','announcements'] loop
    execute format('drop trigger if exists push_%1$s on public.%1$s', t);
    execute format('create trigger push_%1$s after insert on public.%1$s for each row execute function public.push_notify()', t);
  end loop;
end $$;
drop trigger if exists push_counts on public.counts;
create trigger push_counts after insert or update of amount on public.counts
  for each row execute function public.push_notify();

-- =====================================================================
--  التحديث اللحظي (لما موظف يسجل فاتورة، لوحة المدير تتحدث لوحدها)
-- =====================================================================
do $$ declare t text; begin
  foreach t in array array['sales','expenses','purchases','staff_withdrawals','personal','counts','settings','notes','announcements','announcement_reads','transfers'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
