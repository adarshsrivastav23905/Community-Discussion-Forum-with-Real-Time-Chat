'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { uploadFile } from '@/lib/upload';

export default function NewPost() {
  const { user, ready } = useAuth();
  const router = useRouter();
  const [cats, setCats] = useState<any[]>([]);
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [tags, setTags] = useState('');
  const [body, setBody] = useState('');
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (ready && !user) router.replace('/login'); }, [ready, user, router]);
  useEffect(() => { api<any[]>('/categories').then((c) => { setCats(c); if (c[0]) setCategoryId(c[0].id); }).catch((e) => setError(e.message)); }, []);

  async function attach(file?: File) {
    if (!file) return;
    try {
      const { fileUrl, isImage } = await uploadFile(file);
      setBody((b) => `${b}${b && !b.endsWith('\n') ? '\n' : ''}${isImage ? '!' : ''}[${file.name}](${fileUrl})\n`);
    } catch (e: any) { setError(e.message); }
    if (fileRef.current) fileRef.current.value = '';
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const post = await api<{ id: string }>('/posts', {
        method: 'POST',
        json: { title, contentMd: body, categoryId, tags: tags.split(',').map((t) => t.trim()).filter(Boolean) },
      });
      router.push(`/post/${post.id}`);
    } catch (err: any) { setError(err.message); setBusy(false); }
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal">New discussion</p>
      <h1 className="mt-1 font-display text-3xl font-bold">Start a conversation</h1>
      <p className="mt-2 text-sm text-slate2">Give your post a clear title and enough context for helpful replies.</p>
      <form onSubmit={submit} className="panel mt-6 space-y-5 p-5 sm:p-7">
        <div><label className="label" htmlFor="title">Title</label><input id="title" className="input" required minLength={3} maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} /></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label className="label" htmlFor="cat">Category</label>
            <select id="cat" className="input" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} required>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          <div><label className="label" htmlFor="tags">Tags</label><input id="tags" className="input" placeholder="comma, separated, max 5" value={tags} onChange={(e) => setTags(e.target.value)} /></div>
        </div>
        <div>
          <div className="mb-1 flex items-center justify-between">
            <label className="label !mb-0" htmlFor="body">Body (Markdown)</label>
            <div className="flex gap-1">
              <button type="button" className="btn-ghost !px-2 !py-1" onClick={() => setPreview(!preview)}>{preview ? 'Edit' : 'Preview'}</button>
              <button type="button" className="btn-ghost !px-2 !py-1" onClick={() => fileRef.current?.click()}>Attach file</button>
              <input ref={fileRef} type="file" hidden onChange={(e) => attach(e.target.files?.[0])} />
            </div>
          </div>
          {preview
            ? <div className="prose prose-sm min-h-[14rem] max-w-none rounded-md border border-line p-3"><ReactMarkdown>{body || '*Nothing to preview yet.*'}</ReactMarkdown></div>
            : <textarea id="body" className="input min-h-[14rem] font-mono" required value={body} onChange={(e) => setBody(e.target.value)} />}
        </div>
        {error && <p role="alert" className="text-sm text-rust">{error}</p>}
        <div className="flex justify-end"><button className="btn" disabled={busy || !user}>{busy ? 'Publishing…' : 'Publish post'}</button></div>
      </form>
    </main>
  );
}
