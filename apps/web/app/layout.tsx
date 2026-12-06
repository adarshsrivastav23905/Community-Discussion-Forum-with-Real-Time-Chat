import './globals.css';
import type { Metadata, Viewport } from 'next';
import { Bricolage_Grotesque, IBM_Plex_Sans } from 'next/font/google';
import Nav from '@/components/Nav';
import SwRegister from '@/components/SwRegister';
import { AuthProvider } from '@/lib/auth';
import { SocketProvider } from '@/lib/socket';

const display = Bricolage_Grotesque({ subsets: ['latin'], variable: '--font-display', display: 'swap' });
const body = IBM_Plex_Sans({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-body', display: 'swap' });

export const metadata: Metadata = {
  title: 'Threadly: discussions and live chat',
  description: 'Long-form threads and live chat in one community.',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icon.svg' },
};
export const viewport: Viewport = { themeColor: '#0B6E69' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body>
        <AuthProvider>
          <SocketProvider>
            <Nav />
            {children}
          </SocketProvider>
        </AuthProvider>
        <SwRegister />
      </body>
    </html>
  );
}
