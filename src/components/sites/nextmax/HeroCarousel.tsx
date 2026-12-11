'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { MediaItem } from '@/types/nextmax';
import { FavoriteIcon, InfoIcon, PlayArrowIcon } from './icons';
import { isSafeImageUrl, MediaImage } from './MediaImage';
import { useProfile } from './ProfileProvider';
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
   * Keep the text H1 visible immediately on first paint (and as fallback if
   * the logo fails or images are blocked). Once the transparent logo loads,
   * swap visually to the logo while retaining the H1 text for assistive tech.
   */
  const titleInner = (
    <>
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
      <Link
        href={detailHref}
        className={`home-hero-title-text${logoReady ? ' visually-hidden' : ''}`}
        tabIndex={isActive ? 0 : -1}
      >
        {title}
      </Link>
    </>
  );

  // Exactly one H1 per page: only the active slide owns it.
  return isActive ? (
    <h1 className="home-hero-title" data-has-logo={logoReady ? 'true' : 'false'}>
      {titleInner}
    </h1>
  ) : (
    <p className="home-hero-title" aria-hidden="true">
      {titleInner}
    </p>
  );
}

export function HeroCarousel({ slides }: HeroCarouselProps) {
  const { isGuestAccount, setAmbientColor, openTitleModal, isLiked, toggleLike } = useProfile();
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const safeSlides = Array.isArray(slides) ? slides : [];
  const safeIndex = safeSlides.length > 0 ? Math.min(activeIndex, safeSlides.length - 1) : 0;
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
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        setActiveIndex((prev) => (prev + 1) % safeSlides.length);
      }
    }, 6000);

    return () => window.clearInterval(timer);
  }, [safeSlides.length, paused]);

  if (safeSlides.length === 0) return null;

  return (
    <section
      className="home-hero"
      aria-roledescription="carousel"
      aria-label="Featured titles"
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
            const runtimeLabel = upcoming ? null : formatRuntime(item.runtime);
            const effectiveRatingLabel = upcoming ? null : (ratingLabel ?? formatRatingLabel(item));
            const liked = isLiked(item.id, item.type);
            const slideKey = `${item.type}:${item.id}`;
            const mediaLabel = item.isAnime ? 'Anime' : item.type === 'tv' ? 'Series' : 'Film';

            return (
              <div
                key={slideKey}
                className="hero-slide"
                aria-hidden={isHidden}
                data-active={isHidden ? 'false' : 'true'}
              >
                <MediaImage
                  src={item.backdropPath || item.posterPath}
                  alt=""
                  className="hero-backdrop"
                  decorative
                  ratio="wide"
                  loading={eager ? 'eager' : 'lazy'}
                  fetchPriority={index === 0 ? 'high' : isHidden ? 'low' : 'auto'}
                  webpSrcSet={slide.backdropWebpSrcSet}
                  sizes={slide.backdropWebpSrcSet ? '100vw' : undefined}
                />

                <div className="home-hero-inner">
                  <Link
                    href={detailHref}
                    className="home-hero-poster"
                    aria-label={`Open ${item.title}`}
                    tabIndex={isHidden ? -1 : 0}
                  >
                    <MediaImage
                      src={item.posterPath}
                      alt={item.title}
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
                      logoPath={item.logoPath}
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
                onClick={() => setActiveIndex(index)}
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
