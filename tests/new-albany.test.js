import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import survey from '../viewer/campus/new-albany.json' with {type:'json'};
import {createNewAlbany} from '../viewer/campus/new-albany.js';

test('New Albany survey preserves its landmark geometry and roof provenance',()=>{
  const ids=new Set(survey.buildings.map(b=>b[0]));
  assert.equal(ids.size,683);
  for(const id of [459313,461403,461448])assert.ok(ids.has(id));
  assert.equal(survey.buildings.filter(b=>b[6]).length,679);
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
  const walls=group.getObjectByName('Village Center · masonry and clapboard').geometry;
  const uv=walls.attributes.uv;
  assert.equal(uv.count,walls.attributes.position.count);
  assert.ok(uv.array.every(Number.isFinite));
  for(let i=0;i<uv.count;i+=4){
    assert.ok(uv.getY(i)>=0&&uv.getY(i+2)<=1&&uv.getY(i)<uv.getY(i+2));
    assert.ok(walls.attributes.position.getY(i+2)>=walls.attributes.position.getY(i+1)-1e-5);
  }
  const rim=group.getObjectByName('Extrapolated terrain rim').geometry;
  rim.computeBoundingBox();
  assert.equal(rim.boundingBox.max.x,3412);
  assert.equal(rim.boundingBox.max.z,3108);
  const region=readFileSync(new URL('../public/new-albany/naip-region.jpg',import.meta.url));
  assert.equal(region.readUInt16BE(0),0xffd8);
  for(let i=0;i<rim.attributes.position.count;i++){
    const {position,uv}=rim.attributes;
    assert.ok(Math.abs(uv.getX(i)-.5-position.getX(i)/6824)<1e-6);
    assert.ok(Math.abs(uv.getY(i)-.5+position.getZ(i)/6216)<1e-6);
  }
  for(let i=0;i<rim.attributes.normal.count;i++)assert.ok(rim.attributes.normal.getY(i)>0);
  for(const item of group.children){
    if(!item.isMesh)continue;
    const target=item.isInstancedMesh?item:item.geometry;
    target.computeBoundingSphere();
    assert.ok(Number.isFinite(target.boundingSphere.radius),item.name);
  }
});

test('Roof detail separates dense point recovery, photo-traced profiles and registered imagery',()=>{
  const inferred=survey.buildings.filter(r=>!r[6]);
  assert.deepEqual(inferred.map(r=>r[0]).sort(),[452926,456607,468379,469588]);
  for(const [id,,height,coords] of inferred){
    const profile=coords.filter((_,i)=>i%3===2);
    assert.equal(Math.max(...profile),height,id);
    assert.ok(Math.min(...profile)<height,id);
  }
  const sampled=survey.buildings.filter(r=>r[7]);
  assert.equal(sampled.length,633);
  // July 2025 imagery shows lower wings beside each tall main ridge.
  for(const id of [452926,456607]){
    const [,,peak,coords,,,lidar,tone]=inferred.find(row=>row[0]===id);
    assert.equal(lidar,false);
    assert.ok(tone);
    const levels=coords.filter((_,i)=>i%3===2);
    assert.ok(new Set(levels).size>=6);
    assert.equal(levels.filter(h=>h===peak).length,2);
    assert.ok(Math.min(...levels)<peak*.3);
  }
  const [,,peak,stand]=inferred.find(row=>row[0]===468379);
  assert.equal(peak,16);
  const rows=stand.filter((_,i)=>i%3===2);
  assert.deepEqual([...new Set(rows)],[3,6,10,13,16]);
  const shed=inferred.find(row=>row[0]===469588);
  assert.deepEqual(shed[3].filter((_,i)=>i%3===2),[21,21,21,21,31,31]);
  for(const row of sampled){
    assert.equal(row[7].length,3);
    assert.ok(row[7].every(v=>Number.isInteger(v)&&v>=65&&v<=215));
  }
});

test('Crown spreads retain all surveyed peaks and bounded radial estimates',()=>{
  assert.equal(survey.crownRadii.length,7325);
  assert.equal(survey.trees.length,survey.crownRadii.length*4);
  for(const [i,r] of survey.crownRadii.entries()){
    const height=survey.trees[i*4+3];
    assert.ok(Number.isInteger(r)&&r>=height*.14-.5&&r<=height*.45+.5);
  }
});

test('Every New Albany roof edge closes against a neighbour or a wall',()=>{
  for(const [id,,,points,faces,rings] of survey.buildings){
    const edges=new Map(),size=points.length/3;
    function add(a,b){
      const key=Math.min(a,b)*size+Math.max(a,b);
      edges.set(key,(edges.get(key)??0)+1);
    }
    for(let i=0;i<faces.length;i+=3){
      const [a,b,c]=faces.slice(i,i+3);
      add(a,b);add(b,c);add(c,a);
    }
    for(const ring of rings){
      for(let i=0;i<ring.length;i++)add(ring[i],ring[(i+1)%ring.length]);
    }
    assert.ok([...edges.values()].every(n=>n===2),'Open roof seam on '+id);
  }
});
