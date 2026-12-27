"""Write the distribution of Atlas records by region and project status as CSV."""
import csv
import sys
from collections import Counter
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data"
STATUS = ("operating_or_construction", "planned", "retired")


def index(filename, key):
    rows = {}
    with (DATA / filename).open(encoding="utf-8", newline="") as source:
        for row in csv.DictReader(source):
            uid = row[key]
            if not uid or uid in rows:
                raise ValueError(f"Missing or duplicate {key} in {filename}: {uid!r}")
            rows[uid] = row
    return rows


def pct(count, total):
    return f"{100 * count / total:.2f}" if total else ""


def main():
    units = index("dc_atlas_count_adm0.csv", "unit_id")
    labels = index("regions.csv", "id")
    if units.keys() != labels.keys():
        raise ValueError("Country and region tables must contain the same IDs")

    groups = {}
    world = Counter()
    for uid, row in units.items():
        region = labels[uid]["region"]
        counts = {s: int(row["n_" + s]) for s in STATUS}
        if min(counts.values()) < 0 or sum(counts.values()) != int(row["n_records"]):
            raise ValueError(f"Inconsistent status counts for {uid}")
        groups.setdefault(region, Counter()).update(counts)
        world.update(counts)

    out = csv.writer(sys.stdout, lineterminator="\n")
    out.writerow(["region", "n_records", "pct_world"] +
                 ["n_" + s for s in STATUS] + ["pct_" + s for s in STATUS])
    for region, counts in [*sorted(groups.items()), ("WORLD", world)]:
        total = sum(counts.values())
        out.writerow([region, total, pct(total, sum(world.values()))] +
                     [counts[s] for s in STATUS] + [pct(counts[s], total) for s in STATUS])


if __name__ == "__main__":
    main()
