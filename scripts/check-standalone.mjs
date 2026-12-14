import { existsSync, readdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';

const directory = '.next/standalone';
for (const file of readdirSync(directory, { withFileTypes: true })) {
  // Next copies some dotenv files outside of the file tracing rules.
  if (file.isFile() && (file.name === '.env' || file.name.startsWith('.env.'))) {
    unlinkSync(join(directory, file.name));
  }
}

for (const privatePath of ['.account-data', 'temp', 'reports', '.git']) {
  if (existsSync(join(directory, privatePath))) {
    throw new Error('Unexpected private directory in standalone build: ' + privatePath);
  }
}
console.log('Standalone output contains no dotenv files or private data directories.');
