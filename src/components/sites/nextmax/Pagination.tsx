import Link from 'next/link';
import {
  buildCatalogueHref,
  type CatalogueFilterState,
} from '@/lib/catalogueFilters';

interface PaginationProps {
  basePath: string;
  filters: CatalogueFilterState;
  page: number;
  totalPages: number;
  totalItems: number | null;
  pageSize: number;
  pageItemCount?: number;
  itemNoun?: string;
  /** Extra params (e.g. `sort`, `type`, `q`) that must survive page changes. */
  extra?: Record<string, string>;
  label?: string;
}

function singular(noun: string): string {
  if (noun === 'titles') return 'title';
  if (noun === 'shows') return 'show';
  return noun.replace(/s$/, '');
}

function pageWindow(page: number, totalPages: number): Array<number | 'gap'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }
  const pages = new Set<number>([1, totalPages, page, page - 1, page + 1]);
  if (page <= 3) [2, 3, 4].forEach((value) => pages.add(value));
  if (page >= totalPages - 2) {
    [totalPages - 3, totalPages - 2, totalPages - 1].forEach((value) => pages.add(value));
  }
  const sorted = [...pages].filter((value) => value >= 1 && value <= totalPages).sort((a, b) => a - b);
  const output: Array<number | 'gap'> = [];
  sorted.forEach((value, index) => {
    if (index > 0 && value - (sorted[index - 1] as number) > 1) output.push('gap');
    output.push(value);
  });
  return output;
}

export function Pagination({
  basePath,
  filters,
  page,
  totalPages,
  totalItems,
  pageSize,
  pageItemCount,
  itemNoun = 'titles',
  extra,
  label = 'Pagination',
}: PaginationProps) {
  const knownTotal = totalItems ?? null;
  // "Showing 1 of 1 title", never "1 titles".
  const noun = knownTotal === 1 ? singular(itemNoun) : itemNoun;
  const shownOnPage = pageItemCount ?? pageSize;
  const estimatedTotal = totalPages * pageSize;
  const from = knownTotal === null ? (page - 1) * pageSize + 1 : knownTotal === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = knownTotal === null ? page * pageSize : Math.min(knownTotal, page * pageSize);
  const href = (target: number) => buildCatalogueHref(basePath, filters, target, 1, extra);
  const pages = pageWindow(page, totalPages);

  return (
    <nav className={`pagination${totalPages <= 1 ? ' pagination-slim' : ''}`} aria-label={label}>
      <p className="pagination-summary">
        {knownTotal === null ? (
          <>
            Page <strong>{page}</strong> of <strong>{totalPages.toLocaleString('en-US')}</strong> ·{' '}
            <strong>{shownOnPage}</strong> {noun} on this page (
            {estimatedTotal.toLocaleString('en-US')} latest {itemNoun})
          </>
        ) : knownTotal > 0 ? (
          <>
            Showing <strong>{from}–{to}</strong> of <strong>{knownTotal.toLocaleString('en-US')}</strong>{' '}
            {noun}
          </>
        ) : (
          <>No {itemNoun} match these filters</>
        )}
      </p>

      <div className="pagination-controls">
        {page > 1 ? (
          <Link href={href(page - 1)} className="page-step" rel="prev" aria-label="Previous page">
            Prev
          </Link>
        ) : (
          <span className="page-step page-step-disabled" aria-disabled="true">
            Prev
          </span>
        )}

        {totalPages > 1 && (
          <ol className="page-numbers">
            {pages.map((entry, index) =>
              entry === 'gap' ? (
                <li key={`gap-${index}`} className="page-gap" aria-hidden="true">
                  …
                </li>
              ) : (
                <li key={entry}>
                  <Link
                    href={href(entry)}
                    className="page-number"
                    aria-current={entry === page ? 'page' : undefined}
                    aria-label={`Page ${entry}`}
                  >
                    {entry}
                  </Link>
                </li>
              )
            )}
          </ol>
        )}

        {page < totalPages ? (
          <Link href={href(page + 1)} className="page-step" rel="next" aria-label="Next page">
            Next
          </Link>
        ) : (
          <span className="page-step page-step-disabled" aria-disabled="true">
            Next
          </span>
        )}
      </div>
    </nav>
  );
}
