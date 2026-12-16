// Live architectural floor key-plan for the interior tour. Uses the exact metre
// coordinates of floorLayout() so doorways, passages and visitor pose align 1:1.

export function minimapTransform(width, height, layout, pad = 10) {
 const scale = Math.min((width - pad * 2) / Math.max(1, layout.w), (height - pad * 2) / Math.max(1, layout.d));
 const cx = width / 2, cz = height / 2;
 return {
  scale,
  toScreen: (x, z) => [cx + x * scale, cz + z * scale],
  toWorld: (px, py) => [(px - cx) / scale, (py - cz) / scale],
  roomAt(px, py) {
   const [wx, wz] = [(px - cx) / scale, (py - cz) / scale];
   return layout.rooms.findIndex(r => Math.abs(wx - r.x) <= r.w / 2 && Math.abs(wz - r.z) <= r.d / 2);
  },
 };
}

export function drawInteriorMinimap(ctx, width, height, layout, {pose = null, activeRoom = -1, hoverRoom = -1} = {}) {
 if (!ctx || !layout) return null;
 const xf = minimapTransform(width, height, layout);
 const {scale, toScreen} = xf;

 ctx.clearRect(0, 0, width, height);
 ctx.fillStyle = '#09131e';
 ctx.fillRect(0, 0, width, height);

 const [x0, z0] = toScreen(-layout.w / 2, -layout.d / 2);
 const fw = layout.w * scale, fd = layout.d * scale;
 ctx.fillStyle = '#10202c';
 ctx.strokeStyle = '#3c5563';
 ctx.lineWidth = 1.2;
 ctx.fillRect(x0, z0, fw, fd);
 ctx.strokeRect(x0, z0, fw, fd);

 // Service & lift cores on east/west flanks.
 ctx.fillStyle = '#182b36';
 for (const side of [-1, 1]) {
  const sx = side < 0 ? -layout.w / 2 : layout.w / 2 - layout.core;
  const [cx, cz] = toScreen(sx, -layout.d / 2);
  ctx.fillRect(cx, cz, layout.core * scale, fd);
 }

 // 12 ft branching circulation passages.
 ctx.fillStyle = '#1f3744';
 for (const c of layout.circulation) {
  const [px, pz] = toScreen(c.x - c.w / 2, c.z - c.d / 2);
  ctx.fillRect(px, pz, c.w * scale, c.d * scale);
 }

 // Six scheduled rooms with doorway ticks and index numerals.
 ctx.font = '600 10px ui-monospace, SFMono-Regular, Consolas, monospace';
 ctx.textAlign = 'center';
 ctx.textBaseline = 'middle';
 layout.rooms.forEach((r, i) => {
  const [rx, rz] = toScreen(r.x - r.w / 2 + .08, r.z - r.d / 2 + .08);
  const rw = Math.max(2, (r.w - .16) * scale), rd = Math.max(2, (r.d - .16) * scale);
  const active = i === activeRoom, hover = i === hoverRoom, destination = i === pose?.destination;
  ctx.fillStyle = active ? '#38301e' : destination ? '#143e39' : hover ? '#1d3c47' : '#142733';
  ctx.strokeStyle = active ? '#d4a843' : destination ? '#00d9b5' : hover ? '#00d9b5' : '#35505e';
  ctx.lineWidth = active || destination ? 1.6 : 1;
  ctx.fillRect(rx, rz, rw, rd);
  ctx.strokeRect(rx, rz, rw, rd);

  // Clear doorway opening tick on the corridor face.
  const dx = Math.cos(r.angle) * r.doorWidth * .5, dz = -Math.sin(r.angle) * r.doorWidth * .5;
  const [d0x, d0z] = toScreen(r.doorX - dx, r.doorZ - dz);
  const [d1x, d1z] = toScreen(r.doorX + dx, r.doorZ + dz);
  ctx.strokeStyle = active ? '#f2d07e' : '#6ecfc0';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(d0x, d0z); ctx.lineTo(d1x, d1z); ctx.stroke();

  const [tx, tz] = toScreen(r.x, r.z);
  ctx.fillStyle = active ? '#f5dc9c' : '#bfd0d8';
  ctx.fillText(String(i + 1).padStart(2, '0'), tx, tz);
 });

 // Live visitor position beacon and 52-degree gaze wedge.
 if (pose && Number.isFinite(pose.x) && Number.isFinite(pose.z)) {
  const [vx, vz] = toScreen(pose.x, pose.z);
  // Trace only the still-unwalked portion of the camera's actual rounded route.
  if (pose.route && pose.nextPoint >= 0) {
   ctx.beginPath();
   ctx.moveTo(vx, vz);
   for (let i = pose.nextPoint; i < pose.route.length; i++) {
    ctx.lineTo(...toScreen(...pose.route[i]));
   }
   ctx.strokeStyle = '#00d9b5';
   ctx.lineWidth = 1.5;
   ctx.stroke();
  }
  const yaw = pose.yaw ?? 0, coneLen = Math.max(10, Math.min(20, scale * 3.8)), halfFov = .45;
  // Plan coordinates: +X right, +Z down; gaze vector is (sin(yaw), cos(yaw)).
  const screenAngle = Math.atan2(Math.cos(yaw), Math.sin(yaw));
  ctx.fillStyle = 'rgba(0, 217, 181, 0.24)';
  ctx.beginPath();
  ctx.moveTo(vx, vz);
  ctx.arc(vx, vz, coneLen, screenAngle - halfFov, screenAngle + halfFov);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#d4a843';
  ctx.strokeStyle = '#08121c';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(vx, vz, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
 }

 return xf;
}

export function bindInteriorMinimap(canvas, {onVisit = () => {}} = {}) {
 if (!canvas) return {setFloor() {}, setPose() {}, setActiveRoom() {}};
 let layout = null, pose = null, activeRoom = -1, hoverRoom = -1;
 const render = () => {
  if (!layout || canvas.hidden) return;
  const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
  const cssW = canvas.clientWidth || 214, cssH = canvas.clientHeight || 126;
  if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
   canvas.width = Math.round(cssW * dpr);
   canvas.height = Math.round(cssH * dpr);
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawInteriorMinimap(ctx, cssW, cssH, layout, {pose, activeRoom, hoverRoom});
  ctx.restore();
 };
 const localPoint = event => {
  const rect = canvas.getBoundingClientRect();
  return [event.clientX - rect.left, event.clientY - rect.top, rect.width || 214, rect.height || 126];
 };
 canvas.addEventListener('pointermove', event => {
  if (!layout) return;
  const [px, py, w, h] = localPoint(event);
  const hit = minimapTransform(w, h, layout).roomAt(px, py);
  if (hit !== hoverRoom) {
   hoverRoom = hit;
   canvas.style.cursor = hit >= 0 ? 'pointer' : 'default';
   render();
  }
 });
 canvas.addEventListener('pointerleave', () => {
  if (hoverRoom !== -1) { hoverRoom = -1; canvas.style.cursor = 'default'; render(); }
 });
 canvas.addEventListener('click', event => {
  if (!layout) return;
  const [px, py, w, h] = localPoint(event);
  const hit = minimapTransform(w, h, layout).roomAt(px, py);
  if (hit >= 0) onVisit(hit);
 });
 return {
  setFloor(nextLayout) { layout = nextLayout; pose = null; activeRoom = hoverRoom = -1; render(); },
  setPose(nextPose) { pose = nextPose; render(); },
  setActiveRoom(index) { activeRoom = index; render(); },
 };
}
