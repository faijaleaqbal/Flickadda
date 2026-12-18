import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import {
  LEGAL_PAGES,
  PRIVACY_COOKIES_CONSENT_ID,
  PRIVACY_THIRD_PARTY_EMBEDS_ID,
  legalSectionId,
} from '../src/data/legal.ts';
import { STREAM_PROVIDERS } from '../src/data/providers.ts';
import { SITE_ORIGIN } from '../src/lib/seoMetadata.ts';
import {
  SITE_CONTACT_DOMAIN,
  SITE_DOMAIN,
  SITE_NAME,
  getContactEmail,
} from '../src/lib/siteConfig.ts';

const ROOT = process.cwd();

function readRepoFile(relPath) {
  return readFileSync(join(ROOT, relPath), 'utf8');
}

test('brand identity and canonical contact domain are unified on MovieDekho and moviedekh.me', () => {
  assert.equal(SITE_NAME, 'MovieDekho');
  assert.equal(SITE_DOMAIN, 'moviedekh.me');
  assert.equal(SITE_CONTACT_DOMAIN, 'moviedekh.me');
  assert.equal(SITE_ORIGIN, 'https://moviedekh.me');

  const userFacingFiles = [
    'src/data/legal.ts',
    'src/lib/siteConfig.ts',
    'src/components/sites/nextmax/SiteFooter.tsx',
    'src/components/sites/nextmax/BrandWordmark.tsx',
    'src/components/sites/nextmax/ContactAddress.tsx',
    'src/app/contact/page.tsx',
    'src/app/privacy/page.tsx',
    'src/app/dmca/page.tsx',
    'src/app/terms/page.tsx',
    'src/app/credits/page.tsx',
    'public/.well-known/security.txt',
  ];

  for (const relPath of userFacingFiles) {
    const content = readRepoFile(relPath);
    // Strip internal module import paths before checking for leftover brand names.
    const withoutImports = content.replace(/^import\s+.*$/gm, '');
    assert.doesNotMatch(withoutImports, /flickadda/i, `${relPath} must not reference FlickAdda`);
    assert.doesNotMatch(withoutImports, /nextmax/i, `${relPath} must not reference NextMax`);
  }
});

test('public/.well-known/security.txt exists with RFC 9116 fields and moviedekh.me domain', () => {
  const securityTxtPath = join(ROOT, 'public', '.well-known', 'security.txt');
  assert.ok(existsSync(securityTxtPath), 'public/.well-known/security.txt must exist');

  const content = readFileSync(securityTxtPath, 'utf8');
  assert.match(content, /^Contact:\s*mailto:[^@\s]+@moviedekh\.me\s*$/m);
  assert.match(content, /^Contact:\s*https:\/\/moviedekh\.me\/contact\s*$/m);
  assert.match(content, /^Preferred-Languages:\s*en,\s*hi\s*$/m);
  assert.match(content, /^Canonical:\s*https:\/\/moviedekh\.me\/\.well-known\/security\.txt\s*$/m);

  const expiresMatch = /^Expires:\s*(\S+)\s*$/m.exec(content);
  assert.ok(expiresMatch, 'security.txt must include Expires');
  const expiresDate = new Date(expiresMatch[1]);
  assert.ok(!Number.isNaN(expiresDate.getTime()), 'Expires must be a valid ISO timestamp');
  assert.ok(expiresDate.getUTCFullYear() >= 2027, 'Expires must be in the future');
});

test('privacy policy covers controller, jurisdiction, retention, rights, children, consent audit, and all stream providers', () => {
  const privacy = LEGAL_PAGES.privacy;
  assert.equal(privacy.updatedAt, 'December 2026');
  assert.equal(PRIVACY_THIRD_PARTY_EMBEDS_ID, 'third-party-embeds');
  assert.equal(legalSectionId('Third-Party Watch Players & Embeds'), PRIVACY_THIRD_PARTY_EMBEDS_ID);
  assert.equal(legalSectionId('Cookies, Browser Storage & Consent Audit'), PRIVACY_COOKIES_CONSENT_ID);

  const headings = privacy.sections.map((s) => s.heading);
  const fullText = privacy.sections.flatMap((s) => s.paragraphs).join('\n');

  assert.ok(headings.includes('Controller Identity & Jurisdiction'));
  assert.ok(headings.includes('Data Retention Periods'));
  assert.ok(headings.includes('Your Data-Subject Rights'));
  assert.ok(headings.includes("Children's Privacy Policy"));
  assert.ok(headings.includes('Cookies, Browser Storage & Consent Audit'));
  assert.ok(headings.includes('Third-Party Watch Players & Embeds'));

  for (const provider of STREAM_PROVIDERS) {
    assert.ok(fullText.includes(provider.label), `Privacy policy must name provider ${provider.label}`);
    assert.ok(fullText.includes(provider.host), `Privacy policy must name provider domain ${provider.host}`);
  }
  assert.ok(fullText.includes('www.youtube-nocookie.com'));
  assert.ok(fullText.includes('accounts.google.com'));
  assert.ok(fullText.includes('moviedekho_session'));
  assert.ok(fullText.includes('moviedekho_locale'));

  const legalSource = readRepoFile('src/data/legal.ts');
  assert.match(legalSource, /\/\/\s*TODO\(legal\):/);

  for (const page of Object.values(LEGAL_PAGES)) {
    const publicStrings = [
      page.eyebrow,
      page.title,
      page.lead,
      page.updatedAt,
      ...page.sections.flatMap((section) => [section.heading, ...section.paragraphs]),
    ].join('\n');
    assert.doesNotMatch(
      publicStrings,
      /\bTODO\b/i,
      `LEGAL_PAGES.${page.slug} must not expose raw TODO strings in visitor-facing copy`
    );
  }

  const privacyPage = readRepoFile('src/app/privacy/page.tsx');
  assert.ok(privacyPage.includes('id={legalSectionId(section.heading)}'));
});

test('DMCA policy covers designated contact, takedown, counter-notice, repeat-infringer, and response SLA', () => {
  const dmca = LEGAL_PAGES.dmca;
  const headings = dmca.sections.map((s) => s.heading);
  const fullText = dmca.sections.flatMap((s) => s.paragraphs).join('\n');

  assert.ok(headings.includes('Designated Copyright Contact'));
  assert.ok(headings.includes('Submitting a Takedown Notice'));
  assert.ok(headings.includes('Counter-Notice Process'));
  assert.ok(headings.includes('Repeat-Infringer Policy'));
  assert.ok(headings.includes('Response-Time Commitment'));

  assert.match(fullText, /counter-notification/i);
  assert.match(fullText, /repeat-infringer/i);
  assert.match(fullText, /business days/i);
  assert.ok(fullText.includes('moviedekh.me'));
});

test('consent audit confirms only essential/functional cookies and click-to-load third-party embeds', () => {
  const layout = readRepoFile('src/app/layout.tsx');
  assert.doesNotMatch(layout, /ConsentBanner/i);
  assert.doesNotMatch(layout, /gtag|google-analytics|plausible|umami|clarity|sentry/i);

  const accountServer = readRepoFile('src/lib/account.server.ts');
  assert.match(accountServer, /export const SESSION = 'moviedekho_session'/);
  assert.doesNotMatch(accountServer, /analytics|tracking|advertising/i);

  const watchClient = readRepoFile('src/components/sites/nextmax/WatchPlayerClient.tsx');
  assert.match(watchClient, /const \[launch, setLaunch\] = useState<Launch \| null>\(null\)/);

  const loginOptions = readRepoFile('src/app/login/LoginOptions.tsx');
  assert.match(loginOptions, /const \[googleReady, setGoogleReady\] = useState\(false\)/);
});

test('contact pages and footer never hardcode mailto links when CONTACT_EMAIL is absent', () => {
  assert.equal(getContactEmail({}), null);
  assert.equal(getContactEmail({ CONTACT_EMAIL: 'replace-with-monitored-address' }), null);

  for (const relPath of [
    'src/app/contact/page.tsx',
    'src/app/privacy/page.tsx',
    'src/app/dmca/page.tsx',
    'src/app/terms/page.tsx',
    'src/components/sites/nextmax/SiteFooter.tsx',
  ]) {
    const content = readRepoFile(relPath);
    assert.doesNotMatch(content, /mailto:/i, `${relPath} must use ContactAddress instead of hardcoded mailto:`);
  }
});
