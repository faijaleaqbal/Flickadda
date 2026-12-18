import type { MediaItem } from '@/types/nextmax';
import { rankedPosterSources } from '@/lib/rankedPoster';
import { getCardDateLabel } from '@/lib/titleAvailability';
import { weightedRating } from '@/lib/ranking';
import { AvailabilityBadge } from './AvailabilityBadge';
import { StaticMediaImage } from './StaticMediaImage';
import { TitleCardLink } from './TitleCardLink';
import { cardRatingLabel, formatRatingLabel } from './ratingLabel';

function getBadgeLabel(item: MediaItem, forcedBadge?: string): string {
  if (forcedBadge) return forcedBadge;
  if (item.type === 'tv' && item.id === 111110) return 'LIVE ACTION';
  return item.type === 'tv' ? 'SERIES' : 'FILM';
}

export function PosterGridCard({
  item,
  badgeLabel,
  showWeighted = false,
  loading = 'lazy',
}: {
  item: MediaItem;
  badgeLabel?: string;
  showWeighted?: boolean;
  loading?: 'lazy' | 'eager';
}) {
  const badge = getBadgeLabel(item, badgeLabel);
  const ratingLabel = formatRatingLabel(item);
  const poster = rankedPosterSources(item.posterPath);
  const subParts = [
    badge,
    getCardDateLabel(item),
    cardRatingLabel(item),
    showWeighted && ratingLabel ? `Weighted ${weightedRating(item).toFixed(1)}` : null,
  ].filter(Boolean);

  return (
    <TitleCardLink
      item={item}
      className="poster"
      style={{ textAlign: 'left' }}
      title={item.title}
    >
      <div className="poster-media">
        <StaticMediaImage
          src={poster.src}
          srcSet={poster.srcSet}
          mobileSrc={poster.mobileSrc}
          sizes="(max-width: 640px) 185px, 200px"
          alt={item.title ? `${item.title} poster` : 'Title poster'}
          label={item.title}
          width={200}
          height={300}
          ratio="poster"
          loading={loading}
        />
        <span className="poster-badge">{badge}</span>
        <AvailabilityBadge item={item} className="availability-badge-card" />
      </div>
      <h2 className="poster-title">{item.title}</h2>
      <p className="poster-sub">{subParts.join(' · ')}</p>
    </TitleCardLink>
  );
}
