'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from './icons';

export function RailArrows({ title }: { title: string }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(true);

  const getRail = useCallback(() => {
    return wrapRef.current?.parentElement?.querySelector('.watch-rail') as HTMLDivElement | null;
  }, []);

  const syncScrollState = useCallback(() => {
    const rail = getRail();
    if (!rail) return;
    const { scrollLeft, scrollWidth, clientWidth } = rail;
    setCanPrev(scrollLeft > 4);
    setCanNext(scrollLeft + clientWidth < scrollWidth - 4);
  }, [getRail]);

  useEffect(() => {
    const rail = getRail();
    if (!rail) return;
    const initialSync = window.requestAnimationFrame(syncScrollState);
    rail.addEventListener('scroll', syncScrollState, { passive: true });
    window.addEventListener('resize', syncScrollState, { passive: true });
    return () => {
      window.cancelAnimationFrame(initialSync);
      rail.removeEventListener('scroll', syncScrollState);
      window.removeEventListener('resize', syncScrollState);
    };
  }, [getRail, syncScrollState]);

  const scrollRail = (direction: -1 | 1) => {
    const rail = getRail();
    if (!rail) return;
    const step = Math.max(280, Math.round(rail.clientWidth * 0.8));
    rail.scrollBy({ left: direction * step, behavior: 'smooth' });
  };

  return (
    <div ref={wrapRef} style={{ display: 'contents' }}>
      <button
        type="button"
        className="rail-arrow rail-arrow-prev"
        aria-label={`Scroll ${title} backwards`}
        disabled={!canPrev}
        data-visible={canPrev ? 'true' : 'false'}
        onClick={() => scrollRail(-1)}
      >
        <ChevronLeftIcon size={26} />
      </button>
      <button
        type="button"
        className="rail-arrow rail-arrow-next"
        aria-label={`Scroll ${title} forwards`}
        disabled={!canNext}
        data-visible={canNext ? 'true' : 'false'}
        onClick={() => scrollRail(1)}
      >
        <ChevronRightIcon size={26} />
      </button>
    </div>
  );
}
