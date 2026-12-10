'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { pendingWrites } from '@/lib/accountClient';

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
      if (!controller.signal.aborted) setEntries(items);
    }
    load().catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [profile]);
  return <section className="watch-history"><h2>Watch history</h2>
    {error ? <p>Couldn’t load your history. Reload to try again.</p> : !entries ? <p>Loading history…</p> :
    entries.length === 0 ? <p>Movies and episodes appear here when you open their player.</p> :
    <ul>{entries.map(({item,title,opened}) => {
      const [type,id,s,e] = item.split(':');
      const season = s?.slice(1), episode = e?.slice(1);
      return <li key={item}><Link href={'/watch/' + type + '/' + id + (s ? '?season='+season+'&episode='+episode : '')}>{title}{s && ' · S'+season+' E'+episode}</Link><small>{new Date(opened).toLocaleDateString()}</small></li>;
    })}</ul>}</section>;
}
