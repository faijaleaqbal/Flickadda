import assert from 'node:assert/strict';
import test from 'node:test';
import { getContactEmail } from '../src/lib/siteConfig.ts';

test('only a configured, valid address is used for mailto', () => {
  assert.equal(getContactEmail({ CONTACT_EMAIL: 'support@example.test' }), 'support@example.test');
  assert.equal(getContactEmail({ CONTACT_EMAIL: 'bad@example.test\n?bcc=other@example.test' }), null);
  assert.equal(getContactEmail({}), null);
});
