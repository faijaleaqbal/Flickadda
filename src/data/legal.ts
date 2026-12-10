import type { LegalPageContent } from '@/types/nextmax';

export const LEGAL_PAGES: Record<LegalPageContent['slug'], LegalPageContent> = {
  credits: {
    slug: 'credits',
    eyebrow: 'ATTRIBUTION & SOURCES',
    title: 'CREDITS',
    lead: 'FlickAdda is an editorial cinema, series, and anime catalogue built around open metadata standards and browser-local watchlists.',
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
          'Interface typography sets display titles in Syne, body copy in Encode Sans, and feature actions in Yeseva One.',
        ],
      },
      {
        heading: 'Third-Party Playback',
        paragraphs: [
          'FlickAdda hosts no video or audio files. Embedded playback on watch pages is delivered exclusively by external third-party player providers.',
        ],
      },
    ],
  },
  privacy: {
    slug: 'privacy',
    eyebrow: 'BROWSER-FIRST STORAGE',
    title: 'PRIVACY',
    lead: 'FlickAdda does not require an account, email address, or cloud sync. Your profiles, language preferences, watchlists, and any previously saved playback positions remain inside your own browser.',
    updatedAt: 'December 2026',
    sections: [
      {
        heading: 'Local Browser Storage',
        paragraphs: [
          'Profile selections, custom watchlists, liked titles, and per-title watch progress are stored in browser localStorage and sessionStorage.',
          'Two lightweight functional cookies (flickadda_profile_mode and flickadda_locale) store your active Kids mode preference and display language so pages render consistently.',
        ],
      },
      {
        heading: 'Third-Party Embeds',
        paragraphs: [
          'After you open a player on a watch page, the selected third-party provider loads inside an iframe and operates under its own privacy and cookie practices. External players are disabled in Kids profiles and do not report watch progress to FlickAdda.',
        ],
      },
      {
        heading: 'Data Removal',
        paragraphs: [
          'You can erase all saved profiles, watchlists, and resume markers at any time by clearing site storage for this origin in your browser settings.',
        ],
      },
      {
        heading: 'Contact Submissions',
        paragraphs: [
          'When you submit a request or notice through the contact form, the contact details and message you provide are used only to review and respond to your inquiry.',
        ],
      },
    ],
  },
  terms: {
    slug: 'terms',
    eyebrow: 'SITE GUIDELINES',
    title: 'TERMS OF USE',
    lead: 'FlickAdda provides a discovery index and metadata browser for films, television series, and anime. By browsing this site, you agree to the scope and limitations described below.',
    updatedAt: 'December 2026',
    sections: [
      {
        heading: 'Informational Catalogue Only',
        paragraphs: [
          'All ratings, release dates, runtimes, and age certifications displayed across FlickAdda are sourced from public catalogue metadata and are provided for informational purposes only.',
          'Kids mode filters titles using listed G/PG and TV-Y through TV-PG classifications; listed certifications are not a guarantee of suitability.',
        ],
      },
      {
        heading: 'External Player Providers',
        paragraphs: [
          'FlickAdda does not host, upload, transcode, or distribute media streams. Availability, regional licensing, and advertisements within third-party embeds are outside our control.',
        ],
      },
      {
        heading: 'No Warranties',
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
    lead: 'FlickAdda respects intellectual property rights and operates strictly as a metadata catalogue that indexes publicly available information without hosting media files.',
    updatedAt: 'December 2026',
    sections: [
      {
        heading: 'No Hosted Media Content',
        paragraphs: [
          'No video, audio, or downloadable media files are stored on FlickAdda servers. All stream providers selectable on watch pages point to independent third-party embeds.',
          'Because FlickAdda does not control third-party hosts, content removal requests for streamed video files must be directed to the originating third-party hosting provider.',
        ],
      },
      {
        heading: 'Metadata & Artwork Inquiries',
        paragraphs: [
          'Promotional posters, logos, and backdrops are displayed alongside catalogue records sourced from TMDB. This site uses a bundled catalogue. Upstream changes are not automatically reflected.',
        ],
      },
      {
        heading: 'Submitting a Notice',
        paragraphs: [
          'If you believe a catalogue record or third-party embed reference on this site infringes your copyright, please include the exact FlickAdda URL, the copyrighted work description, and your contact details when submitting a formal notice.',
        ],
      },
    ],
  },
};
