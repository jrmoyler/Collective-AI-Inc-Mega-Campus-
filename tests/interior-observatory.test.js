import test from 'node:test';
import assert from 'node:assert/strict';
import {Raycaster,Vector3} from 'three';
import {FACILITIES} from '../viewer/campus/data.js';
import {createInteriorGeometry} from '../viewer/campus/interior-architecture.js';
import {roomFocus} from '../viewer/campus/interior-camera.js';

test('Prism observation stop frames the panorama through clear glazing across the central aisle',t=>{
 const {root,layout}=createInteriorGeometry(FACILITIES[0],11);
 t.after(()=>root.traverse(o=>o.geometry?.dispose()));
 root.updateMatrixWorld(true);
 const room=layout.rooms.find(r=>r.name==='Observation gallery');
 const fittings=root.children.find(o=>o.userData.kind==='observatory');
 const parts=fittings.userData.sculptRuntime.parts;
 assert.equal(parts.filter(p=>p==='objective barrel').length,2);
 assert.ok(parts.includes('gallery seat pad'));
 assert.ok(!parts.some(p=>/desk|bookcase|keyboard|monitor/.test(p)));
 const [x,z]=room.arrival,[fx,fz]=roomFocus(room,room.arrival,1);
 assert.ok(Math.abs(fz-z-2.4)<1e-5&&Math.abs(x-fx)<1e-5);
 for(const offset of [-.86,0,.86]){
  for(const y of [.46,1.67,2.8]){
   const eye=new Vector3(x,1.67,z);
   const direction=new Vector3(fx+offset,y,fz).sub(eye).normalize();
   const hits=new Raycaster(eye,direction,0,3.2).intersectObject(root,true);
   assert.ok(hits.length>0,'a continuous pane encloses the gallery');
   assert.ok(hits.every(hit=>hit.object.material.name==='glass'),'unobstructed view');
  }
 }
 let bytes=0;
 root.traverse(o=>{
  if(!o.geometry)return;
  for(const a of Object.values(o.geometry.attributes))bytes+=a.array.byteLength;
  bytes+=o.geometry.index.array.byteLength;
 });
 assert.ok(bytes<96*1024*1024);
});
