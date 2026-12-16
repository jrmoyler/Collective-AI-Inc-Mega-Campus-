import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {findDestinations,levelCode} from '../viewer/campus/wayfinding.js';

const facilities = JSON.parse(fs.readFileSync(new URL('../data/campus-program.json',import.meta.url)));
const prism = {...facilities[0],key:'CF-01',district:1};
const archive = {...facilities[2],key:'CF-03',district:1};
const districts = ['All districts','Brain & governance'];
const search = (query,district=0) => findDestinations([prism,archive],districts,query,district);

test('directory resolves room searches and named levels against the real floor schedule',()=>{
  const [gallery] = search('prism observation gallery');
  assert.equal(gallery.floor,11);
  assert.equal(gallery.program,'Observation gallery');
  assert.deepEqual(search('CF-01 L12').map(match=>match.floor),[11]);
  assert.deepEqual(search('CF-03 B2').map(match=>match.floor),[1]);
  assert.equal(levelCode(archive,1),'B2');
});

test('facility-only searches show a single arrival and honor the district filter',()=>{
  assert.equal(search('').length,2);
  assert.equal(search('PRISM')[0].program,'');
  assert.equal(search('CF-01',2).length,0);
  assert.equal(search('no such room').length,0);
});

import {FACILITIES,DISTRICTS} from '../viewer/campus/data.js';
import {parseDeepLink,serializeDeepLink} from '../viewer/campus/experience-deeplink.js';

test('every scheduled room can be selected and shared unambiguously',()=>{
  let checked=0;
  for(const facility of FACILITIES)facility.program.forEach((schedule,floor)=>{
    schedule.split(';').forEach((name,room)=>{
      const query=`${facility.key} ${levelCode(facility,floor)} ${name}`;
      const matches=findDestinations(FACILITIES,DISTRICTS,query,0);
      assert.ok(matches.some(m=>m.room===room&&m.facility===facility&&m.floor===floor),query);
      const link=serializeDeepLink('',FACILITIES,{facility:facility.id,floor,room,inside:true});
      assert.equal(parseDeepLink(link,FACILITIES).room,room);
      checked++;
    });
  });
  assert.equal(checked,444);
});

test('numbers and levels match whole destinations, and room terms cannot span unrelated zones',()=>{
  assert.deepEqual(search('1').map(m=>m.facility.id),[1]);
  assert.deepEqual(search('cf 1 l1').map(m=>m.floor),[0]);
  assert.deepEqual(search('Prism L12').map(m=>m.floor),[11]);
  assert.deepEqual(search('CF1 L01 suites intake'),[]);
  assert.equal(parseDeepLink('?facility=CF-01&room=7',FACILITIES).room,undefined);
  assert.equal(serializeDeepLink('?room=5',FACILITIES,{}),'');
});
