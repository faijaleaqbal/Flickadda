import { sanitizeAuthNext } from '@/lib/authNext';
import { Suspense } from 'react';
import { ProfileGate } from '@/components/sites/nextmax/ProfileGate';
import { privateMetadata } from '@/lib/seo';

export const metadata = privateMetadata(
  '/profiles',
  'Profiles | MovieDekho',
  'Choose or manage your MovieDekho viewing profiles.'
);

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
