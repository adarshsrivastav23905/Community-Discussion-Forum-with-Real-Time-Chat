'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';

type Settings = { name?: string | null; bio?: string | null; avatarUrl?: string | null; digestOptIn: boolean };
export default function SettingsPage() {
  const { user, ready } = useAuth();
  const [form, setForm] = useState<Settings>({ name: '', bio: '', avatarUrl: '', digestOptIn: false });
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (user) api<Settings>('/users/me').then(setForm).catch((e) => setError(e.message));
  }, [user]);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setNotice(''); setError('');
    try {
      const payload = { ...form, avatarUrl: form.avatarUrl?.trim() || null };
      setForm(await api<Settings>('/users/me', { method: 'PATCH', json: payload }));
      setNotice('Your profile settings are saved.');
    }
    catch (e: any) { setError(e.message); }
    finally { setBusy(false); }
  }
  if (!ready) return <main className="mx-auto max-w-2xl px-4 py-10 text-slate2">Loading…</main>;
  if (!user) return <main className="mx-auto max-w-2xl px-4 py-10"><div className="panel p-6">Sign in to manage your profile. <Link className="text-teal" href="/login">Sign in</Link></div></main>;
  return <main className="mx-auto max-w-2xl px-4 py-8">
    <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal">Personalize Threadly</p>
    <h1 className="mt-1 font-display text-3xl font-bold">Profile settings</h1>
    <form onSubmit={save} className="panel mt-5 space-y-4 p-5 sm:p-7">
      <label className="block text-sm font-semibold">Display name<input className="input mt-1.5" maxLength={60} value={form.name ?? ''} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
      <label className="block text-sm font-semibold">Avatar URL<input className="input mt-1.5" type="url" value={form.avatarUrl ?? ''} onChange={(e) => setForm({ ...form, avatarUrl: e.target.value })} /></label>
      <label className="block text-sm font-semibold">About you<textarea className="input mt-1.5 min-h-28 resize-y" maxLength={300} value={form.bio ?? ''} onChange={(e) => setForm({ ...form, bio: e.target.value })} /></label>
      <label className="flex items-start gap-3 rounded-xl bg-mist/70 p-4 text-sm"><input className="mt-1 accent-teal" type="checkbox" checked={form.digestOptIn} onChange={(e) => setForm({ ...form, digestOptIn: e.target.checked })} /><span><strong>Daily community digest</strong><span className="mt-1 block text-slate2">Receive an in-app summary of the top discussions from the last day.</span></span></label>
      {error && <p role="alert" className="text-sm text-rust">{error}</p>}
      {notice && <p role="status" className="text-sm text-teal-deep">{notice}</p>}
      <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save settings'}</button>
    </form>
  </main>;
}
