// Camera choreography for the exterior explorer. Pure math only (no Three.js), so
// framing, collision avoidance and flight arcs are unit-testable in Node.
// Coordinates: metres, +X east, +Y up, +Z south (north = negative Z).

const UP = [0, 1, 0];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const length = a => Math.hypot(a[0], a[1], a[2]);
const normalize = a => { const l = length(a) || 1; return scale(a, 1 / l); };
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const rad = deg => deg * Math.PI / 180;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Canopy envelopes (crown radius r, full height) of trees near a point. */
export function treeObstacles(trees = [], center = [0, 0, 0], radius = 300, street = false) {
  const out = [];
  for (const t of trees) {
    if (Math.abs(t.x - center[0]) > radius || Math.abs(t.z - center[2]) > radius) continue;
    const r = Math.max(1.5, t.r || 0);
    // Below oak and lime canopies, only the trunk blocks a visitor's sight line.
    // Keep the low-growing species solid right down to grade.
    const crownBase = street && (t.species === 'oak' || t.species === 'lime') ? .29 * t.height : 0;
    if (crownBase > 0) {
      const trunk = .06 * t.height;
      out.push({ id: 'tree', minX: t.x - trunk, maxX: t.x + trunk, minZ: t.z - trunk, maxZ: t.z + trunk, h: crownBase });
    }
    out.push({ id: 'tree', minX: t.x - r, maxX: t.x + r, minZ: t.z - r, maxZ: t.z + r, minY: crownBase, h: t.height || 12 });
  }
  return out;
}

/** Axis-aligned building envelopes used for line-of-sight and flight clearance. */
export function obstaclesFrom(facilities, heightOf = f => f.h) {
  return facilities.map(f => ({
    id: f.id,
    minX: f.x - f.w / 2, maxX: f.x + f.w / 2,
    minZ: f.z - f.d / 2, maxZ: f.z + f.d / 2,
    h: heightOf(f),
  }));
}

export function pointInBox(p, box, margin = 0) {
  return p[0] > box.minX - margin && p[0] < box.maxX + margin &&
    p[2] > box.minZ - margin && p[2] < box.maxZ + margin &&
    p[1] < box.h + margin && p[1] > (box.minY ?? 0) - margin;
}

/** Slab test: does segment a→b pass through the (margin-expanded) envelope? */
export function segmentHitsBox(a, b, box, margin = 0) {
  const min = [box.minX - margin, (box.minY ?? 0) - margin, box.minZ - margin];
  const max = [box.maxX + margin, box.h + margin, box.maxZ + margin];
  const d = sub(b, a);
  let t0 = 0, t1 = 1;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) {
      if (a[i] < min[i] || a[i] > max[i]) return false;
      continue;
    }
    let near = (min[i] - a[i]) / d[i], far = (max[i] - a[i]) / d[i];
    if (near > far) [near, far] = [far, near];
    t0 = Math.max(t0, near); t1 = Math.min(t1, far);
    if (t0 > t1) return false;
  }
  return true;
}

/**
 * Viewport area left free by opaque UI. Panels hugging an edge (tall on the left or
 * right, wide along the top or bottom) shrink the free frame; small floating cards
 * are ignored so they never push the building into a sliver.
 */
export function freeViewport(rects, width, height) {
  const free = { left: 0, right: 0, top: 0, bottom: 0 };
  for (const r of rects) {
    if (!r || r.width <= 0 || r.height <= 0) continue;
    const wide = r.width > width * .5, tall = r.height > height * .3;
    if (wide && r.top < height * .2) free.top = Math.max(free.top, r.bottom / height);
    else if (wide && r.top > height * .25) free.bottom = Math.max(free.bottom, (height - r.top) / height);
    else if (tall && r.left > width * .5) free.right = Math.max(free.right, (width - r.left) / width);
    else if (tall && r.right < width * .5) free.left = Math.max(free.left, r.right / width);
  }
  // Never let UI claim more than 80% of either axis.
  const cap = (a, b) => { const s = a + b; return s > .8 ? [a * .8 / s, b * .8 / s] : [a, b]; };
  [free.left, free.right] = cap(free.left, free.right);
  [free.top, free.bottom] = cap(free.top, free.bottom);
  return free;
}

/**
 * Where in normalized device coordinates the subject should sit: on the left
 * rule-of-thirds line of the free frame when it is landscape, centred when portrait.
 */
export function compositionPoint(free, aspect) {
  const fw = 1 - free.left - free.right, fh = 1 - free.top - free.bottom;
  const landscape = fw * aspect / fh > 1.15;
  const sx = free.left + fw * (landscape ? 1 / 3 : .5);
  const sy = free.top + fh * (landscape ? .46 : .5);
  return { x: sx * 2 - 1, y: 1 - sy * 2, fw, fh, landscape };
}

const DEFAULT_AZIMUTHS = [28, -28, 55, -55, 0, 90, -90, 135, -135, 180];
const DEFAULT_ELEVATIONS = [26, 34, 44, 56];

/**
 * A composed oblique of one facility: framed to fill the free part of the screen,
 * offset to a thirds line, and never looking through (or starting inside) another
 * building. Returns camera position and orbit target as [x,y,z] arrays.
 */
export function composeShot(facility, {
  height = facility.h, obstacles = [], aspect = 16 / 9, fov = 42,
  free = { left: 0, right: 0, top: 0, bottom: 0 }, fill = .78,
  azimuths = DEFAULT_AZIMUTHS, elevations = DEFAULT_ELEVATIONS, minY = 3, requireClear = false,
} = {}) {
  const tanV = Math.tan(rad(fov) / 2);
  const comp = compositionPoint(free, aspect);
  const corners = [];
  for (const x of [-facility.w / 2, facility.w / 2])
    for (const y of [-height * .4, height * .6])
      for (const z of [-facility.d / 2, facility.d / 2]) corners.push([x, y, z]);
  // Fit the projected envelope, not a sphere sized to the widest diagonal.
  // A corner at depth d toward the camera projects to c + (u/tan + c*d)/(distance-d).
  const required = (u, d, c, tan, start, end) => {
    const offset = u / tan + c * d;
    const room = offset < 0 ? c + 1 - 2 * start : 1 - 2 * end - c;
    return d + Math.abs(offset) / Math.max(.01, fill * room);
  };
  const center = [facility.x, height * .4, facility.z];
  const others = obstacles.filter(o => o.id !== facility.id);
  let fallback = null;
  for (const el of elevations) {
    for (const az of azimuths) {
      const dir = [Math.sin(rad(az)) * Math.cos(rad(el)), Math.sin(rad(el)), Math.cos(rad(az)) * Math.cos(rad(el))];
      const forward = scale(dir, -1);
      const right = normalize(cross(forward, UP));
      const camUp = cross(right, forward);
      let dist = 20;
      for (const corner of corners) {
        const d = dot(dir, corner);
        dist = Math.max(dist, d + 12,
          required(dot(right, corner), d, comp.x, tanV * aspect, free.left, free.right),
          required(dot(camUp, corner), d, comp.y, tanV, free.bottom, free.top));
      }
      let position = add(center, scale(dir, dist));
      const halfH = dist * tanV, halfW = halfH * aspect;
      // Translate camera and target together: the subject lands exactly on (x,y) NDC.
      const shift = add(scale(right, -comp.x * halfW), scale(camUp, -comp.y * halfH));
      position = add(position, shift);
      // A tall bottom sheet can push the optical axis deep underground.
      // Keep its direction but bring the orbit pivot back to grade.
      let target = add(center, shift);
      if (target[1] < 1 && position[1] >= minY) {
        target = lerp(position, target, (position[1] - 1) / (position[1] - target[1]));
      }
      if (position[1] < minY) continue;
      const shot = { position, target, azimuth: az, elevation: el, distance: dist, clear: true };
      if (others.some(o => pointInBox(position, o, 4))) continue;
      fallback ??= { ...shot, clear: false };
      if (others.some(o => segmentHitsBox(position, center, o, 1))) continue;
      return shot;
    }
  }
  return requireClear ? null : fallback;
}

/**
 * Frame the entrance side at pedestrian height. Approach the south facade first,
 * then try the other sides when landscaping or a neighbouring building blocks it.
 * The orbit controller requires a slight downward tilt, so aim at the lower floors.
 */
export function streetShot(f, { obstacles = [], aspect = 16 / 9, fov = 42, free = { left: 0, right: 0, top: 0, bottom: 0 } } = {}) {
  const comp = compositionPoint(free, aspect);
  const tanV = Math.tan(rad(fov) / 2);
  const radius = Math.hypot(f.w, f.d) / 2 + 80;
  const others = obstacles.filter(o => o.id !== f.id &&
    o.maxX >= f.x - radius && o.minX <= f.x + radius &&
    o.maxZ >= f.z - radius && o.minZ <= f.z + radius);
  const eye = 2.5, pitch = .025;
  for (const [nx, nz, depth, width] of [[0, 1, f.d, f.w], [1, 0, f.w, f.d], [-1, 0, f.w, f.d], [0, -1, f.d, f.w]]) {
    for (const distance of [32, 22, 14, 10]) {
      for (const offset of [0, -.22, .22, -.35, .35, -.11, .11, -.28, .28, -.06, .06]) {
        const x = f.x + nx * depth / 2 + nz * width * offset;
        const z = f.z + nz * depth / 2 - nx * width * offset;
        const aim = [x, eye + distance * (tanV * comp.y - pitch), z];
        const shift = -comp.x * tanV * aspect * distance;
        const position = [x + nx * distance + nz * shift, eye, z + nz * distance - nx * shift];
        if (others.some(o => pointInBox(position, o, o.id === 'tree' ? .5 : 3) || segmentHitsBox(position, aim, o, .6))) continue;
        const target = [position[0] - nx * distance, eye - distance * pitch, position[2] - nz * distance];
        return { position, target, clear: true };
      }
    }
  }
  return null;
}

/** Longer moves take longer, within the 0.9–2.2 s band; reduced motion is instant. */
export function flightDuration(from, to, fromTarget = from, toTarget = to, { reduced = false, quickTravel = false } = {}) {
  if (reduced || quickTravel) return 0;
  const travel = Math.max(length(sub(to, from)), length(sub(toTarget, fromTarget)) * .6);
  return Math.round(clamp(900 + travel * .9, 900, 2200));
}

// Horizontal interval above a roof, including narrow obstacles that fall between
// animation frames. At entrances limit padding to the space available beside the
// facade, rather than ignoring that building for the entire flight.
function roofInterval(from, to, box, margin) {
  const clearance = p => Math.max(box.minX - p[0], p[0] - box.maxX, box.minZ - p[2], p[2] - box.maxZ, p[1] - box.h);
  const pad = Math.min(margin, clearance(from) * .75, clearance(to) * .75);
  if (clearance(from) <= 0 || clearance(to) <= 0) return null;
  let first = 0, last = 1;
  for (const [axis, lo, hi] of [[0, box.minX - pad, box.maxX + pad], [2, box.minZ - pad, box.maxZ + pad]]) {
    const delta = to[axis] - from[axis];
    if (Math.abs(delta) < 1e-9) {
      if (from[axis] < lo || from[axis] > hi) return null;
      continue;
    }
    const a = (lo - from[axis]) / delta, b = (hi - from[axis]) / delta;
    first = Math.max(first, Math.min(a, b));
    last = Math.min(last, Math.max(a, b));
    if (first > last) return null;
  }
  return { times: [first, last], roof: box.h + pad };
}

/**
 * A concave arc stays above a roof if its entry and exit points clear the roof.
 * Saturating its lift allows a steep departure from a court without sending the
 * camera kilometres into the sky. The look-at point leads slightly throughout.
 */
export function planFlight({ from, to, fromTarget, toTarget, obstacles = [], margin = 8 }) {
  const horizontal = Math.hypot(to[0] - from[0], to[2] - from[2]);
  const base = horizontal > 120 ? Math.min(220, horizontal * .12) : 0;
  let ceiling = base + 30;
  const constraints = [];
  for (const box of obstacles) {
    const crossing = roofInterval(from, to, box, margin);
    if (!crossing) continue;
    for (const t of crossing.times) {
      if (t <= 0 || t >= 1) continue;
      const rise = crossing.roof + .1 - (from[1] + (to[1] - from[1]) * t);
      if (rise <= 0) continue;
      ceiling = Math.max(ceiling, rise + 30);
      constraints.push({ t, rise });
    }
  }
  let strength = base / (ceiling - base);
  for (const { t, rise } of constraints) {
    strength = Math.max(strength, rise / ((ceiling - rise) * 4 * t * (1 - t)));
  }
  const liftAt = t => {
    const arc = 4 * t * (1 - t);
    return ceiling * strength * arc / (1 + strength * arc);
  };
  return {
    lift: liftAt(.5),
    sample(t) {
      const k = clamp(t, 0, 1);
      const lead = 1 - Math.pow(1 - k, 1.35);
      const position = lerp(from, to, k);
      position[1] += liftAt(k);
      return { position, target: lerp(fromTarget, toTarget, lead) };
    },
  };
}
