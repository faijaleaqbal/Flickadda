import { execFileSync } from 'node:child_process';
import vm from 'node:vm';
import ts from 'typescript';

const ref = process.argv[2] || 'HEAD';
const rows = [];
const sources = new Map();
const titleKey = ({ type, id }) => `${type}:${id}`;

function read(file) {
  if (!sources.has(file)) sources.set(file, execFileSync('git', ['show', `${ref}:${file}`], {
    encoding: 'utf8', maxBuffer: 12_000_000,
  }));
  return sources.get(file);
}

function literal(file, name) {
  const source = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true);
  for (const statement of source.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    for (const declaration of statement.declarationList.declarations) {
      if (declaration.name.getText(source) === name && declaration.initializer) {
        const initializer = declaration.initializer.getText(source);
        return vm.runInNewContext(`(${initializer})`, {}, { timeout: 1000 });
      }
    }
  }
  throw new Error(`Missing ${name} in ${file}`);
}

function add(source, item, reference, context = item) {
  rows.push({
    source, reference, type: item.type, id: item.id, title: item.title ?? context.title ?? '',
    year: item.year || context.year || null, originalTitle: item.originalTitle || '',
    imdbId: item.imdbId || '',
  });
}

const catalogueFile = 'src/data/catalog.ts';
const generatedFile = 'src/data/catalogExtra.generated.ts';
const detailsFile = 'src/data/catalogDetails.ts';
const kidsFile = 'src/data/kidsCatalog.ts';
const ingestionFile = 'scripts/ingest-catalog.mjs';
const base = literal(catalogueFile, 'BASE_CATALOG');
const extra = literal(generatedFile, 'EXTRA_CATALOG');
const catalogue = new Map([...extra, ...base].map(row => [titleKey(row), row]));

function addReference(file, label, item) {
  add(file, item, label, catalogue.get(titleKey(item)) ?? {});
}

base.forEach((item, index) => add(catalogueFile, item, `BASE_CATALOG[${index}]`));
extra.forEach((item, index) => add(generatedFile, item, `EXTRA_CATALOG[${index}]`));
for (const [file, name] of [['src/data/heroSlides.ts', 'HERO_SLIDES'], [kidsFile, 'KIDS_ALLOWLIST']]) {
  literal(file, name).forEach((item, index) => addReference(file, `${name}[${index}]`, item));
}

function idReference(file, label, typedId) {
  const [type, id] = typedId.split(':');
  addReference(file, label, { type, id: Number(id) });
}

for (const match of read(kidsFile).matchAll(/'(tv|movie):([0-9]+)'/g)) {
  idReference(kidsFile, 'KIDS_BLOCKED_KEYS', match[0].slice(1, -1));
}
const shelfSource = read(catalogueFile);
const shelfStart = shelfSource.indexOf('const RAW_HOME_SHELVES');
const shelfEnd = shelfSource.indexOf('export const HOME_SHELVES', shelfStart);
for (const match of shelfSource.slice(shelfStart, shelfEnd).matchAll(/\{ type: '(movie|tv)', id: (\d+) \}/g)) {
  const line = shelfSource.slice(0, shelfStart + match.index).split('\n').length;
  idReference(catalogueFile, `RAW_HOME_SHELVES:${line}`, `${match[1]}:${match[2]}`);
}

for (const name of ['CAST_BY_TITLE_KEY', 'DIRECTORS_BY_TITLE_KEY', 'CREATORS_BY_TITLE_KEY',
  'RECOMMENDATIONS_BY_TITLE_KEY', 'COLLECTION_BY_TITLE_KEY', 'EPISODE_RUNTIME_SOURCE_BY_KEY']) {
  for (const [key, value] of Object.entries(literal(detailsFile, name))) {
    idReference(detailsFile, `${name}:${key}`, key);
    const related = name === 'RECOMMENDATIONS_BY_TITLE_KEY' ? value : value.items ?? [];
    related.forEach((item, index) => addReference(detailsFile, `${name}:${key}[${index}]`, item));
  }
}
for (const [file, name, type, id, seasons] of [
  [detailsFile, 'SVU_SEASON_1_EPISODES', 'tv', 2734, false],
  [detailsFile, 'SVU_SEASON_2_EPISODES', 'tv', 2734, false],
  ['src/data/breakingBadEpisodes.generated.ts', 'BREAKING_BAD_SEASONS', 'tv', 1396, true],
]) {
  if (!read(file).includes(`const ${name}:`)) continue;
  const value = literal(file, name);
  const episodes = seasons ? value.flatMap(season => season.episodes) : value;
  for (const { seasonNumber, episodeNumber, id: episodeId } of episodes) {
    addReference(file, `${name}:S${seasonNumber}E${episodeNumber}:${episodeId}`, { type, id });
  }
}
for (const [name, type] of [['EXTRA_MOVIES', 'movie'], ['ANIME_MOVIES', 'movie'],
  ['GENERAL_SHOWS', 'tv'], ['ANIME_SHOWS', 'tv']]) {
  literal(ingestionFile, name).forEach((item, index) =>
    addReference(ingestionFile, `${name}[${index}]`, { ...item, type }));
}
const snapshotFile = 'scripts/data/indian-films.wikidata.json';
for (const [language, { rows: films }] of Object.entries(JSON.parse(read(snapshotFile)))) {
  films.forEach((film, index) => add(snapshotFile, {
    type: 'movie', id: film.tmdb, title: film.title,
    year: Number(film.release?.slice(0, 4)) || null, imdbId: film.imdb,
  }, `${language}[${index}]`));
}
process.stdout.write(JSON.stringify(rows));
