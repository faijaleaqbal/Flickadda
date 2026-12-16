/**
 * Verified trailer links.
 *
 * The rule everywhere on the site is: a Trailer button appears only when a
 * trailer for exactly this title has been confirmed — never a guess, never a
 * neighbouring film. Anything not listed here (and not already carrying a
 * curated `trailerKey`) simply shows no Trailer button.
 *
 * Each entry was confirmed by resolving the video's own metadata
 * (`https://www.youtube.com/oembed?format=json&url=…`) and checking that the
 * returned title names this exact title. Re-verify before editing a key.
 */
export interface VerifiedTrailer {
  key: string;
  /** Video title returned by YouTube for this key, at verification time. */
  videoTitle: string;
  channel: string;
}

export const VERIFIED_TRAILERS: Readonly<Record<string, VerifiedTrailer>> = {
  // Dilwale Dulhania Le Jayenge (1995) — checked via YouTube oEmbed 2026-12-17.
  'movie:19404': {
    key: 'Ya1lIMPmmzA',
    videoTitle: 'Dilwale Dulhania Le Jayenge | Official Trailer | Shah Rukh Khan | Kajol | YRF Trailers',
    channel: 'YRF Trailers',
  },
  // Dune: Part Two (2024) — checked via YouTube oEmbed 2026-12-17.
  'movie:693134': {
    key: 'Way9Dexny3w',
    videoTitle: 'Dune: Part Two | Official Trailer | Warner Bros.',
    channel: 'Warner Bros.',
  },
  // 3 Idiots (2009)
  'movie:20453': {
    key: 'K0eDlFX9GMc',
    videoTitle: '3 Idiots | OFFICIAL trailer #1 US/indian (2009)',
    channel: 'moviemaniacsDE',
  },
  // Sinners (2025)
  'movie:1233413': {
    key: 'bKGxHflevuk',
    videoTitle: 'Sinners | Official Trailer',
    channel: 'Warner Bros.',
  },
  // Breaking Bad (2008) — series trailer, used for every episode of the show.
  'tv:1396': {
    key: 'ComVMk6F_3M',
    videoTitle: 'Breaking Bad - Official Trailer - AMC',
    channel: 'AMC',
  },
};

export function verifiedTrailerKey(type: string, id: number): string | null {
  return VERIFIED_TRAILERS[`${type}:${id}`]?.key ?? null;
}
