import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/sites/nextmax/SiteFooter';
import { SiteHeader } from '@/components/sites/nextmax/SiteHeader';
import { publicMetadata } from '@/lib/seo';
import {
  CONTACT_EMAIL,
  CONTACT_FORM_ENDPOINT,
  DMCA_CONTACT_EMAIL,
  PRIVACY_CONTACT_EMAIL,
} from '@/lib/siteConfig';

export const metadata: Metadata = publicMetadata(
  '/contact',
  'Contact & Notices — FlickAdda',
  'Contact FlickAdda about catalogue corrections, privacy requests or copyright takedown notices.'
);

export default function ContactPage() {
  const configured = Boolean(CONTACT_EMAIL || CONTACT_FORM_ENDPOINT);
  return (
    <>
      <SiteHeader />
      <main>
        <div className="legal-layout">
          <div>
            <p className="eyebrow">CONTACT & NOTICES</p>
            <h1>CONTACT</h1>
            <p className="page-intro">
              Use this route for catalogue corrections, privacy requests and
              copyright or DMCA notices. Include the exact FlickAdda URL with
              your request.
            </p>
          </div>

          <section className="legal-section">
            <h2>Catalogue, privacy and takedown notices</h2>
            {configured ? (
              <>
                {DMCA_CONTACT_EMAIL && (
                  <p>
                    Copyright and DMCA notices:{' '}
                    <a href={`mailto:${DMCA_CONTACT_EMAIL}`}>{DMCA_CONTACT_EMAIL}</a>
                  </p>
                )}
                {PRIVACY_CONTACT_EMAIL && PRIVACY_CONTACT_EMAIL !== DMCA_CONTACT_EMAIL && (
                  <p>
                    Privacy requests:{' '}
                    <a href={`mailto:${PRIVACY_CONTACT_EMAIL}`}>{PRIVACY_CONTACT_EMAIL}</a>
                  </p>
                )}
                {CONTACT_EMAIL && (
                  <p>
                    General catalogue corrections:{' '}
                    <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
                  </p>
                )}
              </>
            ) : (
              <p>
                A monitored contact destination has not been configured for this
                deployment. Set <code>NEXT_PUBLIC_CONTACT_EMAIL</code> or{' '}
                <code>CONTACT_FORM_ENDPOINT</code> in the environment before
                inviting notices.
              </p>
            )}
          </section>

          {CONTACT_FORM_ENDPOINT && (
            <section className="legal-section">
              <h2>Send a message</h2>
              <form action="/api/contact" method="post" className="search-page-form">
                <label htmlFor="contact-name">Name</label>
                <input id="contact-name" name="name" type="text" required maxLength={120} />
                <label htmlFor="contact-email">Email</label>
                <input id="contact-email" name="email" type="email" required maxLength={200} />
                <label htmlFor="contact-topic">Topic</label>
                <select id="contact-topic" name="topic" defaultValue="catalogue">
                  <option value="catalogue">Catalogue correction</option>
                  <option value="privacy">Privacy request</option>
                  <option value="dmca">Copyright or DMCA notice</option>
                </select>
                <label htmlFor="contact-message">Message</label>
                <textarea
                  id="contact-message"
                  name="message"
                  required
                  maxLength={5000}
                  rows={6}
                />
                <button type="submit" className="btn btn-primary">Send</button>
              </form>
            </section>
          )}

          <section className="legal-section">
            <h2>Related pages</h2>
            <p>
              Read the <Link href="/dmca">DMCA policy</Link> and{' '}
              <Link href="/privacy">privacy notes</Link> before sending a formal
              notice.
            </p>
          </section>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
