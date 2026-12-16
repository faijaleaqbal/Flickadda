'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import type { WatchProgress } from '@/types/nextmax';
import { hasLegacyCatalogueId } from '@/lib/legacyCatalogue';
import { getWatchTitleMeta } from '@/lib/profileStorage';
import { rankedPosterSources } from '@/lib/rankedPoster';
import { MediaImage } from './MediaImage';
import { PlayArrowIcon, TrashIcon } from './icons';
import { useProfile } from './ProfileProvider';
import { useSavedTitle } from './useSavedTitle';

function resumeHref(entry: WatchProgress): string {
  const base = `/watch/${entry.type}/${entry.id}`;
  if (
    entry.type === 'tv' &&
    typeof entry.season === 'number' &&
    Number.isSafeInteger(entry.season) &&
    entry.season > 0 &&
    typeof entry.episode === 'number' &&
    Number.isSafeInteger(entry.episode) &&
    entry.episode > 0
  ) {
    return `${base}?season=${entry.season}&episode=${entry.episode}`;
  }
  return base;
}

function remainingLabel(entry: WatchProgress): string {
  const remaining = Math.max(0, entry.durationSeconds - entry.positionSeconds);
  const minutes = Math.round(remaining / 60);
  if (remaining <= 0) return 'Finished';
  if (minutes <= 1) return 'Under a minute left';
  return `${minutes} min left`;
}

function episodeLabel(entry: WatchProgress): string | null {
  if (entry.type !== 'tv' || entry.season === undefined || entry.episode === undefined) return null;
  return `S${entry.season} E${entry.episode}`;
}

export function ContinueWatching({
  limit = 12,
  showEmpty = false,
  heading = 'Continue watching',
}: {
  limit?: number;
  showEmpty?: boolean;
  heading?: string;
}) {
  const { isGuestAccount, watchProgress, removeProgress } = useProfile();

  const entries = useMemo(() => {
    return Object.values(watchProgress ?? {})
      .filter(
        (entry) =>
          Boolean(entry) &&
          typeof entry.key === 'string' &&
          (entry.type === 'movie' || entry.type === 'tv') &&
          Number.isSafeInteger(entry.id) &&
          entry.id > 0 &&
          Number.isFinite(entry.progressRatio) &&
          entry.positionSeconds > 0 &&
          entry.progressRatio > 0 &&
          entry.progressRatio < 0.98
      )
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, limit);
  }, [watchProgress, limit]);

  if (entries.length === 0) {
    if (!showEmpty) return null;
    return (
      <section className="watch-shelf" aria-labelledby="continue-empty-title">
        <div className="watch-shelf-head">
          <h2 id="continue-empty-title">{heading}</h2>
        </div>
        <p className="continue-empty">
          Nothing in progress yet. Start a title and your resume point is saved in this browser.
        </p>
      </section>
    );
  }

  return (
    <section className="watch-shelf" aria-labelledby="continue-title">
      <div className="watch-shelf-head">
        <h2 id="continue-title">{heading}</h2>
        <span className="watch-shelf-more">
          {isGuestAccount ? 'Saved in this browser · kept 30 days' : 'Saved to your profile'}
        </span>
      </div>

      <div className="continue-rail">
        {entries.map(entry => (
          <ContinueCard key={entry.key} entry={entry} onRemove={() => removeProgress(entry.key)} />
        ))}
      </div>
    </section>
  );
}

function ContinueCard({ entry, onRemove }: { entry: WatchProgress; onRemove: () => void }) {
  const unresolved = hasLegacyCatalogueId(entry.type, entry.id);
  const cachedMeta = unresolved ? null : getWatchTitleMeta(entry.type, entry.id);
  const item = useSavedTitle(
    unresolved ? undefined : entry.type,
    entry.id,
    Boolean(cachedMeta?.title && cachedMeta?.posterPath)
  );
  const title = item?.title ?? cachedMeta?.title ?? (unresolved ? 'Unavailable title' : 'Loading title…');
  const posterSource = rankedPosterSources(item?.posterPath ?? cachedMeta?.posterPath);
  const percent = Math.min(99, Math.max(1, Math.round(entry.progressRatio * 100)));
  const episode = episodeLabel(entry);
  const poster = (
    <>
      <MediaImage
        src={posterSource.src}
        srcSet={posterSource.srcSet}
        mobileSrc={posterSource.mobileSrc}
        sizes="(max-width: 640px) 42vw, 200px"
        loading="eager"
        alt={title}
        label={title}
        width={200}
        height={300}
      />
      <span className="watch-progress-track" aria-hidden="true">
        <span className="watch-progress-bar" style={{ width: `${percent}%` }} />
      </span>
    </>
  );

  return (
    <article className="continue-card">
      {unresolved ? (
        <div className="watch-poster continue-poster">{poster}</div>
      ) : (
        <Link href={resumeHref(entry)} className="watch-poster continue-poster"
          aria-label={`Resume ${title}${episode ? `, ${episode}` : ''}`}>
          {poster}
          <span className="continue-play" aria-hidden="true"><PlayArrowIcon size={22} /></span>
        </Link>
      )}

      <h3 className="watch-name">{title}</h3>
      <p className="watch-meta">
        {[episode, `${percent}%`, remainingLabel(entry)].filter(Boolean).join(' · ')}
      </p>

      <button
        type="button"
        className="continue-remove"
        aria-label={`Remove ${title} from Continue watching`}
        onClick={onRemove}
      >
        <TrashIcon size={14} />
        <span>Remove</span>
      </button>
    </article>
  );
}
