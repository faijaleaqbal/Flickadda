import { ContactAddress } from '@/components/sites/nextmax/ContactAddress';
import { SiteFooter } from '@/components/sites/nextmax/SiteFooter';
import { SiteHeader } from '@/components/sites/nextmax/SiteHeader';
import { publicMetadata } from '@/lib/seo';

export const dynamic = 'force-dynamic';
export const metadata = publicMetadata('/contact', 'Contact | MovieDekho', 'Email MovieDekho about a catalogue correction, privacy request, or copyright notice.');

export default function ContactPage() {
  return (
    <>
      <SiteHeader />
      <main className="legal-layout">
        <h1>Contact MovieDekho</h1>
        <p>For site feedback, catalogue corrections, privacy requests, or copyright notices, email us with the relevant MovieDekho URL and any details that will help us respond.</p>
        <p><ContactAddress /></p>
      </main>
      <SiteFooter />
    </>
  );
}
