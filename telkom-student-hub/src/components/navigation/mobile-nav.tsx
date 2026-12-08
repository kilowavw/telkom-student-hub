'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Clock, House, Route, Search, Shield, User } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { canDrive, canRequest } from '@/lib/ride-roles';

export function MobileNav() {
  const pathname = usePathname();
  const { user } = useAuth();
  const links = [
    { href: '/', label: 'Beranda', icon: House },
    { href: '/search', label: 'Cari', icon: Search },
    user?.is_admin ? { href: '/admin', label: 'Moderasi', icon: Shield }
      : { href: '/requests', label: canDrive(user) && !canRequest(user) ? 'Penumpang' : 'Permintaan', icon: Route },
    { href: '/activity', label: 'Aktivitas', icon: Clock },
    { href: '/profile', label: 'Profil', icon: User },
  ];
  return <nav className="mobile-nav md:hidden" aria-label="Navigasi seluler">
    {links.map(({ href, label, icon: Icon }) => <Link href={href} key={href} aria-current={pathname === href || (href === '/requests' && pathname.startsWith('/requests/')) ? 'page' : undefined}>
      <Icon className="h-5 w-5" aria-hidden />{label}
    </Link>)}
  </nav>;
}
