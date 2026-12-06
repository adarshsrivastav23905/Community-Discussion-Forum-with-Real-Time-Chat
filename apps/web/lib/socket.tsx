'use client';
import { createContext, useContext, useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { useAuth } from './auth';

const Ctx = createContext<Socket | null>(null);
export const useSocket = () => useContext(Ctx);

/** One authenticated socket per session, shared by the nav (notifications) and the chat page. */
export function SocketProvider({ children }: { children: React.ReactNode }) {
  const { token } = useAuth();
  const [socket, setSocket] = useState<Socket | null>(null);

  useEffect(() => {
    if (!token) return setSocket(null);
    const s = io(process.env.NEXT_PUBLIC_WS!, { auth: { token } });
    setSocket(s);
    return () => { s.close(); };
  }, [token]);

  return <Ctx.Provider value={socket}>{children}</Ctx.Provider>;
}
