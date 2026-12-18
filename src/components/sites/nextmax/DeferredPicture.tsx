'use client';

import { useCallback, useState } from 'react';

interface DeferredPictureProps {
  src: string;
  alt: string;
  width: number;
  height: number;
  loading?: 'lazy' | 'eager';
  fetchPriority?: 'high' | 'low' | 'auto';
  srcSet?: string;
  mobileSrc?: string;
  sizes?: string;
}

/**
 * Renders a poster image immediately with native loading and swaps to a clean
 * filmstrip fallback if the artwork fails to load.
 */
export function DeferredPicture({
  src,
  alt,
  width,
  height,
  loading = 'lazy',
  fetchPriority,
  srcSet,
  mobileSrc,
  sizes,
}: DeferredPictureProps) {
  const [failed, setFailed] = useState(false);
  const resolvedAlt = alt.trim() || 'Title poster';

  // Hydration may attach after the browser has already reported a broken image.
  const checkFailure = useCallback((img: HTMLImageElement | null) => {
    if (img?.complete && img.naturalWidth === 0) setFailed(true);
  }, []);

  if (failed) {
    return (
      <span
        className="media-fallback media-fallback-poster"
        role="img"
        aria-label={resolvedAlt}
        data-fallback="true"
      >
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
        {resolvedAlt !== 'Title poster' && (
          <span className="media-fallback-label" aria-hidden="true">
            {resolvedAlt}
          </span>
        )}
      </span>
    );
  }

  const img = (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={checkFailure}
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
      style={{ position: 'relative' }}
      onError={() => setFailed(true)}
    />
  );

  return mobileSrc ? (
    <picture>
      <source media="(max-width: 640px)" srcSet={mobileSrc} />
      {img}
    </picture>
  ) : (
    img
  );
}
