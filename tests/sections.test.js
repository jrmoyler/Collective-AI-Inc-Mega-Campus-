import test from 'node:test';
import assert from 'node:assert/strict';
import {createCanvas} from '@napi-rs/canvas';
import {Box3,Vector3} from 'three';
import {FACILITIES,floorLayout} from '../viewer/campus/data.js';
import {materials} from '../viewer/campus/geometry.js';
import {roomAt,sectionModel} from '../viewer/campus/section-view.js';
import {registerFloor} from '../viewer/campus/section-register.js';
import {paintNameplate,nameplate} from '../viewer/campus/nameplates.js';

globalThis.document={createElement:()=>createCanvas(512,96)};

test('each floor hit resolves to the same destination as the tour and circulation is unassigned',()=>{
 let rooms=0;
 for(const f of FACILITIES)for(let i=0;i<f.levels;i++){
  const plan=floorLayout(f,i);
  for(const [index,r] of plan.rooms.entries()){
   assert.equal(roomAt(plan,r.x,r.z),index);
   assert.equal(roomAt(plan,...r.arrival),index);
   rooms++;
  }
  for(const c of plan.circulation)assert.equal(roomAt(plan,c.x,c.z),-1);
 }
 assert.equal(rooms,444);
});
test('Vault section puts the radial basement below street and leaves shared campus materials intact',()=>{
 const vault=sectionModel(FACILITIES[2],0,'building');
 const lower=vault.root.getObjectByName('CF-03 radial vault section');
 const box=new Box3().setFromObject(lower);
 assert.ok(box.max.y<=.001&&box.min.y< -16);
 assert.ok(vault.bounds.max.y>5);
 assert.ok(vault.slice(0)>vault.bounds.max.z);
 assert.ok(vault.slice(100)<0);
 assert.equal(materials.gold.clippingPlanes,null);
 const old=materials.gold.polygonOffsetUnits;
 vault.dispose();assert.equal(materials.gold.polygonOffsetUnits,old);
 assert.equal(vault.root.children.length,0);
});
test('cutting the walls does not crop occupants or furniture in the floor model',()=>{
 const v=sectionModel(FACILITIES[0],11,'floor');
 assert.equal(v.layout.rooms[1].name,'Observation gallery');
 assert.ok(v.slice(0)<1&&v.slice(100)>3.6);
 let shells=0,furnishings=0;
 v.root.traverse(m=>{
  if(!m.isMesh)return;
  if(m.parent.name.startsWith('architecture')){
   assert.equal(m.material.clippingPlanes.length,1);shells++;
  }else{assert.equal(m.material.clippingPlanes,null);furnishings++;}
 });
 assert.ok(shells>6&&furnishings>6);v.dispose();
});
test('nameplate inscriptions respect physical aspect and leave both baselines legible',()=>{
 const p=nameplate(FACILITIES[25],{width:15,height:2.8,text:'CF-26'});
 assert.equal(p.sub,'THE ORBITAL FOUNDRY');
 const c=createCanvas(1,1);paintNameplate(c,p);
 assert.ok(Math.abs(c.height/c.width-p.height/p.width)<.001);
 const ctx=c.getContext('2d');
 for(const y of [.33,.8]){
  const pixels=ctx.getImageData(0,Math.floor(y*c.height),c.width,1).data;
  assert.ok(pixels.some((v,i)=>i%4===3&&v>0));
 }
});

test('all 35 building sections span the footprint and retain the supported nameplates',()=>{
 for(const f of FACILITIES){
  const model=sectionModel(f,0,'building');
  try{
   for(let level=0;level<f.levels;level++){
    const {span,height,layout,readout}=registerFloor(f,level,model.root);
    const dims=span.getSize(new Vector3());
    assert.ok(dims.x>4&&dims.z>4&&Number.isFinite(dims.x+dims.z),f.key);
    assert.equal(layout.w,f.width*.3048);
    assert.equal(layout.d,f.depth*.3048);
    assert.equal(height<0,f.id===3);
    assert.equal(readout.includes('Area unresolved'),[24,25].includes(f.id));
   }
   assert.ok(model.slice(0)>model.bounds.max.z,f.key);
   assert.ok(model.slice(100)<0,f.key);
   assert.ok(model.root.getObjectByName('anchored architectural nameplate'),f.key);
   model.root.traverse(m=>{
    if(m.isMesh)assert.equal(m.material.clippingPlanes.length,1,f.key);
   });
  }finally{model.dispose();}
 }
});

test('the three B2 storage rooms have fitted cabinet banks',()=>{
 const v=sectionModel(FACILITIES[2],1,'floor');
 try{
  for(const [index,room] of v.layout.rooms.slice(0,3).entries()){
   const group=v.root.getObjectByName('room-'+(index+1)+': '+room.name);
   assert.ok(group.userData.sculptRuntime.parts.filter(p=>p==='vault cabinet').length>=4,room.name);
  }
 }finally{v.dispose();}
});

test('the full-size floor can rotate into the long axis and stays selectable',()=>{
 const model=sectionModel(FACILITIES[26],1,'compare');
 try{
  const {overlay,registration:r,bounds}=model;
  assert.equal(r.turn,true);
  assert.ok(r.overflow.every(x=>x===0));
  const box=new Box3().setFromObject(overlay.root);
  assert.ok(bounds.containsBox(box));
  const extent=box.getSize(new Vector3());
  assert.ok(Math.abs(extent.x-r.layout.d)<1e-6&&Math.abs(extent.z-r.layout.w)<1e-6);
  for(const [i,room] of r.layout.rooms.entries()){
   const point=overlay.root.localToWorld(new Vector3(room.x,0,room.z));
   assert.ok(Math.abs(point.y-r.height-.015)<1e-6);
   overlay.root.worldToLocal(point);
   assert.equal(roomAt(r.layout,point.x,point.z),i);
   overlay.choose(i);
   assert.equal(overlay.root.children.filter(m=>m.material.color.getHex()===0xffbd42).length,1);
  }
  assert.equal(model.slice(0),r.height);
  assert.ok(overlay.root.children.every(m=>m.material.opacity===0));
  assert.equal(model.slice(100),r.height);
  assert.ok(overlay.root.children.every(m=>m.material.opacity>0));
 }finally{model.dispose();}
 assert.equal(model.overlay.root.children.length,0);
});

test('oversized Titan Works program remains at scale outside the visible envelope',()=>{
 const model=sectionModel(FACILITIES[7],0,'compare');
 try{
  const {overflow,readout}=model.registration;
  assert.ok(overflow.every(x=>x>10));
  assert.match(readout,/Excess/);
  assert.ok(model.bounds.containsBox(new Box3().setFromObject(model.overlay.root)));
 }finally{model.dispose();}
});

test('A proposed envelope clears all 18 overhanging spans at full plan scale',()=>{
 let n=0;
 for(const id of [3,5,7,8,9,17,20,21,25,26,28,32]){
  const f=FACILITIES[id-1];
  let factor;
  for(let i=0;i<f.levels;i++){
   const m=sectionModel(f,i,'sized');
   try{
    const r=m.registration;
    assert.ok(r.factor>1&&r.overflow.every(v=>v<1e-6));
    if(i)assert.equal(r.factor,factor);
    factor=r.factor;
    const box=new Box3().setFromObject(m.overlay.root);
    const size=box.getSize(new Vector3());
    assert.ok(Math.abs(size.x*size.z-r.layout.w*r.layout.d)<.001);
    assert.ok(r.span.min.x<=box.min.x+.001&&r.span.max.x>=box.max.x-.001);
    assert.ok(r.span.min.z<=box.min.z+.001&&r.span.max.z>=box.max.z-.001);
    assert.equal(r.readout.includes('Area unresolved'),id===25);
    n++;
   }finally{m.dispose();}
  }
 }
 assert.equal(n,18);
});
