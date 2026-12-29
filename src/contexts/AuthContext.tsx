import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { Profile, ThemeMode, UserPreferences } from '@/types';

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  preferences: UserPreferences | null;
  loading: boolean;
  isConfigured: boolean;
  theme: ThemeMode;
  setTheme: (mode: ThemeMode) => Promise<void>;
  signInWithNickname: (nickname: string, password: string) => Promise<{ error?: string }>;
  registerWithNickname: (nickname: string, password: string, recoveryEmail?: string) => Promise<{ error?: string }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updatePreferences: (patch: Partial<UserPreferences>) => Promise<{ error?: string }>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function applyThemeToDOM(mode: ThemeMode) {
  const root = document.documentElement;
  if (mode === 'system') {
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    root.classList.toggle('dark', prefersDark);
  } else {
    root.classList.toggle('dark', mode === 'dark');
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [preferences, setPreferences] = useState<UserPreferences | null>(null);
  const [loading, setLoading] = useState(true);
  const [theme, setThemeState] = useState<ThemeMode>('dark');

  useEffect(() => {
    applyThemeToDOM(theme);
  }, [theme]);

  const loadUserMeta = useCallback(async (userId: string) => {
    if (!supabase) return;
    try {
      const [{ data: prof }, { data: pref }] = await Promise.all([
        supabase
          .from('profiles')
          .select('id, nickname, nickname_normalized, recovery_email, role, status, ai_monthly_limit, ai_used_this_month, created_at')
          .eq('id', userId)
          .maybeSingle(),
        supabase.from('user_preferences').select('*').eq('user_id', userId).maybeSingle(),
      ]);
      if (prof) setProfile(prof as Profile);
      if (pref) {
        setPreferences(pref as UserPreferences);
        setThemeState((pref.theme as ThemeMode) || 'dark');
      }
    } catch {
      // Do not block app rendering if profile metadata fetch fails
    }
  }, []);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    const safetyTimer = window.setTimeout(() => {
      if (!cancelled) setLoading(false);
    }, 4000);

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (cancelled) return;
        setSession(data.session);
        setLoading(false);
        if (data.session?.user) {
          void loadUserMeta(data.session.user.id);
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      })
      .finally(() => {
        window.clearTimeout(safetyTimer);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession?.user) {
        void loadUserMeta(nextSession.user.id);
      } else {
        setProfile(null);
        setPreferences(null);
      }
    });

    return () => {
      cancelled = true;
      window.clearTimeout(safetyTimer);
      listener.subscription.unsubscribe();
    };
  }, [loadUserMeta]);

  const signInWithNickname = async (nickname: string, password: string) => {
    if (!supabase) return { error: 'Supabase belum dikonfigurasi di environment variable.' };
    try {
      const resp = await fetch('/api/auth-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nickname, password }),
      });
      const contentType = resp.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = await resp.json();
        if (!resp.ok) return { error: data.error || 'Login gagal.' };

        const { error } = await supabase.auth.setSession({
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
        });
        if (error) return { error: error.message };
        await loadUserMeta(data.session.user.id);
        return {};
      }
    } catch {
      // Fall through to direct Supabase Auth when /api/* Netlify Functions are not running locally
    }

    const normalized = nickname.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
    const authEmail = `${normalized}@users.saku.local`;
    const { data, error } = await supabase.auth.signInWithPassword({ email: authEmail, password });
    if (error || !data.session) return { error: error?.message || 'Username atau password salah.' };
    await loadUserMeta(data.session.user.id);
    return {};
  };

  const registerWithNickname = async (nickname: string, password: string, recoveryEmail?: string) => {
    if (!supabase) return { error: 'Supabase belum dikonfigurasi di environment variable.' };
    try {
      const resp = await fetch('/api/auth-register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nickname, password, recoveryEmail }),
      });
      const data = await resp.json();
      if (!resp.ok) return { error: data.error || 'Registrasi gagal.' };
      return await signInWithNickname(nickname, password);
    } catch {
      return { error: 'Tidak dapat terhubung ke server registrasi (/api/auth-register).' };
    }
  };

  const signOut = async () => {
    if (supabase) await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    setPreferences(null);
  };

  const refreshProfile = async () => {
    if (session?.user) await loadUserMeta(session.user.id);
  };

  const updatePreferences = async (patch: Partial<UserPreferences>) => {
    // Always update UI immediately so changes like Karakter AI feel instant
    setPreferences((prev) => ({
      user_id: prev?.user_id ?? session?.user.id ?? '',
      currency: prev?.currency ?? 'IDR',
      timezone: prev?.timezone ?? 'Asia/Jakarta',
      date_format: prev?.date_format ?? 'dd MMM yyyy',
      theme: prev?.theme ?? theme,
      ai_strictness: prev?.ai_strictness ?? 'firm',
      notify_budget: prev?.notify_budget ?? true,
      notify_bills: prev?.notify_bills ?? true,
      notify_goals: prev?.notify_goals ?? true,
      notify_email: prev?.notify_email ?? false,
      ...patch,
    }));
    if (patch.theme) setThemeState(patch.theme);
    if (patch.ai_strictness) {
      try {
        localStorage.setItem('sakuin_ai_character', patch.ai_strictness);
      } catch {
        // ignore storage errors
      }
    }

    if (!supabase || !session?.user) return {};
    const { error } = await supabase
      .from('user_preferences')
      .upsert({ user_id: session.user.id, ...patch }, { onConflict: 'user_id' });
    if (error) return { error: error.message };
    return {};
  };

  const setTheme = async (mode: ThemeMode) => {
    setThemeState(mode);
    if (supabase && session?.user) {
      await supabase.from('user_preferences').update({ theme: mode }).eq('user_id', session.user.id);
      setPreferences((prev) => (prev ? { ...prev, theme: mode } : prev));
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user: session?.user ?? null,
        session,
        profile,
        preferences,
        loading,
        isConfigured: isSupabaseConfigured,
        theme,
        setTheme,
        signInWithNickname,
        registerWithNickname,
        signOut,
        refreshProfile,
        updatePreferences,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus dipakai di dalam AuthProvider');
  return ctx;
}
