"""Fetch an audit snapshot from public metadata endpoints. No embed requests."""
import concurrent.futures
import gzip
import html
import json
import re
import sys
import threading
import time
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
from urllib.parse import urlencode

root = Path(sys.argv[1])
mode = sys.argv[2]
root.mkdir(parents=True, exist_ok=True)
lock = threading.Lock()
next_request = 0


def get(url, interval):
    global next_request
    with lock:
        delay = max(0, next_request - time.monotonic())
        next_request = time.monotonic() + delay + interval
    time.sleep(delay)
    request = Request(url, headers={
        'Accept-Language': 'en-US', 'Accept-Encoding': 'gzip',
        'User-Agent': 'MovieDekho catalogue metadata audit',
    })
    try:
        with urlopen(request, timeout=12) as response:
            data = response.read()
            if response.headers.get('Content-Encoding') == 'gzip':
                data = gzip.decompress(data)
            return response.status, data.decode('utf-8')
    except HTTPError as error:
        return error.code, ''
    except (URLError, TimeoutError, OSError):
        return 0, ''


def latest():
    for media_type, route in [('movie', 'movies'), ('tv', 'tvshows')]:
        page = 1
        while True:
            url = f'https://vidsrc.sh/{route}/latest/page-{page}.json'
            status, body = get(url, 0.5)
            if status != 200:
                raise RuntimeError(f'{status} {url}')
            response = json.loads(body)
            (root / f'latest-{media_type}-{page}.json').write_text(body, encoding='utf-8')
            if page >= int(response['pages']):
                break
            page += 1


def live_search(queries):
    rows = []
    lookup = {}
    for query in queries:
        for media_type, kind in [('movie', 'movie'), ('tv', 'series')]:
            encoded = urlencode({'search': query}).replace('+', '%20')
            url = f'https://v3-cinemeta.strem.io/catalog/{kind}/top/{encoded}.json'
            status, body = get(url, 0.5)
            if status != 200:
                print(f'Cinemeta HTTP {status}: {kind} {query}', flush=True)
                continue
            for index, meta in enumerate(json.loads(body).get('metas', [])[:8], 1):
                imdb = meta.get('id', '')
                if meta.get('type') != kind or not re.fullmatch(r'tt\d+', imdb):
                    continue
                provider_url = f'https://vidsrc.sh/info/{media_type}/{imdb}.json'
                if provider_url not in lookup:
                    provider_status, provider_body = get(provider_url, 0.5)
                    lookup[provider_url] = json.loads(provider_body) if provider_status == 200 else {}
                item = lookup[provider_url]
                year = re.match(r'\d{4}', str(meta.get('releaseInfo', '')))
                ids_match = item.get('imdb_id') == imdb and item.get('type') == media_type
                rows.append(dict(
                    source='Cinemeta → VidSrc search', reference=f'{query} #{index}',
                    scope='live search', type=media_type, id=item.get('tmdb_id') if ids_match else None,
                    title=meta.get('name', ''), originalTitle=item.get('title') or '',
                    year=int(year[0]) if year else None, imdbId=imdb, sourceEvidence=url + ' | ' + provider_url,
                ))
    (root / 'live-search.json').write_text(json.dumps(rows, ensure_ascii=False), encoding='utf-8')


def tmdb(key):
    media_type, media_id = key
    dest = root / 'tmdb' / f'{media_type}-{media_id}.json'
    if dest.exists():
        return
    url = f'https://www.themoviedb.org/{media_type}/{media_id}'
    status, body = get(url + '?language=en-US', 0.27)
    result = {'status': status, 'url': url}
    for block in re.findall(r'<script type="application/ld\+json">\s*(.*?)\s*</script>', body, re.S):
        try:
            data = json.loads(block)
        except json.JSONDecodeError:
            continue
        if not isinstance(data, dict) or not re.fullmatch(
            re.escape(url) + r'(?:-[^/?#]+)?/?', data.get('url', '')
        ):
            continue
        if data.get('@type') not in ('Movie', 'TVSeries'):
            continue
        year = re.search(r'class="tag release_date">\s*\((\d{4})\)', body)
        title_tag = re.search(r'<title>(.*?)</title>', body)
        if not year and title_tag:
            year = re.search(r'\((?:TV Series )?(\d{4})[)–-]', title_tag.group(1))
        result.update(
            title=html.unescape(data['name']),
            year=int(year.group(1)) if year else int(data.get('datePublished', '')[:4] or 0),
            releaseDate=data.get('datePublished', ''),
            type='movie' if data['@type'] == 'Movie' else 'tv',
            imdbId=next(iter(re.findall(r'imdb\.com/title/(tt\d+)', json.dumps(data.get('sameAs', [])))), ''),
            originalTitle=data.get('alternateName', ''),
        )
        break
    if status in (200, 404) and (status == 404 or 'title' in result):
        dest.write_text(json.dumps(result, ensure_ascii=False), encoding='utf-8')
    else:
        print(f'Unresolved response {media_type}:{media_id} HTTP {status}', flush=True)


def search(key):
    media_type, title = key
    dest = root / 'search' / (media_type + '-' + re.sub(r'\W+', '_', title)[:100] + '.json')
    if dest.exists():
        return
    url = f'https://www.themoviedb.org/search/{media_type}?' + urlencode({
        'query': title, 'language': 'en-US',
    })
    status, body = get(url, 0.5)
    if status != 200:
        print(f'Search HTTP {status}: {media_type} {title}', flush=True)
        return
    results = []
    for card in body.split('comp:media-card')[1:]:
        slug = re.search(r'href="/(movie|tv)/(\d+)[^"]*"', card)
        name = re.search(r'<h2[^>]*><span>(.*?)</span></h2>', card, re.S)
        date = re.search(r'class="release_date[^"]*">(.*?)</span>', card, re.S)
        summary = re.search(r'<div class="mt-4 [^"]*"><p>(.*?)</p>', card, re.S)
        if slug and name and slug[1] == media_type:
            results.append(dict(
                id=int(slug[2]), title=html.unescape(re.sub(r'<[^>]+>', '', name[1])),
                date=html.unescape(date[1]) if date else '',
                summary=html.unescape(re.sub(r'<[^>]+>', '', summary[1])) if summary else '',
            ))
    dest.write_text(json.dumps(dict(query=title, results=results), ensure_ascii=False), encoding='utf-8')


if mode == 'latest':
    latest()
elif mode == 'live-search':
    live_search(sys.argv[3:])
elif mode == 'tmdb':
    (root / 'tmdb').mkdir(exist_ok=True)
    keys = set()
    for item in json.loads((root / 'static.json').read_text(encoding='utf-8-sig')):
        if item['id']:
            keys.add((item['type'], item['id']))
    for feed in root.glob('latest-*-*.json'):
        media_type = feed.name.split('-')[1]
        for item in json.loads(feed.read_text(encoding='utf-8'))['result']:
            if str(item.get('tmdb_id', '')).isdigit() and int(item['tmdb_id']) > 0:
                keys.add((media_type, int(item['tmdb_id'])))
    searches = root / 'live-search.json'
    if searches.exists():
        for item in json.loads(searches.read_text(encoding='utf-8')):
            if str(item['id']).isdigit() and int(item['id']) > 0:
                keys.add((item['type'], int(item['id'])))
    if len(sys.argv) > 3:
        for key in sys.argv[3:]:
            media_type, media_id = key.split(':')
            keys.add((media_type, int(media_id)))
    print(f'Fetching up to {len(keys)} distinct typed records', flush=True)
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as executor:
        for count, _ in enumerate(executor.map(tmdb, sorted(keys)), start=1):
            if count % 100 == 0:
                print(f'{count}/{len(keys)} complete', flush=True)
elif mode == 'search':
    (root / 'search').mkdir(exist_ok=True)
    keys = set()
    for line in (root / 'review-queue.tsv').read_text(encoding='utf-8').splitlines():
        media_type, _, title, _, official, _, original, scopes = line.split('\t')
        if ('static' in scopes or 'generation input' in scopes) and title not in (official, original):
            keys.add((media_type, title))
    print(f'Searching {len(keys)} distinct title queries', flush=True)
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as executor:
        list(executor.map(search, sorted(keys)))
else:
    raise ValueError(mode)
