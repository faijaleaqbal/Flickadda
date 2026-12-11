'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { pendingWrites } from '@/lib/accountClient';
import { hasLegacyCatalogueId, legacyCatalogueId } from '@/lib/legacyCatalogue';
import { watchPath } from '@/lib/slug';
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
  const recordedTitle = entry.title && !/^Title \d+$/i.test(entry.title) ? entry.title : '';
  const rawNumber = Number(rawId);
  const id = mediaType ? legacyCatalogueId(mediaType, rawNumber, recordedTitle) : rawNumber;
  const unresolved = mediaType && !recordedTitle && hasLegacyCatalogueId(mediaType, id);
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
      {mediaType && Number.isSafeInteger(id) && id > 0 && !unresolved
        ? <Link href={watchPath({ type: mediaType, id, title: recordedTitle },
          season && episode ? { season, episode } : undefined)}>
            {title}{episodeQuery && ` · S${season} E${episode}`}
          </Link>
        : title}
      {openedLabel && <small>{openedLabel}</small>}
    </li>
  );
}
