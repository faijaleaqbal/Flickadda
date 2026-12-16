import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { createSession } from '../src/lib/account.server.ts';

const port = process.env.MOVIDEKHO_SMOKE_PORT || '3118';
const origin = `http://127.0.0.1:${port}`;
const env = {
  ...process.env,
  MOVIDEKHO_URL: origin,
  MOVIDEKHO_ALLOW_GUEST: '1',
  MOVIDEKHO_ORIGIN: origin,
  MOVIDEKHO_DATA_DIR: await mkdtemp(path.join(tmpdir(), 'moviedekho-catalogue-smoke-')),
};
process.env.MOVIDEKHO_DATA_DIR = env.MOVIDEKHO_DATA_DIR;
const accountSession = createSession('catalogue-smoke');
const launch = (args) => spawn(process.execPath, args, { env, stdio: 'inherit' });
const server = launch([
  '--import', './scripts/catalogue-browser-fixtures.mjs',
  'node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', port,
]);

try {
  let ready = false;
  for (let attempt = 0; attempt < 50 && server.exitCode === null; attempt += 1) {
    try {
      ready = (await fetch(origin + '/login', { signal: AbortSignal.timeout(1500) })).ok;
    } catch {
      // Next.js has not opened its local socket yet.
    }
    if (ready) break;
    await setTimeout(250);
  }
  if (!ready || server.exitCode !== null) throw new Error('Local catalogue fixture server did not start');
  const smoke = spawn(process.execPath, ['scripts/player-browser-smoke.mjs'], {
    env: { ...env, MOVIDEKHO_SMOKE_ACCOUNT_SESSION: accountSession }, stdio: 'inherit',
  });
  const [code] = await once(smoke, 'exit');
  process.exitCode = code ?? 1;
} finally {
  server.kill();
}
