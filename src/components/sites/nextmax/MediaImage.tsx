'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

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

type LoadStatus = 'loading' | 'loaded' | 'failed';

const DEFAULT_DIMENSIONS: Record<NonNullable<MediaImageProps['ratio']>, { width: number; height: number }> = {
  poster: { width: 200, height: 300 },
  backdrop: { width: 640, height: 360 },
  wide: { width: 640, height: 360 },
  square: { width: 64, height: 64 },
};

export function isSafeImageUrl(raw: string | null | undefined): raw is string {
  if (!raw) return false;
  if (raw.startsWith('/') && !raw.startsWith('//')) return true;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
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

function MediaFallback({
  alt,
  className,
  label,
  decorative,
  ratio,
}: Pick<MediaImageProps, 'alt' | 'className' | 'label' | 'decorative' | 'ratio'>) {
  return (
    <span
      className={`media-fallback media-fallback-${ratio ?? 'poster'}${className ? ` ${className}` : ''}`}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : alt}
      aria-hidden={decorative ? true : undefined}
      data-fallback="true"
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
      {(!decorative || label) && (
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

function MediaImageContent({
  src,
  alt,
  className,
  width,
  height,
  loading = 'lazy',
  label,
  decorative = false,
  ratio = 'poster',
}: MediaImageProps & { src: string }) {
  const [status, setStatus] = useState<LoadStatus>('loading');
  const imgRef = useRef<HTMLImageElement>(null);

  const syncComplete = useCallback((img: HTMLImageElement | null) => {
    if (!img || !img.complete) return;
    setStatus(img.naturalWidth > 0 ? 'loaded' : 'failed');
  }, []);

  useEffect(() => {
    syncComplete(imgRef.current);
  }, [syncComplete]);

  if (status === 'failed') {
    return (
      <MediaFallback
        alt={alt}
        className={className}
        label={label}
        decorative={decorative}
        ratio={ratio}
      />
    );
  }

  const fallbackDims = DEFAULT_DIMENSIONS[ratio];
  const imgWidth = width ?? fallbackDims.width;
  const imgHeight = height ?? fallbackDims.height;

  return (
    <span
      className={`media-frame media-frame-${ratio}${className ? ` ${className}` : ''}`}
      data-state={status}
    >
      {status === 'loading' && (
        <span className="media-shimmer skeleton" aria-hidden="true" />
      )}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={imgRef}
        src={src}
        alt={decorative ? '' : alt}
        width={imgWidth}
        height={imgHeight}
        loading={loading}
        fetchPriority={loading === 'eager' ? 'high' : undefined}
        decoding="async"
        className="media-frame-img"
        onLoad={(event) =>
          setStatus(event.currentTarget.naturalWidth > 0 ? 'loaded' : 'failed')
        }
        onError={() => setStatus('failed')}
      />
    </span>
  );
}

/**
 * Single poster/backdrop renderer with an aspect-locked shimmer placeholder on
 * first paint and a branded fallback tile if the artwork is missing or blocked.
 */
export function MediaImage(props: MediaImageProps) {
  if (!isSafeImageUrl(props.src)) {
    return (
      <MediaFallback
        alt={props.alt}
        className={props.className}
        label={props.label}
        decorative={props.decorative}
        ratio={props.ratio}
      />
    );
  }

  return <MediaImageContent key={props.src} {...props} src={props.src} />;
}
