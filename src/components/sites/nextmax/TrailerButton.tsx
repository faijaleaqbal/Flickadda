'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CloseIcon, PlayArrowIcon } from './icons';

const TRAILER_KEY_PATTERN = /^[A-Za-z0-9_-]{4,32}$/;

/**
 * Plays a verified trailer in an in-page dialog (YouTube's privacy-enhanced
 * embed) instead of sending the visitor to a new tab. The dialog renders in a
 * portal so it sits above the title modal as well as detail pages; Escape
 * closes only the trailer, even when a title modal is open underneath.
 */
export function TrailerButton({
  trailerKey,
  className = 'dialog-pill',
}: {
  trailerKey: string | null | undefined;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const validKey = Boolean(trailerKey && TRAILER_KEY_PATTERN.test(trailerKey));
  const key = validKey ? (trailerKey as string) : '';

  const close = useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // Capture phase + stopImmediatePropagation: the title modal underneath
      // listens for Escape on window and must stay open.
      event.stopImmediatePropagation();
      event.preventDefault();
      close();
    };
    window.addEventListener('keydown', onKeyDown, true);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus({ preventScroll: true });
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, close]);

  if (!validKey || !key) return null;

  const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(key)}`;
  const embedUrl = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(key)}?autoplay=1&rel=0&modestbranding=1`;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={className}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <PlayArrowIcon size={18} />
        <span>Trailer</span>
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="trailer-modal"
            role="presentation"
            onClick={(event) => {
              if (event.target === event.currentTarget) close();
            }}
          >
            <div
              className="trailer-dialog"
              role="dialog"
              aria-modal="true"
              aria-label="Trailer player"
            >
              <button
                ref={closeRef}
                type="button"
                className="trailer-close"
                aria-label="Close trailer"
                onClick={close}
              >
                <CloseIcon size={20} />
              </button>
              <div className="trailer-frame">
                <iframe
                  src={embedUrl}
                  title="Trailer"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                />
              </div>
              <p className="trailer-foot">
                <span>Trailer embedded from YouTube</span>
                <a href={watchUrl} target="_blank" rel="noopener noreferrer">
                  Open on YouTube
                </a>
              </p>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
