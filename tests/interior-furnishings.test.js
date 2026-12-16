import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3, Vector3} from 'three';
import {FACILITIES,floorLayout} from '../viewer/campus/data.js';
import {InteriorKit} from '../viewer/campus/interior-kit.js';
import {gallerySchedule} from '../viewer/campus/interior-gallery.js';
import {dressTables,furnishCirculation,furnishWallBays,seating} from '../viewer/campus/interior-furnishings.js';

function bounds(part){
 part.updateMatrix();
 if(!part.geometry.boundingBox)part.geometry.computeBoundingBox();
 return part.geometry.boundingBox.clone().applyMatrix4(part.matrix);
}

test('bentwood shells and paired seat pads are indexed and fit within a gallery bay',()=>{
 const kit=new InteriorKit('sample');
 seating(kit,{x:0,z:0,angle:0},'sage');
 assert.equal(kit.parts.filter(m=>m.name==='Upholstered seat').length,2);
 assert.equal(kit.parts.filter(m=>m.name==='Curved lumbar pad').length,2);
 for(const part of kit.parts){
  const {min,max}=bounds(part),g=part.geometry;
  assert.ok(min.x>=-.801&&max.x<=.801&&min.y>.051&&max.y<1&&min.z>=-.35&&max.z<=.35,part.name);
  assert.ok(g.index.array.every(n=>n<g.attributes.position.count));
  for(const name of ['normal','uv','position'])assert.ok(g.attributes[name].array.every(Number.isFinite));
 }
});

test('all 74 floors have waiting areas and unobstructed guided paths with visitor clearance',()=>{
 let levels=0,count=0;
 for(const facility of FACILITIES)for(let floor=0;floor<facility.levels;floor++){
  const layout=floorLayout(facility,floor),k=new InteriorKit('gallery');
  const bays=furnishCirculation(k,layout,gallerySchedule(facility.id),facility.id,floor);
  assert.ok(bays>0&&bays<=8,facility.key);
  const paths=layout.rooms.flatMap(room=>room.route.slice(1).map(([x,z],i)=>{
   const [px,pz]=room.route[i];
   return new Box3().setFromPoints([new Vector3(px,.08,pz),new Vector3(x,2,z)]).expandByVector(new Vector3(.44,0,.44));
  }));
  for(const item of k.parts){
   const box=bounds(item);
   assert.ok(!paths.some(path=>path.intersectsBox(box)),facility.key+' L'+(floor+1)+' '+item.name);
  }
  count+=bays;
  levels++;
 }
 assert.equal(levels,74);
 assert.ok(count>=300);
});

test('workroom casework follows program, preserves equipment access and skips open stages',()=>{
 for(const [kind,mode] of [['office','records'],['industrial','field'],['lab','cart'],['dining','service'],['stage',null]]){
  const kit=new InteriorKit('workroom'),r={w:8,d:10,fitout:{technical:false}};
  kit.box('existing millwork','oak',3.45,.68,3.7,1.1,1.36,4,0);
  const obstacle=bounds(kit.parts[0]);
  const bays=furnishWallBays(kit,r,{kind:'workplace',accent:'sage',metal:'steel',seed:4},kind);
  assert.equal(bays[0]?.mode??null,mode);
  for(const part of kit.parts.slice(1)){
   const box=bounds(part);
   assert.ok(!box.intersectsBox(obstacle));
   assert.ok(box.min.x>.8||box.max.x<-.8);
   assert.ok(box.max.x<3.83&&box.min.x>-3.83);
  }
 }
});

test('table settings sit on the host surface and stay inside its perimeter',()=>{
 for(const name of ['dining table','dining table top','meeting table top','coffee table top']){
  const k=new InteriorKit('sample');
  const w=name==='meeting table top'?3.4:1.2,d=name==='coffee table top'?.6:1.2;
  const top=k.box(name,'oak',1.3,.71,4,w,.041,d);
  dressTables(k,{seed:3,accent:'sage'});
  const table=bounds(top);
  assert.ok(k.parts.length>5);
  for(const part of k.parts.slice(1)){
   const {min,max}=bounds(part);
   assert.ok(min.y>=table.max.y-1e-6);
   assert.ok(min.x>table.min.x&&max.x<table.max.x&&min.z>table.min.z&&max.z<table.max.z);
  }
 }
});
