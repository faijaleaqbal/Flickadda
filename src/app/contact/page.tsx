import Link from 'next/link';
import { ContactAddress } from '@/components/sites/nextmax/ContactAddress';
import { SiteFooter } from '@/components/sites/nextmax/SiteFooter';
import { SiteHeader } from '@/components/sites/nextmax/SiteHeader';
import { publicMetadata } from '@/lib/seo';
import { SITE_DOMAIN, SITE_NAME } from '@/lib/siteConfig';

export const dynamic = 'force-dynamic';
export const metadata = publicMetadata('/contact', 'Contact | MovieDekho', 'Email MovieDekho about a catalogue correction, privacy request, or copyright notice.');

export default function ContactPage() {
  return (
    <>
      <SiteHeader />
      <main className="legal-layout">
        <div>
          <p className="eyebrow">SUPPORT &amp; LEGAL</p>
          <h1>Contact {SITE_NAME}</h1>
          <p className="page-intro">
            For site feedback, catalogue corrections, privacy requests, or copyright notices concerning{' '}
            {SITE_DOMAIN}, write to us with the relevant {SITE_NAME} URL and any details that will help us respond.
          </p>
        </div>

        <section className="legal-section">
          <h2>Direct email</h2>
          <p><ContactAddress /></p>
        </section>

        <section className="legal-section">
          <h2>Policies &amp; Security</h2>
          <p>
            Review our <Link className="underline underline-offset-4" href="/privacy">Privacy Policy</Link>,{' '}
            <Link className="underline underline-offset-4" href="/dmca">DMCA Policy</Link>,{' '}
            <Link className="underline underline-offset-4" href="/terms">Terms of Use</Link>, or{' '}
            <a className="underline underline-offset-4" href="/.well-known/security.txt">security.txt</a>{' '}
            for responsible vulnerability reporting.
          </p>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
