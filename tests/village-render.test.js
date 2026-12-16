import test from 'node:test';
import assert from 'node:assert/strict';
import {Frustum,Matrix4,PerspectiveCamera,Vector3} from 'three';
import {applyDepthConvention} from '../viewer/campus/geometry.js';
import {createNewAlbany} from '../viewer/campus/new-albany.js';

test('Local time, district translation, distance and lighting share one village update',()=>{
 const {group,update}=createNewAlbany();
 group.position.x=16000;
 const at=(x,y,z)=>new Vector3(x+16000,y,z);
 const find=name=>group.getObjectByName(name);
 const parked=find('Village Center · parked cars');
 const wheels=parked.getObjectByName('Rolling tyres');
 const foliage=find('Rose Run · tufted sedges');
 const lights=find('Market Square · lanterns').material;
 const walker=find('People · articulated limbs');
 const channel=find('Rose Run · flowing channel');
 const shader={uniforms:{},vertexShader:'#include <uv_vertex>',fragmentShader:'#include <normal_fragment_maps>'};
 channel.material.onBeforeCompile(shader);
 assert.ok(parked.userData.cars>100);
 assert.ok(channel.geometry.index.count>3000);
 const camera=at(-216,-2,60);
 update(5,camera,'day');
 const day=lights.emissiveIntensity;
 assert.ok(foliage.visible&&walker.count>0&&wheels.visible);
 assert.equal(shader.uniforms.streamTime.value,5);
 const version=walker.instanceMatrix.version;
 update(5,camera,'day');
 assert.equal(walker.instanceMatrix.version,version);
 update(11,at(82,237,552),'dusk');
 assert.ok(!wheels.visible&&!foliage.visible&&walker.count===0);
 assert.equal(group.userData.villageWind.value,11);
 assert.equal(shader.uniforms.streamTime.value,11);
 assert.ok(lights.emissiveIntensity>day);
 update(0,camera,'day');
 assert.ok(wheels.visible&&foliage.visible&&walker.count>0);


 // Reversed and standard depth both place road surfaces ahead of the
 // terrain, and tree contact shadows ahead of their substrate.
 const road=find('Market Square · lane surfaces, walks and raised kerbs');
 const terrain=find('USGS ground surface · USDA NAIP land cover');
 const shade=find('Village tree contact shade');
 for(const reversed of [true,false]){
  applyDepthConvention(group,reversed);
  const sign=reversed?-1:1;
  assert.ok(terrain.material.polygonOffsetUnits*sign>0);
  for(const surface of [road,shade])assert.ok(surface.material.polygonOffsetUnits*sign<0);
 }

 // A stationary camera can turn at a fixed clock while inspecting a home.
 // Preserve every in-frame actor and avoid updating matrices when idle.
 const eye=new PerspectiveCamera(42,1000/680,.4,9000);
 eye.position.copy(at(-305,6.3,329));
 eye.setViewOffset(1000,680,-164,0,1000,680);
 const traffic=find('Village Center · moving traffic, walkers and bicycles');
 const discs=traffic.getObjectByName('Contact shadows');
 function contacts(){
  const points=[];
  for(let i=0;i<discs.count;i++){
   points.push(new Vector3().fromArray(discs.instanceMatrix.array,i*16+12));
  }
  return points;
 }
 update(0,eye.position,'day');
 const all=contacts();
 let first;
 for(const target of [at(-234,1,238),at(-376,1,420)]){
  eye.lookAt(target);
  update(0,eye.position,'day',eye);
  const drawn=contacts();
  assert.ok(drawn.length<all.length);
  const frustum=new Frustum().setFromProjectionMatrix(
   new Matrix4().multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse).multiply(group.matrix));
  for(const point of all){
   if(frustum.containsPoint(point))assert.ok(drawn.some(p=>point.equals(p)));
  }
  if(first)assert.notDeepEqual(first,drawn);
  first=drawn;
  const version=discs.instanceMatrix.version;
  update(0,eye.position,'day',eye);
  assert.equal(discs.instanceMatrix.version,version);
 }
});
