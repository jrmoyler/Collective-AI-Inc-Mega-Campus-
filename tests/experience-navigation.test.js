import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera, Vector3} from 'three';
import {FACILITIES} from '../viewer/campus/data.js';
import {composeShot, obstaclesFrom, planFlight, pointInBox, segmentHitsBox, streetShot, treeObstacles} from '../viewer/campus/experience-camera.js';
import {parseDeepLink, serializeDeepLink} from '../viewer/campus/experience-deeplink.js';
import {createTourController, TOUR_STOPS} from '../viewer/campus/experience-tour.js';
import {shouldShowOnboarding} from '../viewer/campus/experience-announcer.js';

const obstacles = obstaclesFrom(FACILITIES);
const frames = [
  {aspect: 1440 / 900, free: {left: 0, top: .08, right: .225, bottom: .12}},
  {aspect: 360 / 780, free: {left: 0, top: .08, right: 0, bottom: .72}},
];

test('all envelope corners clear the desktop panel and portrait bottom sheet', () => {
  for (const {aspect, free} of frames) {
    const camera = new PerspectiveCamera(42, aspect, .5, 9000);
    for (const f of FACILITIES) {
      const shot = composeShot(f, {obstacles, aspect, free});
      camera.position.fromArray(shot.position);
      camera.lookAt(...shot.target);
      camera.updateMatrixWorld();
      assert.ok(shot.target[1] >= .99, f.key + ' pivot went underground');
      assert.ok(camera.position.distanceTo(new Vector3(...shot.target)) < 2300, f.key + ' exceeds orbit limit');
      for (const x of [-f.w / 2, f.w / 2])
        for (const z of [-f.d / 2, f.d / 2])
          for (const y of [0, f.h]) {
            const p = new Vector3(f.x + x, y, f.z + z).project(camera);
            assert.ok(p.x > 2 * free.left - 1 && p.x < 1 - 2 * free.right, f.key);
            assert.ok(p.y > 2 * free.bottom - 1 && p.y < 1 - 2 * free.top, f.key);
          }
    }
  }
});

test('street camera approaches every facility at eye level and avoids neighbouring buildings', () => {
  for (const frame of frames) for (const f of FACILITIES) {
    const shot = streetShot(f, {obstacles, ...frame});
    assert.ok(shot, f.key);
    assert.ok(shot.position[1] <= 2.5 && shot.target[1] < shot.position[1], f.key);
    assert.ok(!obstacles.some(box => pointInBox(shot.position, box, 3)), f.key);
  }
});

test('continuous clearance covers narrow obstacles and departures beside the facade', () => {
  const from = [0, 3, 0], to = [1000, 3, 0];
  for (const [minX, margin] of [[3, 8], [270, 0]]) {
    const box = {minX, maxX: minX + 2, minZ: -5, maxZ: 5, h: 60};
    const path = planFlight({from, to, fromTarget: from, toTarget: to, obstacles: [box], margin});
    for (const x of [minX, minX + 1, minX + 2]) assert.ok(path.sample(x / 1000).position[1] > box.h);
    assert.ok(path.lift < 180);
    assert.deepEqual(path.sample(0).position, from);
    assert.deepEqual(path.sample(1).position, to);
  }
});

test('shared tour stops and facility viewpoints survive refresh without onboarding', () => {
  for (const stop of TOUR_STOPS) {
    const query = serializeDeepLink('?lang=en', FACILITIES, {facility: stop.facility, tour: true});
    const link = parseDeepLink(query, FACILITIES);
    assert.equal(link.facility, stop.facility);
    assert.equal(link.tour, true);
    assert.equal(new URLSearchParams(query).get('lang'), 'en');
    assert.equal(shouldShowOnboarding({search: query}), false);
  }
  for (const view of ['ground', 'north', 'aerial']) {
    const query = serializeDeepLink('', FACILITIES, {facility: 1, floor: 11, view});
    assert.deepEqual(parseDeepLink(query, FACILITIES), {facility: 1, floor: 11, view, inside: false, tour: false});
  }
  assert.equal(shouldShowOnboarding({search: '?view=north'}), false);
});

test('Finish ends both paused and reduced motion tours', () => {
  for (const reduced of [false, true]) {
    const tour = createTourController({length: 2, reduced});
    tour.start();
    tour.pause();
    tour.next();
    assert.equal(tour.state.index, 1);
    tour.next();
    assert.equal(tour.state.active, false);
  }
});

test('street sight lines can pass below mature canopies while trunks still occlude', () => {
  const oak = { x: 0, z: 0, r: 5, species: 'oak', height: 16 };
  const obstacles = treeObstacles([oak], [0, 0, 0], 170, true);
  const blocked = (x, y) => obstacles.some(box => segmentHitsBox([x, y, -10], [x, y, 10], box));
  assert.equal(blocked(0, 2.5), true);
  assert.equal(blocked(3, 2.5), false);
  assert.equal(blocked(3, 8), true);
});

import {pickFacility} from '../viewer/campus/experience-controller.js';

test('campus picking excludes hidden detail and follows the visible parent group',()=>{
  const group = (facility,visible) => ({userData:{facility},visible});
  const hit = parent => ({object:{visible:true,userData:{},parent}});
  const ray = {intersectObjects:()=>[hit(group(1,false)),hit(group(2,true))]};
  assert.equal(pickFacility(ray,[]),2);
  assert.equal(pickFacility({intersectObjects:()=>[hit(group(1,false))]},[]),null);
});
