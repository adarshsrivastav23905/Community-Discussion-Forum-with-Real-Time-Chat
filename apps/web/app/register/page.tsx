'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useAuth } from '@/lib/auth';

export default function Register() {
  const { register } = useAuth();
  const router = useRouter();
  const [f, setF] = useState({ email: '', username: '', name: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try { await register({ ...f, name: f.name || undefined }); router.push('/'); }
    catch (err: any) { setError(err.message); }
    finally { setBusy(false); }
  }

  return (
    <main className="mx-auto grid min-h-[calc(100dvh-4rem)] max-w-5xl items-center gap-8 px-4 py-10 lg:grid-cols-[1fr_26rem]">
      <section className="hidden lg:block">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-teal">Join Threadly</p>
        <h1 className="mt-3 max-w-md font-display text-5xl font-bold leading-[1.05] text-ink">Turn ideas into conversations.</h1>
        <p className="mt-5 max-w-md text-base leading-7 text-slate2">Create thoughtful threads, find answers faster, and stay connected with live community chat.</p>
      </section>
      <section className="mx-auto w-full max-w-md">
        <h1 className="font-display text-3xl font-bold">Create your account</h1>
        <p className="mt-2 text-sm text-slate2">It only takes a minute to get started.</p>
        <form onSubmit={submit} className="panel mt-6 space-y-4 p-6">
          <div><label className="label" htmlFor="email">Email</label><input id="email" className="input" type="email" required value={f.email} onChange={set('email')} /></div>
          <div><label className="label" htmlFor="username">Username</label><input id="username" className="input" required pattern="[a-zA-Z0-9_]{3,20}" title="3-20 letters, numbers or underscores" value={f.username} onChange={set('username')} /><p className="mt-1 text-xs text-slate2">Others mention you with @username.</p></div>
          <div><label className="label" htmlFor="name">Display name <span className="font-normal text-slate2">(optional)</span></label><input id="name" className="input" value={f.name} onChange={set('name')} /></div>
          <div><label className="label" htmlFor="pw">Password</label><input id="pw" className="input" type="password" minLength={8} required value={f.password} onChange={set('password')} /><p className="mt-1 text-xs text-slate2">At least 8 characters.</p></div>
          {error && <p role="alert" className="rounded-lg bg-rust/10 px-3 py-2 text-sm text-rust">{error}</p>}
          <button className="btn w-full" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
        </form>
        <p className="mt-5 text-center text-sm text-slate2">Already a member? <Link className="font-semibold text-teal" href="/login">Sign in</Link></p>
      </section>
    </main>
  );
}
