import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Frustum,Matrix4} from 'three';
import {createNewAlbany} from '../viewer/campus/new-albany.js';
import {partitionTown} from '../viewer/campus/town-blocks.js';
import {lotAt,homeLots} from '../viewer/campus/town-map-lots.js';

test('town lots project to their own map entries, including each rotated corner',()=>{
 for(const [i,[x,z,a]] of homeLots.entries()){
  for(const u of [-10.9,0,10.9])for(const v of [-12.9,0,12.9]){
   assert.equal(lotAt({x:x+u*Math.cos(a)+v*Math.sin(a),z:z-u*Math.sin(a)+v*Math.cos(a)}),i);
  }
 }
 assert.equal(lotAt({x:0,z:0}),-1);
});

test('static blocks preserve every triangle and instance while culling distant architecture',t=>{
 const {group}=createNewAlbany();
 const eye=new PerspectiveCamera(42,1.5,.4,9000);
 eye.position.set(-305,6.3,329);eye.lookAt(-234,1,238);eye.updateMatrixWorld();
 const frustum=new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse));
 const count=o=>(o.geometry.index??o.geometry.attributes.position).count*(o.count??1)/3;
 partitionTown(group);group.updateMatrixWorld();
 let before=0,after=0;
 for(const batch of group.children.filter(o=>o.isMesh&&o.layers.mask===0)){
  assert.ok(batch.children.length>1);
  assert.equal(batch.children.reduce((n,o)=>n+count(o),0),count(batch));
  before+=count(batch);
  for(const tile of batch.children){
   assert.equal(tile.material,batch.material);
   assert.equal(tile.geometry.attributes.position,batch.geometry.attributes.position);
   assert.equal(tile.castShadow,batch.castShadow);
   if(frustum.intersectsObject(tile))after+=count(tile);
   if(batch.isInstancedMesh)assert.equal(!!tile.instanceColor,!!batch.instanceColor);
  }
 }
 t.diagnostic('Static triangles submitted at the street camera: '+after+' / '+before);
 assert.ok(before>200000&&after<before*.65);
});
