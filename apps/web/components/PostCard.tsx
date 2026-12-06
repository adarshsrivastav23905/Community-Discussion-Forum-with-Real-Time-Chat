import Link from 'next/link';
import { timeAgo } from '@/lib/format';

export function MarkedText({ value }: { value: string }) {
  const parts = value.split(/([\u0001\u0002])/);
  let highlighted = false;
  return parts.map((part, index) => {
    if (part === '\u0001') { highlighted = true; return null; }
    if (part === '\u0002') { highlighted = false; return null; }
    return highlighted ? <mark key={index} className="rounded bg-amber-200 px-0.5 text-inherit">{part}</mark> : part;
  });
}

/** Accepts both API posts and Meilisearch hits (where category/author/tags are plain strings). */
export function normalizePost(p: any) {
  return {
    id: p.id as string,
    title: p.title as string,
    formattedTitle: p._formatted?.title as string | undefined,
    score: (p.score ?? 0) as number,
    category: (typeof p.category === 'string' ? p.category : p.category?.name) as string | undefined,
    author: (typeof p.author === 'string' ? p.author : p.author?.username) as string | undefined,
    tags: ((p.tags ?? []) as any[]).map((t) => (typeof t === 'string' ? t : t.name)),
    comments: p._count?.comments as number | undefined,
    createdAt: p.createdAt as string | number | undefined,
  };
}

export default function PostCard({ post }: { post: any }) {
  const p = normalizePost(post);
  const initials = (p.author ?? 'community').slice(0, 2).toUpperCase();
  return (
    <Link href={`/post/${p.id}`} className="group flex gap-3 border-b border-line/70 px-4 py-5 transition duration-200 last:border-b-0 hover:bg-teal-soft/30 sm:gap-4 sm:px-5">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-soft to-white text-xs font-bold text-teal-deep ring-1 ring-teal/10">{initials}</div>
      <div className="min-w-0 flex-1">
        <div className="font-display text-[17px] font-semibold leading-snug text-ink transition group-hover:text-teal-deep sm:text-lg"><MarkedText value={p.formattedTitle ?? p.title} /></div>
        <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-slate2 sm:text-sm">
          {p.category && <span className="rounded-md bg-mist px-2 py-1 font-semibold text-teal-deep">{p.category}</span>}
          {p.author && <span className="font-medium text-ink/70">@{p.author}</span>}
          {p.createdAt && <span>{timeAgo(p.createdAt)}</span>}
          {p.comments !== undefined && <span className="rounded-full border border-line px-2 py-0.5">{p.comments} {p.comments === 1 ? 'reply' : 'replies'}</span>}
        </div>
        {p.tags.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{p.tags.map((t) => <span key={t} className="text-xs font-medium text-teal">#{t}</span>)}</div>}
      </div>
      <div className="flex h-fit min-w-12 flex-col items-center rounded-xl border border-line/80 bg-white px-2 py-1.5 text-center shadow-sm">
        <span className="text-sm font-bold text-ink">{p.score}</span>
        <span className="text-[10px] font-semibold uppercase tracking-wide text-slate2">votes</span>
      </div>
    </Link>
  );
}
