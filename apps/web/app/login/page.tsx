'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useAuth } from '@/lib/auth';

export default function Login() {
  const { login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try { await login(email, password); router.push('/'); }
    catch (err: any) { setError(err.message); }
    finally { setBusy(false); }
  }

  return (
    <main className="mx-auto grid min-h-[calc(100dvh-4rem)] max-w-5xl items-center gap-8 px-4 py-10 lg:grid-cols-[1fr_26rem]">
      <section className="hidden lg:block">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-teal">Welcome back</p>
        <h1 className="mt-3 max-w-md font-display text-5xl font-bold leading-[1.05] text-ink">Keep the conversation going.</h1>
        <p className="mt-5 max-w-md text-base leading-7 text-slate2">Join discussions, receive updates, and connect with people building alongside you.</p>
      </section>
      <section className="mx-auto w-full max-w-md">
        <h1 className="font-display text-3xl font-bold">Sign in</h1>
        <p className="mt-2 text-sm text-slate2">Enter your account details to continue.</p>
        <form onSubmit={submit} className="panel mt-6 space-y-4 p-6">
          <div><label className="label" htmlFor="email">Email</label><input id="email" className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div><label className="label" htmlFor="pw">Password</label><input id="pw" className="input" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} /></div>
          {error && <p role="alert" className="rounded-lg bg-rust/10 px-3 py-2 text-sm text-rust">{error}</p>}
          <button className="btn w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </form>
        <p className="mt-5 text-center text-sm text-slate2">New here? <Link className="font-semibold text-teal" href="/register">Create an account</Link></p>
        <p className="mt-3 text-center text-xs leading-5 text-slate2">Demo: alice@example.com · password123</p>
      </section>
    </main>
  );
}
