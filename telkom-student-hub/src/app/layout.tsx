import type { Metadata, Viewport } from 'next';
import 'leaflet/dist/leaflet.css';
import './globals.css';
import { AuthProvider } from '@/lib/auth-context';
import { RideOrderUpdatesProvider } from '@/lib/services/ride-order-updates';
import { Header } from '@/components/navigation/header';
import { MobileNav } from '@/components/navigation/mobile-nav';
import { Toaster } from 'sonner';

export const metadata: Metadata = {
  title: 'Telkom Hub | Tebengan Kampus',
  description: 'Cari tumpangan atau bagikan kursi dengan komunitas Telkom University di Bandung.',
  manifest: '/manifest.json',
  icons: { icon: '/hub-icon.svg' },
};

export const viewport: Viewport = { themeColor: '#f5f5f1', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body>
        <AuthProvider>
          <RideOrderUpdatesProvider>
            <a className="skip-link" href="#konten">Lewati ke konten</a>
            <Header />
            <main id="konten" className="app-main">{children}</main>
            <MobileNav />
            <Toaster position="top-center" richColors closeButton />
          </RideOrderUpdatesProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
