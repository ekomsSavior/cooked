// A record is a point in the galaxy, never a physical coordinate.
// The optional tally highlights real contributions in the published totals.
function createMap(canvas, regions, state, select, fmt) {
  const TAU = Math.PI * 2;
  const labels = document.getElementById('labels');
  const tip = document.getElementById('hint');
  const ctx = canvas.getContext('2d'),
    base = document.createElement('canvas');
  const c = base.getContext('2d');
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  let w,
    h,
    dpr,
    mobile,
    viewWidth,
    zoom = 1,
    panX = 0,
    panY = 0,
    lon = 16,
    lat = 22;
  let specks = [],
    nodes = [],
    beams = [],
    raf = 0,
    last = 0,
    seed = 7;
  const rnd = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(TAU * rnd());
  const white = (a) => 'rgba(255,255,255,' + clamp(a, 0, 1) + ')';
  function dot(x, y, r, a, pen = c) {
    pen.fillStyle = white(a);
    pen.beginPath();
    pen.arc(x, y, r, 0, TAU);
    pen.fill();
  }
  function glow(x, y, r, a, ratio = 1, angle = 0, pen = c) {
    pen.save();
    pen.translate(x, y);
    pen.rotate(angle);
    pen.scale(1, ratio);
    const g = pen.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, white(a));
    g.addColorStop(0.2, white(a * 0.53));
    g.addColorStop(0.55, white(a * 0.14));
    g.addColorStop(1, white(0));
    pen.fillStyle = g;
    pen.fillRect(-r, -r, r * 2, r * 2);
    pen.restore();
  }
  function star(x, y, r, a = 1) {
    glow(x, y, 8 * r, 0.3 * a);
    glow(x, y, 3 * r, 0.58 * a);
    dot(x, y, r, a);
    if (r > 3) {
      glow(x, y, r * 11, a * 0.9, 0.035);
      glow(x, y, r * 5, a * 0.45, 0.05, 1.55);
    }
  }
  function sky() {
    c.fillStyle = '#030303';
    c.fillRect(0, 0, w, h);
    if (state.view==='map') return;
    seed = 71;
    for (let i = 0; i < (w * h) / 470; i++) {
      const x = rnd() * w,
        y = rnd() * h,
        r = 0.26 + Math.pow(rnd(), 6) * 0.86;
      if (r > 1.07) glow(x, y, 6, 0.21);
      dot(x, y, r, 0.14 + rnd() * 0.46);
    }
    if (state.view === 'galaxy') {
      // A faint band of dust behind the foreground point clouds.
      for (let i = 0; i < 125; i++) {
        const t = rnd(),
          x = t * w,
          y = (0.84 - t * 0.76) * h + gauss() * h * 0.1;
        glow(x, y, w * (0.05 + rnd() * 0.19), 0.009 + rnd() * 0.022, 0.1 + rnd() * 0.35, -0.45);
      }
    }
  }
  function ring(x, y, r, b, angle, a, dash = [], start = 0, end = TAU) {
    c.beginPath();
    c.ellipse(x, y, r, b, angle, start, end);
    c.setLineDash(dash);
    c.strokeStyle = white(a);
    c.lineWidth = 0.7;
    c.stroke();
    c.setLineDash([]);
  }
  function label(n, offset, extra = '', sub = '') {
    const el = document.createElement('button');
    el.className = 'tag ' + extra;
    el.textContent = n.name;
    if (sub) {
      const small = document.createElement('small');
      small.textContent = sub;
      el.append(small);
    }
    el.style.left = n.x + 'px';
    el.style.top = n.y + offset + 'px';
    el.onclick = () => select(n.id,nearby(n.x,n.y));
    labels.append(el);
  }
  function curve(a, b, bend, alpha, width = 1, tally = false) {
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const x = (b.x + a.x) / 2 - dy * bend,
      y = (b.y + a.y) / 2 + dx * bend;
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.quadraticCurveTo(x, y, b.x, b.y);
    c.strokeStyle = white(alpha);
    c.lineWidth = width;
    c.stroke();
    if (tally) beams.push({ a, b, x, y });
  }

  // Each group has a separate center, extent and orientation. Positions in this
  // view describe record membership, independent of locations in the place table.
  const wide = {
    NA: [0.265, 0.385, 1.08, -0.29],
    EU: [0.508, 0.196, 0.94, 0.19],
    AS: [0.77, 0.37, 1.03, -0.39],
    SA: [0.355, 0.73, 0.74, 0.38],
    AF: [0.593, 0.735, 0.66, -0.31],
    OC: [0.828, 0.72, 0.67, 0.26],
  };
  const tall = {
    NA: [0.239, 0.32, 0.97, -0.4],
    EU: [0.64, 0.15, 0.91, 0.14],
    AS: [0.789, 0.45, 0.92, -0.5],
    SA: [0.218, 0.67, 0.73, 0.4],
    AF: [0.51, 0.84, 0.66, -0.39],
    OC: [0.787, 0.75, 0.66, 0.2],
  };
  function galaxy() {
    const small = w <= 820,
      layout = small ? tall : wide;
    const top = mobile ? Math.min(141, h * 0.32) : small ? 78 : 0,
      bottom = small ? 65 : 0;
    const height = Math.max(100, h - top - bottom);
    const scale = small ? Math.min(w * 0.195, height * 0.168) : Math.min(w * 0.117, h * 0.19);
    const center = {
      id: 'world',
      name: state.mode === 'traffic' ? 'My sites' : 'Global',
      x: w * (small ? 0.49 : 0.526),
      y: top + height * (small ? 0.49 : 0.48),
    };
    const groups = regions.map((reg) => {
      const [x, y, r, angle] = layout[reg.id];
      return { ...reg, x: w * x, y: top + height * y, r: scale * r, angle };
    });
    const focus = groups.find((g) => g.id === state.region);
    const mid = focus || center;
    const z = zoom * (focus ? Math.max(1.35, Math.min(2.25, viewWidth / (2.85 * focus.r))) : 1);
    for (const n of [...groups, center]) {
      n.ox = n.x;
      n.oy = n.y;
    }
    for (const n of [...groups, center]) {
      n.x = (n.ox - mid.ox) * z + (focus ? viewWidth * 0.48 : mid.ox) + panX;
      n.y = (n.oy - mid.oy) * z + (focus ? (mobile ? h * 0.365 : h * 0.47) : mid.oy) + panY;
      n.r = (n.r || scale * 0.29) * z;
    }
    const { x: cx, y: cy } = center;
    if (!focus) {
      const a = w * (small ? 0.38 : 0.354) * z,
        b = height * (small ? 0.33 : 0.31) * z;
      ring(cx, cy, a * 1.18, b * 1.21, -0.21, 0.09);
      ring(cx, cy, a * 1.17, b * 1.2, -0.21, 0.18, [1, 6]);
      ring(cx, cy, a, b, 0.23, 0.09, [6, 10]);
    }
    seed = 137;
    const local = state.mode === 'traffic',
      mobileData = state.mode === 'internet';
    for (const g of groups) {
      const active = !focus || g === focus;
      const visible = local ? g.traffic?.requests > 0 : !mobileData || g.eb != null;
      if (!visible) continue;
      c.globalAlpha = active ? 1 : 0.11;
      const k = Math.max(
        2,
        Math.round(Math.log2(1 + (local ? g.traffic.requests : mobileData ? g.eb : g.total))),
      );
      const bend = { NA: 0.23, EU: -0.24, AS: -0.23, SA: -0.16, AF: 0.18, OC: 0.25 }[g.id];
      for (let i = 0; i < k * 2; i++) {
        curve(g, center, bend + gauss() * 0.091, 0.06 + rnd() * 0.11, 0.35 + rnd() * 0.5);
      }
      curve(g, center, bend, 0.58, 1, !focus);
      curve(g, center, bend * 0.39, 0.28, 0.8);
      curve(g, center, bend * 1.84, 0.22, 0.6);
    }
    c.globalAlpha = focus ? 0.18 : 1;
    const radius = clamp(scale * 0.104 * z, 6, 36);
    glow(cx, cy, radius * 9, 0.24);
    for (let i = 0; i < 5; i++) {
      ring(
        cx,
        cy,
        radius * (1.35 + 0.42 * i),
        radius * (1.35 + 0.42 * i),
        0,
        0.48 - 0.07 * i,
        i === 3 ? [1, 4] : [],
      );
    }
    star(cx, cy, radius * 0.61);
    ring(cx, cy, radius * 4, radius * 0.82, -0.3, 0.74);
    if (!focus) {
      label(center, radius * 2.9, 'center');
      nodes.push({ ...center, hit: radius * 2.2 });
    }
    for (const g of groups) {
      seed = g.id.charCodeAt(0) * 111 + g.id.charCodeAt(1);
      const { x, y, r, angle } = g,
        selected = g === focus,
        active = !focus || selected;
      c.globalAlpha = active ? 1 : 0.14;
      if (!active && (x < -r * 2 || x > w + 2 * r || y < -2 * r || y > h + 2 * r)) continue;
      const cs = Math.cos(angle),
        sn = Math.sin(angle);
      const at = (d, t, flatten = 0.68) => {
        const u = d * r * Math.cos(t),
          v = d * r * Math.sin(t) * flatten;
        return { x: x + u * cs - v * sn, y: y + u * sn + v * cs };
      };
      glow(x, y, 2.04 * r, 0.105, 0.69, angle);
      glow(x, y, r, 0.115, 0.4, angle);
      for (const [sz, opacity, dash] of [
        [1.17, 0.2, [1, 5]],
        [1, 0.17, []],
        [0.69, 0.17, [2, 5]],
        [0.38, 0.14, []],
      ]) {
        ring(x, y, r * sz, r * 0.68 * sz, angle, opacity, dash);
      }
      ring(x, y, r * 1.32, r * 0.37, angle + 0.4, 0.14, [], 0.25, 5.3);
      const units = g.members.map((country, i) => {
        const t = i * 2.39996 + (g.id.charCodeAt(0) % 5);
        let weight = country.total;
        if (local) weight = country.traffic?.requests || 0;
        if (mobileData) weight = (country.eb || 0) * 100;
        const d = 0.29 + 0.74 * Math.sqrt((i + 0.1) / g.members.length);
        return {
          ...country,
          dots: [],
          ...at(d, t),
          hit: clamp(r * 0.085, 7, 15),
          size: clamp((0.85 + Math.log10(weight + 1) * 1.45) * Math.sqrt(z), 1, 10),
        };
      });
      // Point clouds encode counts. Country anchors and stars are generated
      // separately so the same snapshot always gives the same picture.
      let bucket = 0,
        limit = units[0].total;
      for (let i = 0; i < g.total; i++) {
        const d = Math.min(1.52, Math.abs(gauss() * 0.41) + rnd() * 0.25);
        const t = (TAU * (i % 3)) / 3 + d * 4.85 + gauss() * 0.39;
        const p = at(d, t, 0.65);
        if (i >= limit) limit += units[++bucket].total;
        const dx = p.x + gauss() * r * 0.055,
          dy = p.y + gauss() * r * 0.055;
        const s = (0.22 + rnd() ** 4 * 1.05) * clamp(Math.sqrt(z), 0.75, 1.8),
          alpha = 0.17 + rnd() * 0.72;
        if (!mobileData && !local) {
          dot(dx, dy, s, alpha);
          const unit = units[bucket];
          if (unit.dots.length < 5) unit.dots.push({ x: dx, y: dy });
          if (active) {
            const record=organizations.members.get(unit.id)[i-limit+unit.total];
            specks.push({ x: dx, y: dy, source: {id:unit.id, name:unit.name, record} });
          }
        }
      }
      // Geometric hairlines and local branches convey membership only.
      for (const [i, n] of units.entries()) {
        const lit = local ? n.traffic?.requests > 0 : !mobileData || n.eb != null;
        curve(n, g, (rnd() - 0.5) * 0.45, lit ? 0.44 : 0.07, 0.65, selected && lit);
        if (!local && !mobileData) {
          for (const p of n.dots) {
            curve(p, n, (rnd() - 0.5) * 0.16, 0.135, 0.62);
          }
        }
      }
      for (const n of units) {
        const match = state.country === n.id;
        star(n.x, n.y, n.size, (local && !n.traffic) || (mobileData && n.eb == null) ? 0.17 : 0.97);
        if (match || n.size > 4.5) ring(n.x, n.y, n.size + 4, n.size + 4, 0, match ? 1 : 0.53);
        if (match) {
          ring(n.x, n.y, n.size + 10, n.size + 10, 0, 0.93, [3, 3]);
          curve(n, g, 0, 0.9, 1.4);
        }
        if (active) nodes.push(n);
      }
      const size = clamp(r * 0.049, 3, 14);
      ring(x, y, size * 2.1, size * 2.1, 0, 0.8);
      ring(x, y, size * 3.4, size * 3.4, 0, 0.55, [2, 4]);
      star(x, y, size);
      if (active) {
        nodes.push({ ...g, hit: Math.max(11, size * 2.2) });
        if (!focus) label(g, Math.max(10, size * 2.6), '', metric(g));
        else countryLabels(units);
      }
    }
    c.globalAlpha = 1;
  }

  function countryLabels(units) {
    const taken = [];
    for (const n of [...units].sort(
      (a, b) => Number(b.id === state.country) - Number(a.id === state.country) || b.total - a.total,
    )) {
      const bw = n.name.length * 6.5 + 14,
        ty = n.y + 9;
      if (
        n.x < bw / 2 ||
        n.x > viewWidth - bw / 2 ||
        ty < (mobile ? 95 : 50) ||
        ty > (mobile && state.region ? h * 0.5 : h - 58)
      )
        continue;
      if (taken.some((o) => Math.abs(o.x - n.x) < (bw + o.width) / 2 && Math.abs(o.y - ty) < 22)) continue;
      if (taken.length >= (mobile ? (state.region ? 6 : 4) : state.region ? 15 : 10) && zoom < 1.6) break;
      taken.push({ x: n.x, y: ty, width: bw });
      label(n, 9, n.id === state.country ? 'country chosen' : 'country');
    }
  }
  // Place aggregates have one unmodified GeoNames or Census position each.
  // Never separate coincident records with invented offsets or draw country fallback dots.
  function geography() {
    const sphere = state.projection === 'globe';
    const r = Math.min(viewWidth * .455, h * .397) * zoom;
    const x = viewWidth * .5 + (sphere ? 0 : panX);
    const y = h * (mobile && state.region ? .36 : .51) + (sphere ? 0 : panY);
    const width = Math.min(viewWidth * .93, h * 1.73) * zoom;
    const flat = (lng, lt) => [x + width * lng / 360, y + width * (12 - lt) / 360, 1];
    if (sphere) drawEarth(c,x,y,r,lon,lat);
    else {
      c.lineWidth = .6; c.strokeStyle='#232323'; c.beginPath();
      const step = zoom > 45 ? 1 : zoom > 10 ? 5 : zoom > 2 ? 10 : 30;
      for(let i=-180;i<=180;i+=step) {
        c.moveTo(...flat(i,90));c.lineTo(...flat(i,-70));
        if (i >= -70 && i <= 90) {
          c.moveTo(...flat(-180,i)); c.lineTo(...flat(180,i));
        }
      }
      c.stroke();
      drawCoast(c,x,y,width,w,h);
    }
    const visible = [];
    const focus = state.place || state.country;
    // Render dense metropolitan areas at world scale as separate, small points.
    // Large markers are drawn last. Hit testing always uses the original point centers.
    for (const n of places) {
      let [u,v,z]=sphere?projectEarth(n.lon,n.lat,lon,lat):flat(n.lon,n.lat);
      if(z<=0)continue;
      if(sphere){u=x+r*u;v=y+r*v;}
      if(u < -10||v < -10||u > w+10||v > h+10)continue;
      const active=state.country?n.country===state.country:!state.region||n.region===state.region;
      const chosen=n.id===state.place;
      const size=(mobile?.78:1)*Math.min(6.7,(1.05+Math.log2(n.total)*.42)*Math.min(2.7,Math.pow(zoom,.33)));
      const point={...n,x:u,y:v,hit:Math.max(size+3,mobile?10:6),active,chosen,size};
      nodes.push(point);
      if(active)visible.push(point);
    }
    for(const p of [...nodes].reverse()) {
      if(p.chosen)continue;
      const {x,y,size}=p;
      if(!p.active){dot(x,y,size*.75,.22);continue;}
      if(size>1.4)glow(x,y,size*4,.28);
      dot(x,y,size,.93);
      if(p.total>=12||zoom>=12)ring(x,y,size+2,size+2,0,.5);
    }
    const selected=visible.find(p=>p.chosen);
    if(selected){
      const {x,y,size}=selected;
      dot(x,y,size+6,.96);c.beginPath();c.arc(x,y,size+4,0,TAU);c.fillStyle='#080808';c.fill();
      dot(x,y,size,.98);ring(x,y,size+10,size+10,0,.8,[2,3]);
      visible.splice(visible.indexOf(selected),1); visible.unshift(selected);
    }
    // Text placement never changes marker positions.
    const boxes=[];
    const limit=mobile?(focus?4:5):zoom>2?14:10;
    for (const p of visible) {
      const bw=p.name.length*(mobile?5.8:6.65)+20,ty=p.y+Math.max(8,p.size+6);
      if(!p.chosen && (p.x<bw*.5||p.x>viewWidth-bw*.5||ty<(mobile?(state.region?90:139):50)||
         ty>(mobile&&state.region?h*.49:h-69) || (p.x<350 && ty<128)))continue;
      if(boxes.some(b=>Math.abs(b.x-p.x)<(b.width+bw)*.5+5&&Math.abs(b.y-ty)<26))continue;
      if(!p.chosen&&visible.some(n=>n!==p&&Math.abs(n.x-p.x)<bw*.48&&n.y>=ty-3&&n.y<ty+20&&n.total>=5))continue;
      const primary = p.chosen || (!state.place && state.country && boxes.length===0);
      boxes.push({x:p.x,y:ty,width:bw});
      label(p,ty-p.y,primary?'country chosen':'country');
      if(boxes.length>=limit)break;
    }
  }
  // Each step adds one complete published total. There is no event clock.
  function frame(t) {
    raf = 0;
    if (state.view === 'data' || document.hidden) return;
    const tally = document.getElementById('tally');
    ctx.drawImage(base, 0, 0, w, h);
    if (state.playing && last && beams.length)
      state.elapsed = Math.min(
        1,
        state.elapsed + ((t - last) * state.speed) / (Math.max(6, beams.length * 0.7) * 1000),
      );
    last = t;
    if (state.elapsed === 1 || !beams.length) state.playing = false;
    tally.hidden = !beams.length || (!state.playing && !state.elapsed);
    const toggle = document.getElementById('pause');
    const caption = state.playing ? 'Pause tally' : 'Show tally';
    if (toggle.title !== caption) {
      toggle.setAttribute('aria-label', caption);
      toggle.title = caption;
      toggle.innerHTML = icon(state.playing ? 'pause' : 'play') + ' Tally';
    }
    toggle.disabled = !beams.length;
    if (tally.hidden) return;
    const i = Math.min(beams.length - 1, Math.floor(state.elapsed * beams.length));
    const e = beams[i],
      cumulative = beams.slice(0, i + 1).map((b) => b.a);
    const sum = {
      total: total(cumulative, 'total'),
      eb: total(cumulative, 'eb'),
      traffic: { requests: cumulative.reduce((k, n) => k + (n.traffic?.requests || 0), 0) },
    };
    const label =
      (state.elapsed === 1 ? 'Total' : e.a.name + ' + ' + metric(e.a) + '  /  Sum') + ' · ' + metric(sum);
    if (tally.textContent !== label) tally.textContent = label;
    if (state.elapsed < 1) {
      ctx.beginPath();
      ctx.moveTo(e.a.x, e.a.y);
      ctx.quadraticCurveTo(e.x, e.y, e.b.x, e.b.y);
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffffee';
      ctx.stroke();
      glow(e.a.x, e.a.y, 40, 0.65, 1, 0, ctx);
    }
    if (state.playing) raf = requestAnimationFrame(frame);
  }
  function paint() {
    cancelAnimationFrame(raf);
    tip.hidden = true;
    if (state.view === 'data') return;
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    mobile = w <= 650;
    if (!w || !h) return;
    viewWidth = state.region && !mobile ? w - Math.min(340, w * 0.36) : w;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = base.width = Math.round(w * dpr);
      canvas.height = base.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    specks = [];
    nodes = [];
    beams = [];
    labels.replaceChildren();
    sky();
    if (state.view === 'galaxy') galaxy();
    else geography();
    last = 0;
    frame(performance.now());
  }
  function reset() {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    zoom = 1;
    panX = panY = 0;
    lon = 16;
    lat = 22;
    if (state.view === 'map' && state.region) {
      const g = regions.find((g) => g.id === state.region);
      const n = g.members.find((n) => n.id === state.country);
      const selected = placeById.get(state.place);
      const flatView = state.projection==='flat';
      const windowWidth=w<=650?w:w-Math.min(340,w*.36);
      const baseWidth=Math.min(windowWidth*.93,h*1.73);
      const sizeOnGlobe=Math.min(windowWidth*.455,h*.397);
      const span = flatView ? baseWidth/360 : sizeOnGlobe*Math.PI/180;
      [lon,lat]=g.anchor;
      zoom=flatView?1.4:1.1;
      if(n){
        const list=placesByCountry.get(n.id);
        if(list.length) {
          // Fit the selected places, taking the shortest arc around the date line.
          const longitudes=list.map(q=>q.lon).sort((a,b)=>a-b);
          const latitudes=list.map(q=>q.lat);
          let gap=-1,start=0;
          longitudes.forEach((v,i)=>{
            const next=longitudes[i+1]??(360+longitudes[0]);
            if(next-v>gap){gap=next-v;start=next;}
          });
          const left=flatView?longitudes[0]:start;
          const right=flatView?longitudes.at(-1):start+360-gap;
          const top=Math.max(...latitudes),bot=Math.min(...latitudes);
          lon=(left+right)/2; lat=(top+bot)/2;
          zoom=clamp(Math.min(windowWidth*.83/Math.max(1,right-left),h*(w<=650?.27:.61)/Math.max(1,top-bot))/span,1,flatView?95:8);
        }
      }
      if (selected) {
        lon=selected.lon; lat=selected.lat;
        zoom=flatView?Math.min(150,Math.max(18,windowWidth/(span*4.5))):7;
      }
      if (flatView) {
        panX=-lon*baseWidth*zoom/360;
        panY=(lat-12)*baseWidth*zoom/360;
      }
    }
    paint();
  }
  const atPointer = (e) => [
    e.clientX - canvas.getBoundingClientRect().left,
    e.clientY - canvas.getBoundingClientRect().top,
  ];
  const globe = () => state.view === 'map' && state.projection === 'globe';
  function scale(mult, x = viewWidth / 2, y = h / 2) {
    const old = zoom;
    zoom = clamp(old * mult, 0.55, state.view==='map'?(globe()?12:250):6);
    if (!globe()) {
      panX += (x - viewWidth / 2 - panX) * (1 - zoom / old);
      panY += (y - h * (state.view==='map'?(mobile && state.region?.36:.51):.5) - panY) * (1 - zoom / old);
    }
    paint();
  }
  function nearest(x, y) {
    let dist = Infinity,
      found;
    for (const n of nodes) {
      const d = Math.hypot(n.x - x, n.y - y);
      if (d < n.hit && d < dist) {
        dist = d;
        found = n;
      }
    }
    if (!found) {
      dist = 5;
      for (const p of specks) {
        const d = (p.x - x) ** 2 + (p.y - y) ** 2;
        if (d < dist * dist) {
          dist = Math.sqrt(d);
          found = p.source;
        }
      }
    }
    return found;
  }
  function nearby(x,y) {
    if(state.view!=='map')return [];
    return nodes.map(n=>[n.id,Math.hypot(n.x-x,n.y-y)])
      .filter(([,d])=>d<=(mobile?16:10)).sort((a,b)=>a[1]-b[1]).map(([id])=>id);
  }
  let drag;
  canvas.onpointerdown = (e) => {
    if (e.button !== 0) return;
    const [x, y] = atPointer(e);
    drag = { x, y, ox: x, oy: y };
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    const [x, y] = atPointer(e);
    if (drag) {
      const dx = x - drag.x,
        dy = y - drag.y;
      drag.x = x;
      drag.y = y;
      if (globe()) {
        lon -= (dx * 130) / (Math.min(w, h) * zoom);
        lat = clamp(lat + (dy * 130) / (Math.min(w, h) * zoom), -90, 90);
      } else {
        panX += dx;
        panY += dy;
      }
      paint();
      return;
    }
    const n = nearest(x, y);
    tip.hidden = !n;
    canvas.style.cursor = n ? 'pointer' : 'grab';
    if (n) {
      tip.textContent =
        n.id === 'world'
          ? 'Map guide'
          : n.record ? n.name+' · '+(n.record.name||'Primary organization unknown') : n.name + (n.country?' · '+n.country:'') + ' · ' + metric(n) + (state.mode === 'records' ? ' records' : '');
      tip.style.left = clamp(x + 15, 0, w - tip.offsetWidth - 5) + 'px';
      tip.style.top = Math.max(4, y - 42) + 'px';
    }
  };
  canvas.onpointerleave = () => (tip.hidden = true);
  canvas.onpointercancel = () => (drag = null);
  canvas.onpointerup = (e) => {
    const [x, y] = atPointer(e);
    if (drag && Math.hypot(drag.ox - x, drag.oy - y) < 4) {
      const found=nearest(x,y);
      select(found?.id || null, found?nearby(x,y):[],found?.record);
    }
    drag = null;
  };
  canvas.onwheel = (e) => {
    e.preventDefault();
    scale(Math.exp(-0.0014 * e.deltaY), ...atPointer(e));
  };
  new ResizeObserver(paint).observe(canvas);
  document.addEventListener('visibilitychange', paint);
  document.fonts.ready.then(paint);
  return { paint, reset, scale };
}
