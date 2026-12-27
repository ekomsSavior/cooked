"""Reproduce COOKED's organization summaries from the pinned, published ABF edition."""
from collections import Counter
from pathlib import Path
import csv
import hashlib
import sys

SOURCE = 'https://data.aibuildoutfrontier.org/abf-dc/v0.2.0/dc_atlas_points.csv'
DIGEST = 'b4d4aabdbed7d76cc13081bcabe1db6426fe9af57b2781bc3e5f40c93bed1df5'
FIELDS = ('iso3_source', 'place_ref', 'operator', 'operator_type', 'status_raw', 'atlas_confidence')


def summarize(source, out):
    if hashlib.sha256(source.read_bytes()).hexdigest() != DIGEST:
        raise ValueError('Expected the ABF v0.2.0 table, see ' + SOURCE)
    with source.open(encoding='utf-8', newline='') as stream:
        groups = Counter(tuple(row[col] for col in FIELDS) for row in csv.DictReader(stream))
    writer = csv.writer(out, lineterminator='\n')
    writer.writerow((*FIELDS, 'n_records'))
    for key, count in sorted(groups.items()):
        writer.writerow((*key, count))


if __name__ == '__main__':
    summarize(Path(sys.argv[1]), sys.stdout)
