// The window cylinder is a single draw call. Project the site's actual layout
// onto it at the visitor's floor elevation; all dimensions here are in metres.
import {FACILITIES, LAKES, SPIRES, SITE} from './data.js';
import {roadDefs} from './road-layout.js';
import {SOLAR_PRESETS} from './render-atmosphere.js';

const TAU = Math.PI * 2;
const roundForms = new Set(['ring','round','dome','stadium','water','transit','garden','gardenlow','greenhouses']);

const VISTA_PALETTES = {
 dawn: {
  skyTop: '#3e587d', skyMid: '#8da4bf', skyHorizon: '#e5c1a3', sunGlow: [255, 206, 158],
  lawnNear: '#475d3e', lawnMid: '#637652', lawnFar: '#8e9888',
  waterNear: '#3c6874', waterFar: '#7d9aa8', coping: '#b8b1a4', road: '#3a4249',
  haze: [198, 192, 188], glass: [76, 108, 132], masonry: [148, 141, 128], roof: [152, 148, 138],
  cloud: 'rgba(248, 222, 204, 0.28)', duskLevel: 0.42,
 },
 day: {
  skyTop: '#5c87b2', skyMid: '#a8c6dc', skyHorizon: '#dde6e4', sunGlow: [255, 248, 228],
  lawnNear: '#314c39', lawnMid: '#436544', lawnFar: '#66896c',
  waterNear: '#153e57', waterFar: '#387fa8', coping: '#c6bfb0', road: '#41494f',
  haze: [198, 212, 218], glass: [78, 114, 136], masonry: [154, 151, 136], roof: [166, 165, 152],
  cloud: 'rgba(255, 255, 255, 0.30)', duskLevel: 0,
 },
 golden: {
  skyTop: '#47658d', skyMid: '#9aa4b8', skyHorizon: '#eab684', sunGlow: [255, 192, 122],
  lawnNear: '#4c5d39', lawnMid: '#6e794d', lawnFar: '#9c9579',
  waterNear: '#46686e', waterFar: '#9e9584', coping: '#c2b29a', road: '#3d4146',
  haze: [212, 186, 162], glass: [84, 106, 124], masonry: [162, 145, 122], roof: [164, 150, 132],
  cloud: 'rgba(255, 210, 166, 0.32)', duskLevel: 0.34,
 },
 dusk: {
  skyTop: '#0d162c', skyMid: '#1f2e52', skyHorizon: '#485478', sunGlow: [236, 152, 102],
  lawnNear: '#19241d', lawnMid: '#233027', lawnFar: '#2e3844',
  waterNear: '#162838', waterFar: '#2c3d58', coping: '#5d6168', road: '#1c222b',
  haze: [46, 56, 84], glass: [34, 52, 74], masonry: [64, 66, 72], roof: [58, 62, 68],
  cloud: 'rgba(120, 132, 168, 0.18)', duskLevel: 1,
 },
};

function shoreScale(index, angle) {
 const phase = index * 1.618, frequency = 2 + index % 3;
 return .91 + .065 * Math.sin(angle * frequency + phase) + .035 * Math.cos(angle * (5 + index % 2) - phase);
}

function pavilion(f) {
 const circular = roundForms.has(f.form);
 const outline = circular
  ? Array.from({length: 18}, (_, i) => [Math.cos(TAU * i / 18), Math.sin(TAU * i / 18)])
  : [[-1,-1],[1,-1],[1,1],[-1,1]];
 const levels = f.form === 'prism' ? [[0,1],[.23,1],[.26,.72],[.76,.58],[1,.13]]
  : f.form === 'spire' ? [[0,1],[.09,.85],[.14,.3],[.88,.12],[1,.02]]
  : f.form === 'dome' || f.form === 'greenhouses' ? [[0,1],[.4,1],[.72,.87],[.92,.55],[1,.18]]
  : f.form === 'transit' ? [[0,.92],[.55,1],[.86,1.04],[1,.78]]
  : f.form === 'garden' ? [[0,1],[.25,1],[.27,.77],[.62,.77],[.64,.6],[1,.6]]
  : [[0,1],[.91,1],[.94,1.02],[1,1.02]];
 return levels.map(([height, scale]) => outline.map(([x, z]) =>
  [f.x + x * f.w * .5 * scale, height * f.h, f.z + z * f.d * .5 * scale]));
}

export function paintWindowVista(ctx, width, height, {facility, ground, top, bottom, radius, solarMode = 'day'}) {
 const pal = VISTA_PALETTES[solarMode] || VISTA_PALETTES.day;
 const solar = SOLAR_PRESETS[solarMode] || SOLAR_PRESETS.day;
 const eye = 1.67, eyeElevation = eye - ground, px = height / (top - bottom);
 const project = ([x, y, z]) => {
  const dx = x - facility.x, dz = z - facility.z;
  return [
   (Math.atan2(-dz, dx) / TAU + 1) % 1 * width,
   (top - eye - (y - eyeElevation) * radius / Math.max(1, Math.hypot(dx, dz))) * px,
  ];
 };
 const skyline = Math.max(0, Math.min(height, (top - eye) * px));

 // 1. Analytic sky gradient + directional solar aureole + soft horizon cloud bands.
 const sky = ctx.createLinearGradient(0, 0, 0, Math.max(1, skyline));
 sky.addColorStop(0, pal.skyTop);
 sky.addColorStop(.62, pal.skyMid);
 sky.addColorStop(1, pal.skyHorizon);
 ctx.fillStyle = sky;
 ctx.fillRect(0, 0, width, skyline + 1);

 const sunAz = (solar.azimuth || 208) * Math.PI / 180;
 const sunPol = (solar.polar || 48) * Math.PI / 180;
 const sunDx = Math.sin(sunPol) * Math.sin(sunAz), sunDy = Math.cos(sunPol), sunDz = Math.sin(sunPol) * Math.cos(sunAz);
 const sunU = (Math.atan2(-sunDz, sunDx) / TAU + 1) % 1 * width;
 const sunV = Math.max(0, skyline - sunDy * radius * px * .85);
 const glowR = width * (pal.duskLevel > .2 ? .28 : .18);
 for (const offset of [-width, 0, width]) {
  if (sunU + offset < -glowR || sunU + offset > width + glowR) continue;
  const g = ctx.createRadialGradient(sunU + offset, sunV, 2, sunU + offset, sunV, glowR);
  const [sr, sg, sb] = pal.sunGlow;
  g.addColorStop(0, `rgba(${sr},${sg},${sb},${pal.duskLevel > .5 ? .38 : .46})`);
  g.addColorStop(.35, `rgba(${sr},${sg},${sb},.14)`);
  g.addColorStop(1, `rgba(${sr},${sg},${sb},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, skyline + 1);
 }

 // Soft stratified cloud bands above the horizon.
 ctx.fillStyle = pal.cloud;
 for (let c = 0; c < 18; c++) {
  const cu = ((c * .173 + .07) % 1) * width;
  const cv = skyline * (.34 + (c % 5) * .11);
  const cw = width * (.055 + (c % 4) * .022), ch = Math.max(2.5, height * (.009 + (c % 3) * .004));
  for (const offset of [-width, 0, width]) {
   if (cu + offset < -cw || cu + offset > width + cw) continue;
   ctx.beginPath();
   ctx.ellipse(cu + offset, cv, cw, ch, 0, 0, TAU);
   ctx.fill();
  }
 }

 // 2. Ground plane + distant Ohio forest belt silhouette along the horizon.
 const lawn = ctx.createLinearGradient(0, skyline, 0, height);
 lawn.addColorStop(0, pal.lawnFar);
 lawn.addColorStop(.22, pal.lawnMid);
 lawn.addColorStop(1, pal.lawnNear);
 ctx.fillStyle = lawn;
 ctx.fillRect(0, skyline, width, Math.max(0, height - skyline));

 ctx.fillStyle = pal.duskLevel > .6 ? '#1b2634' : pal.duskLevel > .2 ? '#5d6b5e' : '#7b8c74';
 ctx.beginPath();
 ctx.moveTo(0, skyline + 2);
 for (let s = 0; s <= 96; s++) {
  const a = s / 96 * TAU;
  const treeLineH = 13 + 4.5 * Math.sin(a * 7 + 1.2) + 2.8 * Math.cos(a * 17 - .6);
  const [, py] = project([facility.x + Math.cos(a) * 920, treeLineH, facility.z - Math.sin(a) * 920]);
  ctx.lineTo(s / 96 * width, Math.min(skyline + 3, py));
 }
 ctx.lineTo(width, skyline + 2);
 ctx.closePath();
 ctx.fill();

 // Unwrap azimuth locally so geometry on the cylinder seam has two clipped copies.
 function face(vertices, color) {
  const pts = vertices.map(project), origin = pts[0][0];
  for (const p of pts) p[0] -= width * Math.round((p[0] - origin) / width);
  const min = Math.min(...pts.map(p => p[0])), max = Math.max(...pts.map(p => p[0]));
  for (const offset of [0, ...(min < 0 ? [width] : []), ...(max > width ? [-width] : [])]) {
   ctx.fillStyle = color;
   ctx.beginPath();
   pts.forEach(([x, y], i) => i ? ctx.lineTo(x + offset, y) : ctx.moveTo(x + offset, y));
   ctx.closePath();
   ctx.fill();
  }
 }

 // 4. Organic water-garden basins with limestone coping and sky reflection gradient.
 for (const [li, [x, z, rx, rz]] of LAKES.entries()) {
  if (((facility.x - x) / rx) ** 2 + ((facility.z - z) / rz) ** 2 < 1) continue;
  const copingRing = Array.from({length: 48}, (_, i) => {
   const a = TAU * i / 48, s = shoreScale(li, a);
   return [x + (rx * s + 1.1) * Math.cos(a), .42, z - (rz * s + 1.1) * Math.sin(a)];
  });
  const shore = Array.from({length: 48}, (_, i) => {
   const a = TAU * i / 48, s = shoreScale(li, a);
   return [x + rx * s * Math.cos(a), .35, z - rz * s * Math.sin(a)];
  });
  // A single continuous reflection avoids seams radiating out from the lake centre.
  const ys = shore.map(point => project(point)[1]);
  const water = ctx.createLinearGradient(0, Math.min(...ys), 0, Math.max(...ys));
  water.addColorStop(0, pal.waterFar);
  water.addColorStop(1, pal.waterNear);
  face(copingRing, pal.coping);
  face(shore, water);
 }
 // Paint bridges over the water, in the same order as the exterior.
 for (const [nodes, roadW, closed] of roadDefs) {
  const pts = closed ? [...nodes, nodes[0]] : nodes;
  for (let i = 0; i < pts.length - 1; i++) {
   const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
   const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz) || 1;
   const nx = -dz / len * roadW * .5, nz = dx / len * roadW * .5;
   if (Math.hypot((ax + bx) * .5 - facility.x, (az + bz) * .5 - facility.z) < Math.max(facility.w, facility.d) * .45) continue;
   face([[ax - nx, .16, az - nz], [ax + nx, .16, az + nz], [bx + nx, .16, bz + nz], [bx - nx, .16, bz - nz]], pal.road);
  }
 }

 const distance = (x, z) => Math.hypot(x - facility.x, z - facility.z);
 const objects = [];

 // 5. Perimeter wind turbines + 10 Mesh Spires + 34 neighbouring facilities + grove trees.
 for (let i = 0; i < 12; i++) {
  const a = i / 12 * TAU;
  objects.push({x: Math.cos(a) * 580 * (SITE.width / SITE.depth), z: Math.sin(a) * 580, turbine: i});
 }
 for (const [i, [sx, sz]] of SPIRES.entries()) {
  objects.push({x: sx, z: sz, spire: i});
 }
 for (const f of FACILITIES) {
  if (f.id !== facility.id) objects.push({x: f.x, z: f.z, facility: f});
  for (let i = 0; i < 8; i++) {
   const a = TAU * i / 8 + f.id * .81;
   const x = f.x + Math.cos(a) * (f.w * .6 + 9.5), z = f.z + Math.sin(a) * (f.d * .6 + 9.5);
   objects.push({x, z, tree: f.id * 8 + i});
  }
 }
 // Groves trace the water gardens. Skip building footprints and paved routes.
 for (const [li,[x,z,rx,rz]] of LAKES.entries()) {
  for(let i=0;i<84;i++){
   const a=i*2.39996, s=shoreScale(li,a), setback=6+17*(.5+.5*Math.sin(i*31.33));
   const tx=x+(rx*s+setback)*Math.cos(a), tz=z-(rz*s+setback)*Math.sin(a);
   if(FACILITIES.some(f=>Math.abs(tx-f.x)<f.w/2+4&&Math.abs(tz-f.z)<f.d/2+4))continue;
   if(LAKES.some(([lx,lz,w,d])=>Math.hypot((tx-lx)/w,(tz-lz)/d)<1.04))continue;
   if(roadDefs.some(([nodes,width,closed])=>nodes.some(([ax,az],j)=>{
    if(!closed&&j===nodes.length-1)return false;
    const [bx,bz]=nodes[(j+1)%nodes.length],dx=bx-ax,dz=bz-az;
    const t=Math.min(1,Math.max(0,((tx-ax)*dx+(tz-az)*dz)/(dx*dx+dz*dz||1)));
    return Math.hypot(tx-ax-t*dx,tz-az-t*dz)<width/2+3;
   })))continue;
   objects.push({x:tx,z:tz,tree:400+li*84+i});
  }
 }
 objects.sort((a, b) => distance(b.x, b.z) - distance(a.x, a.z));

 for (const item of objects) {
  const {x, z} = item, dist = Math.max(1, distance(x, z));
  const haze = Math.min(.55, dist / 1950);
  const tint = (rgb, k = 1) => 'rgb(' + rgb.map((c, i) => Math.round(c * k * (1 - haze) + pal.haze[i] * haze)).join(',') + ')';

  if (item.turbine !== undefined) {
   const [tx, ty] = project([x, 52, z]), base = project([x, 0, z])[1];
   const bladeR = 22 * radius / dist * px;
   for (const xx of [tx, ...(tx < bladeR ? [tx + width] : []), ...(tx + bladeR > width ? [tx - width] : [])]) {
    ctx.strokeStyle = tint([226, 230, 232]);
    ctx.lineWidth = Math.max(1, 1.4 * radius / dist * px);
    ctx.beginPath(); ctx.moveTo(xx, base); ctx.lineTo(xx, ty); ctx.stroke();
    for (let b = 0; b < 3; b++) {
     const ang = b * TAU / 3 + item.turbine * .5;
     ctx.beginPath(); ctx.moveTo(xx, ty);
     ctx.lineTo(xx + Math.cos(ang) * bladeR * .75, ty + Math.sin(ang) * bladeR);
     ctx.stroke();
    }
   }
   continue;
  }

  if (item.spire !== undefined) {
   const [sx, sy] = project([x, 68, z]), [, midY] = project([x, 48, z]), [, base] = project([x, 0, z]);
   const ringW = Math.max(1.5, Math.atan2(7.2, dist) * width / TAU);
   for (const xx of [sx, ...(sx < ringW * 2 ? [sx + width] : []), ...(sx + ringW * 2 > width ? [sx - width] : [])]) {
    ctx.strokeStyle = tint([120, 146, 174]);
    ctx.lineWidth = Math.max(1.2, 2.2 * radius / dist * px);
    ctx.beginPath(); ctx.moveTo(xx, base); ctx.lineTo(xx, sy); ctx.stroke();
    ctx.strokeStyle = pal.duskLevel > .25 ? 'rgba(186,142,255,0.88)' : tint([150, 118, 214]);
    ctx.lineWidth = Math.max(1.2, 1.6 * radius / dist * px);
    ctx.beginPath(); ctx.ellipse(xx, midY, ringW, Math.max(1, ringW * .26), 0, 0, TAU); ctx.stroke();
    ctx.fillStyle = pal.duskLevel > .25 ? 'rgba(78,242,226,0.9)' : tint([72, 198, 196]);
    ctx.beginPath(); ctx.arc(xx, sy, Math.max(1.2, ringW * .22), 0, TAU); ctx.fill();
   }
   continue;
  }

  if (item.tree !== undefined) {
   const seed = item.tree, cherry = seed % 8 === 0, conifer = seed % 5 === 1;
   const treeHeight = cherry ? 8.5 + (seed % 3) : 11 + (seed % 7), crown = treeHeight * (cherry ? .42 : .36);
   const [cx, cy] = project([x, treeHeight - crown * .85, z]), base = project([x, 0, z])[1];
   const rx = Math.max(.8, Math.atan2(crown, dist) * width / TAU), ry = crown * radius / dist * px;
   for (const xx of [cx, ...(cx < rx * 2 ? [cx + width] : []), ...(cx + rx * 2 > width ? [cx - width] : [])]) {
    // Ground canopy shadow.
    ctx.fillStyle = pal.duskLevel > .6 ? 'rgba(8,12,20,0.32)' : 'rgba(28,42,24,0.22)';
    ctx.beginPath(); ctx.ellipse(xx, base, rx * 1.05, Math.max(1, ry * .18), 0, 0, TAU); ctx.fill();
    // Trunk + primary limbs.
    ctx.fillStyle = tint([78, 66, 54]);
    ctx.fillRect(xx - rx * .08, cy + ry * .15, Math.max(1, rx * .16), Math.max(1, base - cy - ry * .15));
    if (conifer) {
     for (let tier = 0; tier < 4; tier++) {
      const ty = cy + ry * (.55 - tier * .36), tw = rx * (.95 - tier * .18), th = ry * .48;
      ctx.fillStyle = tint([44, 72, 52], .78 + tier * .08);
      ctx.beginPath(); ctx.moveTo(xx, ty - th); ctx.lineTo(xx - tw, ty + th * .45); ctx.lineTo(xx + tw, ty + th * .45); ctx.closePath(); ctx.fill();
     }
    } else {
     const leafRgb = cherry ? [196, 134, 154] : seed % 3 === 0 ? [78, 106, 62] : [58, 88, 56];
     for (let i = 0; i < 6; i++) {
      const ang = seed * 1.3 + i * 1.05;
      ctx.fillStyle = tint(leafRgb, .76 + i * .06);
      ctx.beginPath();
      ctx.ellipse(xx + Math.cos(ang) * rx * .34, cy + Math.sin(ang) * ry * .22 - i * .05 * ry, rx * (.74 - i * .06), ry * (.68 - i * .05), 0, 0, TAU);
      ctx.fill();
     }
    }
   }
   continue;
  }

  const f = item.facility, rings = pavilion(f), sides = [];
  for (let j = 1; j < rings.length; j++) for (let i = 0; i < rings[j].length; i++) {
   const n = (i + 1) % rings[j].length, a = rings[j - 1][i], b = rings[j - 1][n], c = rings[j][n], d = rings[j][i];
   const dx = b[0] - a[0], dz = b[2] - a[2], len = Math.hypot(dx, dz) || 1;
   if ((facility.x - a[0]) * dz - (facility.z - a[2]) * dx < 0) continue;
   const nx = dz / len, nz = -dx / len;
   const sunDot = Math.max(-.4, Math.min(1, nx * sunDx + nz * sunDz));
   sides.push({a, b, c, d, j, i, light: .78 + .28 * Math.max(0, sunDot) + .08 * (1 + sunDot), dist: distance((a[0] + b[0]) / 2, (a[2] + b[2]) / 2)});
  }
  sides.sort((a, b) => b.dist - a.dist);
  const mix = (v, w, t) => v.map((n, idx) => n + (w[idx] - n) * t);
  for (const {a, b, c, d, j, i, light} of sides) {
   const glazing = f.form === 'prism' || ['office','academy','round','civic','transit','garden','spire','greenhouses'].includes(f.form);
   const baseTint = f.form === 'prism' ? [56, 108, 158] : glazing ? pal.glass : pal.masonry;
   face([a, b, c, d], tint(baseTint, light));
   const span = d[1] - a[1], edgeLen = Math.hypot(b[0] - a[0], b[2] - a[2]);

   // Dusk/dawn illuminated room bays behind exterior glazing.
   if (span > 3.2 && dist < 680) {
    const floors = Math.max(1, Math.min(12, Math.floor(span / 4.0)));
    const bays = Math.max(1, Math.min(14, Math.floor(edgeLen / 5.6)));
    for (let fl = 0; fl < floors; fl++) for (let by = 0; by < bays; by++) {
     const h = Math.sin((f.id * 31 + i * 17 + fl * 13 + by * 7) * 12.9898) * 43758.5453;
     const occ = h - Math.floor(h);
     if (!glazing && (by + fl) % 4 === 0) continue;
     const u0 = (by + .12) / bays, u1 = (by + .88) / bays;
     const v0 = (fl + .16) / floors, v1 = (fl + .78) / floors;
     const b0 = mix(a, b, u0), b1 = mix(a, b, u1), t0 = mix(d, c, u0), t1 = mix(d, c, u1);
     const pane = [mix(b0, t0, v0), mix(b1, t1, v0), mix(b1, t1, v1), mix(b0, t0, v1)];
     face(pane, tint([30, 62, 87],light*(.65 + occ*.55)));
     if (pal.duskLevel <= .1 || occ < .26) continue;
     const warm = occ > .82 ? [255, 224, 168] : occ > .62 ? [242, 188, 118] : [188, 210, 232];
     const alpha = Math.min(.88, pal.duskLevel * (.42 + occ * .48) * (1 - haze * .65));
     face(pane,
      `rgba(${warm[0]},${warm[1]},${warm[2]},${alpha.toFixed(2)})`);
    }
   }

   if (span > 4) for (let y = 3.6; y < span - .2; y += 3.9) {
    face([mix(a, d, y / span), mix(b, c, y / span), mix(b, c, (y + .20) / span), mix(a, d, (y + .20) / span)],
     tint(pal.duskLevel > .5 ? [198, 164, 108] : [204, 195, 166], light));
   }
   if (glazing && dist < 500 && j === 1) {
    const bays = Math.min(18, Math.floor(edgeLen / 4));
    for (let n = 1; n < bays; n++) face([mix(a, b, n / bays), mix(a, b, (n + .05) / bays), mix(d, c, (n + .05) / bays), mix(d, c, n / bays)], tint([136, 152, 158], light));
   }
  }
  if (eyeElevation > f.h) face(rings.at(-1), tint(pal.roof, 1.04));
 }
}
