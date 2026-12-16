import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import net from 'node:net';
import { join } from 'node:path';
import test from 'node:test';

/**
 * Boots the production build with a reserved, non-routable CONTACT_EMAIL value
 * and proves all four public contact pages render a working mailto link.
 * No real address is ever committed or used.
 */

const FIXTURE = 'moviedekho-contact-fixture@example.test';
const PAGES = ['/contact', '/dmca', '/privacy', '/terms'];

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

async function waitForServer(url, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.status < 500) return;
    } catch {
      // not listening yet
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

test('contact, DMCA, privacy and terms pages expose a mailto when CONTACT_EMAIL is set', async (t) => {
  const hasBuild = existsSync(join(process.cwd(), '.next', 'BUILD_ID'));
  if (!hasBuild) {
    if (process.env.REQUIRE_CONTACT_PAGES === '1') assert.fail('Run npm run build first');
    t.skip('Production build (.next/BUILD_ID) not present');
    return;
  }

  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', String(port)], {
    cwd: process.cwd(),
    env: { ...process.env, CONTACT_EMAIL: FIXTURE },
    stdio: 'ignore',
  });
  t.after(() => {
    if (!server.killed) server.kill('SIGTERM');
  });
  await waitForServer(base + '/health');

  for (const path of PAGES) {
    const res = await fetch(base + path);
    assert.equal(res.status, 200, `${path} must respond 200`);
    const html = await res.text();
    assert.ok(
      html.includes(`mailto:${FIXTURE}`),
      `${path} must render a mailto link for the configured address`
    );
    assert.ok(
      !html.includes('Email contact is temporarily unavailable'),
      `${path} must not show the unavailable notice when CONTACT_EMAIL is set`
    );
  }
});

test('contact pages stay honest and never invent an address when CONTACT_EMAIL is absent', async (t) => {
  const hasBuild = existsSync(join(process.cwd(), '.next', 'BUILD_ID'));
  if (!hasBuild) {
    if (process.env.REQUIRE_CONTACT_PAGES === '1') assert.fail('Run npm run build first');
    t.skip('Production build (.next/BUILD_ID) not present');
    return;
  }

  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const env = { ...process.env };
  delete env.CONTACT_EMAIL;
  const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', String(port)], {
    cwd: process.cwd(),
    env,
    stdio: 'ignore',
  });
  t.after(() => {
    if (!server.killed) server.kill('SIGTERM');
  });
  await waitForServer(base + '/health');

  const res = await fetch(base + '/contact');
  const html = await res.text();
  assert.ok(html.includes('Email contact is temporarily unavailable'));
  assert.ok(!/mailto:/i.test(html), 'no mailto may be rendered without configuration');
});
