'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ShelfSection } from '@/types/nextmax';
import { ChevronLeftIcon, ChevronRightIcon } from './icons';
import { PosterCard } from './PosterCard';

interface WatchShelfProps {
  section: ShelfSection;
  isFirst?: boolean;
  note?: string;
}

export function WatchShelf({ section, isFirst = false, note }: WatchShelfProps) {
  const railRef = useRef<HTMLDivElement>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(true);

  const syncScrollState = useCallback(() => {
    const rail = railRef.current;
    if (!rail) return;
    const { scrollLeft, scrollWidth, clientWidth } = rail;
    setCanPrev(scrollLeft > 4);
    setCanNext(scrollLeft + clientWidth < scrollWidth - 4);
  }, []);

  useEffect(() => {
    syncScrollState();
    window.addEventListener('resize', syncScrollState, { passive: true });
    return () => window.removeEventListener('resize', syncScrollState);
  }, [syncScrollState, section.items.length]);

  const scrollRail = (direction: -1 | 1) => {
    const rail = railRef.current;
    if (!rail) return;
    const step = Math.max(280, Math.round(rail.clientWidth * 0.8));
    rail.scrollBy({ left: direction * step, behavior: 'smooth' });
  };

  if (section.items.length === 0) return null;

  return (
    <section
      className={`watch-shelf${isFirst ? ' watch-shelf-first' : ''}`}
      aria-labelledby={`shelf-${section.id}`}
      data-ranked={section.ranked ? 'true' : undefined}
    >
      <div className="watch-shelf-head">
        <div className="watch-shelf-heading">
          <h2 id={`shelf-${section.id}`}>{section.title}</h2>
          {note && <p className="watch-shelf-note">{note}</p>}
        </div>
        <Link href={section.moreHref} className="watch-shelf-more">
          {section.moreLabel}
        </Link>
      </div>

      <div className="watch-rail-wrap">
        <button
          type="button"
          className="rail-arrow rail-arrow-prev"
          aria-label={`Scroll ${section.title} backwards`}
          disabled={!canPrev}
          data-visible={canPrev ? 'true' : 'false'}
          onClick={() => scrollRail(-1)}
        >
          <ChevronLeftIcon size={26} />
        </button>

        <div ref={railRef} className="watch-rail" onScroll={syncScrollState}>
          {section.items.map((item, index) => (
            <PosterCard
              key={`${section.id}-${item.type}-${item.id}`}
              item={item}
              rank={section.ranked ? index + 1 : undefined}
              loading={isFirst && index < 7 ? 'eager' : 'lazy'}
            />
          ))}
        </div>

        <button
          type="button"
          className="rail-arrow rail-arrow-next"
          aria-label={`Scroll ${section.title} forwards`}
          disabled={!canNext}
          data-visible={canNext ? 'true' : 'false'}
          onClick={() => scrollRail(1)}
        >
          <ChevronRightIcon size={26} />
        </button>
      </div>
    </section>
  );
}
