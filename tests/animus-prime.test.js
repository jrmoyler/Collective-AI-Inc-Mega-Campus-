import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {serviceAndroid,serviceDocks} from '../viewer/campus/android-model.js';
import {createFleets} from '../viewer/campus/fleets.js';
import {loadFleetModel} from './helpers/fleet-models.js';

const android=await loadFleetModel('animus-prime.glb');
const bounds=object=>new T.Box3().setFromObject(object,true);

test('Blender M1 fits R-101 at rest and stays within both CF-09 dock clearances',()=>{
 const [[standing],[service]]=serviceDocks(android);
 for(const unit of [standing,service]){
  unit.updateMatrixWorld(true);
  const box=bounds(unit);
  assert.ok(Math.abs(box.min.y)<1e-6&&box.max.y<2.6);
  assert.ok(Math.max(box.max.z,-box.min.z)<.875);
 }
 const {x,y,z}=bounds(standing).getSize(new T.Vector3());
 assert.ok(Math.abs(y-1.8)<1e-6&&x<=.65&&z<=.45);
 const carrier=bounds(service.getObjectByName('M1 · Carrier'));
 for(const side of ['L','R']){
  const hand=bounds(service.getObjectByName('M1 · Wrist'+side));
  assert.ok(Math.abs(carrier.min.z-hand.max.z)<.001,'fingertips reach the carrier');
  for(const joint of ['Knee','Ankle']){
   const floor=bounds(service.getObjectByName('M1 · '+joint+side)).min.y;
   assert.ok(floor>=0&&floor<.0001,'kneeling operator rests on the charging pad');
  }
 }
 assert.equal(serviceAndroid(new T.Group()),null);
});

test('shared articulated shells plant soles on the moving plates while cartons stay in both hands',()=>{
 const curve=new T.LineCurve3(new T.Vector3(850,.22,0),new T.Vector3(850,.22,56));
 const fleet=createFleets([{curve,width:12,walkY:.28}],{android});
 const walkers=fleet.root.children.filter(o=>o.name==='android');
 assert.equal(walkers.length,24);
 assert.equal(walkers.filter(o=>o.getObjectByName('Parcel')).length,8);
 const a=walkers[0],head=a.getObjectByName('M1 · Head');
 assert.equal(walkers[1].getObjectByName('M1 · Head').geometry,head.geometry);
 assert.ok(head.material.roughnessMap&&head.material.emissiveMap);
 const m1=fleet.instanced.filter(m=>m.material===head.material);
 assert.equal(m1.length,18,'17 moving batches and a docked carrier');
 let grip;
 for(const t of [.12,.62,1.05,6.45,16.62,17.12,25.12,51.12]){
  fleet.update(t);
  const floor=Math.min(...a.userData.rig.legs.map(l=>bounds(l.foot).min.y));
  assert.ok(floor>=.29249&&floor<=.30001,'stance follows the 7.5 mm compression stroke');
  const parcel=a.getObjectByName('Parcel');
  for(const {wrist,side} of a.userData.rig.arms){
   const point=parcel.worldToLocal(wrist.getWorldPosition(new T.Vector3()));
   point.x*=side;
   assert.ok(Math.abs(point.x-.19)<1e-6);
   grip??=point.clone();
   assert.ok(point.distanceTo(grip)<1e-6,'carton does not drift across turns');
  }
 }
 assert.equal(fleet.telemetry().joules,3*fleet.telemetry().steps);
 fleet.update(52,new T.Vector3(0,2000,0));
 assert.ok(m1.every(m=>m.count===0),'no far-field android geometry is submitted');
});
