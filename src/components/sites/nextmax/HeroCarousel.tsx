'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { HeroSlide } from '@/types/nextmax';
import { FavoriteIcon, InfoIcon, PlayArrowIcon } from './icons';
import { isSafeImageUrl, MediaImage } from './MediaImage';
import { useProfile } from './ProfileProvider';

interface HeroCarouselProps {
  slides: Array<HeroSlide & { upcoming: boolean; dateLabel?: string }>;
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
  detailHref,
  isActive,
  eager,
}: {
  title: string;
  logoPath: string | null;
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
          className={`home-hero-logo${logoReady ? '' : ' home-hero-logo-loading'}`}
          loading={eager ? 'eager' : 'lazy'}
          fetchPriority={eager ? 'high' : undefined}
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

  useEffect(() => {
    if (currentSlide?.ambientColor) {
      setAmbientColor(currentSlide.ambientColor);
    }
  }, [currentSlide?.ambientColor, setAmbientColor]);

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

  const openHeroModal = (slide: HeroSlide) => {
    openTitleModal({
      id: slide.id,
      type: slide.type,
      initial: {
        id: slide.id,
        type: slide.type,
        title: slide.title,
        overview: slide.overview,
        year: slide.year,
        certification: slide.certification,
        runtime: slide.runtime,
        rating: slide.rating,
        posterPath: slide.posterPath,
        backdropPath: slide.backdropPath,
        logoPath: slide.logoPath,
        ambientColor: slide.ambientColor,
      },
    });
  };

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
            const isHidden = index !== safeIndex;
            const eager = index === 0 || !isHidden;
            const runtimeLabel = formatRuntime(slide.runtime);
            const liked = isLiked(slide.id, slide.type);
            const slideKey = `${slide.type}:${slide.id}`;
            const detailHref = slide.detailHref;

            return (
              <div
                key={slideKey}
                className="hero-slide"
                aria-hidden={isHidden}
                data-active={isHidden ? 'false' : 'true'}
              >
                <MediaImage
                  src={slide.backdropPath}
                  alt=""
                  className="hero-backdrop"
                  decorative
                  ratio="wide"
                  loading={eager ? 'eager' : 'lazy'}
                />

                <div className="home-hero-inner">
                  <Link
                    href={detailHref}
                    className="home-hero-poster"
                    aria-label={`Open ${slide.title}`}
                    tabIndex={isHidden ? -1 : 0}
                  >
                    <MediaImage
                      src={slide.posterPath}
                      alt={slide.title}
                      label={slide.title}
                      width={320}
                      height={480}
                      loading={eager ? 'eager' : 'lazy'}
                    />
                  </Link>

                  <div className="home-hero-copy">
                    <span className="home-hero-eyebrow">{slide.eyebrow}</span>

                    <HeroTitle
                      key={`${slideKey}:${slide.logoPath ?? ''}`}
                      title={slide.title}
                      logoPath={slide.logoPath}
                      detailHref={detailHref}
                      isActive={!isHidden}
                      eager={eager}
                    />

                    <div className="home-hero-meta">
                      {!slide.upcoming && slide.rating !== null && slide.rating > 0 && (
                        <span>★ {slide.rating.toFixed(1)}</span>
                      )}
                      {slide.upcoming && slide.eyebrow.trim().toUpperCase() !== 'UPCOMING' && (
                        <span className="availability-badge availability-badge-upcoming">
                          Upcoming
                        </span>
                      )}
                      {slide.certification && (
                        <b className="home-hero-cert">{slide.certification}</b>
                      )}
                      {slide.dateLabel ? (
                        <span>{slide.dateLabel}</span>
                      ) : slide.year > 0 ? (
                        <span>{slide.year}</span>
                      ) : null}
                      {runtimeLabel && <span>{runtimeLabel}</span>}
                      <span>{slide.mediaLabel}</span>
                    </div>

                    <p className="home-hero-lead">{slide.overview}</p>

                    <div className="home-hero-actions">
                      <Link
                        href={slide.upcoming ? detailHref : slide.watchHref}
                        className="hero-play"
                        tabIndex={isHidden ? -1 : 0}
                      >
                        {slide.upcoming ? <InfoIcon size={20} /> : <PlayArrowIcon size={20} />}
                        <span>{slide.upcoming ? 'View title' : 'Watch'}</span>
                      </Link>

                      <button
                        type="button"
                        className="hero-more-info"
                        tabIndex={isHidden ? -1 : 0}
                        onClick={() => openHeroModal(slide)}
                      >
                        <InfoIcon size={20} />
                        <span>More info</span>
                      </button>

                      {!isGuestAccount && (
                        <button
                          type="button"
                          className="hero-more-info hero-like"
                          aria-label={liked ? 'Unlike ' + slide.title : 'Like ' + slide.title}
                          title={liked ? 'Unlike' : 'Like'}
                          aria-pressed={liked}
                          tabIndex={isHidden ? -1 : 0}
                          onClick={() =>
                            toggleLike({
                              id: slide.id,
                              type: slide.type,
                              title: slide.title,
                              posterPath: slide.posterPath,
                              backdropPath: slide.backdropPath,
                              year: slide.year,
                              rating: slide.rating,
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
            {safeSlides.map((slide, index) => (
              <button
                key={`dot-${slide.id}`}
                type="button"
                role="tab"
                className="hero-dot"
                aria-selected={index === safeIndex}
                aria-label={`Slide ${index + 1}: ${slide.title}`}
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
