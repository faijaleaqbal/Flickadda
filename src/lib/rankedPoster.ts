const RESPONSIVE_LOCAL_POSTERS = new Set([
  '/assets/media/posters/jzPwsojjFStf5lR5Nm07w2hH56G.jpg',
  '/assets/media/posters/d43fvHQsIMa4kpyhKXw0haEJIvI.jpg',
]);

export function rankedPosterSources(src: string | null | undefined): {
  src: string | null;
  srcSet?: string;
  mobileSrc?: string;
} {
  if (src && RESPONSIVE_LOCAL_POSTERS.has(src)) {
    const stem = src.slice(0, -4);
    return {
      src: `${stem}-342.webp`,
      srcSet: `${stem}-185.webp 185w, ${stem}-342.webp 342w`,
      mobileSrc: `${stem}-185.webp`,
    };
  }
  if (src && /^https:\/\/images\.metahub\.space\/poster\//.test(src)) {
    // Metahub's `small` poster is a thumbnail that looks like a blank tile at
    // grid size; `medium` is the smallest size that fills a 200px card.
    return { src: src.replace('/poster/small/', '/poster/medium/') };
  }
  if (!src || !/^https:\/\/image\.tmdb\.org\/t\/p\/(?:w\d+|original)\//.test(src)) return { src: src ?? null };
  const w185 = src.replace(/\/t\/p\/(?:w\d+|original)\//, '/t/p/w185/');
  const w342 = src.replace(/\/t\/p\/(?:w\d+|original)\//, '/t/p/w342/');
  return { src: w342, srcSet: `${w185} 185w, ${w342} 342w`, mobileSrc: w185 };
}
