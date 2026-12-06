'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import PostCard from '@/components/PostCard';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export default function BookmarksPage() {
  const { user, ready } = useAuth();
  const [posts, setPosts] = useState<any[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    if (user) api<any[]>('/users/me/bookmarks').then(setPosts).catch((e) => setError(e.message));
  }, [user]);
  if (!ready) return <main className="mx-auto max-w-4xl px-4 py-10 text-slate2">Loading…</main>;
  if (!user) return <main className="mx-auto max-w-4xl px-4 py-10"><div className="panel p-6">Sign in to see saved discussions. <Link className="text-teal" href="/login">Sign in</Link></div></main>;
  return <main className="mx-auto max-w-4xl px-4 py-8">
    <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal">Your library</p>
    <h1 className="mt-1 font-display text-3xl font-bold">Saved discussions</h1>
    {error && <p role="alert" className="mt-4 text-sm text-rust">{error}</p>}
    <div className="panel mt-5 overflow-hidden">
      {posts.length ? posts.map((post) => <PostCard key={post.id} post={post} />) : <p className="p-6 text-sm text-slate2">Your saved posts will appear here.</p>}
    </div>
  </main>;
}
