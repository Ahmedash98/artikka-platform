import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';
import { api, errMsg } from './api';
import { forgetDevice } from './push';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export function AppProvider({ children }) {
  const [session, setSession] = useState(undefined);   // undefined = لسه بيحمّل
  const [profile, setProfile] = useState(null);
  const [settings, setSettings] = useState(null);
  const [version, setVersion] = useState(0);           // بيزيد مع أي تغيير لحظي
  const [toastMsg, setToastMsg] = useState(null);
  const toastTimer = useRef();
  const bumpTimer = useRef();

  const toast = useCallback((msg, kind = 'ok') => {
    setToastMsg({ msg, kind, id: Date.now() });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(null), 2600);
  }, []);
  const fail = useCallback((e) => toast(errMsg(e), 'err'), [toast]);
  const bump = useCallback(() => {
    clearTimeout(bumpTimer.current);
    bumpTimer.current = setTimeout(() => setVersion((v) => v + 1), 250);
  }, []);

  // الجلسة
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  // الصلاحية والإعدادات
  const loadSettings = useCallback(async () => {
    try { setSettings(await api.getSettings()); } catch (e) { fail(e); }
  }, [fail]);
  useEffect(() => {
    if (!session) { setProfile(null); setSettings(null); return; }
    let alive = true;
    (async () => {
      try {
        const [p, s] = await Promise.all([api.getProfile(session.user.id), api.getSettings()]);
        if (!alive) return;
        setProfile(p || { id: session.user.id, role: 'staff', email: session.user.email });
        setSettings(s);
      } catch (e) { fail(e); }
    })();
    return () => { alive = false; };
  }, [session, fail]);

  // التحديث اللحظي: أي تسجيل من أي جهاز بيحدّث الشاشات المفتوحة
  useEffect(() => {
    if (!session) return;
    const ch = supabase.channel('artikka-live')
      .on('postgres_changes', { event: '*', schema: 'public' }, (p) => {
        if (p.table === 'settings') loadSettings();
        bump();
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [session, bump, loadSettings]);

  const signOut = useCallback(async () => { await forgetDevice(); await supabase.auth.signOut(); }, []);
  const saveSettings = useCallback(async (patch) => {
    try { const s = await api.saveSettings(patch); setSettings(s); toast('✔ اتحفظ'); return s; } catch (e) { fail(e); }
  }, [toast, fail]);

  const value = {
    session, profile, settings, isAdmin: profile?.role === 'admin', ready: session === null || (profile && settings),
    version, bump, toast, fail, signOut, saveSettings, reloadSettings: loadSettings,
  };
  return (
    <Ctx.Provider value={value}>
      {children}
      {toastMsg && <div key={toastMsg.id} className={`toast ${toastMsg.kind}`} role="status">{toastMsg.msg}</div>}
    </Ctx.Provider>
  );
}

// تحميل بيانات بتتحدث مع التغييرات اللحظية
export function useLoad(fn, deps) {
  const { version, fail } = useApp();
  const [state, setState] = useState({ data: null, loading: true });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true }));
    fn().then((data) => alive && setState({ data, loading: false }))
      .catch((e) => { if (alive) { setState((s) => ({ ...s, loading: false })); fail(e); } });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version, tick]);
  return { ...state, reload: () => setTick((t) => t + 1) };
}
