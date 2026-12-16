import type { Metadata } from 'next';
import { DEFAULT_SOCIAL_IMAGE, SITE_NAME, SITE_TAGLINE } from './siteConfig';

function siteOrigin() {
  try {
    const url = new URL(process.env.MOVIDEKHO_ORIGIN || '');
    if (url.protocol === 'https:' && !url.username && !url.password && url.href === url.origin + '/') return url.origin;
  } catch { /* Local development and existing deployments use the default canonical host. */ }
  return 'https://flickadda.duckdns.org';
}

export const SITE_ORIGIN = siteOrigin();

interface PublicMetadataOptions {
  openGraphType?: 'website' | 'video.movie' | 'video.tv_show';
}

function clampDescription(value: string): string {
  const text = value.replace(/\s+/g, ' ').trim();
  if (text.length <= 300) return text;
  return `${text.slice(0, 297).trimEnd()}…`;
}

export function publicMetadata(
  path: string,
  title: string,
  description: string,
  image?: string | null,
  options: PublicMetadataOptions = {}
): Metadata {
  const url = new URL(path, SITE_ORIGIN).href;
  // Every page carries a share image: the title's own artwork when available,
  // otherwise the MovieDekho social card.
  const resolvedImage = new URL(image || DEFAULT_SOCIAL_IMAGE, SITE_ORIGIN).href;
  const imageAlt = image ? `${title} poster` : `${SITE_NAME} — ${SITE_TAGLINE}`;
  const descriptionText = clampDescription(description);
  return {
    title: { absolute: title },
    description: descriptionText,
    alternates: { canonical: url },
    openGraph: {
      type: options.openGraphType ?? 'website',
      siteName: SITE_NAME,
      title,
      description: descriptionText,
      url,
      images: [{ url: resolvedImage, alt: imageAlt }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description: descriptionText,
      images: [resolvedImage],
    },
  };
}
