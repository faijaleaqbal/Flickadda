'use client';

import { useState } from 'react';

type MediaImageProps = {
  src?: string | null;
  alt: string;
  className?: string;
  width?: number;
  height?: number;
  loading?: 'lazy' | 'eager';
  /** Shown inside the fallback tile when the artwork is missing or broken. */
  label?: string;
  /** Fallbacks that are decorative rather than descriptive. */
  decorative?: boolean;
  ratio?: 'poster' | 'backdrop' | 'square' | 'wide';
};

function initials(value: string): string {
  const parts = value
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'FA';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

/**
 * Single poster/backdrop renderer with a branded fallback tile so a missing or
 * broken remote image never leaves an empty hole in a card or hero.
 */
export function MediaImage({
  src,
  alt,
  className,
  width,
  height,
  loading = 'lazy',
  label,
  decorative = false,
  ratio = 'poster',
}: MediaImageProps) {
  const [failed, setFailed] = useState(!src);

  if (failed) {
    return (
      <span
        className={`media-fallback media-fallback-${ratio}${className ? ` ${className}` : ''}`}
        role={decorative ? undefined : 'img'}
        aria-label={decorative ? undefined : alt}
        aria-hidden={decorative ? true : undefined}
        data-fallback="true"
      >
        <span className="media-fallback-mark" aria-hidden="true">
          {initials(label || alt)}
        </span>
        {!decorative && label ? (
          <span className="media-fallback-label" aria-hidden="true">
            {label}
          </span>
        ) : null}
      </span>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src ?? undefined}
      alt={decorative ? '' : alt}
      className={className}
      width={width}
      height={height}
      loading={loading}
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}
