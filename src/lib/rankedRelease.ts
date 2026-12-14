import { readFileSync, realpathSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const RANKED_MINIMUM = {
  'popular-movie': 5000, 'trending-movie': 5000, 'top-rated-movie': 1050, 'latest-movie': 1126,
  'popular-tv': 5000, 'trending-tv': 5000, 'top-rated-tv': 488, 'latest-tv': 549,
} as const;

export function rankedDirectory() {
  const override = process.env.RANKED_INDEX_DIR?.trim();
  return override ? resolve(/*turbopackIgnore: true*/ override) : join(process.cwd(), 'src', 'data', 'ranked');
}

let cached: { fingerprint: string; report: ReturnType<typeof validate> } | undefined;

function validate(directory: string) {
  const counts: Record<string, number> = {};
  const missingTop100Posters: Record<string, number> = {};
  const errors: string[] = [];
  const dates: string[] = [];
  for (const [key, minimum] of Object.entries(RANKED_MINIMUM)) {
    const split = key.lastIndexOf('-');
    const sort = key.slice(0, split);
    const type = key.slice(split + 1);
    try {
      const index = JSON.parse(readFileSync(join(directory, key + '.json'), 'utf8'));
      if (index?.version !== 1 || index.type !== type || index.sort !== sort ||
        !Array.isArray(index.items) || !index.facets ||
        !['genres', 'languages', 'countries', 'decades'].every((facet) => Array.isArray(index.facets[facet]))) {
        errors.push(key + ' has an invalid index schema');
        continue;
      }
      counts[key] = index.items.length;
      const missing = index.items.slice(0, 100).filter((card: { posterPath?: unknown } | null) =>
        typeof card?.posterPath !== 'string' ||
        !/^https:\/\/image\.tmdb\.org\/t\/p\/(?:w\d+|original)\/[a-z0-9_-]+\.(?:jpg|jpeg|webp|png)$/i.test(card.posterPath)
      ).length;
      missingTop100Posters[key] = missing;
      if (missing) errors.push(key + ' has ' + missing + ' missing or invalid TMDB posters in its top 100');
      if (index.total !== counts[key] || counts[key] < minimum) errors.push(key + ' has ' + counts[key] + ' items (minimum ' + minimum + ')');
      const ids = new Set();
      for (const card of index.items) {
        if (!card || card.type !== type || !Number.isSafeInteger(card.id) || card.id <= 0 ||
          ids.has(card.id) || typeof card.title !== 'string' || !card.title.trim() ||
          !Array.isArray(card.genres) || !Number.isFinite(card.rating) ||
          !Number.isSafeInteger(card.voteCount) || card.voteCount < 1 ||
          typeof card.releaseDate !== 'string' || typeof card.country !== 'string' ||
          typeof card.language !== 'string' || !card.posterPath) {
          errors.push(key + ' has a duplicate ID or invalid card');
          break;
        }
        ids.add(card.id);
      }
      if (typeof index.generatedAt === 'string' && Number.isFinite(Date.parse(index.generatedAt))) {
        dates.push(new Date(index.generatedAt).toISOString());
      } else errors.push(key + ' has no valid generation date');
    } catch {
      errors.push(key + ' could not be read or parsed');
    }
  }
  return { counts, missingTop100Posters, generatedAt: dates.sort()[0] ?? null, errors };
}

export function inspectRankedDirectory(directory = rankedDirectory()) {
  try {
    const resolved = realpathSync(/*turbopackIgnore: true*/ directory);
    const files = Object.keys(RANKED_MINIMUM).map((key) => statSync(join(resolved, key + '.json')));
    const fingerprint = resolved + files.map(({ mtimeMs, size, ino }) => `:${mtimeMs}:${size}:${ino}`).join('');
    if (cached?.fingerprint === fingerprint) return cached.report;
    const report = validate(resolved);
    cached = { fingerprint, report };
    return report;
  } catch {
    return validate(directory);
  }
}
