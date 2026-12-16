import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createLandscape} from '../viewer/campus/landscape.js';
import {TOWN_X} from '../viewer/campus/region-layout.js';
import {createTownGround} from '../viewer/campus/town-ground.js';

const landscape=createLandscape();
const meshes=[];
landscape.root.traverse(m=>{if(m.isMesh)meshes.push(m);});
const trees=meshes.filter(m=>/-(canopy|woodland)$/.test(m.name));

function snapshot(){
 const poses=new Map();
 for(const mesh of trees){
  const matrices=mesh.instanceMatrix.array;
  for(let i=0;i<mesh.count;i++){
   const k=i*16;
   poses.set(matrices[k+12]+','+matrices[k+14],matrices[k+5]);
  }
 }
 assert.equal(poses.size,landscape.treeCount);
 return poses;
}

function triangles(){
 return meshes.reduce((sum,m)=>sum+(m.visible?(m.count??1)*(m.geometry.index??m.geometry.attributes.position).count/3:0),0);
}

test('range changes retain every tree once and avoid repeated uploads while stationary',()=>{
 const initial=snapshot(),street=new T.Vector3(-76,4,-211),aerial=new T.Vector3(40,680,970);
 assert.ok([...initial.keys()].some(k=>Number(k.split(',')[1])>1000),'outer woodland transition');
 for(const eye of [aerial,street,aerial]){
  landscape.update(1,eye);
  assert.deepEqual(snapshot(),initial);
  const fine=trees.filter(m=>m.name.endsWith('-canopy')).reduce((n,m)=>n+m.count,0);
  if(eye===aerial)assert.equal(fine,0);
  else assert.ok(fine>0&&fine<landscape.treeCount);
  assert.ok(triangles()<(eye===aerial?1100000:1500000),'landscape triangle budget');
  const versions=trees.map(m=>m.instanceMatrix.version);
  landscape.update(2,eye);
  assert.deepEqual(trees.map(m=>m.instanceMatrix.version),versions);
 }
});

test('the skyline remains outside the woodland with no additional shadow passes',()=>{
 const skyline=landscape.root.getObjectByName('distant-skyline');
 assert.equal(skyline.children.length,3);
 for(const m of skyline.children){
  assert.ok(m.isInstancedMesh&&!m.castShadow);
  m.computeBoundingBox();
  assert.ok(m.boundingBox.max.z < -1050);
  assert.ok(m.instanceMatrix.array.every(Number.isFinite));
 }
});

test('campus ground meets the surveyed rim and stays closed while town loads',()=>{
 const town=new T.Group();
 createTownGround(town,()=>{},true);
 const rim=town.getObjectByName('Extrapolated terrain rim').geometry;
 const floor=landscape.groundGroup.getObjectByName('forest-floor');
 const meadow=landscape.groundGroup.getObjectByName('Town meadow');
 // Compare the two independent float32 coordinate systems to a centimetre.
 const boundary=(geometry,offset)=>{
  const edge=new Set(),p=geometry.attributes.position;
  for(let i=0;i<p.count;i++){
   const x=p.getX(i)+offset,z=p.getZ(i);
   const distance=Math.max(Math.abs(x-TOWN_X)-853*1.3,Math.abs(z)-777*1.3);
   if(geometry===floor.geometry)assert.ok(distance>-.001,'no ground inside the survey');
   if(Math.abs(distance)>.001)continue;
   assert.equal(p.getY(i),0);
   edge.add(Math.round(x*100)+','+Math.round(z*100));
  }
  return edge;
 };
 const joint=boundary(rim,TOWN_X);
 assert.ok(joint.size>0);
 assert.deepEqual(boundary(floor.geometry,0),joint);
 assert.deepEqual(boundary(meadow.geometry,0),joint);
 // Check coverage and front faces, including the four corners of the joint.
 let area=0;
 for(const {geometry} of [floor,meadow]){
  const p=geometry.attributes.position,indices=geometry.index.array;
  for(let i=0;i<indices.length;i+=3){
   const a=indices[i],b=indices[i+1],c=indices[i+2];
   const face=(p.getZ(b)-p.getZ(a))*(p.getX(c)-p.getX(a))-(p.getX(b)-p.getX(a))*(p.getZ(c)-p.getZ(a));
   assert.ok(face>0);
   area+=face/2;
  }
 }
 assert.ok(Math.abs(area-18000**2)<.01);
 assert.ok(meadow.visible);
 landscape.setTownVisible(true);
 assert.ok(!meadow.visible&&floor.visible);
 landscape.setTownVisible(false);
 assert.ok(meadow.visible);
});

test('campus woodland clears New Albany and the connecting road',()=>{
 for(const {x,z,r} of landscape.trees){
  assert.ok(Math.abs(x-TOWN_X)>853*1.3+r||Math.abs(z)>777*1.3+r);
  if(x>=485-r&&x<=967)assert.ok(Math.abs(z-175+(x-485)*.244)>=22+r);
 }
});
