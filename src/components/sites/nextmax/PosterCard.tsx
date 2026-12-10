'use client';

import type { MediaItem } from '@/types/nextmax';
import { TitleCardLink } from './TitleCardLink';
import { useProfile } from './ProfileProvider';

interface PosterCardProps {
  item: MediaItem;
  rank?: number;
  contextLabel?: string;
  onOpen?: (item: MediaItem) => void;
}

export function PosterCard({
  item,
  rank,
  contextLabel,
  onOpen,
}: PosterCardProps) {
  const { openTitleModal, getProgressForTitle, setAmbientColor } = useProfile();

  const progress = getProgressForTitle(item.type, item.id);
  const progressPct =
    progress && progress.progressRatio > 0.02
      ? Math.min(100, Math.round(progress.progressRatio * 100))
      : 0;

  const kindLabel =
    contextLabel ??
    (item.isAnime ? 'Anime' : item.type === 'tv' ? 'TV Show' : 'Movie');

  const metaParts = [
    kindLabel,
    item.certification || null,
    item.year ? String(item.year) : null,
    item.rating !== null && item.rating > 0
      ? `★ ${item.rating.toFixed(1)}`
      : null,
  ].filter(Boolean);

  const handleOpen = () => {
    if (onOpen) {
      onOpen(item);
      return;
    }
    openTitleModal({
      id: item.id,
      type: item.type,
      initial: item,
    });
  };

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
        onOpen={handleOpen}
      >
        <img
          src={item.posterPath || '/assets/brand/flickadda-mark.svg'}
          alt={item.title}
          loading="lazy"
          width={200}
          height={300}
        />
        {progressPct > 0 && (
          <span className="watch-progress-track" aria-hidden="true">
            <span
              className="watch-progress-bar"
              style={{ width: `${progressPct}%` }}
            />
          </span>
        )}
      </TitleCardLink>

      <h3 className="watch-name">{item.title}</h3>
      <p className="watch-meta">{metaParts.join(' · ')}</p>
    </article>
  );
}
