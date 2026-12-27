'use strict';
const $ = (id) => document.getElementById(id);
const icons = {
  orbit:
    '<circle cx="12" cy="12" r="3"/><ellipse cx="12" cy="12" rx="11" ry="5.5" transform="rotate(-35 12 12)"/><path d="M5 11a7 7 0 0 1 11-5M19 13a7 7 0 0 1-11 5"/>',
  earth: '<circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4" ry="9.5"/><path d="M3 12h18"/>',
  data: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 4 16 4 16 0V5M4 12c0 4 16 4 16 0"/>',
  help: '<circle cx="12" cy="12" r="9.5"/><path d="M9 9a3 3 0 1 1 4 2.8c-1 .4-1 1.1-1 2M12 17h.01"/>',
  search: '<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>',
  out: '<path d="M6 18 18 6M7 6h11v11"/>',
  up: '<path d="m6 15 6-6 6 6"/>',
  layers: '<path d="m12 3 10 5-10 5L2 8Zm-10 9 10 5 10-5M2 16l10 5 10-5"/>',
  play: '<path fill="currentColor" d="m7 5 12 7-12 7Z"/>',
  pause: '<path stroke-width="3.6" d="M8 6v12m8-12v12"/>',
  flow: '<path d="M2 8h4c6 0 6 8 12 8h4m-4-4 4 4-4 4M2 16h4l2-1m7-6 3-1h4l-4-4m4 4-4 3"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  minus: '<path d="M5 12h14"/>',
  fit: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
  expand: '<path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  git: '<circle cx="6" cy="5" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="6" cy="19" r="2.5"/><path d="M6 7.5v9m12-8c0 8-12 3-12 8"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  close: '<path d="M6 6l12 12M6 18 18 6"/>',
};
const icon = (name) =>
  '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' +
  icons[name] +
  '</svg>';
document.querySelectorAll('[data-icon]').forEach((i) => (i.innerHTML = icon(i.dataset.icon)));
const fmt = (n) => n.toLocaleString('en-US');
const total = (rows, key) => rows.reduce((v, n) => v + n[key], 0);
const countries = snapshot.countries;
const regions = [
  ['NA', 'North America', [-96, 37]],
  ['EU', 'Europe', [13, 51]],
  ['AS', 'Asia', [92, 31]],
  ['OC', 'Oceania', [149, -24]],
  ['SA', 'South America', [-57, -15]],
  ['AF', 'Africa', [20, 5]],
].map(([id, name, anchor]) => {
  const members = countries.filter((n) => n.region === id);
  const group = { id, name, members, anchor };
  for (const k of ['total', 'current', 'planned', 'retired']) group[k] = total(members, k);
  group.sizes = members[0].sizes.map((_, i) => members.reduce((s, c) => s + c.sizes[i], 0));
  return group;
});
const world = total(regions, 'total');
const state = {
  view: 'galaxy',
  region: null,
  country: null,
  place: null,
  projection: innerWidth <= 650 ? 'globe' : 'flat',
  mode: 'records',
  playing: false,
  elapsed: 0,
  speed: 1,
};
const places=snapshot.places;
const placeById=new Map(places.map(n=>[n.id,n]));
const placesByCountry=new Map(countries.map(n=>[n.id,places.filter(p=>p.country===n.id)]));
const placeCount=total(places,'total');
const sizeLabels=['Below 10 MW','10–99 MW','100–999 MW','1,000 MW or more','Unknown'];
const operatorTypes=['Colocation','Telecommunications','Developer or investor','Cloud','Enterprise IT','AI compute','Other or unknown'];
function cityRow(p) {
  const b=document.createElement('button');
  b.className='item place-item';
  b.append(p.name+' · '+p.country);
  const v=document.createElement('span');v.textContent=fmt(p.total);
  b.append(v);b.title=p.name+' · '+p.lat+', '+p.lon;
  b.onclick=()=>state.view==='map'?select(p.id):go('map',p.id);
  return b;
}
function breakdown(labels,values) {
  return labels.map((label,i)=>'<div class="split">'+label+'<b>'+fmt(values[i])+'</b></div>').join('');
}
function countryCoverage(country) {
  const rows=placesByCountry.get(country.id), count=total(rows,'total');
  return `<section class="note place-coverage"><div class="eyebrow">Town &amp; city coverage</div>
    <div class="figure">${fmt(rows.length)} <small>mapped places</small></div>
    <p>${fmt(count)} of ${fmt(country.total)} records have a place point. ${fmt(country.total-count)} without a town location remain in the country total.</p>
    ${country.id==='USA'?'<p>Of the unmapped records, 1,583 have county-level geography only. The other 35 have no finer location in this edition.</p>':''}
    ${rows.length?'<div id="city-list"></div><button class="action" id="city-table">Browse all '+fmt(rows.length)+' places '+icon('data')+'</button>':''}
  </section>`;
}
function inspectPlace(p,nearIds) {
  const n=byCode.get(p.country);
  const aside=$('inspector');
  aside.hidden=false;
  const nearby=nearIds.filter(id=>id!==p.id).map(id=>placeById.get(id)).filter(Boolean);
  const source=p.ref.startsWith('census:')?'U.S. Census Bureau':'GeoNames';
  aside.innerHTML=`
    <div class="toprow"><button id="back" class="eyebrow">‹ ${n.name}</button><button class="round" id="close-selection" aria-label="Clear selection">${icon('close')}</button></div>
    <h2>${p.name}</h2>
    <div class="figure">${fmt(p.total)} <small>Atlas ${p.total===1?'record':'records'}</small></div>
    <p>${pct(p.total,n.total)} of ${n.name}’s ${fmt(n.total)} records</p>
    <div class="point-note"><div class="eyebrow">Town or city point</div>
      <div class="coord">${p.lat}°, ${p.lon}°</div>
      <p>${source} label position. The source assigns these records to the same place without individual building coordinates.</p></div>
    ${nearby.length?'<details class="nearby" open><summary>Other dots here · '+fmt(nearby.length)+'</summary><div id="nearby"></div></details>':''}
    <section class="breakdown"><div class="eyebrow">Project status · 08 Oct 2026</div>${statusBars(p)}</section>
    <div class="eyebrow">Operator categories</div>${breakdown(operatorTypes,p.types)}
    <details><summary>Reported size classes</summary>${breakdown(sizeLabels,p.sizes)}
    <p>Counts per published power band. The measurement basis is unspecified.</p></details>
    <p>Reference · ${p.ref}<br>${link(reportSource,'Atlas place data')} · ${link(method,'Methods')}</p>
    <button id="city-table" class="action">Browse ${n.name} places ${icon('data')}</button>
    <button id="switch" class="action">View ${n.name} in galaxy ${icon('orbit')}</button>`;
  aside.querySelector('.point-note').before(organizations.panel(p.id));
  if(nearby.length)$('nearby').replaceChildren(...nearby.map(cityRow));
  $('back').onclick=()=>select(p.country);
  $('close-selection').onclick=()=>select(null);
  $('city-table').onclick=()=>go('data',p.country);
  $('switch').onclick=()=>go('galaxy',p.country);
  aside.scrollTop=0;
}
function mapCounts(){
  if(state.view!=='map')return;
  const shown=state.country?placesByCountry.get(state.country):state.region?places.filter(p=>p.region===state.region):places;
  const all=state.country?byCode.get(state.country).total:state.region?regions.find(g=>g.id===state.region).total:world;
  const plotted=total(shown,'total');
  $('mode-label').textContent='Place coverage · '+(state.country||state.region||'Global');
  $('metrics').innerHTML='<span><b>'+fmt(shown.length)+'</b> places</span><span><b>'+fmt(plotted)+'</b> mapped records</span><span><b>'+fmt(all-plotted)+'</b> unmapped</span>';
}


const organizations = organizationIndex(countries,regions,places);
const map = createMap($('space'), regions, state, select, fmt);
function item(n) {
  const b = document.createElement('button');
  b.className = 'item';
  b.innerHTML = '<span class="mark"></span>' + n.name + '<span>' + metric(n) + '</span>';
  b.onclick = () => select(n.id);
  return b;
}
function toggleLegend(show) {
  $('regions').hidden = !show;
  $('legend-toggle').setAttribute('aria-expanded', show);
}
$('legend-toggle').onclick = () => toggleLegend($('regions').hidden);

const reports = snapshot.reports;
const ashburn = snapshot.context.ashburn;
const reportSource = 'https://doi.org/10.5281/zenodo.23645541';
const method = 'https://aibuildoutfrontier.org/methodology/';
const itu = 'https://datacatalog.worldbank.org/search/dataset/0067055/itu-data-hub';
const terms = 'https://creativecommons.org/licenses/by-nc-sa/3.0/igo/';
const byCode = new Map(countries.map((n) => [n.id, n]));
for (const row of snapshot.internet) {
  if (byCode.has(row.id)) byCode.get(row.id).eb = Number(row.mobile_eb);
}
const matched = countries.filter((n) => n.eb != null);
regions.forEach((g) => {
  const list = g.members.filter((n) => n.eb != null);
  g.eb = list.length ? total(list, 'eb') : null;
  g.covered = list.length;
});
let traffic = null;
const eb = (v) =>
  v == null ? 'No data' : v.toLocaleString('en-US', { maximumSignificantDigits: 5 }) + ' EB';
const pct = (x, y) => (y ? ((x / y) * 100).toFixed(2) + '%' : '—');
function metric(n) {
  if (state.mode === 'traffic') return n.traffic ? fmt(n.traffic.requests) + ' requests' : 'No data';
  if (state.mode === 'internet') return eb(n.eb);
  return fmt(n.total);
}
function link(url, text) {
  return '<a target="_blank" rel="noopener" href="' + url + '">' + text + icon('out') + '</a>';
}
function download(name, str, mime) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([str], { type: mime }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function openDialog(title, html) {
  $('content').innerHTML =
    '<div class="eyebrow">COOKED / saviorSEC</div><h2 id="dialog-title">' + title + '</h2>' + html;
  if (!$('modal').open) $('modal').showModal();
  $('modal').scrollTop = 0;
}
$('dismiss').onclick = () => $('modal').close();
$('modal').onclick = (e) => {
  if (e.target !== $('modal')) return;
  const box = $('modal').getBoundingClientRect();
  if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom)
    $('modal').close();
};
function guide() {
  openDialog(
    'How to read the galaxy',
    `
    <p>Choose a region, then a country star to open the underlying numbers. Drag to move, scroll to zoom, or press <kbd>/</kbd> to search. Use the crosshair to reset the view.</p>
    <h3>What connects the stars?</h3>
    <p>The bright stars represent countries and territories. Each fine point represents an Atlas record. Select one to see the published organization and country, where available. Background dust is decorative. Each country or territory belongs to one region. Lines show how the counts add up. The tally highlights those groupings in sequence. It does not represent packet paths, live events or links between data centers. The map plots ${fmt(places.length)} published town and city locations, covering ${fmt(placeCount)} records. Each marker sits on its source point. Zoom in to separate nearby cities, or choose from the overlapping points list. Town points cannot identify a building.</p>
    <h3>Data center inventory · 8 October 2026</h3>
    <p>${fmt(world)} records in ${countries.length} countries and territories include planned, operating or under-construction, and retired projects. A building, phase or repeated listing may have its own record. The other 116 territories in the source table have no listed records. Their true counts are unknown.</p>
    <p>Justin Kollar, ${link('https://www.atlasofdatacenterpolitics.com/', 'Atlas of Data Center Politics v0.1.0')}, Infrastructure Lab, National University of Singapore. Adapted by ${link(reportSource, 'AI Buildout Frontier v0.2.0')} under ${link('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0')}. COOKED grouped countries into regions. Town and city positions come from GeoNames and the U.S. Census Bureau via the place table. ${link(method, 'Counting method')}</p>
    <h3>Companies and organizations</h3>
    <p>COOKED groups the publisher’s organization labels by country and place reference. ${fmt(organizations.global.named)} records have a name. ${fmt(organizations.global.missing)} have none. A name can refer to a project or institution. For places without a named operator, separately cited project roles provide local context. Organizational labels do not establish legal ownership.</p>
    <p>The company reports under Research data are separate publications. Inbound and outbound figures cover one year and are provided by the operator. They do not establish routes or counterparties. Missing measurements remain blank.</p>
    <h3>Internet traffic · 2024</h3>
    <p>National mobile broadband uploads and downloads in exabytes (EB), reported to the International Telecommunication Union. ${matched.length} countries and territories appear in both datasets. Only those contribute to the graph. The two series have different dates and units.</p>
    <p>${link(itu, 'ITU DataHub via World Bank')} · TRAF_MOB_BB, normal status only · ${link(terms, 'CC BY-NC-SA 3.0 IGO')}. These national totals do not measure individual data center traffic.</p>
    <h3>Local traffic</h3><p>Only your imported country totals can populate this layer. A flag counts requests that matched your rule. Geolocation can reflect a VPN or cloud gateway. A place name alone cannot establish who made a request or why.</p>
    <p>Land artwork derived from ${link('https://www.naturalearthdata.com/', 'Natural Earth')}. Galaxy shapes and spacing are for display. ${link('https://git.churchofmalware.org/ek0mssavi0r/cooked', 'Project on Gitea')}</p>`,
  );
}
document.querySelectorAll('[data-info]').forEach((b) => (b.onclick = guide));
const showData = setupData({
  countries,
  regions,
  organizations,
  onSelect: (id) => go('map', id),
  openDialog,
  download,
  fmt,
  icon,
});
const narrow = matchMedia('(max-width:820px), (max-height:680px)');
narrow.onchange = () => toggleLegend(!narrow.matches);
toggleLegend(!narrow.matches);
function showSearch() {
  const normalize = (v) =>
    v
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  const q = normalize($('query').value.trim());
  const geo=state.view==='map';
  const options = [...regions, ...countries].filter((n) =>
    normalize(
      [
        n.name,
        n.id,
        n.id === 'USA' ? 'United States America Loudoun Virginia' : '',
        ...(q.length>1 && !n.members ? [organizations.scopes.get(n.id).search] : []),
        ...reports.filter((p) => p.country === n.id).map((p) => [p.name, p.operator, p.parent].join(' ')),
      ].join(' '),
    ).includes(q),
  );
  const localities=q?places.filter(p=>normalize(p.name+' '+p.country).includes(q)||(q.length>1 && normalize(organizations.scopes.get(p.id).search).includes(q))):[];
  const matches=[
   ...options.map(n=>({...n,score:normalize(n.id)===q?-2:normalize(n.name)===q?(geo?1:-1):normalize(n.name).startsWith(q)?3:5})),
   ...localities.map(n=>({...n,score:normalize(n.name)===q?0:normalize(n.name).startsWith(q)?2:6}))
  ].sort((a,b)=>a.score-b.score);
  const buttons = matches.slice(0, 32).map((n) => {
    if(n.country)return cityRow(n);
    const b = item(n);
    if(geo&&n.id.length===3)b.lastElementChild.textContent=fmt(placesByCountry.get(n.id).length)+' places';

    return b;
  });
  $('matches').replaceChildren(...buttons);
  $('matches').hidden = false;
}
$('query').onfocus = $('query').oninput = showSearch;
$('query').onkeydown = (e) => {
  if (e.key === 'Enter') $('matches').firstElementChild?.click();
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    $('matches').firstElementChild?.focus();
  }
};
$('matches').onkeydown = (e) => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    (e.key === 'ArrowDown'
      ? e.target.nextElementSibling
      : e.target.previousElementSibling || $('query')
    )?.focus();
  }
};
function closeSearch() {
  $('matches').hidden = true;
  $('query').value = '';
  $('query').blur();
}
function statusBars(n) {
  const fields = ['Operating or under construction', 'Planned', 'Retired'];
  return fields
    .map((label, i) => {
      const value = n[['current', 'planned', 'retired'][i]];
      return (
        '<div class="split"><span>' +
        label +
        '</span><b>' +
        fmt(value) +
        '</b></div><div class="track"><div style="width:' +
        (value * 100) / n.total +
        '%"></div></div>'
      );
    })
    .join('');
}
function note(p) {
  const t=p.traffic;
  const bar=(key,label)=>{
    const pct=100*Number(t[key])/Math.max(Number(t.inbound),Number(t.outbound),Number.EPSILON);
    return '<div class="split">'+label+'<b>'+t[key]+' '+t.unit+'</b></div><div class="track"><div style="width:'+pct+'%"></div></div>';
  };
  return `<article class="note disclosure"><div class="eyebrow">${p.kind} · ${p.country}</div>
    <h3>${p.name}</h3>
    <div class="split">Operator <b>${p.operator}</b></div>
    ${p.owner?'<div class="split">Owner <b>'+p.owner+'</b></div>':''}
    ${p.parent?'<div class="split">Parent or controlling interest '+link(p.parentSource,p.parent)+'</div>':''}
    ${t?'<div class="volume-note"><div class="eyebrow">Annual data traffic · '+t.year+'</div>'+bar('inbound','Inbound')+bar('outbound','Outbound')+'<p>Operator-reported · '+(t.unit==='PB'?'petabytes':'exabytes')+' per year. Bars compare directions within this report.</p></div>':'<div class="split">Annual data traffic <b>Not found in review</b></div>'}
    <p>${p.fact}</p>${link(p.source,'Original publication')}
    <p>${p.review.finding}</p>
    ${p.review.url===p.source?'':link(p.review.url,p.review.title)}
    <p class="reviewed">Reviewed ${p.reviewed} · ${p.review.scope} scope</p>
    </article>`;
}
function trafficFacts(n) {
  if (!traffic || state.mode !== 'traffic') return '';
  const t = n.traffic;
  return `<section class="note"><h3>Local traffic</h3><p>${traffic.rule} · ${traffic.start} to ${traffic.end}</p>
    ${
      t
        ? `<div class="split">Requests <b>${fmt(t.requests)}</b></div>
    <div class="split">Flagged <b>${fmt(t.flagged)} · ${pct(t.flagged, t.requests)}</b></div>
    <p>${n.members ? t.countries + ' reporting countries or territories. ' : ''}${t.requests < 30 ? 'Small sample. ' : ''}Flags are rule matches.</p>`
        : '<p>No local observation for this selection.</p>'
    }</section>`;
}
function inspect(group, country, selected) {
  const n = country || group,
    aside = $('inspector');
  aside.hidden = !n;
  if (!n) {
    aside.replaceChildren();
    return;
  }
  const rank = 1 + countries.filter((c) => c.total > n.total).length;
  const bio = reports
    .filter((p) => p.country === n.id)
    .map(note)
    .join('');
  const captions = sizeLabels;
  aside.innerHTML = `
    <div class="toprow"><button id="back" class="eyebrow">${country ? '‹ ' + group.name : '‹ All regions'}</button><button class="round" id="close-selection" aria-label="Clear selection">${icon('close')}</button></div>
    <h2>${n.name}</h2><div class="figure">${fmt(n.total)} <small>Atlas records</small></div>
    <p>${pct(n.total, world)} of global records · ${country ? 'Rank ' + rank + ' of ' + countries.length : group.members.length + ' countries &amp; territories'}</p>
    ${n.id === 'USA' ? `<section class="note"><h3>Ashburn, Virginia</h3><p>${ashburn.records} records were assigned to the town in this edition. These are included in the US count. Singapore is counted as a country.</p>${link(ashburn.sourceURL, 'Town methodology')}</section>` : ''}
    ${n.id === 'SGP' ? '<p>Singapore is a city-state. This count covers the entire country.</p>' : ''}
    ${trafficFacts(n)}
    ${country&&state.view==='map'?countryCoverage(country):''}
    <section class="breakdown"><div class="eyebrow">Status · 08 Oct 2026</div>${statusBars(n)}</section>
    <div id="members"></div>
    <details><summary>Reported size classes</summary>
      ${n.sizes.map((v, i) => '<div class="split">' + captions[i] + '<b>' + fmt(v) + '</b></div>').join('')}
      <p>These are counts in the Atlas power bands. The source does not specify the power basis.</p>
    </details>
    <section class="note"><h3>Mobile broadband · 2024</h3><div class="figure">${eb(n.eb)}</div><p>${country ? 'Country-level uploads and downloads.' : n.covered + ' of ' + n.members.length + ' countries and territories reported.'} Separate from facility traffic.</p>${link(itu, 'ITU DataHub')} · ${link(terms, 'CC BY-NC-SA')}</section>
    ${country&&state.view==='galaxy'?countryCoverage(country):''}
    ${bio}
    <p>Atlas records can include separate phases or duplicates. ${link(reportSource, 'Country counts')} · ${link(method, 'Methods')}</p>
    <button id="switch" class="action">${state.view === 'map' ? 'View in galaxy' : 'View on world map'} ${icon('out')}</button>
    <button id="region-table" class="action">Research data · ${group.name} ${icon('data')}</button>`;
  aside.querySelector('.figure').nextElementSibling.after(organizations.panel(n.id,selected));
  if(country&&$('city-list')){
    const points=placesByCountry.get(country.id);
    $('city-list').replaceChildren(...points.slice(0,6).map(cityRow));
    $('city-table').onclick=()=>go('data',country.id);
  }
  if (!country) {
    $('members').innerHTML = '<div class="eyebrow">Countries &amp; territories</div>';
    $('members').append(...group.members.map(item));
  }
  $('back').onclick = () => select(country ? group.id : null);
  $('close-selection').onclick = () => select(null);
  $('region-table').onclick = () => go('data', group.id);
  $('switch').onclick = () => go(state.view === 'map' ? 'galaxy' : 'map', n.id);
  aside.scrollTop = 0;
}
function select(id,nearIds=[],selected=null) {
  if (id === 'world') {
    guide();
    return;
  }
  closeSearch();
  state.playing = false;
  state.elapsed = 0;
  const place = placeById.get(id);
  state.place=place?.id||null;
  const country = byCode.get(place?.country||id);
  const group = regions.find((g) => g.id === (country?.region || id));
  state.country = country?.id || null;
  state.region = group?.id || null;
  $('workspace').classList.toggle('focused', !!group);
  $('legend').hidden = !!group;
  if(place)inspectPlace(place,nearIds);else inspect(group,country,selected);
  mapCounts();
  map.reset();
}
function sync() {
  const local = state.mode === 'traffic',
    internet = state.mode === 'internet',
    geo = state.view === 'map';
  $('workspace').classList.toggle('volume', local || internet);
  $('expand').hidden = !document.fullscreenEnabled;
  $('heading').textContent = geo
    ? 'Data center map'
    : local
      ? 'Local web traffic'
      : internet
        ? 'Mobile broadband'
        : 'Data center galaxy';
  $('mode-label').textContent = geo
    ? 'Geographic overview'
    : local
      ? 'Private · ' + traffic.rule
      : internet
        ? 'ITU · reported totals'
        : 'Global overview';
  const metrics = local
    ? [
        [fmt(total(traffic.rows, 'requests')), 'requests'],
        [fmt(total(traffic.rows, 'flagged')), 'flagged'],
        [traffic.rows.length, 'areas'],
      ]
    : internet
      ? [
          [eb(total(matched, 'eb')), 'reported'],
          [matched.length, 'of ' + countries.length + ' areas'],
        ]
      : [
          [fmt(world), 'records'],
          [countries.length, 'countries & territories'],
          [regions.length, 'regions'],
        ];
  $('metrics').innerHTML = metrics.map(([v, t]) => '<span><b>' + v + '</b> ' + t + '</span>').join('');
  $('query').placeholder=geo?'Search towns or countries':'Search places or regions';
  $('query').setAttribute('aria-label',$('query').placeholder);
  $('regions').replaceChildren(...regions.map(r=>{
    const b=item(r);
    if(geo)b.lastElementChild.textContent=fmt(places.filter(p=>p.region===r.id).length);
    return b;
  }));
  $('legend-caption').textContent=geo?'Places by region':'Regions';
  $('layer-name').textContent = local ? 'Local traffic' : internet ? 'Internet traffic' : 'Atlas records';
  for (const b of document.querySelectorAll('[data-layer]'))
    b.setAttribute('aria-pressed', b.dataset.layer === state.mode);
  $('explain').textContent =
    state.view === 'data'
      ? 'Atlas of Data Center Politics · CC BY 4.0'
      : geo
        ? 'Town & city points · Atlas / ABF'
        : local
          ? 'Local totals · requests to your sites'
          : internet
            ? 'National totals · ITU · CC BY-NC-SA 3.0 IGO'
            : 'Country  →  Region  →  Global total';
  document.querySelector('footer button').innerHTML =
    icon('calendar') + (internet ? '2024' : local ? 'Local file' : '08 Oct 2026');
  $('space').setAttribute(
    'aria-label',
    geo
      ? 'World map. Search by town or country, or select a city point.'
      : 'Data center galaxy. Search or use the region list to select a country.',
  );
  for (const button of document.querySelectorAll('[data-projection]'))
    button.setAttribute('aria-pressed', button.dataset.projection === state.projection);
}
function route(id) {
  const page = location.hash.slice(1);
  state.view = ['map', 'data'].includes(page) ? page : 'galaxy';
  if (state.view !== 'galaxy') state.mode = 'records';
  const data = state.view === 'data';
  document.querySelectorAll('nav a').forEach((a) => {
    if (a.dataset.view === state.view) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  document.querySelectorAll('#workspace > *').forEach((el) => (el.hidden = data));
  $('dataset').hidden = !data;
  $('playback').hidden = state.view !== 'galaxy';
  $('projection').hidden = state.view !== 'map';
  $('workspace').classList.toggle('geo', state.view === 'map');
  $('workspace').classList.remove('focused');
  closeSearch();
  layers(false);
  sync();
  if (data) {
    $('reports').open=false;
    $('inspector').replaceChildren();
    if(byCode.has(id))showData('',id);else showData(id);
    map.paint();
  } else select(id);
}
function go(view, id) {
  if (location.hash !== '#' + view) history.pushState(null, '', '#' + view);
  route(id);
}
addEventListener('hashchange', () => route());
document.querySelectorAll('nav a,.brand').forEach(
  (a) =>
    (a.onclick = (e) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      go(a.dataset.view || 'galaxy');
    }),
);

function layers(show) {
  $('layers').hidden = !show;
  $('layer').setAttribute('aria-expanded', show);
}
$('layer').onclick = () => layers($('layers').hidden);
function mode(next) {
  layers(false);
  state.mode = next;
  state.playing = false;
  state.elapsed = 0;
  sync();
  select(null);
}
function setTraffic(data) {
  traffic = data;
  for (const n of countries) n.traffic = data?.rows.find((r) => r.id === n.id);
  for (const group of regions) {
    const rows = group.members.map((n) => n.traffic).filter(Boolean);
    group.traffic = rows.length
      ? { requests: total(rows, 'requests'), flagged: total(rows, 'flagged'), countries: rows.length }
      : null;
  }
  $('modal').close();
  mode(traffic ? 'traffic' : 'records');
}
function upload() {
  openDialog(
    'Local traffic',
    `
    <p>Use an aggregate JSON file from your own site. Keep one row per country and one UTC interval. This view stays in memory and clears when you reload. Research downloads never include imported data.</p>
    ${
      traffic
        ? `<p>Loaded · ${traffic.rows.length} reporting areas · ${traffic.rule}<br>${traffic.start} to ${traffic.end}</p>
      <button class="primary" id="resume">Show loaded totals</button> <button class="primary" id="clear">Clear data</button>`
        : ''
    }
    <h3>JSON fields</h3><p><code>start</code> and <code>end</code> use UTC timestamps with seconds and a final Z. <code>rule</code> is a short label with letters and spaces. <code>rows</code> contains only the three-letter country code <code>id</code> and the whole-number totals <code>requests</code> and <code>flagged</code>.</p>
    <p>Use the codes in Research data. Leave unmeasured countries out of the file. Exclude addresses, logs and personal information.</p>
    <label class="file">Open aggregate JSON · 64 KB max<input type="file" id="import" accept=".json,application/json"></label>
    <p id="alert" role="alert"></p>`,
  );
  if (traffic) {
    $('clear').onclick = () => setTraffic(null);
    $('resume').onclick = () => {
      $('modal').close();
      mode('traffic');
    };
  }
  $('import').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const el = $('alert');
    try {
      if (file.size > 65536) throw new Error('The file is larger than 64 KB.');
      const data = parseTraffic(await file.text(), new Set(byCode.keys()));
      if ($('modal').open && el.isConnected) setTraffic(data);
    } catch (error) {
      el.textContent = error.message;
      e.target.value = '';
    }
  };
}
for (const b of document.querySelectorAll('[data-layer]')) {
  b.onclick = () => {
    layers(false);
    b.dataset.layer === 'traffic' ? upload() : mode(b.dataset.layer);
  };
}
for (const b of document.querySelectorAll('[data-projection]')) {
  b.onclick = () => {
    state.projection = b.dataset.projection;
    sync();
    map.reset();
  };
}
$('plus').onclick = () => map.scale(1.25);
$('minus').onclick = () => map.scale(0.8);
$('fit').onclick = () => select(null);
const expand = $('expand');
if (!document.fullscreenEnabled) expand.hidden = true;
expand.onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    expand.hidden = true;
  }
};
$('pause').onclick = () => {
  if (state.elapsed >= 1) state.elapsed = 0;
  state.playing = !state.playing;
  map.paint();
};
$('speed').onclick = () => {
  state.speed = state.speed === 1 ? 2 : state.speed === 2 ? 0.5 : 1;
  $('speed').textContent = state.speed + '×';
};
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('.finder')) closeSearch();
  if (!e.target.closest('#playback')) layers(false);
});
document.addEventListener('keydown', (e) => {
  if ($('modal').open) return;
  if (e.key === 'Escape') {
    if (!$('matches').hidden) closeSearch();
    else if (!$('layers').hidden) layers(false);
    else if (state.view !== 'data') select(null);
    return;
  }
  if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.target.matches('input,select')) {
    e.preventDefault();
    if (state.view !== 'data' && state.region) select(null);
    $(state.view === 'data' ? 'filter' : 'query').focus();
  }
});
function publicReports(){
  const extra=document.createElement('section');
  const trafficRows=reports.filter(p=>p.traffic);
  const names=new Set(reports.map(p=>p.operator));
  extra.className='reference';
  extra.innerHTML=`
    <p>These published reports are separate from the Atlas. A dash means no annual volume was found in the sources checked. Each row opens the underlying citations. PB means petabytes and EB means exabytes.</p>
    <div class="filters"><label class="field">${icon('search')}<input type="search" id="report-query" placeholder="Search reports" aria-label="Search reports"></label>
    <select id="evidence" aria-label="Filter by traffic availability"><option value="all">All reports</option><option value="yes">With annual traffic</option><option value="no">Missing annual traffic</option></select>
    <button class="primary" id="download-volumes">Annual traffic · CSV ${icon('download')}</button></div>
    <div class="eyebrow" id="report-count" role="status"></div>
    <div class="table-scroll" tabindex="0"><table><thead><tr><th>Facility or campus</th><th>Country</th><th>Operator</th><th>Year</th><th>Inbound</th><th>Outbound</th><th>Parent or control</th></tr></thead>
    <tbody id="report-rows"></tbody></table></div>
    <button class="action" id="download-reports">All reports and citations · JSON ${icon('download')}</button>
    <h2>National mobile broadband</h2>
    <p>${snapshot.internet.length} national totals for 2024. The galaxy shows the ${matched.length} that overlap with the Atlas. These observations are separate from facility disclosures. Source · ${link(itu, 'ITU DataHub via World Bank')} · ${link(terms, 'CC BY-NC-SA 3.0 IGO')}.</p>
    <button class="action" id="download-itu">National traffic and attribution · CSV ${icon('download')}</button>`;
  const toggle=document.createElement('details');
  toggle.id='reports';
  toggle.innerHTML='<summary>Company reports <span>'+fmt(names.size)+' operators · '+fmt(reports.length)+' facilities and campuses · '+fmt(trafficRows.length)+' with annual traffic</span></summary>';
  toggle.append(extra);
  $('summary').before(toggle);
  const panel=document.createElement('div');
  panel.id='org-tools';
  panel.innerHTML=`<button id="directory">${icon('search')} Browse ${fmt(organizations.global.list.length)} organization names</button><span>${fmt(organizations.global.named)} of ${fmt(world)} records named</span><button id="download-orgs" title="Download worldwide counts by organization">Organization counts · CSV ${icon('download')}</button>`;
  toggle.before(panel);
  $('directory').onclick=()=>organizations.directory('world');
  const csvDownload=(file,rows)=>{
    const csv=rows.map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n';
    download(file,csv,'text/csv;charset=utf-8');
  };
  $('download-orgs').onclick=()=>csvDownload('cooked-organizations.csv',[
    ['atlas_label','roles','records','current_or_construction','planned','retired','countries','mapped_places','source','license'],
    ...organizations.global.list.map(a=>[a.name,[...a.types.keys()].join(' | '),a.total,a.current,a.planned,a.retired,a.countries.size,a.locations.size,reportSource,'CC BY 4.0'])]);
  $('download-volumes').onclick=()=>csvDownload('cooked-annual-traffic.csv',[
    ['name','country','operator','year','unit','annual_inbound','annual_outbound','attribution','source','reviewed'],
    ...trafficRows.map(({name,country,operator,traffic:t,source,reviewed})=>[name,country,operator,t.year,t.unit,t.inbound,t.outbound,t.attribution,source,reviewed])]);
  function refresh(){
    const q=$('report-query').value.trim().toLowerCase(), chosen=$('evidence').value;
    const matches=reports.map((p,i)=>({p,i})).filter(({p})=>
      (chosen==='all'||!!p.traffic===(chosen==='yes'))&&
      [p.operator,p.name,p.owner,p.country,byCode.get(p.country).name,p.parent,p.kind,p.traffic?.year].join(' ').toLowerCase().includes(q)
    ).sort(({p:a},{p:b})=>(b.traffic?.year||0)-(a.traffic?.year||0)||a.name.localeCompare(b.name));
    $('report-count').textContent=fmt(matches.length)+' of '+reports.length+' reports';
    $('report-rows').innerHTML=matches.map(({p,i})=>{
      const t=p.traffic;
      return `<tr><td><button data-report="${i}">${p.name}</button></td><td>${p.country}</td><td>${p.operator}</td><td>${t?.year||'—'}</td><td>${t?t.inbound+' '+t.unit:'—'}</td><td>${t?t.outbound+' '+t.unit:'—'}</td><td>${p.parent?link(p.parentSource,p.parent):'—'}</td></tr>`;
    }).join('')||'<tr><td colspan="7">No matching reports. Change the search or traffic filter.</td></tr>';
    for(const b of extra.querySelectorAll('[data-report]'))b.onclick=()=>openDialog('Company report',note(reports[Number(b.dataset.report)]));
    extra.querySelector('.table-scroll').scrollTop=0;
  }
  $('report-query').oninput=refresh;
  $('evidence').onchange=refresh;
  refresh();

  $('download-reports').onclick = () =>
    download('cooked-reports.json', JSON.stringify(reports, null, 2), 'application/json');
  $('download-itu').onclick = () =>
    download(
      'mobile-traffic-2024.csv',
      [
        'id,year,mobile_eb,source,source_url,license,license_url',
        ...snapshot.internet.map((r) =>
          [
            r.id,
            r.year,
            r.mobile_eb,
            'International Telecommunication Union via World Bank - COOKED country extract',
            itu,
            'CC BY-NC-SA 3.0 IGO',
            terms,
          ].join(','),
        ),
      ].join('\r\n') + '\r\n',
      'text/csv',
    );
}
publicReports();
route();
