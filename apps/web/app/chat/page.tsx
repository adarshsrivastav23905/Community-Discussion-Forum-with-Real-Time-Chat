'use client';
import Link from 'next/link';
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { clock } from '@/lib/format';
import { useSocket } from '@/lib/socket';
import { uploadFile } from '@/lib/upload';

type Peer = { id: string; username: string };
type Room = { id: string; kind: 'CHANNEL' | 'DM'; name?: string | null; slug?: string | null; topic?: string | null; peer?: Peer | null; peerReadAt?: string | null; unreadCount?: number };
type Msg = { id: string; clientId?: string; pending?: boolean; roomId: string; type: string; text?: string | null; fileUrl?: string | null; createdAt: string; author: { id: string; username: string } };
type Who = { userId: string; username: string };
type MessagePage = { items: Msg[]; nextCursor: string | null };

const roomLabel = (r: Room) => (r.kind === 'DM' ? `@${r.peer?.username ?? 'unknown'}` : `#${r.slug}`);
const isImg = (m: Msg) => m.type === 'IMAGE' || /\.(png|jpe?g|gif|webp)$/i.test(m.fileUrl ?? '');

export default function ChatPage() {
  const { user, ready, logout } = useAuth();
  const socket = useSocket();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [active, setActive] = useState<Room | null>(null);
  const activeRef = useRef<Room | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [text, setText] = useState('');
  const [online, setOnline] = useState<Who[]>([]);
  const [typing, setTyping] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [dmName, setDmName] = useState('');
  const [uploading, setUploading] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout>>();
  const iAmTyping = useRef(false);

  const select = useCallback(async (room: Room) => {
    if (activeRef.current && activeRef.current.id !== room.id) socket?.emit('room:leave', activeRef.current.id);
    activeRef.current = room;
    setActive(room); setMsgs([]); setOnline([]); setTyping({}); setError(''); setCursor(null);
    try {
      const history = await api<MessagePage>(`/chat/rooms/${room.id}/messages`);
      setMsgs(history.items);
      setCursor(history.nextCursor);
      await api(`/chat/rooms/${room.id}/read`, { method: 'POST' });
      setRooms((current) => current.map((item) => item.id === room.id ? { ...item, unreadCount: 0 } : item));
    } catch (e: any) { setError(e.message); }
    socket?.emit('room:join', room.id, (r: any) => { if (r?.error) setError(r.error); });
  }, [socket]);

  async function loadOlder() {
    if (!active || !cursor || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const history = await api<MessagePage>(`/chat/rooms/${active.id}/messages?before=${encodeURIComponent(cursor)}`);
      setMsgs((current) => [...history.items, ...current]);
      setCursor(history.nextCursor);
    } catch (e: any) { setError(e.message); }
    finally { setLoadingOlder(false); }
  }

  // Load rooms once and open #general.
  useEffect(() => {
    if (!user) return;
    api<Room[]>('/chat/rooms')
      .then((r) => { setRooms(r); const first = r.find((x) => x.slug === 'general') ?? r[0]; if (first) select(first); })
      .catch((e) => setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // Socket listeners; (re)join the active room whenever the socket connects or reconnects.
  useEffect(() => {
    if (!socket) return;
    const join = () => { if (activeRef.current) socket.emit('room:join', activeRef.current.id); };
    const onMsg = (m: Msg) => {
      if (m.roomId !== activeRef.current?.id) return;
      setMsgs((current) => {
        const existing = current.findIndex((item) => item.id === m.id || (!!m.clientId && item.clientId === m.clientId));
        if (existing < 0) return [...current, m];
        const next = [...current];
        next[existing] = m;
        return next;
      });
      api(`/chat/rooms/${m.roomId}/read`, { method: 'POST' }).catch(() => undefined);
      setRooms((current) => current.map((room) => room.id === m.roomId ? { ...room, unreadCount: 0 } : room));
    };
    const onPresence = (p: { roomId: string; users: Who[] }) => { if (p.roomId === activeRef.current?.id) setOnline(p.users); };
    const onRead = (r: { roomId: string; userId: string; readAt: string }) => {
      if (r.roomId !== activeRef.current?.id || r.userId === user?.id) return;
      setActive((current) => current?.id === r.roomId ? { ...current, peerReadAt: r.readAt } : current);
      if (activeRef.current?.id === r.roomId) activeRef.current = { ...activeRef.current, peerReadAt: r.readAt };
    };
    const onTyping = (t: { roomId: string; userId: string; username: string; isTyping: boolean }) => {
      if (t.roomId !== activeRef.current?.id) return;
      setTyping((cur) => { const n = { ...cur }; if (t.isTyping) n[t.userId] = t.username; else delete n[t.userId]; return n; });
    };
    socket.on('connect', join);
    socket.on('connect_error', (e) => setError(`Live connection failed: ${e.message}`));
    socket.on('message:new', onMsg);
    socket.on('presence:update', onPresence);
    socket.on('message:read', onRead);
    socket.on('typing', onTyping);
    const onRevoked = (event: { reason?: string }) => {
      logout();
      setError(event.reason ?? 'Your session is no longer active.');
    };
    socket.on('session:revoked', onRevoked);
    if (socket.connected) join();
    return () => { socket.off('connect', join); socket.off('connect_error'); socket.off('message:new', onMsg); socket.off('presence:update', onPresence); socket.off('message:read', onRead); socket.off('typing', onTyping); socket.off('session:revoked', onRevoked); };
  }, [socket, logout, user?.id]);

  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [msgs]);

  function stopTyping() {
    clearTimeout(typingTimer.current);
    if (iAmTyping.current && activeRef.current) socket?.emit('typing', { roomId: activeRef.current.id, isTyping: false });
    iAmTyping.current = false;
  }

  function onType(v: string) {
    setText(v);
    if (!active) return;
    if (!iAmTyping.current) { iAmTyping.current = true; socket?.emit('typing', { roomId: active.id, isTyping: true }); }
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(stopTyping, 1500);
  }

  function send(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() || !active || !socket) return;
    const clientId = crypto.randomUUID();
    const message: Msg = { id: `pending-${clientId}`, clientId, pending: true, roomId: active.id, type: 'TEXT', text: text.trim(), createdAt: new Date().toISOString(), author: { id: user!.id, username: user!.username } };
    setMsgs((current) => [...current, message]);
    socket.emit('message:send', { roomId: active.id, text: text.trim(), clientId }, (r: any) => {
      if (r?.error) {
        setError(r.error);
        setMsgs((current) => current.filter((item) => item.clientId !== clientId));
      }
    });
    setText('');
    stopTyping();
  }

  async function attach(file?: File) {
    if (!file || !active || !socket) return;
    setUploading(true);
    try {
      const { fileUrl, isImage } = await uploadFile(file);
      const clientId = crypto.randomUUID();
      const message: Msg = { id: `pending-${clientId}`, clientId, pending: true, roomId: active.id, type: isImage ? 'IMAGE' : 'FILE', text: file.name, fileUrl, createdAt: new Date().toISOString(), author: { id: user!.id, username: user!.username } };
      setMsgs((current) => [...current, message]);
      socket.emit('message:send', { roomId: active.id, text: file.name, fileUrl, type: isImage ? 'IMAGE' : 'FILE', clientId }, (r: any) => {
        if (r?.error) {
          setError(r.error);
          setMsgs((current) => current.filter((item) => item.clientId !== clientId));
        }
      });
    } catch (e: any) { setError(e.message); }
    finally { setUploading(false); if (fileRef.current) fileRef.current.value = ''; }
  }

  async function startDm(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const found = await api<Peer[]>(`/users?q=${encodeURIComponent(dmName.trim())}`);
      const match = found.find((u) => u.username.toLowerCase() === dmName.trim().toLowerCase());
      if (!match) return setError(`No user named “${dmName.trim()}”.`);
      const room = await api<Room>('/chat/dm', { method: 'POST', json: { userId: match.id } });
      setRooms((rs) => (rs.some((r) => r.id === room.id) ? rs : [...rs, room]));
      setDmName('');
      select(room);
    } catch (err: any) { setError(err.message); }
  }

  if (ready && !user) {
    return <main className="mx-auto max-w-md px-4 py-16 text-center"><h1 className="font-display text-2xl font-bold">Chat is for members</h1><p className="mt-2 text-slate2">Sign in to join channels and send direct messages.</p><Link href="/login" className="btn mt-5">Sign in</Link></main>;
  }

  const channels = rooms.filter((r) => r.kind === 'CHANNEL');
  const dms = rooms.filter((r) => r.kind === 'DM');
  const names = Object.values(typing);
  const typingText = names.length === 0 ? '' : names.length === 1 ? `${names[0]} is typing…` : names.length === 2 ? `${names[0]} and ${names[1]} are typing…` : 'Several people are typing…';

  const railBtn = (r: Room) => (
    <button key={r.id} onClick={() => select(r)} className={`flex w-full items-center justify-between gap-2 border-l-2 px-4 py-2 text-left text-sm transition ${active?.id === r.id ? 'border-teal bg-ink-soft font-semibold text-white' : 'border-transparent text-white/70 hover:bg-ink-soft hover:text-white'}`}>
      <span className="truncate">{roomLabel(r)}</span>
      {!!r.unreadCount && <span className="rounded-full bg-teal px-1.5 py-0.5 text-[10px] font-bold text-white">{r.unreadCount}</span>}
    </button>
  );

  return (
    <div className="mx-auto flex h-[calc(100dvh-4rem)] max-w-6xl px-0 sm:px-4 sm:py-4">
      <nav aria-label="Rooms" className="hidden w-60 shrink-0 flex-col overflow-y-auto rounded-l-2xl bg-ink py-4 text-white shadow-[0_20px_50px_-32px_rgba(22,32,44,0.8)] sm:flex">
        <h2 className="px-4 pb-1 font-display text-sm font-semibold text-white/60">Channels</h2>
        {channels.map(railBtn)}
        <h2 className="mt-5 px-4 pb-1 font-display text-sm font-semibold text-white/60">Direct messages</h2>
        {dms.length === 0 && <p className="px-4 pb-1 text-xs text-white/50">No conversations yet.</p>}
        {dms.map(railBtn)}
        <form onSubmit={startDm} className="mt-3 px-4">
          <label htmlFor="dm" className="sr-only">Message someone by username</label>
          <input id="dm" value={dmName} onChange={(e) => setDmName(e.target.value)} placeholder="Message a username" className="w-full rounded bg-ink-soft px-2.5 py-1.5 text-sm text-white placeholder:text-white/40" />
        </form>
      </nav>

      <section className="flex min-w-0 flex-1 flex-col border-x border-line/70 bg-white/95 shadow-[0_20px_50px_-32px_rgba(22,32,44,0.5)] sm:rounded-r-2xl">
        <header className="flex items-center gap-3 border-b border-line/70 px-4 py-3.5 backdrop-blur">
          <select className="input !w-auto sm:hidden" value={active?.id ?? ''} onChange={(e) => { const r = rooms.find((x) => x.id === e.target.value); if (r) select(r); }} aria-label="Switch room">
            {rooms.map((r) => <option key={r.id} value={r.id}>{roomLabel(r)}</option>)}
          </select>
          <div className="hidden min-w-0 sm:block">
            <h1 className="font-display text-lg font-bold">{active ? roomLabel(active) : 'Chat'}</h1>
            {active?.topic && <p className="max-w-lg truncate text-xs text-slate2">{active.topic}</p>}
          </div>
          <div className="ml-auto flex items-center gap-1.5 text-sm text-slate2" aria-live="polite">
            <span className="h-2 w-2 rounded-full bg-teal" aria-hidden />
            {online.length} here
            <span className="hidden max-w-[16rem] truncate md:inline">: {online.map((o) => o.username).join(', ')}</span>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-4 py-3" role="log" aria-live="polite">
          {cursor && <div className="mb-3 text-center"><button className="btn-ghost !py-1.5 text-xs" onClick={loadOlder} disabled={loadingOlder}>{loadingOlder ? 'Loading…' : 'Load earlier messages'}</button></div>}
          {msgs.length === 0 && <p className="mt-6 text-center text-sm text-slate2">No messages yet. Say hello.</p>}
          {msgs.map((m, i) => {
            const prev = msgs[i - 1];
            const grouped = prev && prev.author.id === m.author.id && new Date(m.createdAt).getTime() - new Date(prev.createdAt).getTime() < 5 * 60_000;
            const day = new Date(m.createdAt).toLocaleDateString();
            const previousDay = prev ? new Date(prev.createdAt).toLocaleDateString() : '';
            const seen = m.author.id === user?.id && active?.kind === 'DM' && active.peerReadAt && new Date(active.peerReadAt) >= new Date(m.createdAt);
            return (
              <Fragment key={m.id}>
                {day !== previousDay && <div className="my-4 flex justify-center"><span className="rounded-full border border-line/70 bg-mist/80 px-3 py-1 text-[11px] font-semibold text-slate2">{day}</span></div>}
                <div className={`${grouped ? 'pl-0' : 'mt-3'} ${m.author.id === user?.id ? 'ml-auto max-w-[85%]' : 'max-w-[85%]'}`}>
                {!grouped && (
                  <div className="text-sm">
                    <span className={`font-semibold ${m.author.id === user?.id ? 'text-teal' : 'text-ink'}`}>{m.author.username}</span>
                    <span className="ml-2 text-xs text-slate2">{clock(m.createdAt)}</span>
                  </div>
                )}
                {m.fileUrl && (isImg(m)
                  ? <a href={m.fileUrl} target="_blank" rel="noreferrer"><img src={m.fileUrl} alt={m.text ?? 'attachment'} className="mt-1 max-h-60 rounded-2xl border border-line" /></a>
                  : <a href={m.fileUrl} target="_blank" rel="noreferrer" className="mt-1 inline-block text-sm font-medium text-teal underline">{m.text || 'Download file'}</a>)}
                {m.text && !(m.fileUrl && !isImg(m)) && <p className={`whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-[15px] leading-relaxed ${m.author.id === user?.id ? 'bg-teal text-white' : 'bg-mist text-ink'}`}>{m.text}</p>}
                <p className="mt-1 text-right text-[10px] text-slate2">{m.pending ? 'Sending…' : seen ? 'Seen' : ''}</p>
                </div>
              </Fragment>
            );
          })}
          <div ref={endRef} />
        </div>

        <div className="border-t border-line p-3">
          <p className="h-5 text-xs text-slate2" aria-live="polite">{typingText}</p>
          {error && <p role="alert" className="mb-2 text-sm text-rust">{error}</p>}
          <form onSubmit={send} className="flex gap-2">
            <button type="button" className="btn-ghost" disabled={uploading || !active} onClick={() => fileRef.current?.click()} aria-label="Attach a file">{uploading ? 'Uploading…' : 'Attach'}</button>
            <input ref={fileRef} type="file" hidden onChange={(e) => attach(e.target.files?.[0])} />
            <input className="input" value={text} onChange={(e) => onType(e.target.value)} onBlur={stopTyping} placeholder={active ? `Message ${roomLabel(active)}` : 'Pick a room'} maxLength={2000} aria-label="Message" disabled={!active} />
            <button className="btn" disabled={!text.trim() || !active}>Send</button>
          </form>
        </div>
      </section>
    </div>
  );
}
