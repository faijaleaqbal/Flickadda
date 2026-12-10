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
        width={width}
        height={height}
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
  if (!props.src) {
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
