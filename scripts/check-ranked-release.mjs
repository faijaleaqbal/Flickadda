import { inspectRankedDirectory } from '../src/lib/rankedRelease.ts';

const report = inspectRankedDirectory(process.argv[2] ?? 'src/data/ranked');
console.log('Ranked indexes:', report.counts);
if (report.errors.length) {
  for (const error of report.errors) console.error(error);
  process.exitCode = 1;
}
