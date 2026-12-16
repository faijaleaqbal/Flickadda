'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';
import { formatCountryOptionLabel } from '@/lib/countries';
import {
  FILTER_PARAM_KEYS,
  RATING_OPTIONS,
  RELEASE_OPTIONS,
  RUNTIME_BUCKETS,
  activeFilterCount,
  facetKey,
  decadeLabel,
  hasActiveFilters,
  languageLabel,
  type CatalogueFilterState,
  type FilterOptions,
  type FilterParamKey,
} from '@/lib/catalogueFilters';

interface FilterBarProps {
  basePath: string;
  filters: CatalogueFilterState;
  options: FilterOptions;
  resultCount: number;
  scopeLabel?: string;
  runtimeBuckets?: ReadonlyArray<{ value: string; label: string }>;
  /** Params that must survive a filter change (e.g. `sort`). */
  preserve?: Record<string, string>;
  disabled?: boolean;
}

export function FilterBar({
  basePath,
  filters,
  options,
  resultCount,
  scopeLabel,
  runtimeBuckets = RUNTIME_BUCKETS,
  preserve = {},
  disabled = false,
}: FilterBarProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();

  const activeCount = activeFilterCount(filters);

  const update = (key: FilterParamKey, value: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete('page');
    for (const [preserveKey, preserveValue] of Object.entries(preserve)) {
      if (preserveValue) params.set(preserveKey, preserveValue);
      else params.delete(preserveKey);
    }
    if (value) params.set(key, value);
    else params.delete(key);
    const query = params.toString();
    startTransition(() => {
      router.replace(query ? `${basePath}?${query}` : basePath, { scroll: false });
    });
  };

  const selects: Array<{
    key: FilterParamKey;
    label: string;
    value: string;
    choices: Array<{ value: string; label: string }>;
  }> = [
    {
      key: 'genre',
      label: 'Genre',
      value: filters.genre,
      choices: options.genres.map((genre) => ({ value: genre, label: genre })),
    },
    {
      key: 'decade',
      label: 'Year',
      value: filters.decade,
      choices: (
        filters.decade && !options.decades.includes(filters.decade)
          ? [...options.decades, filters.decade].sort((a, b) => Number(b) - Number(a))
          : options.decades
      ).map((decade) => ({ value: decade, label: decadeLabel(decade) })),
    },
    {
      key: 'language',
      label: 'Language',
      value: filters.language,
      choices: options.languages.map((code) => ({ value: code, label: languageLabel(code) })).filter(({ value, label }) => label !== value.toUpperCase()),
    },
    ...(options.hasCountryData
      ? [
          {
            key: 'country' as FilterParamKey,
            label: 'Country',
            value: filters.country,
            choices: options.countryOptions.filter((option) => option.label !== option.code).map((option) => ({
              value: option.code,
              label: formatCountryOptionLabel(option.code),
            })),
          },
        ]
      : []),
    {
      key: 'rating',
      label: 'Rating',
      value: filters.rating,
      choices: RATING_OPTIONS.map((option) => ({ value: option.value, label: option.label })),
    },
    {
      key: 'runtime',
      label: 'Runtime',
      value: filters.runtime,
      choices: runtimeBuckets.map((bucket) => ({ value: bucket.value, label: bucket.label })),
    },
  ];

  return (
    <section
      className="filter-bar"
      aria-label="Filter titles"
      data-pending={pending || disabled ? 'true' : undefined}
    >
      <div className="filter-bar-top">
        <p className="filter-bar-title">
          Filters
          {activeCount > 0 ? <span className="filter-count">{activeCount}</span> : null}
        </p>
        <p className="filter-bar-result" role="status">
          {`${resultCount.toLocaleString('en-US')} ${resultCount === 1 ? 'title' : 'titles'}`}
          {scopeLabel ? ` · ${scopeLabel}` : ''}
        </p>
      </div>

      <div className="filter-controls">
        {selects.map((select) => {
          const { key, value, choices } = select;
          const facet = key === 'genre' || key === 'language' || key === 'country' ? key : null;
          const selected = choices.find((choice) => facet
            ? facetKey(facet, choice.value) === facetKey(facet, value)
            : choice.value === value)?.value ?? value;
          return (
            <label key={select.key} className="filter-field">
              <span>{select.label}</span>
              <select
                value={selected}
                disabled={disabled}
                onChange={(event) => update(select.key, event.target.value)}
              >
                <option value="">All {select.label.toLowerCase()}</option>
                {selected && !choices.some((choice) => choice.value === selected) && (
                  <option value={selected}>{key === 'language' ? languageLabel(selected) : key === 'country' ? formatCountryOptionLabel(selected) : selected}</option>
                )}
                {choices.map((choice) => (
                  <option key={choice.value} value={choice.value}>
                    {choice.label}
                  </option>
                ))}
              </select>
            </label>
          );
        })}

        <div className="filter-field filter-release">
          <span id="filter-release-label">Released</span>
          <div className="filter-segmented" role="group" aria-labelledby="filter-release-label">
            {RELEASE_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className="filter-segment"
                aria-pressed={filters.release === option.value}
                disabled={disabled}
                onClick={() =>
                  update('release', filters.release === option.value ? '' : option.value)
                }
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {hasActiveFilters(filters) && (
          <button
            type="button"
            className="filter-clear"
            onClick={() => {
              const params = new URLSearchParams(searchParams.toString());
              params.delete('page');
              for (const key of FILTER_PARAM_KEYS) params.delete(key);
              const query = params.toString();
              startTransition(() => {
                router.replace(query ? `${basePath}?${query}` : basePath, { scroll: false });
              });
            }}
          >
            Clear all
          </button>
        )}
      </div>
    </section>
  );
}
