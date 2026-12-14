import Link from 'next/link';
import type { ShelfSection } from '@/types/nextmax';
import { rankedPosterSources } from '@/lib/rankedPoster';
import { getCardDateLabel, isUpcomingItem } from '@/lib/titleAvailability';
import { AvailabilityBadge } from './AvailabilityBadge';
import { RailArrows } from './RailArrows';
import { StaticMediaImage } from './StaticMediaImage';
import { TitleCardLink } from './TitleCardLink';
import { cardRatingLabel } from './ratingLabel';

interface StaticWatchShelfProps {
  section: ShelfSection;
  isFirst?: boolean;
  note?: string;
}

export function StaticWatchShelf({ section, isFirst = false, note }: StaticWatchShelfProps) {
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
        <Link prefetch={false} href={section.moreHref} className="watch-shelf-more">
          {section.moreLabel}
        </Link>
      </div>

      <div className="watch-rail-wrap">
        <RailArrows title={section.title} />

        <div className="watch-rail">
          {section.items.map((item, index) => {
            const rank = section.ranked ? index + 1 : undefined;
            const kindLabel =
              item.type === 'tv' && item.id === 111110
                ? 'Live Action'
                : item.type === 'tv'
                  ? 'TV Show'
                  : 'Movie';
            const metaParts = [
              kindLabel,
              !isUpcomingItem(item) && item.certification,
              getCardDateLabel(item),
              cardRatingLabel(item),
            ].filter(Boolean);
            const poster = rankedPosterSources(item.posterPath);

            return (
              <article
                key={`${section.id}-${item.type}-${item.id}`}
                className={`watch-card${rank !== undefined ? ' watch-card-ranked' : ''}`}
              >
                {rank !== undefined && (
                  <span className="watch-rank" aria-hidden="true">
                    {rank}
                  </span>
                )}

                <TitleCardLink
                  item={item}
                  className="watch-poster"
                  aria-label={`Open ${item.title}`}
                  title={item.title}
                >
                  <StaticMediaImage
                    src={poster.src}
                    srcSet={poster.srcSet}
                    mobileSrc={poster.mobileSrc}
                    sizes="(max-width: 640px) 185px, 210px"
                    alt={item.title}
                    label={item.title}
                    width={200}
                    height={300}
                    loading="lazy"
                  />
                  <AvailabilityBadge item={item} className="availability-badge-card" />
                </TitleCardLink>

                <h3 className="watch-name">
                  <TitleCardLink item={item} className="watch-name-link">
                    {item.title}
                  </TitleCardLink>
                </h3>
                <p className="watch-meta">{metaParts.join(' · ')}</p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
