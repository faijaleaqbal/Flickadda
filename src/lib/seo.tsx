import type { ReactNode } from 'react';

export {
  buildWatchMetadata,
  catalogueListingMetadata,
  INDEX_ROBOTS,
  NOINDEX_ROBOTS,
  privateMetadata,
  publicMetadata,
  searchPageMetadata,
  SITE_ORIGIN,
} from './seoMetadata';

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
