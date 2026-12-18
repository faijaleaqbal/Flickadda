import { publicMetadata } from '@/lib/seo';
import { ContactAddress } from '@/components/sites/nextmax/ContactAddress';
import { SiteFooter } from '@/components/sites/nextmax/SiteFooter';
import { SiteHeader } from '@/components/sites/nextmax/SiteHeader';
import { LEGAL_PAGES, legalSectionId } from '@/data/legal';

export const dynamic = 'force-dynamic';

const page = LEGAL_PAGES.privacy;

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
            <p className="page-intro">{page.lead}</p>
          </div>

          <p className="watch-episode-sub">
            Updated · {page.updatedAt}
          </p>

          {page.sections.map((section) => (
            <section key={section.heading} id={legalSectionId(section.heading)} className="legal-section">
              <h2>{section.heading}</h2>
              {section.paragraphs.map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
            </section>
          ))}

          <section id="privacy-contact" className="legal-section">
            <h2>Contact for privacy requests</h2>
            <p><ContactAddress /></p>
          </section>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
