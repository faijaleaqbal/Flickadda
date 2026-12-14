'use client';

import { useEffect, useRef, useState } from 'react';

interface DeferredPictureProps {
  src: string;
  alt: string;
  width: number;
  height: number;
  srcSet?: string;
  mobileSrc?: string;
  sizes?: string;
}

/**
 * Mounts the <img> only when within 200px of the viewport so Chromium's
 * generous native lazy-load margin doesn't prefetch offscreen rails on 4G.
 */
export function DeferredPicture({
  src,
  alt,
  width,
  height,
  srcSet,
  mobileSrc,
  sizes,
}: DeferredPictureProps) {
  const anchorRef = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (visible || !anchorRef.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '200px 80px' }
    );
    observer.observe(anchorRef.current);
    return () => observer.disconnect();
  }, [visible]);

  if (!visible) {
    return <span ref={anchorRef} aria-hidden="true" style={{ position: 'absolute', inset: 0 }} />;
  }

  const img = (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      width={width}
      height={height}
      srcSet={srcSet}
      sizes={srcSet ? sizes : undefined}
      loading="lazy"
      decoding="async"
      className="media-frame-img"
      style={{ position: 'relative' }}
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
