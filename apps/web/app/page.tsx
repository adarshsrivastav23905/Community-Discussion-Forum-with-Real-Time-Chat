'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import PostCard, { MarkedText } from '@/components/PostCard';
import { api } from '@/lib/api';

export default function Home() {
  const [items, setItems] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [degraded, setDegraded] = useState(false);
  const [tags, setTags] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [tag, setTag] = useState('');
  const [category, setCategory] = useState('');
  const [sort, setSort] = useState<'new' | 'hot' | 'top'>('new');
  const [page, setPage] = useState(1);
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const [commentHits, setCommentHits] = useState<any[]>([]);
  const requestId = useRef(0);

  useEffect(() => { api('/tags').then(setTags).catch(() => undefined); }, []);
  useEffect(() => { api('/categories').then(setCategories).catch(() => undefined); }, []);

  useEffect(() => {
    const timer = setTimeout(() => { setPage(1); setQuery(input.trim()); }, 300);
    return () => clearTimeout(timer);
  }, [input]);

  useEffect(() => {
    const currentRequest = ++requestId.current;
    setLoading(true);
    setError('');
    const req = query
      ? api<any>(`/search?q=${encodeURIComponent(query)}${category ? `&category=${encodeURIComponent(category)}` : ''}${tag ? `&tag=${encodeURIComponent(tag)}` : ''}`).then((r) => { if (currentRequest === requestId.current) { setItems(r.posts); setCommentHits(r.comments); setTotal(r.posts.length + r.comments.length); setDegraded(!!r.degraded); } })
      : api<any>(`/posts?page=${page}&sort=${sort}${tag ? `&tag=${encodeURIComponent(tag)}` : ''}${category ? `&category=${encodeURIComponent(category)}` : ''}`).then((r) => { if (currentRequest === requestId.current) { setItems(r.items); setCommentHits([]); setTotal(r.total); setDegraded(false); } });
    req.catch((e) => { if (currentRequest === requestId.current) setError(e.message); }).finally(() => { if (currentRequest === requestId.current) setLoading(false); });
  }, [query, page, sort, tag, category]);

  const pages = Math.max(1, Math.ceil(total / 20));

  return (
    <main className="mx-auto grid max-w-6xl gap-6 px-4 py-7 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <section>
        <div className="mb-6 overflow-hidden rounded-2xl border border-teal/10 bg-ink px-5 py-6 text-white shadow-[0_20px_50px_-32px_rgba(22,32,44,0.8)] sm:px-7">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-soft">Community board</p>
              <h1 className="mt-1 font-display text-2xl font-bold sm:text-3xl">Ideas worth discussing</h1>
              <p className="mt-2 max-w-xl text-sm text-white/65">Ask questions, share what you are building, and learn alongside the community.</p>
            </div>
            <div className="hidden rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-right sm:block">
              <p className="text-xs text-white/50">Active discussions</p>
              <p className="font-display text-xl font-bold">{total}</p>
            </div>
          </div>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); setPage(1); setQuery(input.trim()); }} className="panel mb-4 flex gap-2 p-2">
          <div className="flex min-w-0 flex-1 items-center">
            <span className="ml-3 text-slate2" aria-hidden>⌕</span>
            <input className="border-0 bg-transparent px-2 py-2 shadow-none focus:ring-0" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Search posts and replies" aria-label="Search" />
          </div>
          <button className="btn">Search</button>
          {(query || input) && <button type="button" className="btn-ghost" onClick={() => { setInput(''); setQuery(''); setCommentHits([]); }}>Clear</button>}
        </form>

        <div className="mb-3 flex flex-wrap items-center gap-1.5 rounded-xl border border-line/70 bg-white/60 p-1.5 text-sm">
            {!query && (['new', 'hot', 'top'] as const).map((s) => (
              <button key={s} onClick={() => { setSort(s); setPage(1); }} className={`rounded-lg px-3 py-1.5 font-semibold transition ${sort === s ? 'bg-ink text-white shadow-sm' : 'text-slate2 hover:bg-mist hover:text-ink'}`}>
                {s === 'new' ? 'Latest' : s === 'hot' ? 'Hot' : 'Top'}
              </button>
            ))}
            <select className={`${query ? '' : 'ml-auto'} rounded-lg border border-line bg-white px-2.5 py-1.5 text-sm`} value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }} aria-label="Filter by category">
              <option value="">All categories</option>
              {categories.map((c) => <option key={c.id} value={c.slug}>{c.name}</option>)}
            </select>
            {tag && <button onClick={() => { setTag(''); setPage(1); }} className="rounded-lg bg-teal-soft px-2.5 py-1.5 font-semibold text-teal-deep">#{tag} ✕</button>}
        </div>
        {query && <p className="mb-3 text-sm text-slate2">{total} result{total === 1 ? '' : 's'} for “{query}”</p>}
        {degraded && <p className="mb-3 rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">Search is using the database fallback while the search service is unavailable.</p>}
        {error && <p className="mb-3 rounded border border-rust/40 bg-white p-3 text-sm text-rust">{error}</p>}

        <div className="panel overflow-hidden">
          {loading ? <p className="p-6 text-sm text-slate2">Loading…</p>
            : items.length === 0 ? <p className="p-6 text-sm text-slate2">{query ? 'No matches. Try fewer or different words.' : 'No posts yet. Start the first discussion with “New post”.'}</p>
            : items.map((p) => <PostCard key={p.id} post={p} />)}
        </div>
        {query && commentHits.length > 0 && <section className="mt-5">
          <h2 className="mb-2 font-display text-lg font-bold">Matching replies</h2>
          <div className="panel divide-y divide-line/70 overflow-hidden">
            {commentHits.map((comment) => <Link key={comment.id} href={`/post/${comment.postId}#comment-${comment.id}`} className="block p-4 transition hover:bg-teal-soft/25">
              <p className="text-sm leading-relaxed text-ink"><MarkedText value={String(comment._formatted?.contentMd ?? comment.contentMd)} /></p>
              <p className="mt-2 text-xs text-slate2">Reply by @{comment.author} · View discussion</p>
            </Link>)}
          </div>
        </section>}

        {!query && pages > 1 && (
          <div className="mt-4 flex items-center justify-between text-sm">
            <button className="btn-ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
            <span className="text-slate2">Page {page} of {pages}</span>
            <button className="btn-ghost" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        )}
      </section>

      <aside className="space-y-4">
        <section className="panel h-fit p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold">Explore topics</h2>
            {tag && <button onClick={() => { setTag(''); setPage(1); }} className="text-xs font-semibold text-teal">Clear</button>}
          </div>
          <div className="mt-4 flex flex-col gap-1">
            {tags.length === 0 && <span className="text-sm text-slate2">Topics appear as people post.</span>}
            {tags.map((t) => (
              <button key={t.id} onClick={() => { setTag(tag === t.slug ? '' : t.slug); setPage(1); }} className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-semibold transition ${tag === t.slug ? 'bg-teal text-white' : 'text-ink hover:bg-mist'}`}>
                <span>#{t.name}</span>
                <span className={`rounded-full px-2 py-0.5 text-xs ${tag === t.slug ? 'bg-white/15' : 'bg-mist text-slate2'}`}>{t._count.posts}</span>
              </button>
            ))}
          </div>
          {category && <button onClick={() => { setCategory(''); setPage(1); }} className="mt-3 text-xs font-semibold text-teal">Clear category filter</button>}
        </section>
        <section className="overflow-hidden rounded-2xl bg-gradient-to-br from-teal-deep to-teal p-5 text-white shadow-[0_18px_40px_-26px_rgba(8,79,75,0.8)]">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-soft">Start a conversation</p>
          <p className="mt-2 font-display text-lg font-bold">Have a question or insight?</p>
          <p className="mt-1 text-sm text-white/70">Share it with the community.</p>
          <a href="/new" className="mt-4 inline-flex rounded-xl bg-white px-3.5 py-2 text-sm font-bold text-teal-deep shadow-sm transition hover:-translate-y-px">Create post</a>
        </section>
      </aside>
    </main>
  );
}
