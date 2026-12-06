'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useSocket } from '@/lib/socket';
import { timeAgo } from '@/lib/format';

type N = { id: string; kind: string; payload: any; seen: boolean; createdAt: string };

function describe(n: N): { text: string; href?: string } {
  const p = n.payload ?? {};
  switch (n.kind) {
    case 'mention': return { text: `@${p.by} mentioned you${p.snippet ? `: ${p.snippet}` : ''}`, href: p.postId ? `/post/${p.postId}` : '/chat' };
    case 'reply': return { text: `@${p.by} replied${p.snippet ? `: ${p.snippet}` : ''}`, href: `/post/${p.postId}` };
    case 'dm': return { text: `@${p.by} sent you a message${p.snippet ? `: ${p.snippet}` : ''}`, href: '/chat' };
    case 'digest': return { text: `Today's top posts: ${(p.posts ?? []).map((x: any) => x.title).join(', ')}`, href: p.posts?.[0] ? `/post/${p.posts[0].id}` : '/' };
    default: return { text: p.message ?? 'Update from the moderators', href: p.postId ? `/post/${p.postId}` : undefined };
  }
}

export default function Notifications() {
  const { user, ready } = useAuth();
  const socket = useSocket();
  const [items, setItems] = useState<N[]>([]);
  const [error, setError] = useState('');

  const load = () => api<N[]>('/notify').then(setItems).catch((e) => setError(e.message));
  useEffect(() => { if (user) load(); }, [user]);
  useEffect(() => {
    if (!socket) return;
    const onN = (n: N) => setItems((x) => [n, ...x]);
    socket.on('notification', onN);
    return () => { socket.off('notification', onN); };
  }, [socket]);

  async function readAll() { await api('/notify/read-all', { method: 'POST' }); load(); }
  async function open(n: N) { if (!n.seen) { await api(`/notify/${n.id}/seen`, { method: 'POST' }).catch(() => undefined); setItems((x) => x.map((y) => (y.id === n.id ? { ...y, seen: true } : y))); } }

  if (ready && !user) return <main className="mx-auto max-w-md px-4 py-16 text-center"><p className="text-slate2">Sign in to see your inbox.</p><Link href="/login" className="btn mt-4">Sign in</Link></main>;

  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal">Updates</p>
      <div className="flex items-center justify-between">
        <h1 className="mt-1 font-display text-3xl font-bold">Inbox</h1>
        <button className="btn-ghost" onClick={readAll} disabled={items.every((i) => i.seen)}>Mark all read</button>
      </div>
      {error && <p className="mt-3 text-rust">{error}</p>}
      <div className="panel mt-4 overflow-hidden">
        {items.length === 0 && <p className="p-6 text-sm text-slate2">Nothing yet. Mentions, replies and direct messages show up here.</p>}
        {items.map((n) => {
          const d = describe(n);
          const body = <><p className={`text-sm ${n.seen ? 'text-slate2' : 'font-medium text-ink'}`}>{d.text}</p><p className="mt-0.5 text-xs text-slate2">{timeAgo(n.createdAt)}</p></>;
          return d.href
            ? <Link key={n.id} href={d.href} onClick={() => open(n)} className={`block border-b border-line px-4 py-3 last:border-b-0 hover:bg-teal-soft/40 ${n.seen ? '' : 'border-l-4 border-l-teal'}`}>{body}</Link>
            : <div key={n.id} onClick={() => open(n)} className={`border-b border-line px-4 py-3 last:border-b-0 ${n.seen ? '' : 'border-l-4 border-l-teal'}`}>{body}</div>;
        })}
      </div>
    </main>
  );
}
