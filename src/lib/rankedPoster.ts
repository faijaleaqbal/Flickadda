/**
 * Card artwork is requested at w342 with a w500 alternative. Local curated
 * posters (and any non-TMDB URL) are returned untouched.
 */
export function rankedPosterSources(src: string | null | undefined): {
  src: string | null;
  srcSet?: string;
} {
  if (!src || !src.includes('image.tmdb.org/t/p/')) return { src: src ?? null };
  const w342 = src.replace(/\/t\/p\/w\d+\//, '/t/p/w342/');
  const w500 = src.replace(/\/t\/p\/w\d+\//, '/t/p/w500/');
  return { src: w342, srcSet: `${w342} 342w, ${w500} 500w` };
}
