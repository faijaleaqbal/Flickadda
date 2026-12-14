export function rankedPosterSources(src: string | null | undefined): {
  src: string | null;
  srcSet?: string;
} {
  if (!src || !/^https:\/\/image\.tmdb\.org\/t\/p\/(?:w\d+|original)\//.test(src)) return { src: src ?? null };
  const w185 = src.replace(/\/t\/p\/(?:w\d+|original)\//, '/t/p/w185/');
  const w342 = src.replace(/\/t\/p\/(?:w\d+|original)\//, '/t/p/w342/');
  return { src: w342, srcSet: `${w185} 185w, ${w342} 342w` };
}
