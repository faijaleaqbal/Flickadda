'use client';

import { isWatchPath } from '@/lib/securityHeaders';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

/**
 * Every route change lands at the top of the new page. Opening a title from a
 * scrolled homepage or catalogue grid used to leave the browser wherever the
 * grid was, because no scroll reset ran between segments.
 */
export function ScrollToTop() {
  const pathname = usePathname();
  const previousPath = useRef(pathname);
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!(anchor instanceof HTMLAnchorElement) || anchor.download || (anchor.target && anchor.target !== '_self')) return;
      const target = new URL(anchor.href);
      if (target.origin !== location.origin || isWatchPath(target.pathname) === isWatchPath(location.pathname)) return;
      event.preventDefault();
      location.assign(target.href);
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);
  useEffect(() => {
    if (previousPath.current === pathname) return;
    if (isWatchPath(previousPath.current) !== isWatchPath(pathname)) {
      location.reload();
      return;
    }
    previousPath.current = pathname;
    if (!window.location.hash) window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname]);
  return null;
}
