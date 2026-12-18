import { SITE_DOMAIN, SITE_NAME } from '@/lib/siteConfig';
import type { LegalPageContent } from '@/types/nextmax';
import { STREAM_PROVIDERS } from './providers';

/**
 * Anchor ID on `/privacy` linked from the Watch page pre-Play disclosure UI.
 */
export const PRIVACY_THIRD_PARTY_EMBEDS_ID = 'third-party-embeds';
export const PRIVACY_COOKIES_CONSENT_ID = 'cookies-and-consent';

const SECTION_ANCHOR_OVERRIDES: Record<string, string> = {
  'Third-Party Watch Players & Embeds': PRIVACY_THIRD_PARTY_EMBEDS_ID,
  'Cookies, Browser Storage & Consent Audit': PRIVACY_COOKIES_CONSENT_ID,
};

export function legalSectionId(heading: string): string {
  const override = SECTION_ANCHOR_OVERRIDES[heading];
  if (override) return override;
  return heading
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

const providerListText = STREAM_PROVIDERS.map(
  (provider) => `${provider.label} (${provider.host})`
).join(', ');

/**
 * COOKIE & TRACKING AUDIT (Item 4):
 * Audited across src/lib/account.server.ts, src/lib/profileStorage.ts,
 * src/app/layout.tsx, src/proxy.ts, src/app/login/GoogleLogin.tsx,
 * TrailerButton.tsx, and WatchPlayerClient.tsx:
 * - Zero non-essential cookies, analytics scripts, or ad trackers load on initial visit.
 * - Cookies used are strictly necessary/functional:
 *   1. `moviedekho_session` (HttpOnly, SameSite=Lax, Secure on HTTPS) set ONLY on explicit
 *      sign-in, registration, or guest session start (30d account / 24h guest).
 *   2. `moviedekho_locale` (functional display language preference) set ONLY on profile
 *      selection/creation or explicit language change.
 * - Third-party scripts/iframes (Google Identity `accounts.google.com/gsi/client`,
 *   YouTube `www.youtube-nocookie.com`, and watch providers nhdapi.com / nxsha.space /
 *   vidsrc.sh) are click-to-load facades and NEVER execute before explicit user action.
 * Therefore, no consent banner is required on first load; this audit is documented
 * in the Privacy Policy below.
 */
export const LEGAL_PAGES: Record<LegalPageContent['slug'], LegalPageContent> = {
  credits: {
    slug: 'credits',
    eyebrow: 'ATTRIBUTION & SOURCES',
    title: 'CREDITS',
    lead: `${SITE_NAME} (${SITE_DOMAIN}) is an editorial cinema and series catalogue built around open metadata standards and profile watchlists.`,
    updatedAt: 'December 2026',
    sections: [
      {
        heading: 'TMDB Catalogue & Artwork',
        paragraphs: [
          'This product uses the TMDB API for title records, synopses, ratings, age certifications, cast credits, and promotional artwork, but is not endorsed or certified by TMDB.',
          'Series artwork and episode guide metadata may fall back to TVmaze when regional TMDB assets are unavailable.',
        ],
      },
      {
        heading: 'Open Metadata Sources',
        paragraphs: [
          'Some catalogue records, synopses and promotional images are enriched from Wikidata, Wikipedia and TVmaze under their respective terms. TVmaze supplies verified episode records where the bundled catalogue does not already include them.',
          'Missing metadata is omitted from the interface rather than replaced with generated values.',
        ],
      },
      {
        heading: 'Avatars & Typography',
        paragraphs: [
          'Profile avatars are rendered across 69 DiceBear style families under their respective CC0-1.0, MIT, and CC BY 4.0 licenses.',
          'Interface typography sets display titles in Syne, body copy in Encode Sans, and feature actions in Yeseva One, self-hosted directly from MovieDekho.',
        ],
      },
      {
        heading: 'Third-Party Playback',
        paragraphs: [
          `${SITE_NAME} hosts no video or audio files. Embedded playback on watch pages is delivered exclusively by independent external player providers (${providerListText}).`,
        ],
      },
    ],
  },
  privacy: {
    slug: 'privacy',
    eyebrow: 'ACCOUNT PRIVACY',
    title: 'PRIVACY',
    lead: `${SITE_NAME} (${SITE_DOMAIN}) keeps your profiles, watchlists, and viewing history synced when signed in, and stores guest libraries locally in your browser for up to 30 days.`,
    updatedAt: 'December 2026',
    sections: [
      {
        heading: 'Controller Identity & Jurisdiction',
        // TODO(legal): Confirm the legal operator entity name, physical service address, and governing jurisdiction/supervisory authority with legal counsel before commercial launch.
        paragraphs: [
          `${SITE_NAME} is operated at https://${SITE_DOMAIN}. The site operator acts as the data controller for account, watchlist, and preference records handled directly by ${SITE_NAME}.`,
          `For privacy inquiries, data-subject requests, or legal correspondence—including requests for current operator entity and jurisdiction details—reach the site operator through the contact channel listed below or at https://${SITE_DOMAIN}/contact.`,
        ],
      },
      {
        heading: 'Account and Session Storage',
        paragraphs: [
          'When you sign in with email and password or Google, we store a hashed session token, an identifier derived from your account (email or Google subject ID), your profiles, saved watchlists, liked titles, and the movies or episodes you open.',
          'An HTTP-only, SameSite=Lax session cookie (moviedekho_session) keeps you signed in. A lightweight functional cookie (moviedekho_locale) stores your chosen display language so pages render consistently.',
        ],
      },
      {
        heading: 'Guest Sessions & Browser Storage',
        paragraphs: [
          'Continuing as a guest creates a temporary guest session cookie (moviedekho_session). Your guest watchlists, liked titles, and Continue Watching resume points are stored locally in your browser (localStorage) for up to 30 days so they persist across page reloads.',
          'If you sign in to an account before your guest session expires, your browser-stored guest library is automatically merged into your account library without duplicates.',
          'Your active tab profile selection (sessionStorage), preferred watch audio language (moviedekho:audio-language:v1), and a bounded cache of recently opened title metadata (moviedekho:watch-title-meta:v1, up to 100 entries) are also stored in browser storage strictly for core playback and navigation functionality.',
        ],
      },
      {
        heading: 'Cookies, Browser Storage & Consent Audit',
        paragraphs: [
          `${SITE_NAME} does not set advertising cookies, cross-site tracking cookies, fingerprinting cookies, or third-party analytics scripts on initial page load. All fonts are self-hosted and no third-party tracker executes before you choose to sign in, open a trailer, or start a watch player.`,
          'Because only strictly necessary session and functional preference storage is used prior to user-initiated external playback, no third-party tracking consent banner is shown on first load.',
        ],
      },
      {
        heading: 'Third-Party Watch Players & Embeds',
        paragraphs: [
          `Watch pages use a click-to-load facade so external player providers do not load until you click Play (or choose to open an external player tab). The selectable stream player providers and their domains are: ${providerListText}.`,
          'After you launch a player, that external provider loads inside a sandboxed iframe (or a new tab for VidSrc) and operates independently under its own privacy policy, terms, and cookie practices. Third-party watch players may set their own cookies or display advertisements outside MovieDekho’s control, and external players other than the Nexus progress bridge do not report watch progress to MovieDekho.',
          'Optional trailer dialogs load YouTube in privacy-enhanced mode (www.youtube-nocookie.com) only when you click Trailer. Optional Google sign-in loads Google Identity Services (accounts.google.com) on /login only when you click Continue with Google. Catalogue posters and artwork are fetched from TMDB (image.tmdb.org), Metahub (images.metahub.space), TVmaze (static.tvmaze.com), and Wikimedia (upload.wikimedia.org).',
        ],
      },
      {
        heading: 'Data Retention Periods',
        // TODO(legal): Confirm retention duration for support/privacy/DMCA correspondence after ticket closure with legal counsel.
        paragraphs: [
          'Authenticated session cookies expire after 30 days; guest session cookies expire after 24 hours; the functional locale cookie persists for up to 1 year or until sign-out; tab-scoped sessionStorage keys clear when your browser tab closes; and guest localStorage data expires automatically after 30 days.',
          'Signed-in account records (profiles, watchlists, likes, watch progress, and opening history) are retained while your account remains active or until you delete individual profiles or your entire account in Profile Settings (/profiles). Inbound privacy, support, and copyright correspondence is retained only as long as reasonably necessary to resolve the request and satisfy legal record-keeping obligations.',
        ],
      },
      {
        heading: 'Your Data-Subject Rights',
        // TODO(legal): Confirm statutory response timeframe (e.g., 30 days under GDPR / applicable regional laws) and identity-verification steps with legal counsel.
        paragraphs: [
          'Signed-in users can review, export (JSON download), edit, or permanently delete profiles and their entire MovieDekho account directly from Profile Settings (/profiles).',
          'You may also request access to, correction of, export of, or deletion of personal data—or object to or restrict processing—by emailing our privacy contact listed below from the address associated with your account.',
        ],
      },
      {
        heading: "Children's Privacy Policy",
        // TODO(legal): Confirm minimum age threshold (13 under COPPA vs. 13–16 under GDPR/regional laws) with legal counsel.
        paragraphs: [
          `${SITE_NAME} is intended for general audiences and is not directed to children under 13 (or the higher minimum digital consent age applicable in your jurisdiction). We do not knowingly collect personal data from children.`,
          'If you are a parent or guardian and believe a child has created an account or submitted personal information, please contact us using the contact details below so we can promptly review and delete the account.',
        ],
      },
      {
        heading: 'Contact Submissions',
        paragraphs: [
          'When you submit a request or notice by email, the contact details and message you provide are used only to review and respond to your inquiry.',
        ],
      },
    ],
  },
  terms: {
    slug: 'terms',
    eyebrow: 'SITE GUIDELINES',
    title: 'TERMS OF USE',
    lead: `${SITE_NAME} (${SITE_DOMAIN}) provides a discovery index and metadata browser for films and television series. By browsing this site, you agree to the scope and limitations described below.`,
    updatedAt: 'December 2026',
    sections: [
      {
        heading: 'Informational Catalogue Only',
        paragraphs: [
          `All ratings, release dates, runtimes, and age certifications displayed across ${SITE_NAME} are sourced from public catalogue metadata and are provided for informational purposes only.`,
          'Age certifications shown here are taken from public catalogue metadata; a listed rating is not a guarantee of suitability for any particular viewer.',
        ],
      },
      {
        heading: 'External Player Providers',
        paragraphs: [
          `${SITE_NAME} does not host, upload, transcode, or distribute media streams. Selectable third-party watch players (${providerListText}) operate independently, and their availability, regional licensing, cookies, and advertisements are outside our control.`,
        ],
      },
      {
        heading: 'Account Responsibility',
        paragraphs: [
          'You are responsible for maintaining the confidentiality of your sign-in credentials and for activity under your profiles. Do not attempt to abuse rate limits, bypass access controls, or automate scraping against the service.',
        ],
      },
      {
        heading: 'No Warranties',
        // TODO(legal): Confirm governing law, limitation of liability, and dispute resolution venue with legal counsel.
        paragraphs: [
          'The service is provided on an "as is" and "as available" basis without warranties of uptime, completeness, or uninterrupted playback across external sources.',
        ],
      },
    ],
  },
  dmca: {
    slug: 'dmca',
    eyebrow: 'COPYRIGHT & TAKEDOWNS',
    title: 'DMCA',
    lead: `${SITE_NAME} (${SITE_DOMAIN}) respects intellectual property rights and operates strictly as a metadata catalogue that indexes publicly available information without hosting media files.`,
    updatedAt: 'December 2026',
    sections: [
      {
        heading: 'No Hosted Media Content',
        paragraphs: [
          `No video, audio, or downloadable media files are stored on ${SITE_NAME} servers. All stream providers selectable on watch pages (${providerListText}) point to independent third-party embeds.`,
          'Because MovieDekho does not control third-party hosts, content removal requests for streamed video files must also be directed to the originating third-party hosting provider.',
        ],
      },
      {
        heading: 'Designated Copyright Contact',
        // TODO(legal): Register designated DMCA agent with the U.S. Copyright Office (or equivalent authority) and insert agent name, physical mailing address, phone number, and dedicated email (e.g., dmca@moviedekh.me) after legal review.
        paragraphs: [
          `Copyright notices and counter-notifications relating to ${SITE_DOMAIN} should be sent to our designated contact channel shown below (or via https://${SITE_DOMAIN}/contact) with "DMCA Notice" or "DMCA Counter-Notice" in the subject line.`,
        ],
      },
      {
        heading: 'Submitting a Takedown Notice',
        paragraphs: [
          'To submit a complete copyright infringement notice, please include: (1) identification of the copyrighted work claimed to be infringed; (2) the exact MovieDekho URL(s) and description of the metadata or embed reference at issue; (3) your name, affiliation, and contact details (email address and telephone number); (4) a statement of good-faith belief that the disputed use is not authorized by the copyright owner, its agent, or the law; (5) a statement under penalty of perjury that the information in the notice is accurate and that you are authorized to act on behalf of the owner; and (6) your physical or electronic signature.',
        ],
      },
      {
        heading: 'Counter-Notice Process',
        // TODO(legal): Confirm statutory counter-notice restoration window (e.g., 10-14 business days under 17 U.S.C. § 512(g)) and jurisdiction consent language with legal counsel.
        paragraphs: [
          'If you believe a catalogue record or reference was removed or disabled by mistake or misidentification, you may submit a written counter-notification to the designated contact below containing: (1) identification of the material removed and the MovieDekho URL where it appeared before removal; (2) a statement under penalty of perjury that you have a good-faith belief the material was removed as a result of mistake or misidentification; (3) your name, mailing address, telephone number, and consent to applicable judicial jurisdiction; and (4) your physical or electronic signature.',
        ],
      },
      {
        heading: 'Repeat-Infringer Policy',
        // TODO(legal): Confirm repeat-infringer strike thresholds and account/source enforcement workflow with legal counsel.
        paragraphs: [
          `${SITE_NAME} maintains a repeat-infringer policy under which accounts or external embed references subject to repeated, substantiated copyright complaints may be suspended, terminated, or permanently blocked in appropriate circumstances.`,
        ],
      },
      {
        heading: 'Response-Time Commitment',
        // TODO(legal): Confirm binding acknowledgement and takedown review SLA with legal counsel.
        paragraphs: [
          'We review complete copyright notices and counter-notifications promptly upon receipt and aim to acknowledge and perform an initial review within 2 business days. Incomplete notices may require follow-up before action can be taken.',
        ],
      },
      {
        heading: 'Metadata & Artwork Inquiries',
        paragraphs: [
          'Promotional posters, logos, and backdrops are displayed alongside catalogue records sourced from TMDB and TVmaze.',
        ],
      },
    ],
  },
};
