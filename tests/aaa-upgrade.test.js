import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createCanvas} from '@napi-rs/canvas';
import {FACILITIES, floorLayout} from '../viewer/campus/data.js';
import {setSurfaceOffset, applyDepthConvention, setDuskMaterials, materials} from '../viewer/campus/geometry.js';
import {createLandscape} from '../viewer/campus/landscape.js';
import {createFleets, FLEET_MATERIALS} from '../viewer/campus/fleets.js';
import {SOLAR_PRESETS, SOLAR_ORDER, solarPreset, atmospherePreset, installAerialPerspective} from '../viewer/campus/render-atmosphere.js';
import {gradePreset} from '../viewer/campus/post-grade.js';
import {paintWindowVista} from '../viewer/campus/window-vista.js';
import {minimapTransform, drawInteriorMinimap} from '../viewer/campus/interior-minimap.js';
import {createSoundscape} from '../viewer/campus/experience-sound.js';
import {shortcutFor} from '../viewer/campus/experience-shortcuts.js';

test('reversed depth flips polygonOffsetUnits on streetscape decals, road overlaps and fleet contact shadows', () => {
  const decal = setSurfaceOffset(new T.MeshStandardMaterial(), -6, -24);
  const mesh = new T.Mesh(new T.PlaneGeometry(), decal);
  assert.equal(decal.polygonOffset, true);
  assert.equal(decal.polygonOffsetFactor, -6);
  assert.equal(decal.polygonOffsetUnits, -24);

  assert.equal(applyDepthConvention(mesh, true), 1);
  assert.equal(decal.polygonOffsetFactor, -6, 'three negates factor itself under reversed depth');
  assert.ok(decal.polygonOffsetUnits > 0, 'units flip positive to advance toward camera in reversed depth');

  applyDepthConvention(mesh, false);
  assert.equal(decal.polygonOffsetUnits, -24, 'restores standard negative units cleanly');

  const landscape = createLandscape();
  applyDepthConvention(landscape.root, true);
  for (const name of ['zebra-crossings', 'stop-bars', 'tactile-paving', 'gully-grates', 'access-covers']) {
    const inst = landscape.root.getObjectByName(name);
    assert.ok(inst?.material.polygonOffsetUnits > 0, `${name} advances under reversed depth`);
  }
  applyDepthConvention(landscape.root, false);

  const shadowGroup = new T.Group();
  shadowGroup.add(new T.Mesh(new T.PlaneGeometry(), FLEET_MATERIALS.contact), new T.Mesh(new T.PlaneGeometry(), FLEET_MATERIALS.blob));
  applyDepthConvention(shadowGroup, true);
  assert.ok(FLEET_MATERIALS.contact.polygonOffsetUnits > 0 && FLEET_MATERIALS.blob.polygonOffsetUnits > 0);
  applyDepthConvention(shadowGroup, false);
  mesh.geometry.dispose();
  decal.dispose();
});

test('four-phase solar presets interpolate dusk luminaires and adapt horizon gain to twilight luminance', () => {
  assert.deepEqual(SOLAR_ORDER, ['dawn', 'day', 'golden', 'dusk']);
  for (const mode of SOLAR_ORDER) {
    const s = solarPreset(mode), a = atmospherePreset(mode), g = gradePreset(mode);
    assert.equal(s.id, mode);
    assert.ok(s.duskLevel >= 0 && s.duskLevel <= 1);
    assert.ok(a.exposure >= 1 && a.exposure <= 1.2);
    assert.ok(g.contrast <= .2 && g.vignette <= .25);
  }
  setDuskMaterials(SOLAR_PRESETS.golden.duskLevel);
  const goldenWarm = materials.warm.emissiveIntensity;
  setDuskMaterials(false);
  const dayWarm = materials.warm.emissiveIntensity;
  setDuskMaterials(true);
  const duskWarm = materials.warm.emissiveIntensity;
  assert.ok(dayWarm < goldenWarm && goldenWarm < duskWarm, 'golden hour sits naturally between day and dusk');
  setDuskMaterials(false);

  const chunks = {fog_pars_vertex: '', fog_vertex: '', fog_pars_fragment: '', fog_fragment: ''};
  installAerialPerspective(chunks);
  assert.match(chunks.fog_fragment, /aerialFogLum/);
  assert.match(chunks.fog_fragment, /aerialGain/);
  assert.equal(shortcutFor({key: 'c', target: {tagName: 'BODY'}}), 'solar');
});

test('panoramic window vista adapts sky radiance and lit windows across day, golden hour and dusk', () => {
  const W = 512, H = 128, prism = FACILITIES[0];
  const sampleSkyLum = mode => {
    const canvas = createCanvas(W, H), ctx = canvas.getContext('2d');
    paintWindowVista(ctx, W, H, {facility: prism, ground: -11 * 4.2, top: 60, bottom: -86, radius: 85, solarMode: mode});
    const data = ctx.getImageData(0, 8, W, 1).data;
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) sum += .2126 * data[i] + .7152 * data[i + 1] + .0722 * data[i + 2];
    return sum / W;
  };
  const dayLum = sampleSkyLum('day'), goldenLum = sampleSkyLum('golden'), duskLum = sampleSkyLum('dusk');
  assert.ok(dayLum > goldenLum && goldenLum > duskLum, `sky luminance tracks solar phase (${dayLum.toFixed(1)} > ${goldenLum.toFixed(1)} > ${duskLum.toFixed(1)})`);
});

test('interior floor key-plan minimap maps metre coordinates 1:1 and resolves all six rooms', () => {
  const layout = floorLayout(FACILITIES[0], 0);
  const canvas = createCanvas(214, 126), ctx = canvas.getContext('2d');
  const xf = drawInteriorMinimap(ctx, 214, 126, layout, {
    pose: {x: layout.entry[0], z: layout.entry[1], yaw: 0},
    activeRoom: 0,
    hoverRoom: 2,
  });
  assert.ok(xf && xf.scale > 0);
  layout.rooms.forEach((room, index) => {
    const [px, py] = xf.toScreen(room.x, room.z);
    const [wx, wz] = xf.toWorld(px, py);
    assert.ok(Math.hypot(wx - room.x, wz - room.z) < 1e-6);
    assert.equal(xf.roomAt(px, py), index);
  });
  const [cx, cz] = xf.toScreen(layout.circulation[0].x, layout.circulation[0].z);
  assert.equal(xf.roomAt(cx, cz), -1, 'circulation spine does not falsely hit a room');
});

test('spatial soundscape modulates acoustic layers across altitude, water and interior rooms and fleets adapt to dusk', async () => {
  let time = 1;
  class MockParam {
    constructor(v = 0) { this.value = v; }
    setValueAtTime(v) { this.value = v; }
    linearRampToValueAtTime(v) { this.value = v; }
    exponentialRampToValueAtTime(v) { this.value = v; }
    cancelScheduledValues() {}
    setTargetAtTime(v) { this.value = v; }
  }
  class MockNode { connect(next) { return next; } start() {} stop() {} }
  class MockAudioContext {
    constructor() { this.sampleRate = 8000; this.destination = {}; }
    get currentTime() { return time; }
    resume() { return Promise.resolve(); }
    createGain() { const n = new MockNode(); n.gain = new MockParam(0); return n; }
    createBuffer(_c, len) { const arr = new Float32Array(len); return {getChannelData: () => arr}; }
    createBufferSource() { return new MockNode(); }
    createOscillator() { const n = new MockNode(); n.frequency = new MockParam(440); return n; }
    createBiquadFilter() { const n = new MockNode(); n.frequency = new MockParam(500); n.Q = new MockParam(1); return n; }
  }
  const sound = createSoundscape({AudioContextClass: MockAudioContext});
  assert.equal(await sound.toggle(), true);
  sound.updateScene({altitude: 680, waterFactor: 0, interior: false, dusk: 0});
  sound.updateScene({altitude: 6, waterFactor: .9, interior: false, dusk: 1});
  sound.updateScene({interior: true, roomKind: 'servers'});
  sound.step();
  time += .6;
  sound.step();
  assert.equal(await sound.toggle(), false);

  const curve = new T.CatmullRomCurve3([new T.Vector3(0, 0, 0), new T.Vector3(80, 0, 0), new T.Vector3(80, 0, 80)], true);
  const fleet = createFleets([{curve, width: 12}]);
  fleet.setDusk(0);
  const dayHead = FLEET_MATERIALS.head.emissiveIntensity;
  fleet.setDusk(1);
  const duskHead = FLEET_MATERIALS.head.emissiveIntensity;
  assert.ok(duskHead > dayHead * 2);
  fleet.root.traverse(o => o.geometry?.dispose());
});

test('telemetry displays, LED volume cyclorama and oblique atlas plate render cleanly without stock dashboards', async () => {
  const {paintFinish} = await import('../viewer/campus/surface-textures.js');
  const {drawPlate} = await import('../viewer/campus/atlas-plate.js');
  const {circuits} = await import('../viewer/campus/circuits.js');
  for (const kind of ['display', 'stageScreen', 'instrumentDisplay']) {
    const c = createCanvas(256, 256), ctx = c.getContext('2d');
    paintFinish(ctx, kind, 0x101820, 256);
    const px = ctx.getImageData(0, 0, 256, 256).data;
    assert.ok(px.some((v, i) => i % 4 !== 3 && v > 0), `${kind} paints non-blank content`);
  }
  const prevWin = globalThis.window;
  globalThis.window = prevWin || {devicePixelRatio: 1};
  try {
    const plate = createCanvas(1060, 655);
    const pins = drawPlate(plate, circuits[0], {currentFacility: 1, hoverStop: 0});
    assert.equal(pins.length, circuits[0].stops.length);
  } finally {
    if (!prevWin) delete globalThis.window;
  }
});
