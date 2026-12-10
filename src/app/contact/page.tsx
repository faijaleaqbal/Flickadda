import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/sites/nextmax/SiteFooter';
import { SiteHeader } from '@/components/sites/nextmax/SiteHeader';
import { publicMetadata } from '@/lib/seo';
import {
  CONTACT_CATEGORIES,
  getContactEmail,
  normalizeContactCategory,
} from '@/lib/siteConfig';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = publicMetadata(
  '/contact',
  'Contact & Notices — FlickAdda',
  'Contact FlickAdda about catalogue corrections, privacy requests, general inquiries, or copyright takedown notices.'
);

interface ContactPageProps {
  searchParams: Promise<{
    sent?: string | string[];
    ref?: string | string[];
    error?: string | string[];
    category?: string | string[];
  }>;
}

const ERROR_MESSAGES: Record<string, string> = {
  missing: 'Please complete your name, email, subject, and message.',
  email: 'Please enter a valid email address.',
  category: 'Please choose a valid inquiry category.',
  url: 'Please enter a valid http(s) URL or FlickAdda path.',
  delivery: 'Unable to submit your message right now. Please try again or email us directly.',
};

function firstParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

const FIELD_CLASS =
  'w-full min-w-0 rounded-xl border border-white/20 bg-[#121521] px-4 py-3 text-[15px] text-white placeholder:text-[#6f758a] focus-visible:outline-2 focus-visible:outline-[#7c3aed]';

export default async function ContactPage({ searchParams }: ContactPageProps) {
  const resolved = await searchParams;
  const contactEmail = getContactEmail();
  const sent = firstParam(resolved.sent) === '1';
  const rawRef = firstParam(resolved.ref);
  const referenceId = /^[A-Za-z0-9_-]{4,64}$/.test(rawRef) ? rawRef : '';
  const errorCode = firstParam(resolved.error);
  const errorMessage = ERROR_MESSAGES[errorCode] ?? '';
  const selectedCategory = normalizeContactCategory(firstParam(resolved.category)) ?? 'general';

  return (
    <>
      <SiteHeader />
      <main>
        <div className="legal-layout">
          <div>
            <p className="eyebrow">CONTACT &amp; NOTICES</p>
            <h1>CONTACT</h1>
            <p className="page-intro">
              Use this page for general inquiries, catalogue corrections, privacy requests,
              and copyright or DMCA notices. Include the exact FlickAdda URL when reporting a
              specific title.
            </p>
          </div>

          {sent && (
            <div
              role="status"
              className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-5 py-4 text-[15px] text-emerald-100"
            >
              <p className="m-0 font-semibold text-white">
                Your message has been received.
              </p>
              <p className="mt-1 mb-0 text-sm text-emerald-100/90">
                Thank you for contacting FlickAdda. Our team will review your submission.
                {referenceId ? ` Reference ID: ${referenceId}.` : ''}
              </p>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="rounded-xl border border-rose-400/40 bg-rose-500/10 px-5 py-4 text-[15px] text-rose-100"
            >
              {errorMessage}
            </div>
          )}

          <section className="legal-section">
            <h2>Direct contact</h2>
            <p>
              Submit a notice using the form below or email{' '}
              <a
                href={`mailto:${contactEmail}`}
                className="underline underline-offset-4 text-white"
              >
                {contactEmail}
              </a>
              .
            </p>
          </section>

          <section className="legal-section">
            <h2>Send a message</h2>
            <form
              action="/api/contact"
              method="post"
              className="mt-2 grid w-full max-w-[680px] gap-4"
            >
              <div className="grid gap-1.5">
                <label htmlFor="contact-name" className="text-sm font-semibold text-[#a8adc0]">
                  Name
                </label>
                <input
                  id="contact-name"
                  name="name"
                  type="text"
                  required
                  maxLength={120}
                  autoComplete="name"
                  placeholder="Your name or organization"
                  className={FIELD_CLASS}
                />
              </div>

              <div className="grid gap-1.5">
                <label htmlFor="contact-email" className="text-sm font-semibold text-[#a8adc0]">
                  Email
                </label>
                <input
                  id="contact-email"
                  name="email"
                  type="email"
                  required
                  maxLength={200}
                  autoComplete="email"
                  placeholder="you@example.com"
                  className={FIELD_CLASS}
                />
              </div>

              <div className="grid gap-1.5">
                <label htmlFor="contact-category" className="text-sm font-semibold text-[#a8adc0]">
                  Category
                </label>
                <select
                  key={selectedCategory}
                  id="contact-category"
                  name="category"
                  defaultValue={selectedCategory}
                  required
                  className={FIELD_CLASS}
                >
                  {CONTACT_CATEGORIES.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-1.5">
                <label htmlFor="contact-subject" className="text-sm font-semibold text-[#a8adc0]">
                  Subject, title, or URL
                </label>
                <input
                  id="contact-subject"
                  name="subject"
                  type="text"
                  required
                  maxLength={200}
                  placeholder="e.g. Inception (2010) or catalogue update"
                  className={FIELD_CLASS}
                />
              </div>

              <div className="grid gap-1.5">
                <label htmlFor="contact-reference-url" className="text-sm font-semibold text-[#a8adc0]">
                  Affected FlickAdda URL <span className="font-normal text-[#6f758a]">(optional)</span>
                </label>
                <input
                  id="contact-reference-url"
                  name="referenceUrl"
                  type="text"
                  maxLength={500}
                  placeholder="https://flickadda.duckdns.org/movie/27205-inception"
                  className={FIELD_CLASS}
                />
              </div>

              <div className="grid gap-1.5">
                <label htmlFor="contact-message" className="text-sm font-semibold text-[#a8adc0]">
                  Message
                </label>
                <textarea
                  id="contact-message"
                  name="message"
                  required
                  maxLength={5000}
                  rows={6}
                  placeholder="Include relevant title details, timestamps, or formal notice specifics."
                  className={FIELD_CLASS}
                />
              </div>

              <div className="pt-1">
                <button type="submit" className="btn btn-primary w-fit">
                  Send message
                </button>
              </div>
            </form>
          </section>

          <section className="legal-section">
            <h2>Related pages</h2>
            <p>
              Read the{' '}
              <Link href="/dmca" className="underline underline-offset-4 text-white">
                DMCA policy
              </Link>{' '}
              and{' '}
              <Link href="/privacy" className="underline underline-offset-4 text-white">
                privacy policy
              </Link>{' '}
              before sending a formal notice.
            </p>
          </section>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
