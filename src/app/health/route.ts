import { inspectRankedDirectory } from '@/lib/rankedRelease';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET() {
  const { counts, generatedAt, errors } = inspectRankedDirectory();
  const ready = errors.length === 0;
  return Response.json({
    status: ready ? 'ok' : 'unavailable',
    commit: process.env.FLICKADDA_BUILD_COMMIT || 'unknown',
    indexCounts: counts,
    generatedAt,
  }, { status: ready ? 200 : 503, headers: { 'Cache-Control': 'no-store' } });
}
