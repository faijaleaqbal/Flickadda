import type { Metadata } from 'next';

export const SITE_ORIGIN = 'https://flickadda.duckdns.org';

export function publicMetadata(path: string, title: string, description: string, image?: string | null): Metadata {
  const url = new URL(path, SITE_ORIGIN).href;
  return {
    title: { absolute: title }, description,
    alternates: { canonical: url },
    openGraph: { type: 'website', siteName: 'FlickAdda', title, description, url,
      ...(image && { images: [new URL(image, SITE_ORIGIN).href] }) },
  };
}

export function JsonLd({ data }: { data: Record<string, unknown> }) {
  const json = JSON.stringify({ '@context': 'https://schema.org', ...data }).replace(/</g, '\\u003c');
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}
