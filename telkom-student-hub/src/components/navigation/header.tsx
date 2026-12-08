'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowUpRight, Bell, LogOut } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useRideOrderUpdates } from '@/lib/services/ride-order-updates';
import { Avatar } from '@/components/ui/avatar';
import { Button, buttonVariants } from '@/components/ui/button';
import { canDrive, canRequest } from '@/lib/ride-roles';

export function Header() {
  const { user, logout } = useAuth();
  const { pendingRequests } = useRideOrderUpdates();
  const current = usePathname();
  const links = [
    { href: '/', text: 'Beranda' },
    { href: '/search', text: 'Cari tumpangan' },
    { href: '/activity', text: 'Aktivitas' },
    user?.is_admin ? { href: '/admin', text: 'Moderasi' } : { href: '/requests', text: canDrive(user) && !canRequest(user) ? 'Cari penumpang' : 'Permintaan' },
  ];
  return (
    <header className="app-header">
      <div className="app-header-inner">
        <Link href="/" className="brand">
          <Image width={36} height={36} src="/hub-icon.svg" alt="" />
          <span>Telkom<span className="text-rose-700"> Hub</span></span>
        </Link>
        <nav className="desktop-nav" aria-label="Navigasi utama">
          {links.map(({ href, text }) => <Link key={href} href={href} aria-current={current === href || (href === '/requests' && current.startsWith('/requests/')) ? 'page' : undefined}>{text}</Link>)}
        </nav>
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          {user ? <>
            {canDrive(user) && <Link href="/activity?tab=driver" aria-label={pendingRequests ? `Permintaan tumpangan (${pendingRequests} menunggu)` : 'Permintaan tumpangan'}
              className={buttonVariants({ size: 'icon', variant: 'ghost', className: 'relative' })}>
              <Bell className="h-5 w-5" aria-hidden />
              {pendingRequests > 0 && <span aria-hidden className="absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-rose-700 px-1 text-center text-[10px] font-bold leading-4 text-white">
                {pendingRequests > 99 ? '99+' : pendingRequests}
              </span>}
            </Link>}
            <Link href="/profile" aria-label={'Profil ' + user.display_name}><Avatar src={user.avatar_url} fallback={user.display_name} size="sm" /></Link>
            <Button size="icon" variant="ghost" onClick={logout} aria-label="Keluar akun"><LogOut className="h-4 w-4" /></Button>
          </> : <Link href="/login" className={buttonVariants({ size: 'sm' })}>Masuk <ArrowUpRight className="ml-1 h-4 w-4" /></Link>}
        </div>
      </div>
    </header>
  );
}
