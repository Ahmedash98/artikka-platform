// إشعارات الموبايل (Web Push)
import { supabase } from './supabase';

const SW_URL = `${import.meta.env.BASE_URL}sw.js`;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isInstalled = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

// السيرفر بيستقبل المفتاح العام كنص base64url، والمتصفح محتاجه bytes
function keyBytes(b64) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

let regPromise;
export function registerSW() {
  if (!('serviceWorker' in navigator)) return Promise.resolve(null);
  regPromise ||= navigator.serviceWorker.register(SW_URL, { scope: import.meta.env.BASE_URL }).catch(() => null);
  return regPromise;
}

// on | off | denied | ios-install | unsupported
export async function pushState() {
  if (isIOS() && !isInstalled()) return 'ios-install';
  if (!pushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await registerSW();
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === 'granted' ? 'on' : 'off';
}

async function publicKey() {
  let { data } = await supabase.rpc('vapid_public_key');
  if (!data) {   // أول مرة: السيرفر بيجهز مفاتيح التشفير
    const r = await supabase.functions.invoke('notify', { body: { action: 'init' } });
    if (r.error) throw r.error;
    data = r.data?.publicKey;
  }
  if (!data) throw new Error('سيرفر الإشعارات لسه مش جاهز');
  return data;
}

// لازم تتنادي من ضغطة زرار (المتصفح بيطلب كده)
export async function enablePush() {
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error(perm === 'denied' ? 'الإشعارات مقفولة من إعدادات المتصفح' : 'متفعلتش الإشعارات');
  const reg = await registerSW();
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(await publicKey()) });
  const j = sub.toJSON();
  const { data: { user } } = await supabase.auth.getUser();
  const { error } = await supabase.from('push_subscriptions').upsert(
    { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, user_id: user.id, user_agent: navigator.userAgent.slice(0, 200) },
    { onConflict: 'endpoint' });
  if (error) throw error;
  return 'on';
}

export async function testPush() {
  const r = await supabase.functions.invoke('notify', { body: { action: 'test' } });
  if (r.error) throw r.error;
  return r.data?.sent || 0;
}

// عند الخروج: الجهاز ده ميستقبلش إشعارات الحساب اللي خرج (مهم لو الموبايل مشترك)
export async function forgetDevice() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration(import.meta.env.BASE_URL);
    const sub = await reg?.pushManager.getSubscription();
    if (sub) await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
  } catch { /* مش مشكلة */ }
}
