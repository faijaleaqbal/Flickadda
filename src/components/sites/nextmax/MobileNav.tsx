'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookmarkIcon, FilmIcon, HomeIcon, SearchIcon, TvIcon } from './icons';

const MOBILE_ITEMS = [
  { href: '/', label: 'Home', Icon: HomeIcon },
  { href: '/movies', label: 'Movies', Icon: FilmIcon },
  { href: '/shows', label: 'Shows', Icon: TvIcon },
  { href: '/search', label: 'Search', Icon: SearchIcon },
  { href: '/my-list', label: 'My List', Icon: BookmarkIcon },
] as const;

const HIDDEN_PREFIXES = ['/profiles', '/watch'];

function isMobileNavActive(href: string, pathname: string): boolean {
  if (href === '/') return pathname === '/';
  if (href === '/movies') {
    return (
      pathname === '/movies' ||
      pathname.startsWith('/movies/') ||
      pathname.startsWith('/movie/')
    );
  }
  if (href === '/shows') {
    return (
      pathname === '/shows' ||
      pathname.startsWith('/shows/') ||
      pathname.startsWith('/tv/')
    );
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Bottom tab bar for small screens. Hidden on the profile gate and on the
 * full-screen player, where a persistent bar would fight the UI.
 */
export function MobileNav() {
  const pathname = usePathname() ?? '/';

  if (HIDDEN_PREFIXES.some((prefix) => pathname.startsWith(prefix))) return null;

  return (
    <nav className="bottom-nav" aria-label="Primary mobile">
      {MOBILE_ITEMS.map(({ href, label, Icon }) => {
        const isActive = isMobileNavActive(href, pathname);
        return (
          <Link
            key={href}
            href={href}
            prefetch={false}
            className="bottom-nav-item"
            aria-current={isActive ? 'page' : undefined}
          >
            <Icon size={22} />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
