'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import PostCard from '@/components/PostCard';
import { api } from '@/lib/api';

type Profile = {
  username: string;
  name?: string | null;
  bio?: string | null;
  avatarUrl?: string | null;
  createdAt: string;
  _count: { posts: number; comments: number };
  posts: any[];
};

export default function ProfilePage({ params }: { params: { username: string } }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api<Profile>(`/users/${encodeURIComponent(params.username)}`).then(setProfile).catch((e) => setError(e.message));
  }, [params.username]);

  if (error) return <main className="mx-auto max-w-3xl px-4 py-10"><div className="panel p-6"><p className="text-rust">{error}</p><Link href="/" className="mt-3 inline-block text-sm font-semibold text-teal">Back to discussions</Link></div></main>;
  if (!profile) return <main className="mx-auto max-w-3xl px-4 py-10 text-slate2">Loading profile…</main>;

  return <main className="mx-auto max-w-5xl px-4 py-8">
    <section className="panel overflow-hidden">
      <div className="h-28 bg-gradient-to-r from-ink via-teal-deep to-teal" />
      <div className="px-5 pb-6 sm:px-8">
        <div className="-mt-10 flex items-end gap-4">
          {profile.avatarUrl
            ? <img src={profile.avatarUrl} alt="" className="h-20 w-20 rounded-2xl border-4 border-white object-cover shadow" />
            : <span className="grid h-20 w-20 place-items-center rounded-2xl border-4 border-white bg-teal-soft font-display text-2xl font-bold uppercase text-teal-deep shadow">{(profile.name || profile.username).slice(0, 2)}</span>}
          <div className="pb-1"><h1 className="font-display text-2xl font-bold">{profile.name || `@${profile.username}`}</h1><p className="text-sm text-slate2">@{profile.username}</p></div>
        </div>
        {profile.bio && <p className="mt-4 max-w-2xl whitespace-pre-wrap text-sm leading-6 text-ink">{profile.bio}</p>}
        <div className="mt-5 flex flex-wrap gap-5 border-t border-line/70 pt-4 text-sm">
          <span><strong>{profile._count.posts}</strong> posts</span><span><strong>{profile._count.comments}</strong> replies</span>
          <span className="text-slate2">Member since {new Date(profile.createdAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</span>
        </div>
      </div>
    </section>
    <section className="mt-7">
      <h2 className="mb-3 font-display text-xl font-bold">Recent discussions</h2>
      <div className="panel overflow-hidden">
        {profile.posts.length
          ? profile.posts.map((post) => <PostCard key={post.id} post={{ ...post, author: profile.username }} />)
          : <p className="p-6 text-sm text-slate2">No public posts yet.</p>}
      </div>
    </section>
  </main>;
}
