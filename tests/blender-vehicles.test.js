import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createFleets} from '../viewer/campus/fleets.js';
import {beginFleetPreload} from '../viewer/campus/fleet-models.js';
import {loadFleetModel} from './helpers/fleet-models.js';

const spec=[
 ['shuttle','Nomad',6,2.1,2.7,7],
 ['freight','Vector',10,2.5,3.5,7],
 ['rover','Gaia',1.2,.8,.65,1.1]
];

test('Blender fleet preserves the R-103, R-104, R-105 envelopes and independent pivots',async()=>{
 const scene=await loadFleetModel('campus-vehicles.glb');
 for(const [,id,length,width,height] of spec){
  const model=scene.getObjectByName(id);
  const bounds=new T.Box3().setFromObject(model,true);
  const size=bounds.getSize(new T.Vector3());
  assert.ok(size.distanceTo(new T.Vector3(width,height,length))<1e-5,id+' envelope');
  const wheels=model.children.filter(c=>c.name.startsWith(id+'_Axle'));
  assert.equal(wheels.length,4);
  for(const wheel of wheels){
   assert.ok(Math.abs(new T.Box3().setFromObject(wheel,true).min.y)<1e-5,'wheel at ground');
   assert.equal(wheel.children[0].geometry,wheels[0].children[0].geometry);
  }
  if(id==='Vector')assert.equal(Math.abs(model.userData.axles[0]-model.userData.axles[1]),6);
 }
});

test('street view follows rendered rolling vehicles in the same instanced fleet',async()=>{
 const models=await beginFleetPreload(loadFleetModel)();
 assert.ok(models.vehicles&&models.android&&models.drones);
 const road={curve:new T.LineCurve3(new T.Vector3(0,.22,0),new T.Vector3(0,.22,1000)),width:14};
 const fleet=createFleets([road],models);
 assert.equal(fleet.root.children.filter(o=>o.userData.source==='campus-vehicles.glb').length,39);
 assert.deepEqual(fleet.follow('vehicle',1),fleet.follow('shuttle',1));
 const ray=new T.Raycaster();
 for(const [key,,,,,speed] of spec){
  const body=fleet.root.getObjectByName(key);
  const start=new T.Vector3(...fleet.follow(key,1).position);
  const target=new T.Vector3(...fleet.follow(key,2).position);
  fleet.update(2,target);
  assert.ok(body.position.distanceTo(target)<1e-6);
  assert.ok(Math.abs(target.distanceTo(start)-speed)<1e-6);
  assert.ok(fleet.instanced.some(m=>m.geometry===body.getObjectByName('coachwork').geometry&&m.count>0));
  for(const pivot of body.userData.wheels){
   assert.ok(Math.abs(pivot.rotation.x-2*speed/body.userData.wheelRadius)<1e-6);
   const hub=pivot.getWorldPosition(new T.Vector3()),side=Math.sign(pivot.position.x);
   hub.x+=side*1.5;
   ray.set(hub,new T.Vector3(-side,0,0));
   assert.equal(ray.intersectObjects(body.children,true)[0].object.name,'wheel',key+' wheel arch open');
  }
 }
});

test('loading budget starts after terrain generation and one failed class is isolated',async t=>{
 const warns=t.mock.method(console,'warn',()=>{});
 const finish=beginFleetPreload(async (path,signal)=>{
  if(path==='animus-prime.glb')throw new Error('fixture');
  await new Promise(resolve=>setTimeout(resolve,10));
  signal.throwIfAborted();
  return path;
 });
 await new Promise(resolve=>setTimeout(resolve,20));
 const models=await finish(1);
 assert.equal(models.android,null);
 assert.equal(models.vehicles,'campus-vehicles.glb');
 assert.equal(models.drones,'campus-drones.glb');
 assert.equal(warns.mock.callCount(),1);
});

test('road details remain exposed on both sides of the exported shells',async()=>{
 const scene=await loadFleetModel('campus-vehicles.glb');
 scene.updateMatrixWorld(true);
 const ray=new T.Raycaster();
 // Each point is in the prefab's native metres. Check the first surface,
 // since a valid lighting mesh can still sit behind an opaque body panel.
 function visible(id,point,direction,finish){
  const body=scene.getObjectByName(id);
  ray.set(body.localToWorld(new T.Vector3(...point)),new T.Vector3(...direction));
  const [hit]=ray.intersectObject(body,true);
  assert.equal(hit?.object.material.name,finish,id+' surface at '+point);
 }
 const front=[0,0,-1],top=[0,-1,0];
 for(const s of [-1,1]){
  visible('Nomad',[s*.856,.438,4],front,'Ice');
  visible('Nomad',[s*.84,1.5,4],front,'Ice');
  visible('Nomad',[s*.33,3,.5],top,'Canopy');
  visible('Nomad',[s*1.3,.518,.12],[-s,0,0],'Warm');
  visible('Vector',[s*.957,.699,6],front,'Ice');
  visible('Vector',[s*.24,3.408,6],front,'Canopy');
  visible('Vector',[s*1.6,.877,0],[-s,0,0],'Rail');
  visible('Gaia',[s*.134,.467,1],front,'Laminate');
 }
 visible('Gaia',[.27,1,.425],top,'Signal');
});

test('road geometry has finite, noncollapsed triangles in the close view',async()=>{
 const scene=await loadFleetModel('campus-vehicles.glb');
 const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
 const seen=new Set();
 scene.traverse(mesh=>{
  if(!mesh.isMesh||seen.has(mesh.geometry))return;
  seen.add(mesh.geometry);
  const {index,attributes:{position}}=mesh.geometry;
  for(let i=0;i<index.count;i+=3){
   a.fromBufferAttribute(position,index.getX(i));
   b.fromBufferAttribute(position,index.getX(i+1)).sub(a);
   c.fromBufferAttribute(position,index.getX(i+2)).sub(a);
   const area2=b.cross(c).length();
   assert.ok(Number.isFinite(area2)&&area2>1e-9,mesh.name+' triangle '+i/3);
  }
 });
});
