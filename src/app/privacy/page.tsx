import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/sites/nextmax/SiteFooter';
import { SiteHeader } from '@/components/sites/nextmax/SiteHeader';
import { LEGAL_PAGES } from '@/data/legal';
import { PRIVACY_CONTACT_EMAIL } from '@/lib/siteConfig';

const page = LEGAL_PAGES.privacy;

export const metadata: Metadata = {
  title: 'Privacy',
  description: page.lead,
  alternates: { canonical: '/privacy' },
};

export default function PrivacyPage() {
  return (
    <>
      <SiteHeader />

      <main>
        <div className="legal-layout">
          <div>
            <p className="eyebrow">{page.eyebrow}</p>
            <h1>{page.title}</h1>
            <p className="page-intro">{page.lead}</p>
          </div>

          <p className="watch-episode-sub">Updated {page.updatedAt}</p>

          {page.sections.map((section) => (
            <section key={section.heading} className="legal-section">
              <h2>{section.heading}</h2>
              {section.paragraphs.map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
            </section>
          ))}

          <section className="legal-section">
            <h2>Contact for privacy requests</h2>
            <p>
              Use the <Link href="/contact">contact route</Link> for data or
              privacy requests.
              {PRIVACY_CONTACT_EMAIL && (
                <> You can also email <a href={`mailto:${PRIVACY_CONTACT_EMAIL}`}>{PRIVACY_CONTACT_EMAIL}</a>.</>
              )}
            </p>
          </section>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
