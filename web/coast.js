// Made with Natural Earth. See coast-data.js for the public-domain sources
// and encoding. The land boundaries are map references, not legal claims.
(() => {
  'use strict';
  let layers;

  function decode() {
    const data = atob(globalThis.coastData);
    let offset = 0;
    function read() {
      let value = 0, shift = 0, byte;
      do {
        byte = data.charCodeAt(offset++);
        value |= (byte & 127) << shift;
        shift += 7;
      } while (byte & 128);
      return value;
    }
    function delta() {
      const n = read();
      return (n >>> 1) ^ -(n & 1);
    }

    // Cache paths in map coordinates. Keep a separate outline where the land
    // polygon closes across the edge of the map or along the South Pole.
    function part() {
      const points = read();
      const path = new Path2D();
      let x = 0, y = 0, west = Infinity, east = -Infinity, north = Infinity, south = -Infinity;
      let outline = null;
      for (let i = 0; i < points; i++) {
        const lastX = x, lastY = y;
        x += delta();
        y -= delta();
        if (!i) path.moveTo(x, y);
        else {
          const edge = (x === lastX && Math.abs(x) === 180000) || (y >= 89998 && lastY >= 89998);
          if (edge) {
            if (!outline) outline = new Path2D(path);
            outline.moveTo(x, y);
          } else if (outline) outline.lineTo(x, y);
          path.lineTo(x, y);
        }
        west = Math.min(west, x);
        east = Math.max(east, x);
        north = Math.min(north, y);
        south = Math.max(south, y);
      }
      return { path, outline: outline || path, west, east, north, south };
    }
    return [0, 1, 2].map(() => Array.from({ length: read() }, part));
  }

  globalThis.drawCoast = function drawCoast(ctx, x, y, width, w, h) {
    if (!(width > 0 && w > 0 && h > 0)) return;
    if (!layers) layers = decode();
    const scale = width / 360000;
    const centerY = y + width / 30;
    const left = (-1 - x) / scale, right = (w + 1 - x) / scale;
    const top = (-1 - centerY) / scale, bottom = (h + 1 - centerY) / scale;
    const fill = new Path2D();
    const lines = layers.map((parts, index) => {
      const edges = new Path2D();
      for (const part of parts) {
        if (part.east < left || part.west > right || part.south < top || part.north > bottom) continue;
        if (index < 2) fill.addPath(part.path);
        edges.addPath(part.outline);
      }
      return edges;
    });

    ctx.save();
    ctx.translate(x, centerY);
    ctx.scale(scale, scale);
    ctx.fillStyle = '#1d1d1db8';
    ctx.fill(fill, 'evenodd');
    ctx.lineJoin = 'round';
    ctx.setLineDash([]);
    function line(path, color, thickness) {
      ctx.lineWidth = thickness / scale;
      ctx.strokeStyle = color;
      ctx.stroke(path);
    }
    line(lines[2], '#454545', 0.75);
    line(lines[1], '#555555', 0.7);
    line(lines[0], '#7a7a7a', 0.9);
    ctx.restore();
  };
})();
