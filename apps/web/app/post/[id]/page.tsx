'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { timeAgo } from '@/lib/format';

type C = { id: string; postId: string; parentId: string | null; contentMd: string; score: number; createdAt: string; author: { id: string; username: string; name?: string | null; avatarUrl?: string | null } };
type VoteState = Record<string, 'UP' | 'DOWN' | null>;

function Avatar({ username, name, avatarUrl, size = 'md' }: { username: string; name?: string | null; avatarUrl?: string | null; size?: 'sm' | 'md' | 'lg' }) {
  const dimensions = size === 'lg' ? 'h-12 w-12 text-sm' : size === 'sm' ? 'h-9 w-9 text-[11px]' : 'h-10 w-10 text-xs';
  return avatarUrl
    ? <img src={avatarUrl} alt="" className={`${dimensions} shrink-0 rounded-full object-cover ring-2 ring-white`} />
    : <span aria-hidden className={`${dimensions} flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-teal-soft via-white to-[#f6e8df] font-bold uppercase text-teal-deep ring-2 ring-white`}>{(name || username).slice(0, 2)}</span>;
}

function Votes({ score, mine, onVote, disabled }: { score: number; mine?: 'UP' | 'DOWN' | null; onVote: (t: 'UP' | 'DOWN') => void; disabled: boolean }) {
  const cls = (on: boolean) => `grid h-8 w-8 place-items-center rounded-lg text-sm transition ${on ? 'bg-teal text-white' : 'text-slate2 hover:bg-teal-soft hover:text-teal-deep'} disabled:opacity-40`;
  return (
    <div className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-line/80 bg-white p-1 shadow-sm" aria-label="Vote on this post">
      <button aria-label="Upvote" title={disabled ? 'Sign in to vote' : 'Upvote'} disabled={disabled} className={cls(mine === 'UP')} onClick={() => onVote('UP')}>▲</button>
      <span className="min-w-7 text-center font-display text-sm font-bold text-ink">{score}</span>
      <button aria-label="Downvote" title={disabled ? 'Sign in to vote' : 'Downvote'} disabled={disabled} className={cls(mine === 'DOWN')} onClick={() => onVote('DOWN')}>▼</button>
    </div>
  );
}

function ReplyForm({ postId, parentId, onDone, onCancel }: { postId: string; parentId?: string; onDone: () => void; onCancel?: () => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try { await api('/comments', { method: 'POST', json: { postId, parentId, contentMd: text } }); setText(''); onDone(); }
    catch (err: any) { setError(err.message); }
    finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit} className="space-y-3">
      <textarea className="input min-h-[6rem] resize-y !border-transparent !bg-mist/70 !shadow-none focus:!border-teal/40 focus:!bg-white" required value={text} onChange={(e) => setText(e.target.value)} placeholder="Share a thoughtful reply…" aria-label="Reply" />
      {error && <p role="alert" className="text-sm text-rust">{error}</p>}
      <div className="flex items-center justify-between gap-3">
        <span className="hidden text-xs text-slate2 sm:block">Markdown and @mentions are supported</span>
        <div className="ml-auto flex gap-2"><button className="btn" disabled={busy || !text.trim()}>{busy ? 'Posting…' : 'Post reply'}</button>{onCancel && <button type="button" className="btn-ghost" onClick={onCancel}>Cancel</button>}</div>
      </div>
    </form>
  );
}

export default function PostPage({ params }: { params: { id: string } }) {
  const { id } = params;
  const { user } = useAuth();
  const router = useRouter();
  const [post, setPost] = useState<any>(null);
  const [comments, setComments] = useState<C[]>([]);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [mine, setMine] = useState<VoteState>({});
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const load = useCallback(async () => {
    try {
      const [p, c] = await Promise.all([api(`/posts/${id}`), api<C[]>(`/comments?postId=${id}`)]);
      setPost(p);
      setComments(c);
    } catch (e: any) { setError(e.message); }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const tree = useMemo(() => {
    const byParent = new Map<string | null, C[]>();
    const ids = new Set(comments.map((c) => c.id));
    for (const c of comments) {
      const key = c.parentId && ids.has(c.parentId) ? c.parentId : null; // orphaned replies (parent hidden) surface at top level
      byParent.set(key, [...(byParent.get(key) ?? []), c]);
    }
    return byParent;
  }, [comments]);

  async function vote(target: { postId?: string; commentId?: string }, type: 'UP' | 'DOWN') {
    try {
      const r = await api<{ score: number; myVote: 'UP' | 'DOWN' | null }>('/votes', { method: 'POST', json: { ...target, type } });
      const key = target.postId ?? target.commentId!;
      setMine((m) => ({ ...m, [key]: r.myVote }));
      if (target.postId) setPost((p: any) => ({ ...p, score: r.score }));
      else setComments((cs) => cs.map((c) => (c.id === key ? { ...c, score: r.score } : c)));
    } catch (e: any) { setNote(e.message); }
  }

  async function flag(t: { postId?: string; commentId?: string }) {
    const reason = window.prompt('Why are you reporting this? (3+ characters)');
    if (!reason) return;
    try { await api('/moderation/flag', { method: 'POST', json: { ...t, reason } }); setNote('Thanks. A moderator will review it.'); }
    catch (e: any) { setNote(e.message); }
  }

  async function removeComment(cid: string) {
    if (!window.confirm('Delete this comment and its replies?')) return;
    try { await api(`/comments/${cid}`, { method: 'DELETE' }); load(); } catch (e: any) { setNote(e.message); }
  }

  async function removePost() {
    if (!window.confirm('Delete this post permanently?')) return;
    try { await api(`/posts/${id}`, { method: 'DELETE' }); router.push('/'); } catch (e: any) { setNote(e.message); }
  }

  async function bookmark() {
    try { const r = await api<{ bookmarked: boolean }>(`/posts/${id}/bookmark`, { method: 'POST' }); setSaved(r.bookmarked); } catch (e: any) { setNote(e.message); }
  }

  const canManage = (authorId: string) => !!user && (user.id === authorId || user.role !== 'MEMBER');
  const jumpToReplies = () => document.getElementById('replies')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  function renderThread(node: C, depth: number): React.ReactNode {
    const kids = tree.get(node.id) ?? [];
    return (
      <div key={node.id} id={`comment-${node.id}`} className={`scroll-mt-24 ${depth ? 'ml-4 mt-4 border-l-2 border-teal/15 pl-4 sm:ml-8 sm:pl-5' : 'mt-4'}`}>
        <article className="rounded-2xl border border-line/60 bg-white p-4 transition hover:border-teal/20 hover:shadow-[0_12px_30px_-24px_rgba(22,32,44,0.65)] sm:p-5">
          <div className="flex gap-3">
            <Avatar username={node.author.username} name={node.author.name} avatarUrl={node.author.avatarUrl} size="sm" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 text-sm">
                <span className="font-bold text-ink">{node.author.name || `@${node.author.username}`}</span>
                {node.author.name && <span className="text-slate2">@{node.author.username}</span>}
                <span className="text-slate2">·</span><span className="text-xs text-slate2">{timeAgo(node.createdAt)}</span>
              </div>
              <div className="prose prose-sm mt-2 max-w-none break-words text-ink"><ReactMarkdown>{node.contentMd}</ReactMarkdown></div>
              <div className="mt-3 flex flex-wrap items-center gap-1">
                <Votes score={node.score} mine={mine[node.id]} disabled={!user} onVote={(t) => vote({ commentId: node.id }, t)} />
                {user && <button className="btn-ghost !px-2.5 !py-2 text-xs" onClick={() => setReplyTo(replyTo === node.id ? null : node.id)}>Reply</button>}
                {user && <button className="btn-ghost !px-2.5 !py-2 text-xs" onClick={() => flag({ commentId: node.id })}>Report</button>}
                {canManage(node.author.id) && <button className="btn-ghost !px-2.5 !py-2 text-xs" onClick={() => removeComment(node.id)}>Delete</button>}
              </div>
              {replyTo === node.id && <div className="mt-3 rounded-xl bg-mist/60 p-3"><ReplyForm postId={id} parentId={node.id} onCancel={() => setReplyTo(null)} onDone={() => { setReplyTo(null); load(); }} /></div>}
            </div>
          </div>
        </article>
        {kids.map((k) => renderThread(k, Math.min(depth + 1, 5)))}
      </div>
    );
  }

  if (error) return <main className="mx-auto max-w-3xl px-4 py-10"><p className="panel p-5 text-rust">{error}</p><Link href="/" className="mt-4 inline-block text-teal">Back to discussions</Link></main>;
  if (!post) return <main className="mx-auto max-w-6xl px-4 py-10 text-slate2">Loading conversation…</main>;

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:py-8">
      <Link href="/" className="inline-flex items-center gap-2 rounded-lg px-2 py-1 text-sm font-semibold text-slate2 transition hover:bg-white hover:text-teal-deep">← <span>Back to discussions</span></Link>
      <div className="mt-4 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem] xl:gap-8">
        <div className="min-w-0">
          <article className="panel overflow-hidden">
            <div className="h-1.5 bg-gradient-to-r from-teal via-[#42a78d] to-[#e9c18e]" />
            <div className="p-5 sm:p-7">
              <div className="flex items-start gap-3 sm:gap-4">
                <Avatar username={post.author?.username ?? 'community'} name={post.author?.name} avatarUrl={post.author?.avatarUrl} size="lg" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                    <Link href={`/u/${encodeURIComponent(post.author?.username ?? '')}`} className="font-bold text-ink hover:text-teal-deep">{post.author?.name || `@${post.author?.username}`}</Link>
                    {post.author?.name && <span className="text-slate2">@{post.author.username}</span>}
                    <span className="text-slate2">·</span><span className="text-xs text-slate2">{timeAgo(post.createdAt)}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-full bg-teal-soft/80 px-2.5 py-1 font-semibold text-teal-deep">{post.category?.name}</span>
                    {post.tags?.map((t: any) => <span key={t.id} className="font-medium text-slate2">#{t.name}</span>)}
                  </div>
                </div>
                <span className="rounded-full border border-line/70 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate2">Discussion</span>
              </div>
              <h1 className="mt-5 font-display text-2xl font-bold leading-tight tracking-tight text-ink sm:text-3xl">{post.title}</h1>
              <div className="prose prose-sm mt-4 max-w-none break-words text-ink sm:prose-base"><ReactMarkdown>{post.contentMd}</ReactMarkdown></div>
              <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-line/70 pt-4">
                <Votes score={post.score} mine={mine[id]} disabled={!user} onVote={(t) => vote({ postId: id }, t)} />
                <button onClick={jumpToReplies} className="btn-ghost gap-2 !px-3"><span aria-hidden>◌</span>{comments.length} {comments.length === 1 ? 'reply' : 'replies'}</button>
                <div className="ml-auto flex items-center gap-1">
                  {user && <button className="btn-ghost !px-3" onClick={bookmark}>{saved ? '♥ Saved' : '♡ Save'}</button>}
                  {user && <button className="btn-ghost !px-3" onClick={() => flag({ postId: id })}>Report</button>}
                  {canManage(post.author?.id) && <button className="btn-ghost !px-3" onClick={removePost}>Delete</button>}
                </div>
              </div>
            </div>
          </article>

          {note && <p role="status" className="mt-3 rounded-xl border border-line bg-white p-3 text-sm">{note}</p>}

          <section id="replies" className="mt-6 scroll-mt-24">
            <div className="mb-4 flex items-end justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal">The conversation</p>
                <h2 className="mt-1 font-display text-xl font-bold">{comments.length} {comments.length === 1 ? 'reply' : 'replies'}</h2>
              </div>
              <span className="text-xs font-medium text-slate2">Thoughtful replies welcome</span>
            </div>
            {user
              ? <div className="panel flex gap-3 p-4 sm:p-5"><Avatar username={user.username} name={user.name} size="sm" /><div className="min-w-0 flex-1"><p className="mb-2 text-sm font-bold text-ink">Join the conversation</p><ReplyForm postId={id} onDone={load} /></div></div>
              : <div className="panel flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5"><div><p className="font-semibold text-ink">Have something to add?</p><p className="mt-1 text-sm text-slate2">Sign in to reply and connect with the community.</p></div><Link href="/login" className="btn">Sign in to reply</Link></div>}
            <div className="mt-4 space-y-3">
              {(tree.get(null) ?? []).map((c) => renderThread(c, 0))}
              {comments.length === 0 && <div className="panel px-5 py-8 text-center"><span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-teal-soft text-xl text-teal">✦</span><p className="mt-3 font-semibold text-ink">Be the first to reply</p><p className="mt-1 text-sm text-slate2">A good conversation starts with one thoughtful response.</p></div>}
            </div>
          </section>
        </div>

        <aside className="hidden space-y-4 lg:sticky lg:top-24 lg:block">
          <section className="panel p-5">
            <div className="flex items-center gap-2">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-ink font-display font-bold text-white">T</span>
              <div><p className="font-display font-bold">Threadly</p><p className="text-xs text-slate2">A place to share and grow</p></div>
            </div>
            <p className="mt-4 text-sm leading-6 text-slate2">Long-form discussions and quick conversations, all in one welcoming community.</p>
            <div className="mt-4 grid grid-cols-2 gap-2 border-t border-line/70 pt-4">
              <div><p className="font-display text-lg font-bold text-ink">{comments.length}</p><p className="text-xs text-slate2">Replies</p></div>
              <div><p className="font-display text-lg font-bold text-ink">{post.score}</p><p className="text-xs text-slate2">Community votes</p></div>
            </div>
          </section>
          <section className="overflow-hidden rounded-2xl bg-gradient-to-br from-[#123c3b] to-teal-deep p-5 text-white shadow-[0_18px_40px_-26px_rgba(8,79,75,0.8)]">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-soft">Keep it flowing</p>
            <h3 className="mt-2 font-display text-lg font-bold">Continue in live chat</h3>
            <p className="mt-1 text-sm leading-5 text-white/70">Take quick questions and friendly conversation to the community room.</p>
            <Link href="/chat" className="mt-4 inline-flex rounded-xl bg-white px-3.5 py-2 text-sm font-bold text-teal-deep transition hover:-translate-y-px">Open chat <span className="ml-2">↗</span></Link>
          </section>
        </aside>
      </div>
    </main>
  );
}
