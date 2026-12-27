'use strict';

// All place memberships come from the publisher's place reference and source country.
function organizationIndex(countries, regions, places) {
  const scopes = new Map();
  
  const members = new Map(countries.map(c => [c.id, []]));
  const placeKeys = new Map(places.map(p => [p.country + '/' + p.ref, p.id]));
  const regionKeys = new Map(countries.map(c => [c.id, c.region]));
  const extra = new Map(snapshot.participants.map(p => [p.ref,p]));
  for(const scope of [...countries,...regions,...places,{id:'world',name:'Worldwide'}]) {
    scopes.set(scope.id,{name:scope.name,id:scope.id, named:0,missing:0,entries:new Map(),extra:extra.get(scope.ref)});
  }
  function add(map, row) {
    let a=map.get(row.name);
    if(!a) {
      a={name:row.name,total:0,current:0,planned:0,retired:0,types:new Map(),confidence:new Map(),locations:new Set(),countries:new Set()};
      map.set(row.name,a);
    }
    a.total+=row.count;
    a[row.status]+=row.count;
    a.types.set(row.type,(a.types.get(row.type)||0)+row.count);
    a.confidence.set(row.confidence,(a.confidence.get(row.confidence)||0)+row.count);
    a.countries.add(row.country);
    if(row.place)a.locations.add(row.place);
  }
  for(const [country,ref,name,type,status,confidence,count] of snapshot.organizations){
    const place = ref ? placeKeys.get(country+'/'+ref):null;
    const row = {country,place,name,type,status:['current','planned','retired'][status],confidence,count};
    for (let i=0;i<count;i++) members.get(country).push(row);
    for(const id of ['world',regionKeys.get(country),country,place]){
      if(!id)continue;
      const scope=scopes.get(id);
      if(name) {add(scope.entries,row);scope.named+=count;}
      else scope.missing+=count;
    }
  }
  const sort=(a,b)=>b.total-a.total||a.name.localeCompare(b.name,'en');
  for(const s of scopes.values()) {
    s.list=Array.from(s.entries.values()).sort(sort);
    s.search=[...s.entries.keys(),s.extra?.entity].join(' ');
  }
  const global=scopes.get('world');
  
  const escapeText = text=>String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const countLabel=(n,s)=>fmt(n)+' '+s+(n===1?'':'s');
  const entries=map=>Array.from(map.entries()).sort((a,b)=>b[1]-a[1]);
  const brief=a=>entries(a.types).map(([key])=>key).join(' · ');
  function reportMatches(name){
    return snapshot.reports.filter(r=>r.operator.toLowerCase()===name.toLowerCase());
  }
  function chart(a){
    return '<div class="figure">'+countLabel(a.total,'Atlas record')+'</div>'+
      statusBars(a)+'<div class="org-meta">'+entries(a.types).map(([key,n])=>'<span>'+escapeText(key)+' · '+fmt(n)+'</span>').join('')+'</div>'+
      '<p>Atlas confidence · '+entries(a.confidence).map(([key,n])=>key+' '+fmt(n)).join(' · ')+'</p>';
  }
  function profile(id,name) {
    const scope=scopes.get(id), worldwide=global.entries.get(name);
    const local=scope.entries.get(name);
    const matches=reportMatches(name);
    const parent=matches.find(p=>p.parent);
    openDialog(escapeText(name),`
     <p>Atlas organization label · ${escapeText(brief(worldwide))}</p>
     ${parent?'<p>Corporate relationship · '+link(parent.parentSource,parent.parent)+'</p>':''}
     <div class="note"><div class="eyebrow">${escapeText(scope.name)} · 08 Oct 2026</div>${chart(local)}</div>
     ${id==='world'?'':'<div class="note"><div class="eyebrow">Worldwide</div>'+chart(worldwide)+'</div>'}
     <p>${fmt(worldwide.countries.size)+(worldwide.countries.size===1?' country or territory':' countries and territories')} · ${countLabel(worldwide.locations.size,'mapped place')}</p>
     <p>These counts group records by the published name, including projects at different stages. Developers and public bodies can appear in this field. Similar names are kept separate. ${link(reportSource,'Atlas source')}</p>
     ${matches.length?'<h3>Separate company reports</h3><p>These reports share the company name. Their scope and reporting years are independent of the Atlas selection.</p>'+matches.map(note).join(''):''}
    `);
  }
  function rowButton(id,a) {
    const button=document.createElement('button');
    button.className='org-row';
    button.innerHTML='<span>'+escapeText(a.name)+'<small>'+escapeText(brief(a))+'</small></span><b>'+fmt(a.total)+'</b>';
    button.title='View organization summary';
    button.onclick=()=>profile(id,a.name);
    return button;
  }
  function directory(id,initial=''){
    const scope=scopes.get(id);
    openDialog('Companies &amp; organizations',`<p>${escapeText(scope.name)} · ${countLabel(scope.list.length,'published name')} · ${fmt(scope.named)} named records · ${fmt(scope.missing)} unnamed</p>
      <label class="field org-search">${icon('search')}<input type="search" id="org-query" placeholder="Filter by name or role" aria-label="Filter organizations"></label>
      <p id="org-count" role="status"></p><div id="org-results"></div>
      <p>Counts refer to Atlas records. A label can identify a developer, institution or other participant. ${link(reportSource,'Source')}</p>`);
    const input=$('org-query');
    input.value=initial;
    input.oninput=()=>{
      const key=input.value.trim().toLowerCase();
      const listed=scope.list.filter(a=>!key||a.name.toLowerCase().includes(key)||brief(a).toLowerCase().includes(key));
      $('org-count').textContent=fmt(listed.length)+' of '+fmt(scope.list.length)+' names';
      const body=$('org-results');
      body.replaceChildren(...listed.map(a=>rowButton(id,a)));
      body.scrollTop=0;
    };
    input.oninput();
    input.focus();
  }
  function panel(id,selected){
    const scope=scopes.get(id), participation=scope.extra;
    const item=selected?.name?scope.entries.get(selected.name):null;
    const shown = item?[item,...scope.list.filter(a=>a!==item)]:scope.list;
    const fragment=document.createElement('section');
    fragment.className='note organizations';
    fragment.innerHTML='<div class="eyebrow">Companies &amp; organizations</div>'+
      (selected?'<p>Selected record · '+escapeText(selected.name||'Name unavailable')+' · '+escapeText(selected.type)+' · '+({current:'Operating or under construction',planned:'Planned',retired:'Retired'})[selected.status]+'</p>':'')+
      (scope.named?'<p>'+countLabel(scope.list.length,'Atlas name')+' · '+fmt(scope.named)+' of '+fmt(scope.named+scope.missing)+' records named</p>':'')+
      (scope.missing?'<p>'+countLabel(scope.missing,'record')+' without a named primary organization.</p>':'');
    if(participation) {
      const p=document.createElement('div');
      p.className='participant';
      p.innerHTML='<h3>'+escapeText(participation.entity)+'</h3><div class="eyebrow">'+escapeText(participation.role)+'</div><p>'+escapeText(participation.fact)+'</p>'+link(participation.url,'Project source')+'<p>Operator unconfirmed.</p>';
      fragment.append(p);
    }
    for(const a of shown.slice(0,3))fragment.append(rowButton(id,a));
    if(shown.length>3){
      const all=document.createElement('button');
      all.className='action';all.id='all-orgs';
      all.innerHTML='All '+fmt(shown.length)+' names '+icon('search');
      all.onclick=()=>directory(id);fragment.append(all);
    }
    if(scope.named)fragment.insertAdjacentHTML('beforeend','<p class="org-help">Select a name for its record counts and roles. The Atlas includes developers and public bodies.</p>');
    return fragment;
  }
  function fields(id){
    const s=scopes.get(id);
    return {n_named_records:s.named,n_unnamed_records:s.missing,n_organization_labels:s.list.length,organization_names:s.list.map(a=>a.name).join(' | '),other_participant:s.extra?.entity||'',participant_role:s.extra?.role||'',participant_source:s.extra?.url||''};
  }
  return {scopes,members,directory,panel,fields,global};
}
