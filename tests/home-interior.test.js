import assert from 'node:assert/strict';
import test from 'node:test';
import {Group} from 'three';
import {createHomeInterior} from '../viewer/campus/home-interior.js';

// Flood-fill real motion (including stair height) instead of assuming that
// being able to teleport to each room proves a continuous walking route.
for(const [i,name] of ['Court','Gallery','Terrace','Canopy'].entries()){
 test(name+' rooms connect on foot, with finite geometry and clear viewpoints',()=>{
  const home=new Group();
  const {move,stops,dispose}=createHomeInterior(i,home);
  const stride=.12;
  const queue=[stops[0].position],seen=new Set();
  for(let n=0;n<queue.length;n++){
   const [x,y,z]=queue[n];
   for(const [dx,dz] of [[stride,0],[-stride,0],[0,stride],[0,-stride]]){
    const [a,b,c]=move(x,z,x+dx,z+dz,y);
    const key=[a,b,c].map(v=>Math.round(v/stride)).join();
    if(seen.has(key))continue;
    assert.ok(Math.abs(y-b)<.12,'Avoid sudden height changes');
    seen.add(key);queue.push([a,b,c]);
   }
  }
  assert.equal(stops[0].id,'living');
  assert.ok(stops.some(s=>s.id==='bedroom'));
  for(const {name,position:[x,y,z]} of stops){
   assert.ok(queue.some(([a,b,c])=>Math.hypot(x-a,y-b,z-c)<stride*1.25),name+' disconnected');
   assert.ok(Math.abs(move(x,z,x+.03,z,y)[0]-x)>.02,name+' blocked');
  }
  for(const m of home.children[0].children){
   for(const attr of Object.values(m.geometry.attributes))assert.ok(attr.array.every(Number.isFinite));
  }
  dispose();assert.equal(home.children.length,0);
 });
}
