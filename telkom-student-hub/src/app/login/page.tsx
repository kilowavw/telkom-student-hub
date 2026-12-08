'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { KeyRound, Mail } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/lib/auth-context';
import { LOGIN_RETURN_COOKIE, safeReturnPath } from '@/lib/auth-return';
import { HUB_CONFIGURED } from '@/lib/supabase/client';

function LoginForm() {
  const params = useSearchParams();
  const router = useRouter();
  const { signIn, register } = useAuth();
  const [mode, setMode] = useState(params.get('tab') === 'register' ? 'register' : 'password');
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState(params.has('error') ? 'Tautan masuk kedaluwarsa atau dibuka di browser yang berbeda. Minta tautan baru.' : '');
  const next = safeReturnPath(params.get('next'));
  const signup = mode === 'register';
  const magicLink = mode === 'link';

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email')).trim().toLowerCase();
    const password = String(form.get('password') ?? '');
    setPending(true);
    setMessage('');
    if (signup || magicLink) {
      document.cookie = LOGIN_RETURN_COOKIE + '=' + encodeURIComponent(next) + '; Path=/; Max-Age=900; SameSite=Lax' +
        (window.location.protocol === 'https:' ? '; Secure' : '');
    }
    try {
      const result = signup
        ? await register(String(form.get('name')).trim(), email, password)
        : await signIn(email, magicLink ? undefined : password);
      if (result === 'signed-in') {
        document.cookie = LOGIN_RETURN_COOKIE + '=; Path=/; Max-Age=0; SameSite=Lax';
        router.replace(next);
      } else setMessage('Periksa email ' + email + (next.includes('&resume=') ? ' dan buka tautannya di tab ini untuk melanjutkan pesanan.' : ' dan buka tautannya di browser ini.'));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Gagal melanjutkan. Coba lagi.');
    } finally { setPending(false); }
  }

  return (
    <section className="surface-panel mx-auto max-w-lg p-6 sm:p-9">
      <KeyRound className="mb-5 h-7 w-7 text-rose-600" aria-hidden />
      <h1 className="page-title">{signup ? 'Buat akun' : 'Masuk ke akunmu'}</h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">Gunakan email kampus untuk mendapat lencana setelah alamat email terkonfirmasi.</p>
      {!HUB_CONFIGURED && <p role="alert" className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-900">Layanan akun belum terhubung ke Supabase.</p>}
      <form onSubmit={submit} className="mt-6 grid gap-4">
        {signup && <div><Label htmlFor="name">Nama</Label><Input id="name" name="name" autoComplete="name" maxLength={80} required className="mt-1" /></div>}
        <div><Label htmlFor="email">Alamat email</Label><Input id="email" type="email" name="email" autoComplete="email" required className="mt-1" /></div>
        {!magicLink && <div><Label htmlFor="password">Kata sandi</Label><Input id="password" type="password" name="password" minLength={signup ? 8 : undefined} autoComplete={signup ? 'new-password' : 'current-password'} required className="mt-1" /></div>}
        <Button type="submit" size="lg" disabled={pending || !HUB_CONFIGURED}><Mail className="mr-2 h-4 w-4" />{pending ? 'Memproses…' : signup ? 'Daftar akun' : magicLink ? 'Kirim tautan masuk' : 'Masuk'}</Button>
      </form>
      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm font-semibold text-rose-700">
        {[['password', 'Masuk dengan kata sandi'], ['link', 'Masuk dengan tautan'], ['register', 'Daftar akun']].filter(([value]) => value !== mode).map(([value, label]) =>
          <button type="button" key={value} className="py-2 hover:underline" onClick={() => { setMode(value); setMessage(''); }}>{label}</button>)}
      </div>
      {message && <p role="status" className="mt-4 rounded-xl bg-slate-100 p-3 text-sm">{message}</p>}
      <Link href="/search" className="mt-5 inline-flex py-2 text-sm font-semibold text-slate-700 hover:underline">Jelajahi sebagai tamu</Link>
    </section>
  );
}

export default function LoginPage() {
  return <Suspense fallback={<p role="status">Memuat formulir…</p>}><LoginForm /></Suspense>;
}
