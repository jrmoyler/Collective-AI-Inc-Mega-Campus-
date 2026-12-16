import test from 'node:test';
import assert from 'node:assert/strict';
import {Raycaster,Vector3} from 'three';
import {FACILITIES} from '../viewer/campus/data.js';
import {materials} from '../viewer/campus/geometry.js';
import {createFacility01to12} from '../viewer/campus/facilities-01-12.js';
import {createFacility13to24} from '../viewer/campus/facilities-13-24.js';
import {createFacility25to35} from '../viewer/campus/facilities-25-35.js';
import {ROOF_PLAN} from '../viewer/campus/arch-roof-plan.js';

function inspect(id,check){
 const f=FACILITIES.find(f=>f.id===id);
 const create=id<=12?createFacility01to12:id<=24?createFacility13to24:createFacility25to35;
 const root=create(f,{deferDetails:true});
 try{
  root.updateMatrixWorld(true);
  check(root,f);
 }finally{
  root.traverse(o=>o.geometry?.dispose());
 }
}
function cast(root,start,direction){
 return new Raycaster(new Vector3(...start),new Vector3(...direction)).intersectObject(root)[0];
}
const above=(root,x,z)=>cast(root,[x,140,z],[0,-1,0]);
const overhead=(root,x,z)=>cast(root,[x,.4,z],[0,1,0]);

test('Prism observation ring has an open centre above a glazed lounge and a double-height entry',()=>{
 inspect(1,(root,{w,d,h})=>{
  const x=-w*.1,z=-d*.02;
  assert.ok(above(root,x,z).point.y<h*.90);
  assert.ok(above(root,x+w*.16,z).point.y>h*.965);
  const {position:[px,py,pz]}=root.userData.signAnchor;
  assert.ok(py>7);
  assert.ok(cast(root,[px,py,pz],[0,0,-1]).distance<.1);
 });
});

test('Vector control room flares outward above a narrower support shaft',()=>{
 inspect(9,(root,{d,h})=>{
  const front=y=>cast(root,[0,y,d],[0,0,-1]).point.z;
  const sill=front(h*1.11),cap=front(h*1.27);
  assert.ok(sill>front(h*.92)+1);
  assert.ok(cap>sill+1);
  assert.ok(above(root,4,-d*.05).point.y>h*1.28);
 });
});

test('the Civic Core and KEOC public approaches have clear headroom beneath their entry canopies',()=>{
 inspect(16,(root,{w,d})=>{
  for(const x of [.14,.20,.26,.32]){
   const hit=overhead(root,x*w,d*.35);
   assert.ok(hit?.point.y>8);
  }
 });
 inspect(24,(root,{w,d,key})=>{
  for(const x of [-.17,-.14,-.11]){
   const hit=overhead(root,x*w,d*.472);
   assert.ok(hit?.point.y>6);
  }
  assert.ok((ROOF_PLAN[key]||[]).every(r=>r.z+r.depth/2<d*.24));
  assert.match(root.userData.areaCaveat,/area/i);
 });
});

test('Gaia has a planted terrace above the bronze opening and preserves its area caveat',()=>{
 inspect(25,(root,{w,d,h})=>{
  const portal=cast(root,[-w*.36,1,d*.488],[0,1,0]);
  assert.equal(portal.object.material,materials.copper);
  assert.ok(portal.point.y>9);
  const deck=cast(root,[-w*.36,11.2,d*.488],[0,1,0]);
  assert.ok(deck.point.y>h*.52);
  const garden=above(root,-w*.347,d*.492);
  assert.ok(garden.point.y>deck.point.y+.5);
  assert.match(root.userData.areaCaveat,/area/i);
 });
});

test('Water Observatory cascade descends toward the plaza and the treatment deck stays clear of roof plant',()=>{
 inspect(28,(root,{w,d,h,key})=>{
  let last=Infinity;
  for(let i=0;i<4;i++){
   const hit=above(root,-w*.09,d*.452+i*1.65);
   assert.equal(hit.object.material,materials.water);
   assert.ok(hit.point.y<last);
   last=hit.point.y;
  }
  const pool=above(root,w*.242,d*.36);
  assert.equal(pool.object.material,materials.water);
  assert.ok(pool.point.y>h*.56);
  assert.ok((ROOF_PLAN[key]||[]).every(r=>r.y>=h));
 });
});

test('Vitality Center galleries frame the helix above a clear reception terrace',()=>{
 inspect(12,(root,{w,d,h,key})=>{
  const deck=above(root,0,d*.29);
  assert.ok(deck.point.y>h/3 && deck.point.y<h/3+1);
  for(const side of [-1,1]){
   assert.ok(above(root,side*w*.22,d*.30).point.y>=h);
   const sightline=cast(root,[side*w*.09,h*.62,d],[0,0,-1]);
   assert.ok(sightline.point.z<0,'the upper gallery does not cross the court');
  }
  assert.ok((ROOF_PLAN[key]||[]).every(r=>r.y>=h));
 });
});

test('Aether Link carries distinct radomes clear of both suspended galleries',()=>{
 inspect(20,(root,{d,h})=>{
  const left=above(root,-5,-d*.08-2),right=above(root,5,-d*.08+1);
  assert.ok(left.point.y>right.point.y+2);
  assert.ok(right.point.y>h*.91);
 });
});

test('parked delivery vehicles are supported at the rear and cab axles',()=>{
 for(const id of [26,27,29])inspect(id,(root,{w,d})=>{
  // Positions come from the three local dock axes. Check the apron with
  // approach-distance vehicles hidden so a wheel cannot mask a missing slab.
  const spots=id===26?[[w*.49+7.5,-d*.18,1,0,10]]:
   id===27?[[w*.42,d*.5+9,0,1,10]]:
   [[w*.06,d*.5+4.9,0,1,8],[w*.4,d*.5+4.9,0,1,8]];
  for(const [x,z,dx,dz,len] of spots)for(const run of [-len*.37,len/2+1.16])for(const side of [-1.06,1.06]){
   const hit=cast(root,[x+dx*run+dz*side,.5,z+dz*run-dx*side],[0,-1,0]);
   assert.equal(hit?.object.material,materials.path);
   assert.ok(Math.abs(hit.point.y-.28)<.001);
  }
 });
});

test('the Exchange pairs solar arrays beside the glazed market roof',()=>{
 inspect(32,(root,{w,d})=>{
  for(const side of [-1,1]){
   const hit=above(root,side*w*.34,-d*.19+.5);
   assert.equal(hit.object.material,materials.solar);
  }
 });
});
