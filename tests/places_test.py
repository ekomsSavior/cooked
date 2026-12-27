"""Offline checks for published place aggregates and separate company disclosures."""
import csv
import json
import sys
import unittest
from collections import defaultdict
from datetime import date
from decimal import Decimal
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'data'
sys.path.insert(0, str(ROOT))
from scripts.build import collect, collect_places, traffic_rows


def source_rows(filename):
    with (DATA / filename).open(encoding='utf-8', newline='') as stream:
        return list(csv.DictReader(stream))


def totals(rows, key):
    return [sum(column) for column in zip(*(row[key] for row in rows))]


class PlaceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.countries = {c['id']: c for c in collect()}
        cls.places = collect_places(list(cls.countries.values()))
        cls.by_country = defaultdict(list)
        for place in cls.places:
            cls.by_country[place['country']].append(place)
        cls.source = source_rows('dc_atlas_count_places.csv')

    def test_all_published_place_ids_and_coordinates(self):
        by_id = {p['id']: p for p in self.places}
        self.assertEqual(len(by_id), len(self.places))
        self.assertEqual(len(self.source), len(self.places))
        self.assertEqual(set(by_id), {r['record_id'] for r in self.source})
        self.assertEqual(len({(p['lon'], p['lat']) for p in self.places}), len(self.places))
        us_ids = {r['record_id'] for r in self.source if r['iso3_source'] == 'USA'}
        self.assertEqual(len(us_ids), 940)
        self.assertEqual({p['id'] for p in self.by_country['USA']}, us_ids)
        for row in self.source:
            with self.subTest(place=row['record_id']):
                p = by_id[row['record_id']]
                self.assertEqual(row['coord_precision'], 'city')
                self.assertEqual(p['name'], row['place_name'])
                self.assertEqual(p['ref'], row['place_ref'])
                self.assertEqual(p['country'], row['iso3_source'])
                self.assertEqual(p['region'], self.countries[p['country']]['region'])
                # A tolerance here could conceal jitter or rounding of the published city point.
                for axis in ('lon', 'lat'):
                    self.assertEqual(Decimal(str(p[axis])), Decimal(row[axis]))

    def test_status_size_and_type_categories_for_every_place(self):
        by_id = {p['id']: p for p in self.places}
        for row in self.source:
            with self.subTest(place=row['record_id']):
                p = by_id[row['record_id']]
                self.assertEqual(p['total'], int(row['n_records']))
                self.assertGreater(p['total'], 0)
                for values, prefix in (
                    ([p['current'], p['planned'], p['retired']], 'status'),
                    (p['sizes'], 'n_class_'),
                    (p['types'], 'n_type_'),
                ):
                    keys = (['n_operating_or_construction', 'n_planned', 'n_retired']
                            if prefix == 'status' else [k for k in row if k.startswith(prefix)])
                    self.assertEqual(values, [int(row[k]) for k in keys])
                    self.assertGreaterEqual(min(values), 0)
                    self.assertEqual(sum(values), p['total'])

    def test_place_coverage_is_a_subset_of_national_totals(self):
        self.assertEqual((len(self.countries), len(self.by_country)), (126, 111))
        self.assertEqual(len(self.places), 2303)
        self.assertEqual(sum(c['total'] for c in self.countries.values()), 9865)
        fields = ('total', 'current', 'planned', 'retired')
        self.assertEqual([sum(p[k] for p in self.places) for k in fields], [6087, 4069, 1820, 198])
        self.assertEqual(totals(self.places, 'sizes'), [2205, 1861, 1022, 91, 908])
        self.assertEqual(totals(self.places, 'types'), [2774, 1089, 671, 562, 386, 138, 467])
        for code, places in self.by_country.items():
            with self.subTest(country=code):
                country = self.countries[code]
                for field in fields:
                    self.assertLessEqual(sum(p[field] for p in places), country[field])
                for actual, limit in zip(totals(places, 'sizes'), country['sizes'], strict=True):
                    self.assertLessEqual(actual, limit)

    def test_ashburn_and_singapore_do_not_replace_country_totals(self):
        usa = self.by_country['USA']
        ashburn = json.loads((DATA / 'context.json').read_text(encoding='utf-8'))['ashburn']
        self.assertEqual([p['total'] for p in usa if p['name'] == ashburn['name']], [57])
        self.assertEqual(ashburn['records'], 57)
        self.assertEqual(sum(p['total'] for p in usa), 2420)
        self.assertEqual(self.countries['USA']['total'], 4038)
        singapore = self.by_country['SGP']
        self.assertEqual(len(singapore), 3)
        self.assertEqual({p['name']: p['total'] for p in singapore},
                         {'Singapore': 48, 'Loyang': 1, 'Boon Lay': 1})
        self.assertEqual(sum(p['total'] for p in singapore), 50)
        self.assertEqual(self.countries['SGP']['total'], 69)

    def assert_source(self, source):
        url = urlsplit(source)
        self.assertEqual(url.scheme, 'https')
        self.assertTrue(url.hostname)

    def assert_volume(self, value):
        self.assertIsInstance(value, str)
        self.assertRegex(value, r'^[0-9]+(?:\.[0-9]+)?\Z')
        self.assertGreaterEqual(Decimal(value), 0)

    def test_company_reports_and_annual_traffic_evidence(self):
        reports = json.loads((DATA / 'reports.json').read_text(encoding='utf-8'))
        self.assertGreaterEqual(len(reports), 33)
        self.assertEqual(len({(r['country'], r['name']) for r in reports}), len(reports))
        disclosed = {}
        for report in reports:
            with self.subTest(report=report['name']):
                self.assertIn(report['country'], self.countries)
                self.assertIn(report['kind'], ('Campus', 'Facility'))
                for field in ('name', 'operator', 'fact'):
                    self.assertTrue(report[field].strip())
                self.assert_source(report['source'])
                reviewed = date.fromisoformat(report['reviewed'])
                if report['parent'] is not None:
                    self.assertTrue(report['parent'].strip())
                    self.assert_source(report['parentSource'])
                traffic = report['traffic']
                if traffic is None:
                    continue
                self.assertEqual(report['kind'], 'Facility')
                self.assertIs(type(traffic['year']), int)
                self.assertTrue(1900 <= traffic['year'] <= reviewed.year)
                self.assertEqual(traffic['scope'], 'Annual facility totals')
                self.assertTrue(traffic['attribution'].strip())
                self.assertIn(traffic['unit'], ('PB', 'EB'))
                for direction in ('inbound', 'outbound'):
                    self.assert_volume(traffic[direction])
                disclosed[report['name']] = tuple(traffic[k] for k in ('year', 'unit', 'inbound', 'outbound'))
        # Preserve the published units, decimal precision and direction of each disclosure.
        self.assertEqual(disclosed['DATASIX'], (2025, 'PB', '275', '400'))
        self.assertEqual(disclosed['Rechenzentrum Graz'], (2023, 'EB', '0.004021', '0.010778'))
        self.assertEqual(disclosed['Rechenzentrum Salzburg Stadt'], (2025, 'EB', '3.7', '3.7'))

    def test_national_mobile_totals_remain_a_separate_series(self):
        rows = traffic_rows(list(self.countries.values()))
        self.assertEqual(rows, source_rows('internet.csv'))
        codes = {r['id'] for r in rows}
        self.assertEqual((len(rows), len(codes), len(codes & self.countries.keys())), (142, 142, 106))
        for row in rows:
            with self.subTest(country=row['id']):
                self.assertEqual(row['year'], '2024')
                self.assert_volume(row['mobile_eb'])


if __name__ == '__main__':
    unittest.main()
