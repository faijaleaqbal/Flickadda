import { resolve } from 'node:path';
import { inspectRankedDirectory, rankedDirectory } from '../src/lib/rankedRelease.ts';

const bundled = resolve('src/data/ranked');
const directories = process.argv[2] ? [process.argv[2]] : new Set([bundled, rankedDirectory()]);
for (const directory of directories) {
  const report = inspectRankedDirectory(directory);
  console.log('Ranked indexes:', report.counts);
  console.log('Missing or invalid posters in top 100:', report.missingTop100Posters);
  if (report.errors.length) {
    for (const error of report.errors) console.error(error);
    process.exitCode = 1;
  }
}
