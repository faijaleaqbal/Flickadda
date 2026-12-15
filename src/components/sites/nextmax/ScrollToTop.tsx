'use client';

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
    if (previousPath.current === pathname) return;
    previousPath.current = pathname;
    if (!window.location.hash) window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname]);
  return null;
}
