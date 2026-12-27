// Orthographic projection. Coordinates increase eastward and down the canvas.
// The third component is positive on the hemisphere facing the viewer.
(() => {
  'use strict';
  const rad = Math.PI / 180;
  const tau = Math.PI * 2;
  const { sin, cos } = Math;

  function vector(lon, lat) {
    const t = lat * rad;
    return [sin(lon * rad) * cos(t), sin(t), cos(lon * rad) * cos(t)];
  }

  function rotation(longitude, latitude) {
    const a = cos(longitude * rad),
      b = sin(longitude * rad);
    const c = cos(latitude * rad),
      d = sin(latitude * rad);
    return (x, y, z) => {
      const forward = b * x + a * z;
      return [a * x - b * z, d * forward - c * y, c * forward + d * y];
    };
  }
  window.projectEarth = (lon, lat, longitude, latitude) =>
    rotation(longitude, latitude)(...vector(lon, lat));

  // Construct the points once so a drag only needs a rotation and projection.
  const land = [];
  window.earthLandBands.forEach((row, i, bands) => {
    const lat = (180 * (i + 0.5)) / bands.length - 90;
    const offset = 0.25 + 0.5 * (i % 2);
    for (let k = 1; k < row.length; k += 2) {
      for (let j = row[k]; j < row[k + 1]; j++) {
        const lon = (360 * (j + offset)) / row[0] - 180;
        land.push(vector(lon, lat));
      }
    }
  });

  const grid = [];
  for (let lon = -180; lon < 180; lon += 15) {
    const line = [];
    for (let lat = -90; lat <= 90; lat += 2) line.push(vector(lon, lat));
    grid.push(line);
  }
  for (let lat = -75; lat <= 75; lat += 15) {
    const line = [];
    for (let lon = -180; lon <= 180; lon += 2) line.push(vector(lon, lat));
    grid.push(line);
  }

  function disc(ctx, radius, stops) {
    const color = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
    for (const [stop, value] of stops) color.addColorStop(stop, value);
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, tau);
    ctx.fillStyle = color;
    ctx.fill();
  }

  window.drawEarth = function drawEarth(ctx, cx, cy, r, longitude, latitude) {
    if (!(r > 0)) return;
    const project = rotation(longitude, latitude);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
    ctx.setLineDash([]);

    // A broad halo surrounds a narrower atmospheric rim.
    disc(ctx, 1.32 * r, [
      [0, '#0a0a0a'],
      [1 / 1.32, '#7d7d7d91'],
      [0.77, '#6464644a'],
      [0.8, '#53535325'],
      [0.87, '#4c4c4c10'],
      [1, '#42424200'],
    ]);
    disc(ctx, r, [
      [0, '#0a0a0a'],
      [0.55, '#101010'],
      [0.85, '#191919'],
      [0.96, '#262626'],
      [0.991, '#3d3d3d'],
      [1, '#6f6f6f'],
    ]);
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#bcbcbcbc';
    ctx.stroke();
    ctx.clip();

    ctx.beginPath();
    for (const line of grid) {
      let visible = false;
      for (const point of line) {
        const [x, y, z] = project(...point);
        if (z >= 0) {
          if (visible) ctx.lineTo(x * r, y * r);
          else ctx.moveTo(x * r, y * r);
        }
        visible = z >= 0;
      }
    }
    ctx.strokeStyle = '#85858541';
    ctx.lineWidth = 0.7;
    ctx.stroke();

    // Foreshorten dots near the limb and shade all of them in one pass.
    const tint = ctx.createLinearGradient(-0.5 * r, -r, 0.5 * r, r);
    tint.addColorStop(0, '#aeaeae');
    tint.addColorStop(0.48, '#757575');
    tint.addColorStop(1, '#484848');
    ctx.fillStyle = tint;
    const dot = Math.max(0.76, 0.00365 * r);
    ctx.beginPath();
    for (const point of land) {
      const [x, y, z] = project(...point);
      if (z <= 0) continue;
      const size = dot * Math.sqrt(z);
      ctx.moveTo(x * r + size, y * r);
      ctx.arc(x * r, y * r, size, 0, tau);
    }
    ctx.fill();
    ctx.restore();
  };
})();
