import assert from 'node:assert/strict';
import test from 'node:test';
import { getContactEmail, warnIfContactEmailMissing } from '../src/lib/siteConfig.ts';

test('only a configured, valid address is used for mailto', () => {
  assert.equal(getContactEmail({ CONTACT_EMAIL: 'support@example.test' }), 'support@example.test');
  assert.equal(getContactEmail({ CONTACT_EMAIL: 'bad@example.test\n?bcc=other@example.test' }), null);
  assert.equal(getContactEmail({ CONTACT_EMAIL: 'replace-with-monitored-address' }), null);
  assert.equal(getContactEmail({}), null);
});

test('production warns for missing or invalid contact configuration without logging the value', (t) => {
  const error = t.mock.method(console, 'error', () => {});
  warnIfContactEmailMissing({ NODE_ENV: 'development' });
  warnIfContactEmailMissing({ NODE_ENV: 'production', CONTACT_EMAIL: 'support@example.test' });
  assert.equal(error.mock.callCount(), 0);
  warnIfContactEmailMissing({ NODE_ENV: 'production' });
  warnIfContactEmailMissing({ NODE_ENV: 'production', CONTACT_EMAIL: 'invalid test configuration' });
  assert.equal(error.mock.callCount(), 2);
  for (const call of error.mock.calls) {
    assert.match(call.arguments[0], /CONTACT_EMAIL.*app.env/);
    assert.doesNotMatch(call.arguments[0], /invalid test configuration/);
  }
});
