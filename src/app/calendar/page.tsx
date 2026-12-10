import Link from 'next/link';
import type { Metadata } from 'next';
import { ALL_MEDIA_ITEMS } from '@/data/catalog';
import { MediaImage } from '@/components/sites/nextmax/MediaImage';
import { SiteFooter, SiteHeader } from '@/components/sites/nextmax';
import { EmptyState } from '@/components/sites/nextmax/EmptyState';
import { isUpcomingItem } from '@/lib/titleAvailability';
import { titlePath } from '@/lib/slug';
import type { MediaItem } from '@/types/nextmax';

export const metadata: Metadata = {
  title: 'Release calendar',
  description:
    'Upcoming films and series in the FlickAdda catalogue, grouped by release month.',
};

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function monthKey(date: string): string {
  return date.slice(0, 7);
}

function monthLabel(key: string): string {
  const parsed = new Date(`${key}-01T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return key;
  return parsed.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

function dayLabel(date: string): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString('en-US', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

function daysUntil(date: string, today: string): number | null {
  const target = new Date(`${date}T00:00:00Z`).getTime();
  const start = new Date(`${today}T00:00:00Z`).getTime();
  if (Number.isNaN(target) || Number.isNaN(start)) return null;
  return Math.round((target - start) / 86_400_000);
}

export default function CalendarPage() {
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = ALL_MEDIA_ITEMS.filter((item) => isUpcomingItem(item, today));
  const dated = upcoming
    .filter((item) => DATE_PATTERN.test(item.releaseDate ?? ''))
    .sort((a, b) => a.releaseDate.localeCompare(b.releaseDate));
  const undated = upcoming
    .filter((item) => !DATE_PATTERN.test(item.releaseDate ?? ''))
    .sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0))
    .slice(0, 24);

  const groups = new Map<string, MediaItem[]>();
  for (const item of dated) {
    const key = monthKey(item.releaseDate);
    const bucket = groups.get(key);
    if (bucket) bucket.push(item);
    else groups.set(key, [item]);
  }

  return (
    <>
      <SiteHeader />
      <main className="page page-body">
        <div className="page-head">
          <div>
            <p className="eyebrow">COMING SOON</p>
            <h1>RELEASE CALENDAR</h1>
          </div>
          <Link href="/movies" className="sort-pill">
            Browse released titles
          </Link>
        </div>

        <p className="page-intro">
          {upcoming.length} upcoming {upcoming.length === 1 ? 'title' : 'titles'} already in the
          catalogue, grouped by release month. Dates come from the catalogue record and can change.
        </p>

        {upcoming.length === 0 ? (
          <EmptyState
            title="No upcoming titles listed"
            description="Every title in the catalogue currently has a released status."
            action={{ href: '/movies', label: 'Browse movies' }}
          />
        ) : (
          <>
            {[...groups.entries()].map(([key, items]) => (
              <section key={key} className="calendar-month" aria-labelledby={`month-${key}`}>
                <h2 id={`month-${key}`}>{monthLabel(key)}</h2>
                <ul className="calendar-list">
                  {items.map((item) => {
                    const countdown = daysUntil(item.releaseDate, today);
                    return (
                      <li key={`${item.type}-${item.id}`} className="calendar-row">
                        <span className="calendar-date">
                          <strong>{dayLabel(item.releaseDate)}</strong>
                          {countdown !== null && countdown >= 0 ? (
                            <span>in {countdown}d</span>
                          ) : null}
                        </span>
                        <Link
                          href={titlePath(item.type, item.id, item.title)}
                          className="calendar-poster"
                          aria-label={`Open ${item.title}`}
                        >
                          <MediaImage
                            src={item.posterPath}
                            alt={item.title}
                            label={item.title}
                            width={54}
                            height={81}
                            ratio="poster"
                          />
                        </Link>
                        <div className="calendar-copy">
                          <Link
                            href={titlePath(item.type, item.id, item.title)}
                            className="calendar-title"
                          >
                            {item.title}
                          </Link>
                          <p className="calendar-meta">
                            {[
                              item.isAnime ? 'Anime' : item.type === 'tv' ? 'Series' : 'Film',
                              ...item.genres.slice(0, 2),
                              item.certification || null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>
                        <span className="availability-badge availability-badge-upcoming">
                          {item.status || 'Upcoming'}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}

            {undated.length > 0 && (
              <section className="calendar-month" aria-labelledby="month-tba">
                <h2 id="month-tba">Date to be announced</h2>
                <ul className="calendar-list">
                  {undated.map((item) => (
                    <li key={`tba-${item.type}-${item.id}`} className="calendar-row">
                      <span className="calendar-date">
                        <strong>TBA</strong>
                      </span>
                      <Link
                        href={titlePath(item.type, item.id, item.title)}
                        className="calendar-poster"
                        aria-label={`Open ${item.title}`}
                      >
                        <MediaImage
                          src={item.posterPath}
                          alt={item.title}
                          label={item.title}
                          width={54}
                          height={81}
                        />
                      </Link>
                      <div className="calendar-copy">
                        <Link
                          href={titlePath(item.type, item.id, item.title)}
                          className="calendar-title"
                        >
                          {item.title}
                        </Link>
                        <p className="calendar-meta">
                          {[
                            item.isAnime ? 'Anime' : item.type === 'tv' ? 'Series' : 'Film',
                            ...item.genres.slice(0, 2),
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                      <span className="availability-badge">{item.status || 'Upcoming'}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
