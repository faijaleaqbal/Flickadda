import { publicMetadata } from '@/lib/seo';
import { SiteFooter } from '@/components/sites/nextmax/SiteFooter';
import { SiteHeader } from '@/components/sites/nextmax/SiteHeader';
import { LEGAL_PAGES, legalSectionId } from '@/data/legal';

const page = LEGAL_PAGES.credits;

export const metadata = publicMetadata('/credits', 'Credits | MovieDekho', page.lead);

export default function CreditsPage() {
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
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
