'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { pendingWrites } from '@/lib/accountClient';
import { useSavedTitle } from './useSavedTitle';

interface Entry { item:string; title:string; opened:number }
export function WatchHistory({profile}: {profile:string}) {
  const [entries,setEntries] = useState<Entry[] | null>(null);
  const [error,setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      await pendingWrites();
      const res = await fetch('/api/account?profile=' + encodeURIComponent(profile), {signal:controller.signal,cache:'no-store'});
      if (!res.ok) throw Error();
      const items = await res.json();
      if (!Array.isArray(items)) throw Error();
      if (!controller.signal.aborted) {
        setEntries(
          items.filter(
            (entry): entry is Entry =>
              Boolean(entry) &&
              typeof entry === 'object' &&
              typeof entry.item === 'string' &&
              typeof entry.title === 'string' &&
              typeof entry.opened === 'number'
          )
        );
      }
    }
    load().catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [profile]);
  return <section className="watch-history"><h2>Watch history</h2>
    {error ? <p>Couldn’t load your history. Reload to try again.</p> : !entries ? <p>Loading history…</p> :
    entries.length === 0 ? <p>Movies and episodes appear here when you open their player.</p> :
    <ul>{entries.map(entry => <HistoryRow key={entry.item} entry={entry} />)}</ul>}</section>;
}

function HistoryRow({ entry }: { entry: Entry }) {
  const [type, rawId, seasonKey, episodeKey] = entry.item.split(':');
  const mediaType = type === 'movie' || type === 'tv' ? type : undefined;
  const id = type === 'movie' && rawId === '1317288' && entry.title === 'Godzilla Minus Zero'
    ? 1381071 : Number(rawId);
  const recordedTitle = entry.title && !/^Title \d+$/i.test(entry.title) ? entry.title : '';
  const saved = useSavedTitle(mediaType, id, Boolean(recordedTitle));
  const title = saved?.title ?? (recordedTitle || 'Unavailable title');
  const season = seasonKey?.startsWith('s') && /^[1-9]\d{0,4}$/.test(seasonKey.slice(1))
    ? seasonKey.slice(1)
    : '';
  const episode = episodeKey?.startsWith('e') && /^[1-9]\d{0,4}$/.test(episodeKey.slice(1))
    ? episodeKey.slice(1)
    : '';
  const episodeQuery = season && episode ? `?season=${season}&episode=${episode}` : '';
  const openedLabel = Number.isFinite(entry.opened) ? new Date(entry.opened).toLocaleDateString() : '';

  return (
    <li>
      {mediaType && Number.isSafeInteger(id) && id > 0
        ? <Link href={`/watch/${mediaType}/${id}${episodeQuery}`}>
            {title}{episodeQuery && ` · S${season} E${episode}`}
          </Link>
        : title}
      {openedLabel && <small>{openedLabel}</small>}
    </li>
  );
}
