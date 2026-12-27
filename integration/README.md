# Add COOKED to saviorSEC

Run the installer from the COOKED repository against a **local copy** of the Church of Malware static site. Use Python 3.9 or newer. The first command lists proposed edits. The second writes them.

```sh
python3 integration/install.py /path/to/site
python3 integration/install.py /path/to/site --apply
```

The installer adds a **COOKED** tab beside **saviorSEC** in matching HTML navigation menus. It appends the next numbered card to `work/index.html` and copies the illustration to `work/art/cooked.svg`. The card links to the galaxy, the same [research data](https://cooked.churchofmalware.org/#data) shown by the map, and the [Gitea repository](https://git.churchofmalware.org/ek0mssavi0r/cooked).

The illustration shows how public records for countries and territories add up to regional totals. Each outer point represents one entry with a positive count in the 8 October 2026 snapshot. Check the metadata and download the original counts from the Research data tab. The illustration uses Justin Kollar’s [Atlas of Data Center Politics](https://doi.org/10.5281/zenodo.23645541), Infrastructure Lab, National University of Singapore, adapted by AI Buildout Frontier and grouped by COOKED under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

The installer expects the current `Main navigation` menu with its `/work/` link, a `work-index`, and a `work-grid` containing `research-card` articles. Review the resulting diff and open `/work/#cooked` in the site's preview. A second run should report zero changes. Deployment and domain configuration remain separate.

Run the integration tests with `python3 -B -m unittest discover -s integration`.
