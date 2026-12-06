'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { timeAgo } from '@/lib/format';

export default function ModQueue() {
  const { user, ready } = useAuth();
  const [flags, setFlags] = useState<any[]>([]);
  const [stats, setStats] = useState<{ pending: number; autoFlagged: number; removed: number } | null>(null);
  const [jobs, setJobs] = useState<{ runner: string; lastDigestAt: string | null; lastTriageAt: string | null } | null>(null);
  const [status, setStatus] = useState<'PENDING' | 'APPROVED' | 'REJECTED'>('PENDING');
  const [scoreText, setScoreText] = useState('');
  const [scoreResult, setScoreResult] = useState<{ score: number; threshold: number } | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = () => api<any[]>(`/moderation/queue?status=${status}`).then(setFlags).catch((e) => setError(e.message)).finally(() => setLoading(false));
  useEffect(() => {
    if (user && user.role !== 'MEMBER') {
      load();
      api<typeof stats>('/moderation/stats').then(setStats).catch((e) => setError(e.message));
      if (user.role === 'ADMIN') api<typeof jobs>('/jobs').then(setJobs).catch((e) => setError(e.message));
    } else if (ready) setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, ready, status]);

  async function resolve(id: string, status: 'APPROVED' | 'REJECTED') {
    try {
      await api(`/moderation/resolve/${id}`, { method: 'POST', json: { status } });
      load();
      api<typeof stats>('/moderation/stats').then(setStats).catch((e) => setError(e.message));
    } catch (e: any) { setError(e.message); }
  }
  async function ban(userId?: string) {
    if (!userId || !window.confirm('Ban this user? They will be signed out of every session.')) return;
    try { await api(`/moderation/ban/${userId}`, { method: 'POST' }); setError(''); } catch (e: any) { setError(e.message); }
  }
  async function runJob(kind: 'digest' | 'triage') {
    try {
      await api(`/jobs/${kind}/run`, { method: 'POST' });
      setError('');
      if (kind === 'triage') load();
      api<typeof jobs>('/jobs').then(setJobs).catch((e) => setError(e.message));
      api<typeof stats>('/moderation/stats').then(setStats).catch((e) => setError(e.message));
    } catch (e: any) { setError(e.message); }
  }
  async function checkScore(e: React.FormEvent) {
    e.preventDefault();
    try { setScoreResult(await api('/moderation/score', { method: 'POST', json: { text: scoreText } })); }
    catch (e: any) { setError(e.message); }
  }

  if (!ready || loading) return <main className="mx-auto max-w-3xl px-4 py-10 text-slate2">Loading…</main>;
  if (!user || user.role === 'MEMBER') return <main className="mx-auto max-w-3xl px-4 py-10"><p className="panel p-5">Moderators only. <Link className="text-teal" href="/">Back to discussions</Link></p></main>;

  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <p className="text-xs font-bold uppercase tracking-[0.16em] text-rust">Community safety</p>
      <h1 className="mt-1 font-display text-3xl font-bold">Moderation queue</h1>
      <p className="mt-1 text-sm text-slate2">Keep content: dismisses the report. Remove content: hides it and tells the author.</p>
      {stats && <div className="mt-5 grid grid-cols-3 gap-2 sm:gap-3">
        {[['Pending reports', stats.pending], ['Auto-flagged', stats.autoFlagged], ['Removed', stats.removed]].map(([label, count]) => <div key={label} className="panel p-3 sm:p-4"><p className="text-xs text-slate2">{label}</p><p className="mt-1 font-display text-xl font-bold">{count}</p></div>)}
      </div>}
      {user.role === 'ADMIN' && <section className="panel mt-4 flex flex-wrap items-center gap-2 p-4">
        <div className="mr-auto"><p className="font-semibold">Background jobs</p><p className="text-xs text-slate2">Runner: {jobs?.runner ?? 'loading'} · Last digest: {jobs?.lastDigestAt ? timeAgo(jobs.lastDigestAt) : 'not run'} · Last triage: {jobs?.lastTriageAt ? timeAgo(jobs.lastTriageAt) : 'not run'}</p></div>
        <button className="btn-ghost" onClick={() => runJob('digest')}>Run digest</button>
        <button className="btn-ghost" onClick={() => runJob('triage')}>Run triage</button>
      </section>}
      <form onSubmit={checkScore} className="panel mt-4 p-4">
        <label className="block text-sm font-semibold">Content risk score<textarea className="input mt-2 min-h-20 resize-y" maxLength={20000} value={scoreText} onChange={(e) => setScoreText(e.target.value)} placeholder="Paste content to estimate its moderation score" /></label>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <button className="btn-ghost" disabled={!scoreText.trim()}>Check score</button>
          {scoreResult && <span className="text-sm text-slate2">Score {scoreResult.score.toFixed(2)} · auto-flag threshold {scoreResult.threshold.toFixed(2)}</span>}
        </div>
      </form>
      {error && <p role="alert" className="mt-3 text-rust">{error}</p>}
      <div className="mt-5 flex items-center justify-between">
        <h2 className="font-display text-lg font-bold">Reports</h2>
        <select className="input !w-auto" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label="Filter reports">
          <option value="PENDING">Pending</option><option value="APPROVED">Kept</option><option value="REJECTED">Removed</option>
        </select>
      </div>
      <div className="mt-4 space-y-3">
        {flags.length === 0 && <p className="panel p-6 text-sm text-slate2">The queue is clear.</p>}
        {flags.map((f) => {
          const post = f.targetPost; const c = f.targetComment;
          const authorName = post?.author?.username ?? c?.author?.username;
          return (
            <article key={f.id} className="panel p-4">
              <div className="flex flex-wrap items-center gap-x-3 text-xs text-slate2">
                <span className="font-semibold text-rust">{f.reporter ? `Reported by @${f.reporter.username}` : 'Auto-flagged'}</span>
                {f.toxicityScore > 0 && <span>Score {Number(f.toxicityScore).toFixed(2)}</span>}
                <span>{timeAgo(f.createdAt)}</span>
              </div>
              <p className="mt-1 text-sm"><span className="font-medium">Reason:</span> {f.reason}</p>
              <div className="mt-2 rounded bg-mist p-3 text-sm">
                {post && <><Link className="font-display font-semibold text-teal" href={`/post/${post.id}`}>{post.title}</Link><p className="mt-1 line-clamp-4 whitespace-pre-wrap">{post.contentMd}</p></>}
                {c && <><Link className="font-medium text-teal" href={`/post/${c.postId}`}>Comment by @{c.author.username}</Link><p className="mt-1 line-clamp-4 whitespace-pre-wrap">{c.contentMd}</p></>}
              </div>
              {f.status === 'PENDING' && <div className="mt-3 flex flex-wrap gap-2">
                <button className="btn" onClick={() => resolve(f.id, 'APPROVED')}>Keep content</button>
                <button className="btn !bg-rust hover:!bg-rust/90" onClick={() => resolve(f.id, 'REJECTED')}>Remove content</button>
                <button className="btn-ghost" onClick={() => api<any>(`/users/${authorName}`).then((u) => ban(u.id)).catch((e) => setError(e.message))}>Ban author</button>
              </div>}
            </article>
          );
        })}
      </div>
    </main>
  );
}
