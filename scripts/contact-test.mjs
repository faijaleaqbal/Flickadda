import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import {
  buildNoticeRecord,
  CONTACT_CATEGORIES,
  DEFAULT_CONTACT_EMAIL,
  formatNoticeEmail,
  getContactEmail,
  getContactFormEndpoint,
  getSmtpConfig,
  normalizeContactCategory,
  validateContactSubmission,
} from '../src/lib/siteConfig.ts';

test('getContactEmail defaults to monitored site address and respects runtime env precedence', () => {
  assert.equal(getContactEmail({}), DEFAULT_CONTACT_EMAIL);
  assert.equal(
    getContactEmail({ NEXT_PUBLIC_CONTACT_EMAIL: 'public@example.com' }),
    'public@example.com'
  );
  assert.equal(
    getContactEmail({
      CONTACT_EMAIL: 'runtime@example.com',
      NEXT_PUBLIC_CONTACT_EMAIL: 'public@example.com',
    }),
    'runtime@example.com'
  );
  assert.equal(
    getContactEmail({ CONTACT_EMAIL: 'bad\nvalue@example.com' }),
    DEFAULT_CONTACT_EMAIL
  );
});

test('getContactFormEndpoint and getSmtpConfig validate env configuration', () => {
  assert.equal(getContactFormEndpoint({}), '');
  assert.equal(getContactFormEndpoint({ CONTACT_FORM_ENDPOINT: 'ftp://invalid.example' }), '');
  assert.equal(
    getContactFormEndpoint({ CONTACT_FORM_ENDPOINT: 'https://hooks.example.com/contact' }),
    'https://hooks.example.com/contact'
  );

  const defaultSmtp = getSmtpConfig({});
  assert.equal(defaultSmtp.configured, false);
  assert.equal(defaultSmtp.port, 587);
  assert.equal(defaultSmtp.from, DEFAULT_CONTACT_EMAIL);

  const customSmtp = getSmtpConfig({
    SMTP_HOST: 'smtp.example.com',
    SMTP_PORT: '465',
    SMTP_USER: 'mailer',
    SMTP_PASS: 'secret',
    CONTACT_EMAIL: 'notices@example.com',
  });
  assert.equal(customSmtp.configured, true);
  assert.equal(customSmtp.secure, true);
  assert.equal(customSmtp.port, 465);
  assert.equal(customSmtp.from, 'notices@example.com');
  assert.equal(customSmtp.to, 'notices@example.com');
});

test('normalizeContactCategory and CONTACT_CATEGORIES support DMCA, Privacy, Catalogue, and General', () => {
  assert.deepEqual(
    CONTACT_CATEGORIES.map((c) => c.value),
    ['general', 'catalogue', 'privacy', 'dmca']
  );
  assert.equal(normalizeContactCategory(undefined), 'general');
  assert.equal(normalizeContactCategory('DMCA'), 'dmca');
  assert.equal(normalizeContactCategory('Privacy'), 'privacy');
  assert.equal(normalizeContactCategory('General'), 'general');
  assert.equal(normalizeContactCategory('catalog'), 'catalogue');
  assert.equal(normalizeContactCategory('unknown-type'), null);
});

test('validateContactSubmission enforces required fields and safe values', () => {
  const missing = validateContactSubmission({ name: 'Alice', email: 'alice@example.com' });
  assert.equal(missing.ok, false);
  if (!missing.ok) assert.equal(missing.code, 'missing');

  const badEmail = validateContactSubmission({
    name: 'Alice',
    email: 'not-an-email',
    category: 'general',
    subject: 'Question',
    message: 'Hello there',
  });
  assert.equal(badEmail.ok, false);
  if (!badEmail.ok) assert.equal(badEmail.code, 'email');

  const badCategory = validateContactSubmission({
    name: 'Alice',
    email: 'alice@example.com',
    category: 'billing',
    subject: 'Question',
    message: 'Hello there',
  });
  assert.equal(badCategory.ok, false);
  if (!badCategory.ok) assert.equal(badCategory.code, 'category');

  const badUrl = validateContactSubmission({
    name: 'Alice',
    email: 'alice@example.com',
    category: 'dmca',
    subject: 'Takedown',
    referenceUrl: 'javascript:alert(1)',
    message: 'Details here',
  });
  assert.equal(badUrl.ok, false);
  if (!badUrl.ok) assert.equal(badUrl.code, 'url');

  const valid = validateContactSubmission({
    name: 'Alice\r\nSmith',
    email: 'alice@example.com',
    category: 'DMCA',
    title: 'Inception (2010)',
    url: 'https://flickadda.duckdns.org/movie/27205-inception',
    message: 'Please review this listing.',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.name, 'Alice Smith');
    assert.equal(valid.data.category, 'dmca');
    assert.equal(valid.data.subject, 'Inception (2010)');
    assert.equal(valid.data.referenceUrl, 'https://flickadda.duckdns.org/movie/27205-inception');
  }
});

test('buildNoticeRecord and formatNoticeEmail prevent header injection and dot-stuff body', () => {
  const validated = validateContactSubmission({
    name: 'Bob',
    email: 'bob@example.com',
    category: 'privacy',
    subject: 'Data inquiry',
    referenceUrl: '/privacy',
    message: '.Leading dot line\nSecond line\n.Third dot line',
  });
  assert.equal(validated.ok, true);
  if (!validated.ok) return;

  const record = buildNoticeRecord(
    validated.data,
    new Date('2026-12-10T08:30:00.000Z'),
    'FA-20261210-ABC123'
  );
  assert.equal(record.referenceId, 'FA-20261210-ABC123');
  assert.equal(record.site, 'FlickAdda');

  const rawEmail = formatNoticeEmail(record, DEFAULT_CONTACT_EMAIL, DEFAULT_CONTACT_EMAIL);
  assert.match(rawEmail, /^From: FlickAdda <contact@flickadda\.duckdns\.org>/m);
  assert.match(rawEmail, /^Subject: \[FlickAdda PRIVACY\] Data inquiry \(FA-20261210-ABC123\)/m);
  assert.match(rawEmail, /\r\n\r\nReference ID: FA-20261210-ABC123/);
  assert.match(rawEmail, /\r\n\.\.Leading dot line\r\nSecond line\r\n\.\.Third dot line$/);
});

test('public pages and API route never expose unavailable placeholder or env var names', async () => {
  const publicFiles = [
    'src/app/contact/page.tsx',
    'src/app/dmca/page.tsx',
    'src/app/privacy/page.tsx',
    'src/data/legal.ts',
    'src/app/api/contact/route.ts',
  ];

  for (const rel of publicFiles) {
    const content = await fs.readFile(path.join(process.cwd(), rel), 'utf8');
    assert.doesNotMatch(content, /temporarily unavailable/i, `${rel} still contains unavailable copy`);
    assert.doesNotMatch(
      content,
      /NEXT_PUBLIC_CONTACT_EMAIL|CONTACT_FORM_ENDPOINT|CONTACT_LOG_PATH|SMTP_HOST|SMTP_PASS|\.env\.local/,
      `${rel} must not reference raw env var names or setup instructions`
    );
  }
});
