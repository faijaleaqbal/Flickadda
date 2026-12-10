import type { Metadata } from 'next';
import { SiteFooter } from '@/components/sites/nextmax/SiteFooter';
import { SiteHeader } from '@/components/sites/nextmax/SiteHeader';
import { LEGAL_PAGES } from '@/data/legal';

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
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
