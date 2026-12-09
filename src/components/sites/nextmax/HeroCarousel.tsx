'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { HeroSlide } from '@/types/nextmax';
import { FavoriteIcon, InfoIcon, PlayArrowIcon } from './icons';
import { useProfile } from './ProfileProvider';

interface HeroCarouselProps {
  slides: Array<HeroSlide & { upcoming: boolean }>;
}

function formatRuntime(minutes: number | null): string | null {
  if (!minutes || minutes <= 0) return null;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins}m`;
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

export function HeroCarousel({ slides }: HeroCarouselProps) {
  const { setAmbientColor, openTitleModal, isLiked, toggleLike } = useProfile();
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const safeSlides = slides.length > 0 ? slides : [];
  const currentSlide = safeSlides[activeIndex];

  useEffect(() => {
    if (currentSlide?.ambientColor) {
      setAmbientColor(currentSlide.ambientColor);
    }
    return () => {
      setAmbientColor('#7c3aed');
    };
  }, [currentSlide?.ambientColor, setAmbientColor]);

  useEffect(() => {
    if (safeSlides.length <= 1 || paused) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % safeSlides.length);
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
          style={{
            transform: `translate3d(-${activeIndex * 100}%, 0, 0)`,
          }}
        >
          {safeSlides.map((slide, index) => {
            const isHidden = index !== activeIndex;
            const runtimeLabel = formatRuntime(slide.runtime);
            const liked = isLiked(slide.id, slide.type);

            return (
              <div
                key={`${slide.type}-${slide.id}`}
                className="hero-slide"
                aria-hidden={isHidden}
              >
                <img
                  src={slide.backdropPath}
                  alt=""
                  className="hero-backdrop"
                />

                <div className="home-hero-inner">
                  <button
                    type="button"
                    className="home-hero-poster"
                    aria-label={`More info about ${slide.title}`}
                    tabIndex={isHidden ? -1 : 0}
                    onClick={() => openHeroModal(slide)}
                  >
                    <img
                      src={slide.posterPath}
                      alt={slide.title}
                      width={320}
                      height={480}
                    />
                  </button>

                  <div className="home-hero-copy">
                    <span className="home-hero-eyebrow">{slide.eyebrow}</span>

                    {slide.logoPath ? (
                      <button
                        type="button"
                        className="home-hero-logo-btn"
                        aria-label={`More info about ${slide.title}`}
                        tabIndex={isHidden ? -1 : 0}
                        onClick={() => openHeroModal(slide)}
                      >
                        <img
                          src={slide.logoPath}
                          alt={slide.title}
                          className="home-hero-logo"
                        />
                      </button>
                    ) : (
                      <h2 className="home-hero-title">{slide.title}</h2>
                    )}

                    <div className="home-hero-meta">
                      {slide.rating !== null && slide.rating > 0 && (
                        <span>★ {slide.rating.toFixed(1)}</span>
                      )}
                      {slide.certification && (
                        <b className="home-hero-cert">{slide.certification}</b>
                      )}
                      <span>{slide.year}</span>
                      {runtimeLabel && <span>{runtimeLabel}</span>}
                      <span>{slide.mediaLabel}</span>
                    </div>

                    <p className="home-hero-lead">{slide.overview}</p>

                    <div className="home-hero-actions">
                      <Link
                        href={slide.upcoming ? slide.detailHref : slide.watchHref}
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
                aria-selected={index === activeIndex}
                aria-label={`Slide ${index + 1}: ${slide.title}`}
                onClick={() => setActiveIndex(index)}
              />
            ))}
          </div>
          <span className="hero-counter">
            {activeIndex + 1} / {safeSlides.length}
          </span>
        </div>
      )}
    </section>
  );
}
