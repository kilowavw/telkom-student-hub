'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { toast } from 'sonner';
import type { Profile } from '@/types/database';
import { createClient } from '@/lib/supabase/client';

type ProfileChanges = Partial<Pick<Profile, 'display_name' | 'bio' | 'phone' | 'gender'>>;
type AuthResult = 'signed-in' | 'email-sent';

interface AuthContextType {
  user: Profile | null;
  isLoading: boolean;
  isGuest: boolean;
  signIn: (email: string, password?: string) => Promise<AuthResult>;
  register: (name: string, email: string, password: string) => Promise<AuthResult>;
  logout: () => Promise<void>;
  updateProfile: (data: ProfileChanges) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

function client() {
  const supabase = createClient();
  if (!supabase) throw new Error('Konfigurasi Supabase belum lengkap.');
  return supabase;
}

async function fetchProfile(): Promise<Profile> {
  const { data, error } = await client().rpc('my_profile').single();
  if (error) throw new Error(error.message);
  return data as Profile;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<Profile | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let revision = 0;
    const supabase = createClient();
    // Remove credentials left on this device by the old prototype.
    try {
      for (const key of ['tsh_profiles_v2', 'tsh_listings_v2', 'tsh_orders_v2', 'tsh_ratings_v2']) {
        const value = localStorage.getItem(key);
        if (!value) continue;
        try {
          const sanitized = JSON.parse(value, (field, entry) => field === 'password' ? undefined : entry);
          localStorage.setItem(key, JSON.stringify(sanitized));
        } catch { /* A malformed legacy record is outside the active demo schema. */ }
      }
      localStorage.removeItem('tsh_session_user_id');
    } catch { /* Browser storage can be disabled. */ }
    if (!supabase) {
      queueMicrotask(() => {
        if (!active) return;
        setIsLoading(false);
      });
      return () => { active = false; };
    }

    // Schedule the profile request outside Supabase's auth callback.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      const current = ++revision;
      window.setTimeout(async () => {
        if (!active || current !== revision) return;
        try {
          const profile = session ? await fetchProfile() : null;
          if (active && current === revision) setUser(profile);
        } catch {
          if (active && current === revision) {
            setUser(null);
            toast.error('Profil akun gagal dimuat.');
          }
        } finally {
          if (active && current === revision) setIsLoading(false);
        }
      }, 0);
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  async function signIn(email: string, password?: string): Promise<AuthResult> {
    const supabase = client();
    if (password) {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw new Error(error.message);
      setUser(await fetchProfile());
      return 'signed-in';
    }
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: window.location.origin + '/auth/callback', shouldCreateUser: false },
    });
    if (error) throw new Error(error.message);
    return 'email-sent';
  }

  async function register(name: string, email: string, password: string): Promise<AuthResult> {
    const { data, error } = await client().auth.signUp({
      email, password,
      options: { emailRedirectTo: window.location.origin + '/auth/callback', data: { display_name: name } },
    });
    if (error) throw new Error(error.message);
    if (data.session) {
      setUser(await fetchProfile());
      return 'signed-in';
    }
    return 'email-sent';
  }

  async function logout() {
    try {
      const { error } = await client().auth.signOut();
      if (error) throw error;
      setUser(null);
      toast.success('Kamu sudah keluar.');
    } catch { toast.error('Sesi gagal diakhiri. Coba lagi.'); }
  }

  async function updateProfile(data: ProfileChanges) {
    if (!user) throw new Error('Masuk terlebih dahulu.');
    const changes = { ...data, updated_at: new Date().toISOString() };
    const { error } = await client().from('profiles').update(changes).eq('id', user.id);
    if (error) throw new Error(error.message);
    setUser(await fetchProfile());
  }

  return <AuthContext.Provider value={{ user, isLoading, isGuest: !user, signIn, register, logout, updateProfile }}>
    {children}
  </AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('AuthProvider diperlukan.');
  return context;
}
