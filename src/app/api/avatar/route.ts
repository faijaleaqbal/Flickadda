import { NextRequest, NextResponse } from 'next/server';
import { AVATAR_STYLES } from '@/data/avatars';
import { BoundedTtlCache, computeEtag, etagMatches } from '@/lib/serverCache';

const STYLE_CATEGORY_MAP = new Map(AVATAR_STYLES.map((item) => [item.id, item.category]));
const avatarCache = new BoundedTtlCache<{ svg: string; etag: string }>({
  maxSize: 256,
  defaultTtlMs: 24 * 3600_000,
});

function hashSeed(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function createRng(seed: string): () => number {
  let state = hashSeed(seed) || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const PALETTES: readonly [string, string, string][] = [
  ['#121521', '#7c3aed', '#f7f7fb'],
  ['#12161f', '#8b5cf6', '#e9eef6'],
  ['#19121a', '#ff3b5c', '#f4edf2'],
  ['#121a17', '#38d399', '#eef8f3'],
  ['#1a1712', '#f59e0b', '#faf6ec'],
  ['#131521', '#60a5fa', '#eff4ff'],
  ['#1b1414', '#ef4444', '#fbf1f1'],
  ['#171320', '#a78bfa', '#f4f1ff'],
];

function renderMinimalistSvg(seed: string, style: string, rng: () => number, palette: readonly [string, string, string]): string {
  const [bg, accent, ink] = palette;
  if (style === 'initials' || style === 'monogram') {
    const clean = seed.replace(/[^a-zA-Z0-9 ]/g, ' ').trim();
    const parts = clean.split(/\s+/).filter(Boolean);
    const letters =
      parts.length >= 2
        ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
        : (clean.slice(0, 2) || 'FA').toUpperCase();
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" role="img" aria-label="${escapeXml(letters)}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${bg}"/>
      <stop offset="100%" stop-color="#09090d"/>
    </linearGradient>
  </defs>
  <rect width="128" height="128" rx="28" fill="url(#g)"/>
  <circle cx="64" cy="64" r="46" fill="none" stroke="${accent}" stroke-opacity="0.45" stroke-width="2.5"/>
  <text x="64" y="75" text-anchor="middle" font-family="system-ui, sans-serif" font-weight="800" font-size="40" fill="${ink}">${escapeXml(letters)}</text>
</svg>`;
  }

  if (style === 'rings' || style === 'orbit' || style === 'halo') {
    const r1 = 20 + Math.floor(rng() * 14);
    const r2 = 34 + Math.floor(rng() * 12);
    const cx = 56 + Math.floor(rng() * 16);
    const cy = 56 + Math.floor(rng() * 16);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" role="img" aria-label="${escapeXml(style)}">
  <rect width="128" height="128" fill="${bg}"/>
  <circle cx="64" cy="64" r="46" fill="none" stroke="${ink}" stroke-opacity="0.18" stroke-width="6"/>
  <circle cx="${cx}" cy="${cy}" r="${r2}" fill="none" stroke="${accent}" stroke-width="8" stroke-dasharray="${Math.floor(40 + rng() * 90)} 28" stroke-linecap="round"/>
  <circle cx="${128 - cx}" cy="${128 - cy}" r="${r1}" fill="${accent}" fill-opacity="0.85"/>
</svg>`;
  }

  // Symmetric identicon / bauhaus / geometric shapes
  const cells: string[] = [];
  for (let y = 0; y < 5; y += 1) {
    for (let x = 0; x < 3; x += 1) {
      if (rng() > 0.44) {
        const color = rng() > 0.35 ? accent : ink;
        const opacity = (0.65 + rng() * 0.35).toFixed(2);
        const px = 24 + x * 16;
        const py = 24 + y * 16;
        cells.push(`<rect x="${px}" y="${py}" width="14" height="14" rx="3" fill="${color}" fill-opacity="${opacity}"/>`);
        if (x < 2) {
          const mx = 24 + (4 - x) * 16;
          cells.push(`<rect x="${mx}" y="${py}" width="14" height="14" rx="3" fill="${color}" fill-opacity="${opacity}"/>`);
        }
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" role="img" aria-label="${escapeXml(style)}">
  <rect width="128" height="128" fill="${bg}"/>
  <circle cx="64" cy="64" r="56" fill="#ffffff" fill-opacity="0.03"/>
  ${cells.join('\n  ')}
</svg>`;
}

function renderScenesSvg(style: string, rng: () => number, palette: readonly [string, string, string]): string {
  const [bg, accent, ink] = palette;
  const sunX = 34 + Math.floor(rng() * 60);
  const sunY = 30 + Math.floor(rng() * 24);
  const ridge1 = 76 + Math.floor(rng() * 14);
  const ridge2 = 88 + Math.floor(rng() * 14);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" role="img" aria-label="${escapeXml(style)}">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${bg}"/>
      <stop offset="100%" stop-color="${accent}" stop-opacity="0.45"/>
    </linearGradient>
  </defs>
  <rect width="128" height="128" fill="url(#sky)"/>
  <circle cx="${sunX}" cy="${sunY}" r="18" fill="${accent}"/>
  <circle cx="${sunX}" cy="${sunY}" r="26" fill="${accent}" fill-opacity="0.22"/>
  <path d="M0 ${ridge1} Q32 ${ridge1 - 18} 64 ${ridge1} T128 ${ridge1 - 6} V128 H0 Z" fill="#101016"/>
  <path d="M0 ${ridge2} Q40 ${ridge2 - 12} 84 ${ridge2 + 4} T128 ${ridge2 - 2} V128 H0 Z" fill="#07070a"/>
  <circle cx="24" cy="24" r="1.5" fill="${ink}" fill-opacity="0.7"/>
  <circle cx="96" cy="20" r="1.8" fill="${ink}" fill-opacity="0.8"/>
  <circle cx="108" cy="38" r="1.2" fill="${ink}" fill-opacity="0.6"/>
</svg>`;
}

function renderCharacterSvg(style: string, rng: () => number, palette: readonly [string, string, string]): string {
  const [bg, accent, ink] = palette;
  const isMonochrome = style.includes('lorelei') || style.includes('noir') || style.includes('ink');
  const isBot = style.includes('bottts') || style.includes('mecha') || style.includes('cyber');
  const isAnimal = style.includes('bear') || style.includes('cat') || style.includes('fox') || style.includes('panda') || style.includes('owl') || style.includes('critter');
  const isPixel = style.includes('pixel') || style.includes('retro');

  if (isBot) {
    const eyeY = 52 + Math.floor(rng() * 6);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" role="img" aria-label="${escapeXml(style)}">
  <rect width="128" height="128" fill="${bg}"/>
  <rect x="61" y="14" width="6" height="18" rx="3" fill="${accent}"/>
  <circle cx="64" cy="14" r="6" fill="${accent}"/>
  <rect x="28" y="30" width="72" height="68" rx="18" fill="#1e2029" stroke="${ink}" stroke-opacity="0.24" stroke-width="2.5"/>
  <rect x="38" y="44" width="52" height="24" rx="8" fill="#09090d"/>
  <circle cx="51" cy="${eyeY}" r="6" fill="${accent}"/>
  <circle cx="77" cy="${eyeY}" r="6" fill="${accent}"/>
  <rect x="44" y="78" width="40" height="8" rx="4" fill="${ink}" fill-opacity="0.75"/>
</svg>`;
  }

  if (isPixel) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" shape-rendering="crispEdges" role="img" aria-label="${escapeXml(style)}">
  <rect width="128" height="128" fill="${bg}"/>
  <rect x="32" y="24" width="64" height="16" fill="${accent}"/>
  <rect x="24" y="40" width="80" height="48" fill="${ink}"/>
  <rect x="40" y="52" width="12" height="12" fill="#0b0b0d"/>
  <rect x="76" y="52" width="12" height="12" fill="#0b0b0d"/>
  <rect x="52" y="72" width="24" height="8" fill="${accent}"/>
  <rect x="32" y="88" width="64" height="24" fill="${accent}"/>
</svg>`;
  }

  const headColor = isMonochrome ? '#f4f4f6' : ink;
  const hairColor = isMonochrome ? '#0c0c10' : accent;
  const shirtColor = isMonochrome ? '#111116' : accent;
  const eyeOffset = Math.floor(rng() * 3) - 1;
  const hasGlasses = rng() > 0.55;
  const smileCurve = rng() > 0.4 ? 'M54 74 Q64 82 74 74' : 'M56 76 Q64 78 72 76';

  const ears = isAnimal
    ? `<circle cx="38" cy="34" r="14" fill="${hairColor}"/><circle cx="90" cy="34" r="14" fill="${hairColor}"/>`
    : `<circle cx="32" cy="62" r="8" fill="${headColor}"/><circle cx="96" cy="62" r="8" fill="${headColor}"/>`;

  const glasses = hasGlasses
    ? `<rect x="42" y="50" width="18" height="13" rx="4" fill="none" stroke="#111116" stroke-width="3"/>
  <rect x="68" y="50" width="18" height="13" rx="4" fill="none" stroke="#111116" stroke-width="3"/>
  <line x1="60" y1="56" x2="68" y2="56" stroke="#111116" stroke-width="3"/>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" role="img" aria-label="${escapeXml(style)}">
  <rect width="128" height="128" fill="${bg}"/>
  <circle cx="64" cy="64" r="56" fill="#ffffff" fill-opacity="0.04"/>
  <path d="M24 128 C26 98 44 88 64 88 C84 88 102 98 104 128 Z" fill="${shirtColor}"/>
  ${ears}
  <ellipse cx="64" cy="58" rx="30" ry="34" fill="${headColor}"/>
  <path d="M33 52 C33 26 95 26 95 52 C85 38 43 38 33 52 Z" fill="${hairColor}"/>
  <circle cx="${51 + eyeOffset}" cy="57" r="3.6" fill="#111116"/>
  <circle cx="${77 + eyeOffset}" cy="57" r="3.6" fill="#111116"/>
  ${glasses}
  <path d="${smileCurve}" fill="none" stroke="#111116" stroke-width="3" stroke-linecap="round"/>
</svg>`;
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const seed = (searchParams.get('seed')?.trim() || 'moviedekho-default').slice(0, 100);
  const style = (searchParams.get('style')?.trim() || 'lorelei').slice(0, 64);
  const cacheKey = `${style}\0${seed}`;

  let entry = avatarCache.get(cacheKey);
  if (!entry) {
    const rng = createRng(`${style}:${seed}`);
    const palette = PALETTES[Math.floor(rng() * PALETTES.length)] ?? PALETTES[0];
    const category = STYLE_CATEGORY_MAP.get(style) ?? 'Characters';

    let svg: string;
    if (category === 'Minimalist') {
      svg = renderMinimalistSvg(seed, style, rng, palette);
    } else if (category === 'Scenes') {
      svg = renderScenesSvg(style, rng, palette);
    } else {
      svg = renderCharacterSvg(style, rng, palette);
    }
    entry = { svg, etag: computeEtag(svg) };
    avatarCache.set(cacheKey, entry);
  }

  const headers: Record<string, string> = {
    'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800, immutable',
    ETag: entry.etag,
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
  };

  if (etagMatches(request.headers.get('if-none-match'), entry.etag)) {
    return new NextResponse(null, { status: 304, headers });
  }

  return new NextResponse(entry.svg, {
    status: 200,
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      ...headers,
    },
  });
}
