import { cpSync, existsSync, lstatSync, readdirSync, realpathSync, rmSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';

const root = realpathSync('.');
const directory = join(root, '.next', 'standalone');
if (realpathSync(directory) !== directory) throw new Error('Unsafe standalone output path');

const privateDirectories = new Set(['.account-data', 'temp', 'reports', '.git']);
function isPrivate(name) {
  return privateDirectories.has(name) || name === '.env' || name.startsWith('.env.');
}

for (const name of readdirSync(directory).filter(isPrivate)) {
  // Next can copy dotenv and middleware trace data outside route tracing rules.
  const target = join(directory, name);
  if (lstatSync(target).isSymbolicLink()) {
    unlinkSync(target);
  } else {
    if (realpathSync(target) !== target) throw new Error('Unsafe standalone entry: ' + name);
    rmSync(target, { force: true, recursive: privateDirectories.has(name) });
  }
  if (existsSync(target)) throw new Error('Could not scrub private standalone output: ' + name);
}

// Next.js emits these separately. The standalone server resolves both from its own directory.
cpSync(join(root, '.next', 'static'), join(directory, '.next', 'static'), { recursive: true });
cpSync(join(root, 'public'), join(directory, 'public'), { recursive: true });

console.log('Standalone output includes static and public assets and has no private build files.');
