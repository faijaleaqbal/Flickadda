'use client';

import type { MediaItem } from '@/types/nextmax';
import { getDisplayRating, isUpcomingItem } from '@/lib/titleAvailability';
import { AvailabilityBadge } from './AvailabilityBadge';
import { MediaImage } from './MediaImage';
import { TitleCardLink } from './TitleCardLink';
import { useProfile } from './ProfileProvider';

interface PosterCardProps {
  item: MediaItem;
  rank?: number;
  contextLabel?: string;
}

export function PosterCard({ item, rank, contextLabel }: PosterCardProps) {
  const { getProgressForTitle, setAmbientColor } = useProfile();

  const progress = getProgressForTitle(item.type, item.id);
  const progressPct =
    progress && progress.progressRatio > 0.02
      ? Math.min(100, Math.round(progress.progressRatio * 100))
      : 0;

  const kindLabel =
    contextLabel ?? (item.isAnime ? 'Anime' : item.type === 'tv' ? 'TV Show' : 'Movie');

  const displayRating = getDisplayRating(item);
  const upcoming = isUpcomingItem(item);
  const metaParts = [
    kindLabel,
    item.certification || null,
    item.year ? String(item.year) : null,
    upcoming ? 'Upcoming' : displayRating !== null ? `★ ${displayRating.toFixed(1)}` : null,
  ].filter(Boolean);

  return (
    <article
      className={`watch-card${rank !== undefined ? ' watch-card-ranked' : ''}`}
      onMouseEnter={() => {
        if (item.ambientColor) setAmbientColor(item.ambientColor);
      }}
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
        <MediaImage
          src={item.posterPath}
          alt={item.title}
          label={item.title}
          width={200}
          height={300}
        />
        <AvailabilityBadge item={item} className="availability-badge-card" />
        {progressPct > 0 && (
          <span className="watch-progress-track" aria-hidden="true">
            <span className="watch-progress-bar" style={{ width: `${progressPct}%` }} />
          </span>
        )}
      </TitleCardLink>

      <h3 className="watch-name">
        <TitleCardLink item={item} className="watch-name-link">
          {item.title}
        </TitleCardLink>
      </h3>
      <p className="watch-meta">{metaParts.join(' · ')}</p>
    </article>
  );
}
