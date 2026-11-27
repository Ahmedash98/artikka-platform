import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isConfigured = Boolean(url && key && !url.includes('xxxxxxxx'));

export const supabase = isConfigured
  ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } })
  : null;

export const ACCOUNTS = {
  admin: import.meta.env.VITE_ADMIN_EMAIL || '',
  staff: import.meta.env.VITE_STAFF_EMAIL || '',
};
