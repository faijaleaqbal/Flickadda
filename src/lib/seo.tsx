import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const SITE_ORIGIN = 'https://flickadda.duckdns.org';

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
  const resolvedImage = image ? new URL(image, SITE_ORIGIN).href : null;
  const descriptionText = clampDescription(description);
  return {
    title: { absolute: title },
    description: descriptionText,
    alternates: { canonical: url },
    openGraph: {
      type: options.openGraphType ?? 'website',
      siteName: 'FlickAdda',
      title,
      description: descriptionText,
      url,
      ...(resolvedImage && { images: [resolvedImage] }),
    },
    twitter: {
      card: resolvedImage ? 'summary_large_image' : 'summary',
      title,
      description: descriptionText,
      ...(resolvedImage && { images: [resolvedImage] }),
    },
  };
}

export function JsonLd({ data }: { data: Record<string, unknown> }): ReactNode {
  const json = JSON.stringify({ '@context': 'https://schema.org', ...data })
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
  // eslint-disable-next-line react/no-danger -- Serialized JSON-LD payload with HTML/line-separator escapes.
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}
