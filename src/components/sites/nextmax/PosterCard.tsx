'use client';

import type { MediaItem } from '@/types/nextmax';
import { rankedPosterSources } from '@/lib/rankedPoster';
import { getCardDateLabel, isUpcomingItem } from '@/lib/titleAvailability';
import { AvailabilityBadge } from './AvailabilityBadge';
import { AddIcon, CheckIcon } from './icons';
import { MediaImage } from './MediaImage';
import { cardRatingLabel } from './ratingLabel';
import { TitleCardLink } from './TitleCardLink';
import { useProfile } from './ProfileProvider';

interface PosterCardProps {
  item: MediaItem;
  rank?: number;
  contextLabel?: string;
  loading?: 'lazy' | 'eager';
}

export function PosterCard({ item, rank, contextLabel, loading = 'lazy' }: PosterCardProps) {
  const { authState, getProgressForTitle, isLiked, setAmbientColor, toggleLike } = useProfile();

  const liked = authState !== 'signed-out' && isLiked(item.id, item.type);
  const progress = getProgressForTitle(item.type, item.id);
  const progressPct =
    progress && progress.progressRatio > 0.02
      ? Math.min(100, Math.round(progress.progressRatio * 100))
      : 0;

  const kindLabel =
    contextLabel ??
    (item.type === 'tv' && item.id === 111110
      ? 'Live Action'
      : item.type === 'tv'
        ? 'TV Show'
        : 'Movie');

  const metaParts = [
    kindLabel,
    !isUpcomingItem(item) && item.certification,
    getCardDateLabel(item),
    cardRatingLabel(item),
  ].filter(Boolean);

  const poster = rankedPosterSources(item.posterPath);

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
          src={poster.src}
          srcSet={poster.srcSet}
          mobileSrc={poster.mobileSrc}
          sizes="(max-width: 640px) 185px, 210px"
          alt={item.title ? `${item.title} poster` : 'Title poster'}
          label={item.title}
          width={200}
          height={300}
          loading={loading}
        />
        <AvailabilityBadge item={item} className="availability-badge-card" />
        {progressPct > 0 && (
          <span className="watch-progress-track" aria-hidden="true">
            <span className="watch-progress-bar" style={{ width: `${progressPct}%` }} />
          </span>
        )}
      </TitleCardLink>

      {authState !== 'signed-out' && (
        <button
          type="button"
          className="poster-mylist-btn"
          aria-pressed={liked}
          aria-label={liked ? `Remove ${item.title} from My List` : `Add ${item.title} to My List`}
          title={liked ? 'Remove from My List' : 'Add to My List'}
          onClick={() =>
            toggleLike({
              id: item.id,
              type: item.type,
              title: item.title,
              posterPath: item.posterPath,
              backdropPath: item.backdropPath,
              year: item.year,
              rating: item.rating,
            })
          }
        >
          {liked ? <CheckIcon size={16} /> : <AddIcon size={16} />}
        </button>
      )}

      <h3 className="watch-name">
        <TitleCardLink item={item} className="watch-name-link">
          {item.title}
        </TitleCardLink>
      </h3>
      <p className="watch-meta">{metaParts.join(' · ')}</p>
    </article>
  );
}
