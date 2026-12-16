import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import survey from '../viewer/campus/new-albany.json' with {type:'json'};
import {createNewAlbany} from '../viewer/campus/new-albany.js';

test('New Albany survey preserves its landmark geometry and roof provenance',()=>{
  const ids=new Set(survey.buildings.map(b=>b[0]));
  assert.equal(ids.size,683);
  for(const id of [459313,461403,461448])assert.ok(ids.has(id));
  assert.equal(survey.buildings.filter(b=>b[6]).length,668);
  for(const [,datum,height,coords,indices,rings] of survey.buildings){
    assert.ok(Number.isFinite(datum)&&height>0);
    assert.ok(coords.every(Number.isFinite));
    assert.equal(indices.length%3,0);
    for(const group of [indices,...rings])assert.ok(group.every(i=>Number.isInteger(i)&&i>=0&&3*i<coords.length));
  }
  assert.deepEqual(new Set(survey.lines.map(row=>row[0])),new Set(['creek','trail','curb']));
  const tile=readFileSync(new URL('../public/new-albany/naip.jpg',import.meta.url));
  assert.equal(tile.readUInt16BE(0),0xffd8);
});

test('New Albany proposed lots lie on the grade and city batches have finite bounds',()=>{
  const {group,lots,heightAt}=createNewAlbany();
  assert.equal(lots.length,4);
  for(const {x,z,rotation} of lots){
    assert.equal(heightAt(x,z),0);
    assert.ok(Number.isFinite(rotation));
  }
  for(const item of group.children){
    if(!item.isMesh)continue;
    const target=item.isInstancedMesh?item:item.geometry;
    target.computeBoundingSphere();
    assert.ok(Number.isFinite(target.boundingSphere.radius),item.name);
  }
});
