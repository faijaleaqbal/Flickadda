import { publicMetadata } from '@/lib/seo';
import { ContactAddress } from '@/components/sites/nextmax/ContactAddress';
import { SiteFooter } from '@/components/sites/nextmax/SiteFooter';
import { SiteHeader } from '@/components/sites/nextmax/SiteHeader';
import { LEGAL_PAGES } from '@/data/legal';

export const dynamic = 'force-dynamic';

const page = LEGAL_PAGES.privacy;

const PRIVACY_SECTIONS = [
  {
    heading: 'Account and Session Storage',
    paragraphs: [
      'When you sign in with email and password or Google, we store an identifier derived from your account, your profiles, saved watchlists, and the movies or episodes you open. An HTTP-only session cookie (moviedekho_session) keeps you signed in.',
      'A lightweight functional cookie (moviedekho_locale) stores your display language so pages render consistently.',
    ],
  },
  {
    heading: 'Guest Sessions & Browser Storage',
    paragraphs: [
      'Continuing as a guest creates a guest session. Your guest watchlists and Continue Watching resume points are stored locally in your browser (localStorage) for up to 30 days so they persist across page reloads.',
      'If you sign in to an account before your guest session expires, your browser-stored guest library is automatically merged into your account library without duplicates.',
    ],
  },
  ...page.sections.filter((section) => section.heading !== 'Account and Session Storage'),
];

export const metadata = publicMetadata('/privacy', 'Privacy | MovieDekho', page.lead);

export default function PrivacyPage() {
  return (
    <>
      <SiteHeader />

      <main>
        <div className="legal-layout">
          <div>
            <p className="eyebrow">{page.eyebrow}</p>
            <h1>{page.title}</h1>
            <p className="page-intro">
              MovieDekho keeps your profiles, watchlists, and viewing history synced when signed in, and stores guest libraries locally in your browser for up to 30 days.
            </p>
          </div>

          <p className="watch-episode-sub">
            Updated · {page.updatedAt}
          </p>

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
            <p><ContactAddress /></p>
          </section>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
