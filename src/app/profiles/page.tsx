import { sanitizeAuthNext } from '@/lib/authNext';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ProfileGate } from '@/components/sites/nextmax/ProfileGate';

export const metadata: Metadata = {
  robots: { index: false, follow: true },
  title: 'Profiles',
};

export default async function ProfilesPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const resolved = await searchParams;
  const rawNext = Array.isArray(resolved.next)
    ? resolved.next[0]
    : resolved.next;

  return (
    <Suspense fallback={null}>
      <ProfileGate nextHref={sanitizeAuthNext(rawNext)} />
    </Suspense>
  );
}
