'use client';

import Link from 'next/link';
import { type CSSProperties, useCallback, useEffect, useRef, useState } from 'react';
import type { MediaItem } from '@/types/nextmax';
import { FavoriteIcon, InfoIcon, PlayArrowIcon } from './icons';
import { isSafeImageUrl, MediaImage } from './MediaImage';
import { useProfile } from './ProfileProvider';
import { rankedPosterSources } from '@/lib/rankedPoster';
import { formatRatingLabel } from './ratingLabel';

export interface HomeHeroSlide {
  item: MediaItem;
  upcoming: boolean;
  dateLabel: string;
  ratingLabel: string | null;
  watchHref: string;
  detailHref: string;
  logoDimensions?: { width: number; height: number };
  backdropWebpSrcSet?: string;
}

interface HeroCarouselProps {
  slides: HomeHeroSlide[];
}

function formatRuntime(minutes: number | null): string | null {
  if (!minutes || minutes <= 0) return null;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins}m`;
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

function HeroTitle({
  title,
  logoPath,
  logoDimensions,
  detailHref,
  isActive,
  eager,
}: {
  title: string;
  logoPath: string | null;
  logoDimensions?: HomeHeroSlide['logoDimensions'];
  detailHref: string;
  isActive: boolean;
  eager: boolean;
}) {
  const safeLogoUrl = isSafeImageUrl(logoPath) ? logoPath : null;
  const [logoStatus, setLogoStatus] = useState<'loading' | 'ready' | 'error'>(
    safeLogoUrl ? 'loading' : 'error'
  );
  const imgRef = useRef<HTMLImageElement>(null);

  const syncLogoComplete = useCallback((img: HTMLImageElement | null) => {
    if (!img || !img.complete) return;
    setLogoStatus(img.naturalWidth > 0 ? 'ready' : 'error');
  }, []);

  useEffect(() => {
    syncLogoComplete(imgRef.current);
  }, [syncLogoComplete]);

  const showLogoImg = Boolean(safeLogoUrl) && logoStatus !== 'error';
  const logoReady = showLogoImg && logoStatus === 'ready';

  /*
   * Keep the text title visible immediately on first paint (and as fallback if
   * the logo fails or images are blocked). Once the transparent logo loads,
   * swap visually to the logo while retaining the title text inside the link
   * so keyboard focus lands on the visible logo rather than a 1px hidden node.
   */
  return (
    <p
      className="home-hero-title"
      data-has-logo={logoReady ? 'true' : 'false'}
      data-logo-slot={showLogoImg ? 'true' : undefined}
      aria-hidden={isActive ? undefined : true}
    >
      <Link
        href={detailHref}
        className="home-hero-title-link"
        tabIndex={isActive ? 0 : -1}
      >
        {showLogoImg && safeLogoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            ref={imgRef}
            src={safeLogoUrl}
            alt=""
            aria-hidden="true"
            width={logoDimensions?.width}
            height={logoDimensions?.height}
            style={logoDimensions && !logoReady ? {
              width: logoDimensions.width,
              aspectRatio: `${logoDimensions.width} / ${logoDimensions.height}`,
            } : undefined}
            className={`home-hero-logo${logoReady ? '' : ' home-hero-logo-loading'}`}
            loading={eager ? 'eager' : 'lazy'}
            fetchPriority={eager ? 'auto' : 'low'}
            decoding="async"
            onLoad={(event) =>
              setLogoStatus(event.currentTarget.naturalWidth > 0 ? 'ready' : 'error')
            }
            onError={() => setLogoStatus('error')}
          />
        )}
        <span className={`home-hero-title-text${logoReady ? ' visually-hidden' : ''}`}>
          {title}
        </span>
      </Link>
    </p>
  );
}

export function HeroCarousel({ slides }: HeroCarouselProps) {
  const { isGuestAccount, setAmbientColor, openTitleModal, isLiked, toggleLike } = useProfile();
  const [carousel, setCarousel] = useState({ index: 0, loaded: new Set([0]) });
  const activeIndex = carousel.index;
  const [paused, setPaused] = useState(false);

  const safeSlides = Array.isArray(slides) ? slides : [];
  const safeIndex = safeSlides.length > 0 ? Math.min(activeIndex, safeSlides.length - 1) : 0;
  const selectSlide = (index: number) => {
    setCarousel((state) => ({ index, loaded: new Set([...state.loaded, index]) }));
  };
  const currentSlide = safeSlides[safeIndex];

  const ambientColor = currentSlide?.item.ambientColor;
  useEffect(() => {
    if (ambientColor) setAmbientColor(ambientColor);
  }, [ambientColor, setAmbientColor]);

  useEffect(() => {
    return () => {
      setAmbientColor('#7c3aed');
    };
  }, [setAmbientColor]);

  useEffect(() => {
    if (safeSlides.length <= 1 || paused) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const mobile = window.matchMedia('(max-width: 767px)');
    const connection = (navigator as Navigator & { connection?: {
      saveData?: boolean; effectiveType?: string; downlink?: number;
    } }).connection;
    const shouldPause = () =>
      document.visibilityState !== 'visible' ||
      mobile.matches ||
      motion.matches ||
      Boolean(connection?.saveData) ||
      /^(slow-2g|2g|3g)$/.test(connection?.effectiveType || '') ||
      (typeof connection?.downlink === 'number' && connection.downlink < 1);

    if (shouldPause()) return;
    const timer = window.setInterval(() => {
      if (shouldPause()) return;
      setCarousel(({ index, loaded }) => {
        const next = (index + 1) % safeSlides.length;
        return { index: next, loaded: new Set([...loaded, next]) };
      });
    }, 6000);

    return () => window.clearInterval(timer);
  }, [safeSlides.length, paused]);

  if (safeSlides.length === 0) return null;

  return (
    <section
      className="home-hero"
      aria-roledescription="carousel"
      aria-label="Featured titles"
      style={{ '--hero-ambient': currentSlide?.item.ambientColor || '#7c3aed' } as CSSProperties}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      <div className="hero-viewport">
        <div
          className="hero-track"
          style={{ transform: `translate3d(-${safeIndex * 100}%, 0, 0)` }}
        >
          {safeSlides.map((slide, index) => {
            const { item, upcoming, dateLabel, ratingLabel, detailHref, watchHref } = slide;
            const isHidden = index !== safeIndex;
            const eager = index === 0 || !isHidden;
            const loadArtwork = carousel.loaded.has(index) || !isHidden;
            const poster = rankedPosterSources(item.posterPath);
            const mobileBackdrop = slide.backdropWebpSrcSet
              ?.split(',')
              .map((s) => s.trim().split(/\s+/)[0])
              .find((u) => u.includes('-480.webp'));
            const runtimeLabel = upcoming ? null : formatRuntime(item.runtime);
            const effectiveRatingLabel = upcoming ? null : (ratingLabel ?? formatRatingLabel(item));
            const liked = isLiked(item.id, item.type);
            const slideKey = `${item.type}:${item.id}`;
            const mediaLabel = item.type === 'tv' ? 'Series' : 'Film';

            return (
              <div
                key={slideKey}
                className="hero-slide"
                aria-hidden={isHidden}
                data-active={isHidden ? 'false' : 'true'}
                style={{ '--slide-ambient': item.ambientColor || '#7c3aed' } as CSSProperties}
              >
                {loadArtwork && <MediaImage
                  src={item.backdropPath || item.posterPath}
                  alt=""
                  className="hero-backdrop"
                  decorative
                  ratio="wide"
                  loading={eager ? 'eager' : 'lazy'}
                  fetchPriority={index === 0 ? 'high' : isHidden ? 'low' : 'auto'}
                  webpSrcSet={slide.backdropWebpSrcSet}
                  mobileWebpSrcSet={mobileBackdrop}
                  sizes={slide.backdropWebpSrcSet ? '(max-width: 640px) 480px, 100vw' : undefined}
                />}

                <div className="home-hero-inner">
                  <Link
                    href={detailHref}
                    className="home-hero-poster"
                    aria-label={`Open ${item.title}`}
                    tabIndex={isHidden ? -1 : 0}
                  >
                    <MediaImage
                      src={loadArtwork ? poster.src : null}
                      srcSet={poster.srcSet}
                      mobileSrc={poster.mobileSrc}
                      sizes="(max-width: 640px) 185px, 210px"
                      alt={item.title ? `${item.title} poster` : 'Featured title poster'}
                      label={item.title}
                      width={320}
                      height={480}
                      loading={eager ? 'eager' : 'lazy'}
                      fetchPriority={eager ? 'auto' : 'low'}
                    />
                  </Link>

                  <div className="home-hero-copy">
                    <span className="home-hero-eyebrow">{upcoming ? 'UPCOMING' : 'FEATURED'}</span>

                    <HeroTitle
                      key={`${slideKey}:${item.logoPath ?? ''}`}
                      title={item.title}
                      logoPath={loadArtwork ? item.logoPath : null}
                      logoDimensions={slide.logoDimensions}
                      detailHref={detailHref}
                      isActive={!isHidden}
                      eager={eager}
                    />

                    <div className="home-hero-meta">
                      {effectiveRatingLabel && <span>{effectiveRatingLabel}</span>}
                      {!upcoming && item.certification && (
                        <b className="home-hero-cert">{item.certification}</b>
                      )}
                      {dateLabel && <span>{dateLabel}</span>}
                      {runtimeLabel && <span>{runtimeLabel}</span>}
                      <span>{mediaLabel}</span>
                    </div>

                    {item.overview && <p className="home-hero-lead">{item.overview}</p>}

                    <div className="home-hero-actions">
                      <Link
                        href={upcoming ? detailHref : watchHref}
                        className="hero-play"
                        tabIndex={isHidden ? -1 : 0}
                      >
                        {upcoming ? <InfoIcon size={20} /> : <PlayArrowIcon size={20} />}
                        <span>{upcoming ? 'View title' : 'Watch'}</span>
                      </Link>

                      <button
                        type="button"
                        className="hero-more-info"
                        tabIndex={isHidden ? -1 : 0}
                        onClick={() => openTitleModal({ id: item.id, type: item.type, initial: item })}
                      >
                        <InfoIcon size={20} />
                        <span>More info</span>
                      </button>

                      {!isGuestAccount && (
                        <button
                          type="button"
                          className="hero-more-info hero-like"
                          aria-label={liked ? 'Unlike ' + item.title : 'Like ' + item.title}
                          title={liked ? 'Unlike' : 'Like'}
                          aria-pressed={liked}
                          tabIndex={isHidden ? -1 : 0}
                          onClick={() =>
                            toggleLike({
                              id: item.id,
                              type: item.type,
                              title: item.title,
                              posterPath: item.posterPath,
                              backdropPath: item.backdropPath,
                              year: item.year,
                              rating: item.rating,
                            })
                          }
                        >
                          <FavoriteIcon filled={liked} size={20} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {safeSlides.length > 1 && (
        <div className="hero-controls">
          <div className="hero-dots" role="tablist" aria-label="Choose featured slide">
            {safeSlides.map(({ item }, index) => (
              <button
                key={`dot-${item.type}-${item.id}`}
                type="button"
                role="tab"
                className="hero-dot"
                aria-selected={index === safeIndex}
                aria-label={`Slide ${index + 1}: ${item.title}`}
                onClick={() => selectSlide(index)}
              />
            ))}
          </div>
          <span className="hero-counter">
            {safeIndex + 1} / {safeSlides.length}
          </span>
        </div>
      )}
    </section>
  );
}
