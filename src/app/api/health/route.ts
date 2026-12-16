import { NextResponse } from 'next/server';
import { checkPostgresHealth } from '@/lib/postgres.server';
import { checkRedisHealth } from '@/lib/redis.server';

export const dynamic = 'force-dynamic';

/** Reports application, PostgreSQL, and Redis health status. */
export async function GET() {
  const [postgres, redis] = await Promise.all([
    checkPostgresHealth(),
    checkRedisHealth(),
  ]);

  const ok = postgres.ok && redis.ok;
  return NextResponse.json(
    { ok, services: { postgres, redis } },
    { status: ok ? 200 : 503 }
  );
}
