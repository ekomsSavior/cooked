# Mobile broadband Internet traffic, 2024

[Download the country table](internet.csv). Each row gives a country or territory code (`id`), calendar year (`year`) and the reported annual volume in exabytes (`mobile_eb`, where 1 EB = 10¹⁸ bytes).

The International Telecommunication Union (ITU) defines this measure as uploads and downloads combined over 3G or later mobile services within each country. It excludes fixed broadband. See [ITU indicator i136mw](https://www.itu.int/itu-d/sites/projectumc/wp-content/uploads/sites/42/2024/07/ITU-Core-WTI-indicators-for-measuring-UMC.pdf#page=19).

These are national usage statistics. They cannot identify traffic origins or destinations at a website, describe routes, establish activity at a particular data center, or measure security risk. The Atlas counts refer to a separate 2026 snapshot. Comparing the two years cannot establish a causal relationship.

## Coverage and reproduction

The [World Bank Data Catalog](https://datacatalog.worldbank.org/search/dataset/0067055/itu-data-hub) distributes the public [ITU_DH CSV](https://datacatalogfiles.worldbank.org/ddh-published/0067055/DR0095956/ITU_DH.csv). This extract uses the 14 March 2026 release, accessed 27 December 2026.

1. Keep `INDICATOR=TRAF_MOB_BB`, `TIME_PERIOD=2024`, `FREQ=A`, `UNIT_MEASURE=XB_Y` and `UNIT_MULT=0`.
2. Require public observations (`OBS_CONF=PU`) with normal status (`OBS_STATUS=A`). Exclude any flagged estimates or imputations. The published status alone cannot verify how every national provider collected its figures.
3. Retain only `REF_AREA` codes in [regions.csv](regions.csv). Rename `REF_AREA`, `TIME_PERIOD` and `OBS_VALUE` to `id`, `year` and `mobile_eb`. Sort by code. Preserve the original numeric strings without rounding, interpolation or filling gaps.

All 142 rows match regional codes. Of the 126 countries and territories with Atlas records, 106 have a reported traffic value. Use a left join on the country code and keep missing observations blank. Sums describe only the reported subset. Check unusual figures against national reporting methods before drawing comparisons.

Source CSV SHA-256 `0cf5466ff48d6a4597559de282e938fb08117dfcb6776dda414c80e3a7e7de29`

Extract SHA-256 `527a8cd285453d36196046b1b76726c153c59f2af0644ea6aa79d0e38d91ada5`

## Attribution and reuse

International Telecommunication Union, [ITU DataHub](https://datahub.itu.int/), via the World Bank. COOKED selected one indicator and year, renamed columns and sorted the records.

The World Bank catalogue lists CC BY 4.0. This separate traffic extract follows the more restrictive [ITU DataHub terms](https://datahub.itu.int/about/) under [CC BY-NC-SA 3.0 IGO](https://creativecommons.org/licenses/by-nc-sa/3.0/igo/). Use it for noncommercial purposes, retain attribution, identify changes and share adaptations under the same terms. ITU does not endorse this project.
