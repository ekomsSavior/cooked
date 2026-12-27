# COOKED

[Open the website](https://cooked.churchofmalware.org/) · [Research data](https://cooked.churchofmalware.org/#data) · [saviorSEC](https://churchofmalware.org/work/) · [Gitea](https://git.churchofmalware.org/ek0mssavi0r/cooked) · [GitHub](https://github.com/ekomsSavior/cooked)

COOKED is a monochrome research atlas of published data center records. The 8 October 2026 snapshot contains 9,865 records across 126 countries and territories. Planned projects and retired records are included. More than one record can describe a single facility.

## Explore the data

- Galaxy groups the source records by country and region. Selecting a star shows its source label where available. Lines show how counts add up. They carry no information about network routes or measured traffic.
- World map offers a flat view and a globe. Each of the 2,303 markers uses a published city or town position. The represented places account for 6,087 records. The remaining 3,778 appear in national counts. US coverage includes 940 places and 2,420 records with a place reference.
- Research data provides searchable tables and downloads. The Atlas identifies 2,709 organization names across 9,801 records. A project name or applicant alone cannot establish ownership. The 64 records with no primary name remain unattributed.
- The report collection covers 35 facilities and campuses. Five have operator disclosures of annual incoming and outgoing data volume. The other 30 lack a comparable figure in the reviewed sources. National mobile broadband usage is a separate series. It cannot establish a particular facility's traffic.
- Optional traffic imports accept aggregate country totals from the reader's own sites. The page keeps them in memory until cleared or reloaded. Public downloads exclude imported data.

## Run the complete source tree

Use Python 3.10 or later. Run `python3 scripts/build.py` from the repository root. Open `dist/index.html` in a browser or serve the dist directory over HTTP. The output is self-contained. Publish only that directory at the website origin.

For browser tests, install Playwright and Chromium and run `node --test tests/browser.cjs tests/map.cjs`. Python checks run with `python3 -B -m unittest discover -s tests -p '*_test.py'`.

## Credits and reuse

- Code is [MIT licensed](LICENSE). Data and fonts retain their own terms.
- Justin Kollar, [Atlas of Data Center Politics](https://www.atlasofdatacenterpolitics.com/) v0.1.0, Infrastructure Lab, National University of Singapore, 2026. [AI Buildout Frontier v0.2.0](https://doi.org/10.5281/zenodo.23645541) adapted the national tables into country counts. COOKED groups those counts, computes shares and adds labels. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See the [methodology](https://aibuildoutfrontier.org/methodology/) for limits and the Ashburn note.
- International Telecommunication Union, ITU DataHub via the World Bank. The separate [2024 country extract](data/internet.csv) follows [CC BY-NC-SA 3.0 IGO](https://creativecommons.org/licenses/by-nc-sa/3.0/igo/). Preserve attribution, use for noncommercial purposes and share adaptations under the same terms. See [extraction notes](data/internet.md). No endorsement is implied.
- Public company notes summarize the linked operator reports and corporate disclosures, reviewed 27 December 2026. Verify terms with each publisher before reusing their materials.
- Approximate land artwork sampled from [Natural Earth 1:50m land](https://naturalearth.s3.amazonaws.com/50m_physical/ne_50m_land.zip), public domain, v4.1.0. Some small islands are omitted at this resolution.
- Space Grotesk and IBM Plex Mono are included under their respective [Space Grotesk](web/fonts/space-grotesk.LICENSE) and [Plex Mono](web/fonts/ibm-plex-mono.LICENSE) font licenses.
