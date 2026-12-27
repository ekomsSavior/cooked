'use strict';
globalThis.setupData = function setupData({
  countries,
  regions,
  organizations,
  onSelect,
  openDialog,
  download,
  fmt,
  icon,
}) {
  const byId = (id) => document.getElementById(id);
  const view = byId('dataset');
  const search = byId('filter');
  const region = byId('filter-region');
  const head = byId('columns');
  const body = byId('records');
  const scroll = view.querySelector('.table-scroll');
  const regionNames = new Map(regions.map((r) => [r.id, r.name]));
  const countryNames = new Map(countries.map((c) => [c.id, c.name]));
  const places = snapshot.places;
  const placesByCountry = new Map(countries.map((c) => [c.id, []]));
  for (const p of places) placesByCountry.get(p.country).push(p);

  const metrics = [
    ['total', 'Total records'],
    ['current', 'Operating or under construction'],
    ['planned', 'Planned'],
    ['retired', 'Retired'],
  ];
  const normalize = (text) =>
    text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  const count = (list, key = 'total') => list.reduce((sum, row) => sum + row[key], 0);
  const placeCount = (list) => fmt(list.length) + (list.length === 1 ? ' place' : ' places');
  const searchText = new Map();
  for (const c of countries) {
    const names = snapshot.reports
      .filter((p) => p.country === c.id)
      .map((p) => [p.name, p.operator, p.parent].join(' '));
    const towns = placesByCountry.get(c.id);
    searchText.set(c, normalize([c.name, c.id, ...names, organizations.scopes.get(c.id).search, ...towns.map((p) => p.name+' '+(organizations.scopes.get(p.id).extra?.entity||''))].join(' ')));
    for (const p of towns) {
      searchText.set(p, normalize([p.name, c.id, c.name, p.ref,organizations.scopes.get(p.id).search].join(' ')));
    }
  }

  let byPlace = false;
  let columns;
  let sort = 'total';
  let direction = -1;
  let rows = [];
  let selectedPlaces = [];
  const totals = metrics.map(([, label]) => {
    const item = document.createElement('div');
    const value = document.createElement('strong');
    item.append(value, label);
    byId('summary').append(item);
    return value;
  });
  const scope = document.createElement('div');
  scope.className = 'data-scope';
  scope.innerHTML = `
    <div role="group" aria-label="Group records by">
      <button id="show-countries" aria-controls="records">Countries</button>
      <button id="show-places" aria-controls="records">Places</button>
    </div>
    <span id="place-coverage"></span>`;
  byId('summary').after(scope);
  byId('show-countries').onclick = () => setLevel(false);
  byId('show-places').onclick = () => setLevel(true);
  for (const [id, name] of regionNames) region.add(new Option(name, id));
  scroll.tabIndex = 0;
  scroll.setAttribute('role', 'region');

  function setLevel(placesSelected) {
    byPlace = placesSelected;
    byId('show-places').setAttribute('aria-pressed', byPlace);
    byId('show-countries').setAttribute('aria-pressed', !byPlace);
    search.placeholder = byPlace
      ? 'Search place, code or company'
      : 'Search country, place or company';
    search.setAttribute('aria-label', byPlace ? 'Filter places' : 'Filter countries');
    scroll.setAttribute(
      'aria-label',
      byPlace ? 'Record counts by place' : 'Record counts by country or territory',
    );
    columns = [
      ['name', byPlace ? 'Place' : 'Country or territory'],
      metrics[0],
      byPlace ? ['country', 'Country or territory'] : ['region', 'Region'],
      ['orgCount','Organization names'],
      ...metrics.slice(1),
      byPlace ? ['ref', 'Place reference'] : ['eb', 'Mobile EB · 2024'],
    ];
    if (!columns.some(([key]) => key === sort)) {
      sort = 'total';
      direction = -1;
    }
    head.replaceChildren();
    for (const [key, label] of columns) {
      const th = document.createElement('th');
      th.scope = 'col';
      const button = document.createElement('button');
      button.textContent = label;
      button.title = 'Sort by ' + label.toLowerCase();
      button.onclick = () => {
        direction =
          key === sort ? -direction : ['name', 'region', 'country', 'ref'].includes(key) ? 1 : -1;
        sort = key;
        render();
      };
      th.append(button);
      head.append(th);
    }
    scroll.scrollLeft = 0;
    render();
  }

  function field(row, key) {
    if(key==='orgCount')return organizations.scopes.get(row.id).list.length;
    if (key === 'region') return regionNames.get(row.region);
    if (key === 'country') return countryNames.get(row.country);
    return row[key];
  }

  function compare(a, b) {
    const left = field(a, sort);
    const right = field(b, sort);
    if (left == null || right == null) {
      if (left == null && right == null) return a.name.localeCompare(b.name, 'en');
      return left == null ? 1 : -1;
    }
    const diff = typeof left === 'string' ? left.localeCompare(right, 'en') : left - right;
    return direction * diff || a.name.localeCompare(b.name, 'en') || a.id.localeCompare(b.id);
  }

  function render() {
    const query = normalize(search.value.trim());
    const code = query.toUpperCase();
    const list = byPlace ? places : countries;
    const matches = countryNames.has(code)
      ? (row) => (byPlace ? row.country : row.id) === code
      : (row) => searchText.get(row).includes(query);
    rows = list
      .filter((row) => (!region.value || row.region === region.value) && matches(row))
      .sort(compare);
    selectedPlaces = byPlace ? rows : rows.flatMap((c) => placesByCountry.get(c.id));
    byId('place-coverage').textContent = byPlace
      ? 'Points show towns or cities. Source · U.S. Census Bureau and GeoNames via AI Buildout Frontier.'
      : selectedPlaces.length
        ? `${fmt(count(selectedPlaces))} of ${fmt(count(rows))} selected ${count(rows) === 1 ? 'record has' : 'records have'} city-level data across ${placeCount(selectedPlaces)}.`
        : 'No city-level data for this selection.';
    metrics.forEach(([key], i) => {
      totals[i].textContent = rows.length ? fmt(count(rows, key)) : '—';
    });
    byId('result-count').textContent =
      `${fmt(rows.length)} of ${fmt(list.length)} ${byPlace ? 'places' : 'countries and territories'}`;
    columns.forEach(([key], i) => {
      if (sort === key)
        head.cells[i].setAttribute('aria-sort', direction === 1 ? 'ascending' : 'descending');
      else head.cells[i].removeAttribute('aria-sort');
    });
    const fragment = document.createDocumentFragment();
    for (const row of rows) {
      const tr = document.createElement('tr');
      const button = document.createElement('button');
      const badge = document.createElement('span');
      badge.textContent = byPlace ? row.country : row.id;
      button.append(badge, row.name);
      button.title = 'Show ' + row.name + (byPlace ? ' · ' + row.ref : '') + ' on the map';
      button.onclick = () => onSelect(row.id);
      tr.insertCell().append(button);
      for (const [key] of columns.slice(1)) {
        const cell = tr.insertCell();
        const value = field(row, key);
        if (key==='orgCount') {
          const scope=organizations.scopes.get(row.id);
          cell.textContent=scope.list.length?fmt(value)+' · '+scope.list[0].name+(value>1?' +':''):scope.extra?scope.extra.entity+' · '+scope.extra.role:'No named organization';
          cell.title=scope.list.length?'Select the place or country to review all names and roles':'Operator unconfirmed';
          cell.className='org-column';
        } else if (key === 'eb') {
          cell.textContent =
            value == null ? '—' : value.toLocaleString('en-US', { maximumSignificantDigits: 5 });
          cell.title = 'National uploads and downloads over mobile broadband, ITU via World Bank';
        } else {
          cell.textContent = typeof value === 'number' ? fmt(value) : value;
        }
      }
      fragment.append(tr);
    }
    body.replaceChildren(fragment);
    if (!rows.length) {
      const cell = body.insertRow().insertCell();
      cell.colSpan = columns.length;
      cell.textContent = byPlace
        ? 'No matching places. '
        : 'No matching countries or territories. ';
      const reset = document.createElement('button');
      reset.textContent = 'Clear filters';
      reset.onclick = () => {
        region.value = '';
        search.value = '';
        render();
        search.focus();
      };
      cell.append(reset);
    }
    scroll.scrollTop = 0;
  }

  const source = {
    date: '2026-10-08',
    source:
      'Justin Kollar, Atlas of Data Center Politics v0.1.0, Infrastructure Lab, National University of Singapore. Adapted by AI Buildout Frontier (abf-dc v0.2.0). COOKED grouped the published counts by region.',
    doi: 'https://doi.org/10.5281/zenodo.23645541',
    license: 'CC BY 4.0',
    license_url: 'https://creativecommons.org/licenses/by/4.0/',
  };
  const placeSource = {
    ...source,
    place_source:
      'U.S. Census Bureau and GeoNames via AI Buildout Frontier v0.2.0. City precision only. Country codes follow iso3_source.',
  };
  const types = [
    'colocation',
    'telecom',
    'developer_investor',
    'cloud',
    'enterprise_it',
    'ai_compute',
    'other',
  ];

  function record(row, isPlace) {
    const data = {
      id: row.id,
      ...organizations.fields(row.id),
      name: row.name,
      region: row.region,
      region_name: regionNames.get(row.region),
      n_records: row.total,
      n_operating_or_construction: row.current,
      n_planned: row.planned,
      n_retired: row.retired,
      n_class_lt10: row.sizes[0],
      n_class_10_99: row.sizes[1],
      n_class_100_999: row.sizes[2],
      n_class_ge1000: row.sizes[3],
      n_class_unknown: row.sizes[4],
    };
    if (isPlace) {
      data.country = row.country;
      data.country_name = countryNames.get(row.country);
      data.place_ref = row.ref;
      data.coord_precision = 'city';
      data.lat = row.lat;
      data.lon = row.lon;
      types.forEach((key, i) => (data['n_type_' + key] = row.types[i]));
    }
    return data;
  }

  function save(format) {
    if (format === 'original') {
      download('dc_atlas_count_adm0.csv', snapshot.csv, 'text/csv;charset=utf-8');
      return;
    }
    // A country can have zero, one or many published places. Never substitute a country label.
    const isPlace = byPlace || format === 'geojson';
    const data = (isPlace ? selectedPlaces : rows).map((row) => record(row, isPlace));
    if (!data.length) return;
    const attribution = isPlace ? placeSource : source;
    const key = isPlace ? 'places' : 'countries';
    const name = `cooked-${key}-${source.date}.${format}`;
    if (format === 'csv') {
      const quote = (value) =>
        typeof value === 'string' ? '"' + value.replaceAll('"', '""') + '"' : value;
      const fields = Object.keys({ ...data[0], ...attribution });
      const lines = data.map((row) =>
        Object.values({ ...row, ...attribution })
          .map(quote)
          .join(','),
      );
      download(name, [fields.join(','), ...lines, ''].join('\r\n'), 'text/csv;charset=utf-8');
    } else if (format === 'geojson') {
      const features = data.map((properties) => ({
        type: 'Feature',
        id: properties.id,
        properties,
        geometry: { type: 'Point', coordinates: [properties.lon, properties.lat] },
      }));
      download(
        name,
        JSON.stringify({ type: 'FeatureCollection', ...attribution, features }, null, 2),
        'application/geo+json',
      );
    } else {
      download(name, JSON.stringify({ ...attribution, [key]: data }, null, 2), 'application/json');
    }
  }

  byId('export').onclick = () => {
    const coverage = byPlace
      ? `All three formats cover ${placeCount(selectedPlaces)} and ${fmt(count(rows))} Atlas ${count(rows) === 1 ? 'record' : 'records'}.`
      : `CSV and JSON include ${fmt(rows.length)} selected ${rows.length === 1 ? 'row' : 'rows'} in table order.
         GeoJSON covers ${placeCount(selectedPlaces)} with ${fmt(count(selectedPlaces))} of ${fmt(count(rows))} Atlas ${count(rows) === 1 ? 'record' : 'records'}.`;
    const options = [
      ['csv', 'CSV', rows.length],
      ['json', 'JSON', rows.length],
      ['geojson', 'GeoJSON', selectedPlaces.length],
    ];
    openDialog(
      'Export data',
      `
      <p>${rows.length ? coverage : 'Clear the filters to export a selection.'}</p>
      <p>Place points represent towns or cities. Only records with a published place appear in GeoJSON.
      Place sources · U.S. Census Bureau and GeoNames via AI Buildout Frontier v0.2.0.</p>
      <div class="data-downloads">${options
        .map(
          ([id, label, enabled]) =>
            `<button data-save="${id}" ${enabled ? '' : 'disabled'}>${icon('download')}${label}</button>`,
        )
        .join('')}</div>
      <h3>Separate public sources</h3>
      <div class="data-downloads"><button id="itu-export">2024 mobile traffic · CSV</button><button id="company-export">Company reports · JSON</button><button id="org-export">Organization counts · CSV</button></div>
      <p>ITU DataHub via World Bank · all ${fmt(snapshot.internet.length)} reported areas · <a href="https://creativecommons.org/licenses/by-nc-sa/3.0/igo/" target="_blank" rel="noopener">CC BY-NC-SA 3.0 IGO</a>. Company notes include original source links.</p>
      <h3>Original country table</h3>
      <p>All 242 rows from AI Buildout Frontier, including coverage notes and countries without records.</p>
      <div class="data-downloads"><button data-save="original">${icon('download')}Source CSV</button></div>
      <p>Atlas of Data Center Politics · 08 Oct 2026 · <a href="${source.license_url}" target="_blank" rel="noopener">CC BY 4.0</a></p>`,
    );
    byId('org-export').onclick = () => byId('download-orgs').click();
    byId('itu-export').onclick = () => byId('download-itu').click();
    byId('company-export').onclick = () => byId('download-reports').click();
    for (const button of byId('content').querySelectorAll('[data-save]')) {
      button.onclick = () => save(button.dataset.save);
    }
  };
  search.oninput = render;
  region.onchange = render;
  return function show(regionId = '', placeCountryId = '') {
    region.value = regionNames.has(regionId) ? regionId : '';
    search.value = placeCountryId;
    view.scrollTop = 0;
    setLevel(Boolean(placeCountryId));
  };
};
