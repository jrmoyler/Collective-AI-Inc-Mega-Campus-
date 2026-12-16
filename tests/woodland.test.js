import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createLandscape} from '../viewer/campus/landscape.js';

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
