"""Build an offline page from the pinned Atlas and public disclosures."""
from collections import Counter
import base64
import csv
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / 'web'
DATA = ROOT / 'data'
ATLAS = DATA / 'dc_atlas_count_adm0.csv'
DIGEST = '4ed23afe34e297ff2f71639ab145488b5b292b9978f7087c787f73eab3b1db51'


def read_rows(path):
    with path.open(encoding='utf-8', newline='') as stream:
        return list(csv.DictReader(stream))


def collect():
    if hashlib.sha256(ATLAS.read_bytes()).hexdigest() != DIGEST:
        raise ValueError("Unexpected snapshot. Verify the source and edition before building.")
    pins = read_rows(DATA / 'regions.csv')
    points = {p['id']: p for p in pins}
    rows = read_rows(ATLAS)
    if not (len(rows) == len(points) == len(pins) == 242 and {r['unit_id'] for r in rows} == points.keys()):
        raise ValueError("Missing or duplicate region keys")
    countries = []
    for row in rows:
        code = row['unit_id']
        point = points[code]
        n, current, planned, retired = (int(row['n_' + k]) for k in
            ('records', 'operating_or_construction', 'planned', 'retired'))
        if current + planned + retired != n or min(current, planned, retired) < 0:
            raise ValueError(f"Status mismatch for {code}")
        # An unlisted territory is not a measurement of zero facilities.
        if not n:
            continue
        lat, lon = float(point['lat']), float(point['lon'])
        if not (-90 <= lat <= 90 and -180 <= lon <= 180 and point['region'] in ('NA','SA','AS','EU','OC','AF')):
            raise ValueError(f"Invalid region metadata for {code}")
        sizes = [int(row['n_class_' + k]) for k in ('lt10','10_99','100_999','ge1000','unknown')]
        if sum(sizes) != n or min(sizes) < 0:
            raise ValueError(f"Size mismatch for {code}")
        name = {'MNP':'Northern Mariana Islands','PYF':'French Polynesia'}.get(code,row['name'])
        countries.append(dict(id=code, name=name, sizes=sizes, region=point['region'], lat=lat,
                              lon=lon, total=n, current=current, planned=planned, retired=retired))
    if len(countries) != 126 or sum(x['total'] for x in countries) != 9865:
        raise ValueError("Country and territory totals do not match the published edition")
    return sorted(countries, key=lambda c: -c['total'])


def collect_places(countries):
    path = DATA / 'dc_atlas_count_places.csv'
    expected = 'cd55007458a9712fe85ff6bd11395bd95c474d08512b331f56989285bcf97f48'
    if hashlib.sha256(path.read_bytes()).hexdigest() != expected:
        raise ValueError('Verify the place file against the ABF v0.2.0 checksum')
    by_id = {row['id']: row for row in countries}
    places = []
    for row in read_rows(path):
        code = row['iso3_source']
        lat, lon = float(row['lat']), float(row['lon'])
        if row['coord_precision'] != 'city' or not (-90 <= lat <= 90 and -180 <= lon <= 180):
            raise ValueError('Missing or invalid city point')
        def counts(columns):
            return [int(row['n_' + key]) for key in columns.split()]
        n = int(row['n_records'])
        status = counts('operating_or_construction planned retired')
        sizes = counts('class_lt10 class_10_99 class_100_999 class_ge1000 class_unknown')
        types = counts('type_colocation type_telecom type_developer_investor type_cloud '
                       'type_enterprise_it type_ai_compute type_other')
        if n < 1 or any(sum(group) != n or min(group) < 0 for group in (status, sizes, types)):
            raise ValueError('Inconsistent counts at ' + row['record_id'])
        places.append(dict(id=row['record_id'], name=row['place_name'], ref=row['place_ref'],
                           country=code, region=by_id[code]['region'], lat=lat, lon=lon,
                           total=n, current=status[0], planned=status[1], retired=status[2],
                           sizes=sizes, types=types))
    if len({r['id'] for r in places}) != len(places) or len({(r['lat'],r['lon']) for r in places}) != len(places):
        raise ValueError('Check repeated IDs or repeated place coordinates')
    for code, country in by_id.items():
        listed = [r for r in places if r['country'] == code]
        for field in ['total','current','planned','retired']:
            if sum(r[field] for r in listed) > country[field]:
                raise ValueError('Check place totals against ' + code)
    return sorted(places, key=lambda c: (-c['total'], c['name']))


def embed(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(',', ':')).replace('<', r'\u003c')


def collect_organizations(countries, places):
    path = DATA / 'organizations.csv'
    if hashlib.sha256(path.read_bytes()).hexdigest() != '8fc868aaddf7e3fff923c1041c47cd828be68b8b24b5de81dfac2fd57433143d':
        raise ValueError('Reproduce organizations.csv with research/organizations.py before building')
    rows = []
    statuses = ['Operating / Construction', 'Planned', 'Retired']
    by_country, by_place = Counter(), Counter()
    for row in read_rows(path):
        iso, ref = row['iso3_source'], row['place_ref']
        n = int(row['n_records'])
        status = statuses.index(row['status_raw'])
        name = row['operator']
        if not name or n <= 0:
            raise ValueError('Invalid organization name or count')
        by_country[iso, status] += n
        if ref:
            by_place[iso, ref, status] += n
        rows.append([iso, ref, None if name == 'Unknown primary actor' else name,
                     row['operator_type'], status, row['atlas_confidence'], n])
    fields = ('current', 'planned', 'retired')
    expected_country = Counter({(c['id'], i): c[f] for c in countries for i, f in enumerate(fields) if c[f]})
    expected_place = Counter({(p['country'], p['ref'], i): p[f] for p in places for i, f in enumerate(fields) if p[f]})
    if by_country != expected_country or by_place != expected_place:
        raise ValueError('Organization records do not reconcile with the geographic tables')
    return rows


def traffic_rows(countries):
    path = DATA / 'internet.csv'
    expected = '527a8cd285453d36196046b1b76726c153c59f2af0644ea6aa79d0e38d91ada5'
    if hashlib.sha256(path.read_bytes()).hexdigest() != expected:
        raise ValueError('Check the ITU extract and its attribution')
    rows = read_rows(path)
    ids = {r['id'] for r in rows}
    if not len(rows) == len(ids) == 142 or len(ids.intersection(c['id'] for c in countries)) != 106:
        raise ValueError('Unexpected coverage in the ITU extract')
    return rows


def build():
    html = (WEB / 'index.html').read_text()
    style = (WEB / 'style.css').read_text() + (WEB / 'dataset.css').read_text()
    for font in ('space-grotesk', 'ibm-plex-mono'):
        source = (WEB / 'fonts' / (font + '.woff2')).read_bytes()
        style = style.replace(f'fonts/{font}.woff2', 'data:font/woff2;base64,' + base64.b64encode(source).decode())
        style += '\n/* ' + (WEB / 'fonts' / (font + '.LICENSE')).read_text() + ' */'
    html = html.replace('<link rel="stylesheet" href="style.css">', f'<style>{style}</style>')
    countries = collect()
    places = collect_places(countries)
    info = {'countries': countries, 'places': places, 'context': json.loads((DATA / 'context.json').read_text()), 'csv': ATLAS.read_text(),
            'organizations': collect_organizations(countries, places),
            'participants': json.loads((DATA / 'participants.json').read_text()),
            'reports': json.loads((DATA / 'reports.json').read_text()),
            'internet': traffic_rows(countries)}
    html = html.replace('<!-- SNAPSHOT -->', f'<script>const snapshot = {embed(info)};</script>')
    for filename in ['land', 'globe', 'coast-data', 'coast', 'traffic', 'map', 'organizations', 'dataset', 'app']:
        js = (WEB / (filename + '.js')).read_text()
        if '</script' in js.lower():
            raise ValueError(f"Unsafe script end tag in {filename}")
        html = html.replace(f'<script src="{filename}.js"></script>', f'<script>\n{js}\n</script>')
    out = ROOT / 'dist' / 'index.html'
    out.parent.mkdir(exist_ok=True)
    out.write_text(html, encoding='utf-8')
    print(f'Built {out} ({out.stat().st_size:,} bytes)')


if __name__ == '__main__':
    build()
