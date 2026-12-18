import posterColors from '@/data/posterColors.json';
import { DeferredPicture } from './DeferredPicture';

function isSafeImageUrl(raw: string | null | undefined): raw is string {
  if (!raw) return false;
  if (raw.startsWith('/') && !raw.startsWith('//')) return true;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

interface StaticMediaImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  width?: number;
  height?: number;
  loading?: 'lazy' | 'eager';
  fetchPriority?: 'high' | 'low' | 'auto';
  srcSet?: string;
  mobileSrc?: string;
  sizes?: string;
  label?: string;
  decorative?: boolean;
  ratio?: 'poster' | 'backdrop' | 'square' | 'wide';
}

function initials(value: string): string {
  const parts = value
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'FA';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function StaticFallback({
  alt,
  className,
  label,
  decorative,
  ratio = 'poster',
  placeholder = false,
  backgroundColor,
}: Pick<StaticMediaImageProps, 'alt' | 'className' | 'label' | 'decorative' | 'ratio'> & {
  placeholder?: boolean;
  backgroundColor?: string;
}) {
  const hidden = decorative || placeholder;
  return (
    <span
      className={`media-fallback media-fallback-${ratio}${className ? ` ${className}` : ''}`}
      role={hidden ? undefined : 'img'}
      aria-label={hidden ? undefined : alt}
      aria-hidden={hidden || undefined}
      data-fallback={placeholder ? undefined : 'true'}
      data-placeholder={placeholder ? 'true' : undefined}
      style={backgroundColor ? { background: backgroundColor } : undefined}
    >
      {ratio === 'poster' && !decorative && (
        <svg
          width="28"
          height="28"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          style={{ opacity: 0.45 }}
        >
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <path d="M7 3v18M17 3v18M3 7.5h4M3 12h18M3 16.5h4M17 7.5h4M17 16.5h4" />
        </svg>
      )}
      {ratio !== 'poster' && (!decorative || label) && (
        <span className="media-fallback-mark" aria-hidden="true">
          {initials(label || alt)}
        </span>
      )}
      {!decorative && label ? (
        <span className="media-fallback-label" aria-hidden="true">
          {label}
        </span>
      ) : null}
    </span>
  );
}

/**
 * Server-only aspect-locked image for static rails and grids.
 * Eliminates client JS hydration and keeps posterColors.json off the client bundle.
 */
export function StaticMediaImage({
  src,
  alt,
  className,
  width = 200,
  height = 300,
  loading = 'lazy',
  fetchPriority,
  srcSet,
  mobileSrc,
  sizes,
  label,
  decorative = false,
  ratio = 'poster',
}: StaticMediaImageProps) {
  const resolvedAlt = decorative ? '' : (alt.trim() || label?.trim() || 'Title artwork');
  if (!isSafeImageUrl(src)) {
    return (
      <StaticFallback
        alt={resolvedAlt}
        className={className}
        label={label}
        decorative={decorative}
        ratio={ratio}
      />
    );
  }

  const color = (posterColors as Record<string, string>)[src.split('/').at(-1) ?? ''];
  const useClientImg = ratio === 'poster' && !decorative;
  const img = (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={resolvedAlt}
      width={width}
      height={height}
      srcSet={srcSet}
      sizes={srcSet ? sizes : undefined}
      loading={loading}
      fetchPriority={fetchPriority ?? (loading === 'eager' ? 'high' : undefined)}
      decoding="async"
      className="media-frame-img"
      style={ratio === 'poster' ? { position: 'relative' } : undefined}
    />
  );

  return (
    <span
      style={color ? { backgroundColor: color } : undefined}
      className={`media-frame media-frame-${ratio}${className ? ` ${className}` : ''}`}
    >
      {useClientImg ? (
        <DeferredPicture
          src={src}
          alt={resolvedAlt}
          width={width}
          height={height}
          loading={loading}
          fetchPriority={fetchPriority}
          srcSet={srcSet}
          mobileSrc={mobileSrc}
          sizes={sizes}
        />
      ) : mobileSrc ? (
        <picture>
          <source media="(max-width: 640px)" srcSet={mobileSrc} />
          {img}
        </picture>
      ) : (
        img
      )}
    </span>
  );
}
