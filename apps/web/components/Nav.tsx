'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useSocket } from '@/lib/socket';

export default function Nav() {
  const { user, logout, ready } = useAuth();
  const socket = useSocket();
  const path = usePathname();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (!user) return setUnread(0);
    api<{ count: number }>('/notify/unread-count').then((r) => setUnread(r.count)).catch(() => undefined);
  }, [user, path]);

  useEffect(() => {
    if (!socket) return;
    const bump = () => setUnread((n) => n + 1);
    socket.on('notification', bump);
    return () => { socket.off('notification', bump); };
  }, [socket]);

  const link = (href: string, label: string, badge?: number) => (
    <Link
      href={href}
      className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${path === href ? 'bg-teal-soft/80 text-teal-deep' : 'text-slate2 hover:bg-mist/80 hover:text-ink'}`}
    >
      {label}
      {!!badge && <span className="ml-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-rust px-1.5 py-0.5 text-[10px] text-white">{badge}</span>}
    </Link>
  );

  return (
    <header className="sticky top-0 z-30 border-b border-line/70 bg-white/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-1 px-4 sm:gap-2">
        <Link href="/" className="mr-2 flex items-center gap-2.5 font-display text-lg font-bold text-ink sm:mr-5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-ink text-sm text-white shadow-sm">T</span>
          <span className="hidden sm:inline">Threadly</span>
        </Link>
        <nav className="flex items-center gap-1" aria-label="Primary navigation">
          {link('/', 'Discussions')}
          {link('/chat', 'Chat')}
        </nav>
        {user && link('/bookmarks', 'Saved')}
        {user && link('/notifications', 'Inbox', unread)}
        {user && user.role !== 'MEMBER' && link('/mod', 'Moderation')}
        <div className="ml-auto flex items-center gap-2">
          {!ready ? null : user ? (
            <>
              <div className="hidden items-center gap-2 border-r border-line pr-3 md:flex">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-teal-soft text-xs font-bold uppercase text-teal-deep">{user.username.slice(0, 2)}</span>
                <Link href={`/u/${encodeURIComponent(user.username)}`} className="max-w-24 truncate text-sm font-semibold text-ink hover:text-teal-deep">@{user.username}</Link>
              </div>
              <Link href="/settings" className="btn-ghost hidden sm:inline-flex">Settings</Link>
              <Link href="/new" className="btn !px-3 sm:!px-4">New post</Link>
              <button onClick={logout} className="btn-ghost hidden sm:inline-flex" aria-label="Sign out">Sign out</button>
            </>
          ) : (
            <>
              <Link href="/login" className="btn-ghost">Sign in</Link>
              <Link href="/register" className="btn">Create account</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
