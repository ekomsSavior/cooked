# Reproduce the regional shares

Use Python 3.8 or newer from the repository root. The script reads two local CSVs with the standard library. It runs offline.

```sh
python3 research/shares.py > shares.csv
```

## Read the results

Each row represents one [display region](../data/REGIONS.md). `WORLD` is the total across regions. Treat `NA` as North America when importing the file. Some software reads it as a missing value.

- `n_records` counts Atlas records. `pct_world` gives that row’s percentage of all records.
- Each remaining `n_` column gives a status count. Its `pct_` column gives the percentage **within that row**. Operating and under construction share one category. Planned and retired are separate.
- A blank percentage means the denominator was zero. Shares are rounded to two decimal places and can sum to slightly more or less than 100%.

The script joins [country counts](../data/dc_atlas_count_adm0.csv) to [regions](../data/regions.csv) by `unit_id = id`. It checks that IDs match uniquely and that nonnegative status counts sum to each row’s total. It sums counts before calculating shares so each record receives equal weight.

## Compare with weather or satellite summaries

1. Choose a country-level measure, such as mean air temperature over the month preceding the Atlas update on 8 October 2026. Record the source, units, boundary version, weighting method, quality flags and exact UTC start and end dates.
2. Match the external country codes to `unit_id` using a documented crosswalk. Review territory differences and unmatched IDs. Keep one observation per ID and time window. Use country summaries or area-weighted polygons. The map’s label points are unsuitable for sampling.
3. Join one window at a time before grouping by region. Report the matched coverage and how missing values were handled. A single inventory cannot measure trends across multiple weather windows.

A zero means the source lists no records for the unit. Check `coverage_note` before treating that as evidence of absence. The inventory does not measure operating capacity, electricity use or network traffic. Regional associations cannot establish causation, individual exposure or security risk.

## Credit and reuse

Kollar, Justin. [Atlas of Data Center Politics](https://www.atlasofdatacenterpolitics.com/), version 0.1.0. Infrastructure Lab, National University of Singapore, 2026. [AI Buildout Frontier, abf-dc v0.2.0](https://doi.org/10.5281/zenodo.23645541) adapted the national tables copied 14–18 October 2026 into country counts. Cooked groups those counts and calculates percentages.

Credit both sources and identify changes when reusing data under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The script uses the [MIT license](../LICENSE). [Machine-readable metadata](metadata.json) includes source dates, input checksums and methods.
