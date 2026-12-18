'use client';

import { cloneElement, useCallback, useEffect, useRef, useState } from 'react';
import { preload } from 'react-dom';
import posterColors from '@/data/posterColors.json';

type MediaImageProps = {
  src?: string | null;
  alt: string;
  className?: string;
  width?: number;
  height?: number;
  loading?: 'lazy' | 'eager';
  fetchPriority?: 'high' | 'low' | 'auto';
  webpSrcSet?: string;
  lazyStrategy?: 'near-viewport' | 'native';
  /** Responsive candidates for the <img> itself (JPEG/PNG posters). */
  srcSet?: string;
  /** Explicit w185-class mobile source so high-DPR phones don't fetch 342w. */
  mobileSrc?: string;
  /** Explicit compressed mobile WebP source (e.g., 480w hero backdrop). */
  mobileWebpSrcSet?: string;
  sizes?: string;
  /** Shown inside the fallback tile when the artwork is missing or broken. */
  label?: string;
  /** Fallbacks that are decorative rather than descriptive. */
  decorative?: boolean;
  ratio?: 'poster' | 'backdrop' | 'square' | 'wide';
};

const TRANSPARENT_POSTER = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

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
  ratio = 'poster',
}: Pick<MediaImageProps, 'alt' | 'className' | 'label' | 'decorative' | 'ratio'>) {
  const hidden = decorative;
  return (
    <span
      className={`media-fallback media-fallback-${ratio}${className ? ` ${className}` : ''}`}
      role={hidden ? undefined : 'img'}
      aria-label={hidden ? undefined : alt}
      aria-hidden={hidden || undefined}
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
      {ratio === 'square' && !decorative && (
        <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true" style={{ opacity: 0.65 }}>
          <path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z" />
        </svg>
      )}
      {ratio !== 'poster' && ratio !== 'square' && (!decorative || label) && (
        <span className="media-fallback-mark" aria-hidden="true">
          {initials(label || alt)}
        </span>
      )}
      {!decorative && label && ratio !== 'square' ? (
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
  fetchPriority = loading === 'eager' ? 'high' : undefined,
  webpSrcSet,
  lazyStrategy = 'native',
  srcSet,
  mobileSrc,
  mobileWebpSrcSet,
  sizes,
  label,
  decorative = false,
  ratio = 'poster',
}: MediaImageProps & { src: string }) {
  const [failed, setFailed] = useState(false);
  const frame = useRef<HTMLSpanElement>(null);
  const [nearViewport, setNearViewport] = useState(false);
  const resolvedAlt = decorative ? '' : (alt.trim() || label?.trim() || 'Title artwork');
  const defer = ratio === 'poster' && loading === 'lazy' && lazyStrategy === 'near-viewport';
  useEffect(() => {
    if (!defer || nearViewport || !frame.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setNearViewport(true);
    }, { rootMargin: '32px 80px' });
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, [defer, nearViewport]);
  // Hydration may attach after the browser has already reported a broken image.
  const checkFailure = useCallback((img: HTMLImageElement | null) => {
    if (img?.complete && img.naturalWidth === 0) setFailed(true);
  }, []);

  if (failed) {
    return (
      <MediaFallback
        alt={resolvedAlt}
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

  if (fetchPriority === 'high') {
    // Start the above-the-fold posters before the browser finishes parsing the
    // grid, so the first row paints without a round trip per card.
    const isMobileNarrow = typeof window !== 'undefined' && window.innerWidth <= 640;
    if (isMobileNarrow && (mobileWebpSrcSet || mobileSrc)) {
      preload(mobileWebpSrcSet || mobileSrc!, {
        as: 'image',
        type: mobileWebpSrcSet ? 'image/webp' : undefined,
        fetchPriority,
      });
    } else {
      preload(src, webpSrcSet
        ? {
            as: 'image',
            type: 'image/webp',
            imageSrcSet: webpSrcSet,
            imageSizes: sizes,
            fetchPriority,
          }
        : {
            as: 'image',
            imageSrcSet: srcSet,
            imageSizes: srcSet ? sizes : undefined,
            fetchPriority,
          });
    }
  }

  const color = ratio === 'poster' ? (posterColors as Record<string, string>)[src.split('/').at(-1) ?? ''] : undefined;
  const image = (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={checkFailure}
      src={src}
      alt={resolvedAlt}
      width={imgWidth}
      height={imgHeight}
      srcSet={srcSet}
      sizes={srcSet ? sizes : undefined}
      loading={loading}
      fetchPriority={fetchPriority}
      decoding="async"
      className="media-frame-img"
      style={ratio === 'poster' ? { position: 'relative' } : undefined}
      onError={() => setFailed(true)}
    />
  );

  return (
    <span
      ref={frame}
      style={color ? { backgroundColor: color } : undefined}
      className={`media-frame media-frame-${ratio}${className ? ` ${className}` : ''}`}
    >
      {defer && !nearViewport && cloneElement(image, {
        // Keep the poster element and its fallback URL in the HTML without triggering
        // Chromium's long native lazy-loading lookahead.
        srcSet: TRANSPARENT_POSTER,
        sizes: undefined,
        alt: '',
        style: { position: 'absolute', inset: 0 },
      })}
      {(!defer || nearViewport) && (webpSrcSet || mobileSrc || mobileWebpSrcSet ? (
        <picture>
          {mobileWebpSrcSet && (
            <source media="(max-width: 640px)" type="image/webp" srcSet={mobileWebpSrcSet} />
          )}
          {mobileSrc && (
            <source media="(max-width: 640px)" srcSet={mobileSrc} />
          )}
          {webpSrcSet && (
            <source type="image/webp" srcSet={webpSrcSet} sizes={sizes} />
          )}
          {image}
        </picture>
      ) : image)}
      {defer && <noscript>{image}</noscript>}
    </span>
  );
}

/**
 * Aspect-locked artwork with a server-rendered placeholder behind each poster.
 * The browser can paint the image on top as soon as it is ready, before hydration.
 */
export function MediaImage(props: MediaImageProps) {
  const resolvedAlt = props.decorative ? '' : (props.alt.trim() || props.label?.trim() || 'Title artwork');
  if (!isSafeImageUrl(props.src)) {
    return (
      <MediaFallback
        alt={resolvedAlt}
        className={props.className}
        label={props.label}
        decorative={props.decorative}
        ratio={props.ratio}
      />
    );
  }

  return <MediaImageContent key={props.src} {...props} alt={resolvedAlt} src={props.src} />;
}
