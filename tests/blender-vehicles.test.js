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
