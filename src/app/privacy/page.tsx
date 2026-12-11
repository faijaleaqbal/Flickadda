import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/sites/nextmax/SiteFooter';
import { SiteHeader } from '@/components/sites/nextmax/SiteHeader';
import { LEGAL_PAGES } from '@/data/legal';
import { getContactEmail } from '@/lib/siteConfig';

export const dynamic = 'force-dynamic';

const page = LEGAL_PAGES.privacy;

const PRIVACY_SECTIONS = [
  {
    heading: 'Account and Session Storage',
    paragraphs: [
      'When you sign in with email and password or Google, we store an identifier derived from your account, your profiles, saved watchlists, and the movies or episodes you open. An HTTP-only session cookie (flickadda_session) keeps you signed in.',
      'Two lightweight functional cookies (flickadda_profile_mode and flickadda_locale) store your active Kids mode preference and display language so pages render consistently.',
    ],
  },
  {
    heading: 'Guest Sessions & Browser Storage',
    paragraphs: [
      'Continuing as a guest creates a 24-hour guest session. Your guest watchlists and Continue Watching resume points are stored locally in your browser (localStorage) for up to 24 hours so they persist across page reloads.',
      'If you sign in to an account before your guest session expires, your browser-stored guest library is automatically merged into your account library without duplicates.',
    ],
  },
  ...page.sections.filter((section) => section.heading !== 'Account and Session Storage'),
];

export const metadata: Metadata = {
  title: 'Privacy',
  description: 'How FlickAdda handles account sync, 24-hour guest browser storage, cookies, and third-party player embeds.',
  alternates: { canonical: '/privacy' },
};

export default function PrivacyPage() {
  const contactEmail = getContactEmail();

  return (
    <>
      <SiteHeader />

      <main>
        <div className="legal-layout">
          <div>
            <p className="eyebrow">{page.eyebrow}</p>
            <h1>{page.title}</h1>
            <p className="page-intro">
              FlickAdda keeps your profiles, watchlists, and viewing history synced when signed in, and stores guest libraries locally in your browser for 24 hours.
            </p>
          </div>

          <p className="watch-episode-sub">Updated {page.updatedAt}</p>

          {PRIVACY_SECTIONS.map((section) => (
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
              Use the{' '}
              <Link href="/contact?category=privacy" className="underline underline-offset-4 text-white">
                contact page
              </Link>{' '}
              for data or privacy requests, or email{' '}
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
