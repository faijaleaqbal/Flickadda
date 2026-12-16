# Metadata validation

Two server-side validators audit MovieDekho metadata:

| Script | Scope | Titles |
| --- | --- | --- |
| `scripts/validate-metadata.mjs` | The curated catalogue in `src/data` | ~433 |
| `scripts/validate-bulk-catalogue.mjs` | Every title in the provider ID index | ~118,022 |

Both read the data layer directly and never scrape the live site. Both are
read-only with respect to the app.

## Curated catalogue

```bash
npm run validate:metadata
```

Options: `--json` dumps the report to stdout, `--out <dir>` writes reports
elsewhere.

Reports land in `reports/metadata-validation/`:

| File | Contents |
| --- | --- |
| `metadata-validation-failures.csv` | One row per failing title: id, title, tier and the checks it failed |
| `metadata-validation-failure-details.csv` | One row per individual failed check, with the detail message |
| `metadata-validation-report.json` | Full machine-readable report |
| `metadata-validation-summary.txt` | The same summary printed to stdout |

Exit status is 0 even when titles fail, so it is safe to run on demand or on a
schedule. Passing `--out` a path inside `src/` aborts the run rather than writing
into the application source.

## Bulk provider catalogue

The site can browse every title in the provider's ID index
(`src/data/provider-index`: 97,003 movie ids and 21,019 TV ids). Those files hold
ids only, so validating them means resolving each id against the metadata
provider and checking the record it returns.

```bash
npm run validate:metadata:bulk
```

Options: `--limit N` resolves only the first N ids, `--type movie|tv|both`
scopes the run to one index, `--concurrency N` sets the request concurrency,
`--out <dir>` and `--cache <file>` choose where reports and the response cache
are written.

The run issues GET requests against the provider's `/info/{type}/{id}.json`
endpoint only, and every resolved record is appended to a JSONL cache. An
interrupted run resumes from that cache instead of re-fetching. Split the run
with `--type movie` and `--type tv` to fetch both halves concurrently, then
merge them:

```bash
node scripts/merge-bulk-caches.mjs --cache temp/bulk-movies-cache.jsonl,temp/bulk-tv-cache.jsonl
```

Reports are written to `reports/metadata-validation/` as
`metadata-validation-bulk-failures.csv`, `metadata-validation-bulk-report.json`
and `metadata-validation-bulk-summary.txt`.

## Checks

Checks are split into two severities:

- **error** - the record is wrong or contradicts another source. Must fix.
- **coverage** - the record is simply missing metadata. Reported as a coverage
  percentage overall and split by curated vs catalogue tier.

### Identity

- `title_missing` / `title_not_clean` - provider suffixes such as
  `(TV Series 2026- )` and duplicated years such as `Bluey (2018) (2018)`. The
  comparison reuses the app's own `cleanProviderTitle`, so the validator reports
  exactly what the catalogue would rewrite at render time.
- `year_missing` / `year_not_sane` / `year_release_mismatch` - year present, in a
  sane range, and consistent with the release date.

A trailing year that belongs to the title is not treated as a suffix:
"Dracula 2000" and "Heavy Metal 2000" pass.

### Artwork

- `poster_missing` - no poster.
- `poster_not_provider` - poster is not provider-hosted (TMDB URL or local TMDB asset).
- `poster_seed_foreign_artwork` - the seed record points at foreign artwork such
  as Wikipedia or metahub. This is what catches the Parasite card poster.
- `poster_placeholder` - placeholder filename, or one asset shared by 3+ titles.

TVmaze series artwork is treated as an accepted fallback and is not flagged.

### Rating and votes

- `rating_missing` - a released title with no rating.
- `rating_present_for_upcoming` - an upcoming title carrying a rating.
- `vote_count_missing` - a rated title with no vote count.
- `rating_card_detail_mismatch` - the card value and the detail value for the
  same title disagree by more than the tolerance (0.1). Catches Breaking Bad
  9.0 vs 9.5 and Peppa Pig 7.3 vs 6.2.
- `rating_render_invariant` - the rendered card rating and detail rating differ.
- `status_past_but_upcoming` - an already released title still marked Upcoming.

Bulk mode checks the provider record itself, so it reports `rating_missing` and
`rating_not_sane` for provider rows with no or an out-of-range rating.

### Overview

- `overview_missing` - no overview.
- `overview_not_single_language` - mixed scripts, non-Latin script in an English
  title, Hinglish fragments, or internal placeholder copy.
- `overview_corrupt_entity` - the overview was scraped from the wrong encyclopedia
  article and describes a different subject ("Parasitism is a close relationship
  between species..." for Parasite).

### Coverage

`runtime_missing`, `genres_missing`, `language_missing`, `country_missing`,
`cast_missing`, `director_missing` - reported as coverage percentages overall
and split by tier.

### Shows

- `show_status_missing` / `show_status_invalid` - status must be one of `Ended`,
  `Returning`, `In Production`.
- `show_status_forbidden` - status is `Catalogue listing` or `Released`.
- `show_seasons_missing_rows` / `show_seasons_count_mismatch` /
  `show_episodes_count_mismatch` - declared counts must match the shipped rows.
- `show_episode_names_generic` - no `Episode N` placeholder names.
- `show_episode_runtime_uniform` - every episode sharing one runtime means the
  runtime was copied from the title rather than measured.
- `show_season_tab_gap` - season tabs must cover every declared season.
- `show_season_episode_count_mismatch` - a season's own episode count must match
  its rows.

Bulk mode adds `tv_season_numbers_gap` and `tv_episode_total_mismatch`, which
compare a provider show's season numbers and episode totals against each other.

### Duplicates

- `duplicate_provider_id` - the same provider id in both seed files.
- `duplicate_title_year` - the same title and year stored twice.
- `sequel_misfiled_year` - a sequel filed under the original's year, for example
  a later franchise instalment stored under the first film's release year.

## Tiers

The curated tier is the hand-maintained catalogue in `src/data/catalog.ts`; the
catalogue tier is the bulk catalogue in `src/data/catalogExtra.generated.ts`.
Both are reported separately because the catalogue tier is expected to have much
thinner coverage.

## Tests

```bash
npm test
```

`scripts/metadata-validation-test.mjs` covers the curated checks with a fixture,
including the named card-vs-detail rating divergences, the Parasite card poster
and the wrong-entity overviews. `scripts/bulk-validation-test.mjs` covers the
provider-scope checks, including the rule that a trailing year belonging to the
title is not a provider artefact.
