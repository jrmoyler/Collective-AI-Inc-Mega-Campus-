import test from 'node:test';
import assert from 'node:assert/strict';
import {createCanvas} from '@napi-rs/canvas';
import {Box3} from 'three';
import {FACILITIES,floorLayout} from '../viewer/campus/data.js';
import {materials} from '../viewer/campus/geometry.js';
import {roomAt,sectionModel} from '../viewer/campus/section-view.js';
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
