import { permanentRedirect } from 'next/navigation';
import { privateMetadata } from '@/lib/seo';

export const metadata = privateMetadata(
  null,
  'Watchlist | MovieDekho',
  'Redirecting to your saved MovieDekho My List.'
);

export default function WatchlistPage() {
  permanentRedirect('/my-list');
}
