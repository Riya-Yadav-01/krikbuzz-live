import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { AuthProvider } from '@/contexts/AuthContext';
import Navbar from '@/components/Navbar';
import { ServiceWorkerRegistrar } from './sw-register';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'Krikbuzz Live – Cricket Match Centre',
  description: 'Live ball-by-ball cricket scores, AI commentary, predictions and fan chat.',
  manifest: '/manifest.json',
  appleWebApp: { capable: true, statusBarStyle: 'default', title: 'Krikbuzz Live' },
  openGraph: {
    title: 'Krikbuzz Live',
    description: 'Live cricket with AI commentary, predictions & fan chat.',
    type: 'website',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#16a34a',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="icon" href="/favicon.ico" />
      </head>
      <body className={`${inter.className} bg-gray-950 text-gray-100 min-h-screen`}>
        <AuthProvider>
          <ServiceWorkerRegistrar />
          <Navbar />
          <main id="main-content" className="max-w-2xl mx-auto px-4 pb-16 pt-4">
            {children}
          </main>
        </AuthProvider>
      </body>
    </html>
  );
}
