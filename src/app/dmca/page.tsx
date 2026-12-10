import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/sites/nextmax/SiteFooter';
import { SiteHeader } from '@/components/sites/nextmax/SiteHeader';
import { LEGAL_PAGES } from '@/data/legal';
import { getContactEmail } from '@/lib/siteConfig';

export const dynamic = 'force-dynamic';

const page = LEGAL_PAGES.dmca;

export const metadata: Metadata = {
  title: 'DMCA',
  description: page.lead,
  alternates: { canonical: '/dmca' },
};

export default function DmcaPage() {
  const contactEmail = getContactEmail();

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
            <h2>Contact for notices</h2>
            <p>
              Submit notices through the{' '}
              <Link href="/contact?category=dmca" className="underline underline-offset-4 text-white">
                contact page
              </Link>
              , or email{' '}
              <a href={`mailto:${contactEmail}`} className="underline underline-offset-4 text-white">
                {contactEmail}
              </a>
              .
            </p>
          </section>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
