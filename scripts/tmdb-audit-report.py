"""Join source rows to the typed exports and cached official metadata."""
import csv
import gzip
import json
import re
import sys
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

root, output = map(Path, sys.argv[1:3])
export_date = sys.argv[3]
output.mkdir(parents=True, exist_ok=True)
rows = json.loads((root / 'static.json').read_text(encoding='utf-8-sig'))
for row in rows:
    row['scope'] = 'static'
    if row['source'] == 'scripts/data/indian-films.wikidata.json':
        row['scope'] = 'generation input'
    elif row['source'] == 'scripts/ingest-catalog.mjs':
        row['scope'] = 'generation input'


def strip_series_decoration(title, year):
    return re.sub(r'\s+\((?:(?:TV (?:Mini )?Series|TV Special|Podcast Series) )?\d{4}(?:\s*[–-]\s*\d{0,4})?\)$',
                  lambda match: '' if str(year) in match[0] else match[0], title, flags=re.I)


for file in sorted(root.glob('latest-*-*.json')):
    _, media_type, page = file.stem.split('-')
    route = 'movies' if media_type == 'movie' else 'tvshows'
    for index, item in enumerate(json.loads(file.read_text(encoding='utf-8'))['result']):
        title = item.get('title') or ''
        suffix = re.search(r'\s((?:18|19|20|21)\d{2})$', title)
        media_id = str(item.get('tmdb_id') or '')
        year = str(item.get('year') or (suffix[1] if suffix else ''))
        displayed = title[:suffix.start()] if suffix and not item.get('year') else title
        if media_type == 'tv' and year:
            displayed = strip_series_decoration(displayed, year)
        rows.append(dict(
            source=f'https://vidsrc.sh/{route}/latest', reference=f'page-{page}.json#{index + 1}',
            scope='live latest', type=media_type,
            id=int(media_id) if media_id.isdigit() else None,
            title=displayed, suppliedTitle=title,
            originalTitle=item.get('original_title') or '',
            year=int(year) if year.isdigit() else None, imdbId=item.get('imdb_id') or '',
        ))

for media_type in ('movie', 'tv'):
    for name, source, scope in [
        (f'{media_type}.txt', f'src/data/provider-index/{media_type}.txt', 'saved provider index'),
        (f'live-{media_type}.txt', f'https://vidsrc.sh/ids/{media_type}_tmdb.txt', 'live provider index'),
    ]:
        for index, media_id in enumerate((root / name).read_text(encoding='utf-8-sig').split(), 1):
            rows.append(dict(source=source, reference=str(index), scope=scope,
                             type=media_type, id=int(media_id), title='', originalTitle='',
                             year=None, imdbId=''))

searches = root / 'live-search.json'
if searches.exists():
    for row in json.loads(searches.read_text(encoding='utf-8')):
        row['id'] = int(row['id']) if str(row['id']).isdigit() else None
        rows.append(row)

keys = {(row['type'], row['id']) for row in rows}
originals = {}
partitions = {}
export_urls = {}
for file in (root / 'tmdb').glob('*.json'):
    media_type, media_id = file.stem.split('-')
    keys.add((media_type, int(media_id)))
for media_type, kind in [('movie', 'movie'), ('tv', 'tv_series')]:
    for partition in (kind, 'adult_' + kind):
        name = f'{partition}_ids_{export_date}.json.gz'
        export_urls[partition] = f'https://files.tmdb.org/p/exports/{name}'
        with gzip.open(root / name, 'rt', encoding='utf-8') as items:
            for line in items:
                item = json.loads(line)
                key = (media_type, item['id'])
                if key in keys:
                    originals[key] = item.get('original_title', item.get('original_name', ''))
                    partitions[key] = partition

details = {}
for file in (root / 'tmdb').glob('*.json'):
    media_type, media_id = file.stem.split('-')
    details[media_type, int(media_id)] = json.loads(file.read_text(encoding='utf-8'))


def identity(value):
    value = unicodedata.normalize('NFKD', (value or '').replace('&', ' and ')).casefold()
    return ''.join(c for c in value if c.isalnum())


imdb_details = {}
imdb_file = root / 'title.basics.tsv.gz'
if imdb_file.exists():
    wanted = {row['imdbId'] for row in rows if row['imdbId']}
    with gzip.open(imdb_file, 'rt', encoding='utf-8') as items:
        next(items)
        for line in items:
            imdb_id, _, record = line.partition('\t')
            if imdb_id in wanted:
                kind, primary, original, _, year, *_ = record.split('\t')
                imdb_details[imdb_id] = (kind, primary, original, year)

review_path = Path(__file__).parent.parent / 'docs/tmdb-audit/reviewed.json'
review = json.loads(review_path.read_text(encoding='utf-8')) if review_path.exists() else []
by_review = {(row['type'], row['oldId'], identity(title), row['year']): row
             for row in review for title in row['titles']}
fields = (
    'source', 'reference', 'scope', 'media_type', 'displayed_title', 'supplied_title', 'original_or_alternate_title',
    'source_year', 'old_id', 'source_imdb_id', 'bulk_type_id_check', 'bulk_original_title',
    'tmdb_title_at_old_id', 'tmdb_year_at_old_id', 'tmdb_imdb_at_old_id',
    'verified_title', 'verified_original_title', 'verified_year', 'verified_imdb_id', 'new_id',
    'evidence_link', 'status', 'action',
)
stats = defaultdict(Counter)
unique = defaultdict(set)
verified_unique = defaultdict(set)
issues = {}
aliases = defaultdict(set)
verified_years = defaultdict(set)
with (output / 'inventory.csv').open('w', newline='', encoding='utf-8') as file, (
    output / 'unresolved-titled.csv'
).open('w', newline='', encoding='utf-8') as unresolved:
    writer = csv.writer(file)
    unresolved_writer = csv.writer(unresolved)
    writer.writerow(fields)
    unresolved_writer.writerow(fields)
    for item in rows:
        source, reference, scope = (item[field] for field in ('source', 'reference', 'scope'))
        key = (item['type'], item['id'])
        resolved = details.get(key, {})
        old_detail = resolved
        old_id = item['id']
        title, year, imdb = (item[field] for field in ('title', 'year', 'imdbId'))
        evidence = export_urls.get(partitions.get(key))
        if not evidence and old_id:
            kind = 'movie' if item['type'] == 'movie' else 'tv_series'
            evidence = export_urls[kind] + ' | ' + export_urls['adult_' + kind]
        original_title = originals.get(key, '')
        new_id = None
        status, action = 'ambiguous', 'Unverified: source does not supply a title'
        typed = 'present' if key in partitions else 'absent' if old_id else 'no ID'
        if typed == 'absent':
            action += ' and the dated export lacks the typed ID'
        displayed_key = identity(title)
        official_names = [resolved.get('title'), resolved.get('originalTitle'), original_title]
        names_match = bool(displayed_key and any(displayed_key == identity(name) for name in official_names))
        year_match = bool(year and resolved.get('year') == year)
        imdb_match = bool(imdb and imdb == resolved.get('imdbId'))
        imdb_conflict = bool(imdb and resolved.get('imdbId') and not imdb_match)
        imdb_kind, imdb_primary, imdb_original, imdb_year = imdb_details.get(imdb, ('', '', '', ''))
        imdb_verified = (imdb_match and str(year) == imdb_year and
                         displayed_key in (identity(imdb_primary), identity(imdb_original)) and
                         imdb_kind in (
                             ('movie', 'short', 'tvMovie', 'video') if key[0] == 'movie'
                             else ('tvSeries', 'tvMiniSeries', 'tvSpecial', 'tvShort')
                         ))
        override = by_review.get((*key, displayed_key, year))
        evidence = ' | '.join(filter(None, [evidence, resolved.get('url'), item.get('sourceEvidence')]))
        provider_title = item['originalTitle']
        if scope == 'live search' and key[0] == 'tv':
            provider_title = strip_series_decoration(provider_title, year)
        provider_name = identity(provider_title) if scope == 'live search' else displayed_key
        provider_name_matches = provider_name == displayed_key or provider_name in {
            identity(name) for name in official_names if name
        }
        if not old_id:
            status, action = 'missing', 'No matching typed provider TMDB ID supplied'
        elif override:
            status, action = override['status'], override['action']
            evidence = ' | '.join(filter(None, [evidence, *override['evidence']]))
            if status in ('matched', 'corrected', 'source unavailable'):
                new_id = override.get('newId', old_id)
                result_key = (key[0], new_id)
                resolved = details.get(result_key, {})
                if result_key not in partitions or resolved.get('type') != key[0]:
                    raise ValueError(f'Reviewed destination lacks official typed evidence: {result_key}')
        elif key in partitions and resolved.get('type') == key[0] and provider_name_matches and (
            (names_match and year_match and not imdb_conflict) or imdb_verified
        ):
            new_id = old_id
            status, action = 'matched', 'Retain typed ID'
            if imdb_verified:
                evidence += f' | https://www.imdb.com/title/{imdb}/'
        elif key not in partitions and (not resolved.get('title')):
            status, action = 'missing', 'Typed ID absent from both TMDB export partitions'
        elif title:
            action = 'Unverified: title, year, IMDb or official metadata requires review'
            if imdb_conflict:
                action = 'Block known TMDB/IMDb conflict. Verified replacement unavailable in this source'
        if title and status in ('ambiguous', 'missing'):
            issues.setdefault((*key, title, year), []).append(item)
        if title and status in ('matched', 'corrected', 'source unavailable'):
            aliases[key[0], new_id].add(title)
            if override:
                aliases[key[0], new_id].update(override.get('aliases', []))
            if year and (imdb_verified or (override and override.get('retainYear', False))):
                verified_years[key[0], new_id].add(year)
        record = [
            source, reference, scope, key[0], title, item.get('suppliedTitle', title), item['originalTitle'],
            year, old_id, imdb, typed, original_title,
            old_detail.get('title', ''), old_detail.get('year', ''), old_detail.get('imdbId', ''),
            resolved.get('title', '') if new_id else '',
            originals.get((key[0], new_id), '') if new_id else '',
            resolved.get('year', '') if new_id else '',
            resolved.get('imdbId', '') if new_id else '', new_id, evidence, status, action,
        ]
        writer.writerow(record)
        if title and status in ('ambiguous', 'missing'):
            unresolved_writer.writerow(record)
        for group in (source, scope, 'TOTAL'):
            stats[group].update([status, 'rows', 'bulk_' + typed])
            if old_id:
                unique[group].add(key)
            if status in ('matched', 'corrected', 'source unavailable'):
                stats[group].update(['verified rows'])
                verified_unique[group].add((key[0], new_id))

summary = {group: {**stats[group], 'verified row percent': round(100 * stats[group]['verified rows'] / stats[group]['rows'], 2),
                   'unique old typed IDs': len(unique[group]),
                   'unique verified typed IDs': len(verified_unique[group])} for group in stats}
(output / 'coverage.json').write_text(json.dumps(summary, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
(root / 'review-queue.tsv').write_text('\n'.join('\t'.join(map(str, [
    media_type, media_id, title, year, details.get((media_type, media_id), {}).get('title', ''),
    details.get((media_type, media_id), {}).get('year', ''), originals.get((media_type, media_id), ''),
    ', '.join(dict.fromkeys(row['scope'] for row in entries)),
])) for (media_type, media_id, title, year), entries in issues.items()), encoding='utf-8')

identities = []
for (media_type, media_id), detail in sorted(details.items()):
    if 'title' not in detail:
        continue
    key = (media_type, media_id)
    official = [detail['title'], originals.get(key, ''), detail.get('originalTitle', '')]
    titles = list(dict.fromkeys(filter(None, official + sorted(aliases[key]))))
    entry = dict(titles=titles, year=detail['year'])
    if detail.get('imdbId'):
        entry['imdbId'] = detail['imdbId']
    alternate_years = sorted(verified_years[key] - {detail['year']})
    if alternate_years:
        entry['alternateYears'] = alternate_years
    content = ', '.join(f'{field}: {json.dumps(value, ensure_ascii=False)}' for field, value in entry.items())
    identities.append(f"  '{media_type}:{media_id}': {{ {content} }},")
missing_keys = [f'{key[0]}:{key[1]}' for key, item in sorted(details.items())
                if item['status'] == 404 and key not in partitions]
(output / 'tmdbIdentities.generated.ts').write_text(
    'interface TmdbIdentity {\n'
    '  titles: readonly string[];\n'
    '  year: number;\n'
    '  imdbId?: string;\n'
    '  alternateYears?: readonly number[];\n'
    '}\n\n'
    '// Generated by scripts/tmdb-audit-report.py from the official TMDB snapshot and reviewed aliases.\n'
    'export const TMDB_IDENTITIES: Record<string, TmdbIdentity | undefined> = {\n'
    + '\n'.join(identities) + '\n};\n\n'
    '// Missing from both export partitions and the official detail endpoint.\n'
    'export const TMDB_MISSING_IDENTITIES: ReadonlySet<string> = new Set([\n'
    + ''.join(f"  '{key}',\n" for key in missing_keys) + ']);\n',
    encoding='utf-8',
)
