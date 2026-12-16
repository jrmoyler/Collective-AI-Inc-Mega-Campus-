import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createFleets} from '../viewer/campus/fleets.js';
import {roadDefs} from '../viewer/campus/road-layout.js';
import {trackingShot} from '../viewer/campus/campus-operations.js';

function campusRoads(){
 return roadDefs.map(([points,width,closed=false])=>({
  curve:new T.CatmullRomCurve3(points.map(([x,z])=>new T.Vector3(x,.22,z)),closed,'catmullrom',.25),
  width,walkY:.28,
 }));
}

test('ring tracking keeps every camera angle inside the roadside lamp and tree line',()=>{
 const roads=campusRoads(),ring=roads[0],fleet=createFleets(roads);
 const length=ring.curve.getLength(),centres=ring.curve.getSpacedPoints(Math.ceil(length/2));
 // Sample a complete loop at ~7 m intervals, including the tightest bends.
 for(let second=0;second<=length/7;second++){
  for(const kind of ['shuttle','freight']){
   const target=fleet.follow(kind,second);
   for(const portrait of [true,false])for(let angle=0;angle<3;angle++){
    const {position:[x,,z]}=trackingShot(kind,target,portrait,angle);
    const inside=centres.some(p=>(p.x-x)**2+(p.z-z)**2<(ring.width/2)**2);
    assert.ok(inside,`${kind} at ${second}s, angle ${angle}, portrait ${portrait}`);
   }
  }
 }
});

test('a city visit keeps campus telemetry current without uploading hidden fleet poses',()=>{
 const fleet=createFleets(campusRoads());
 const eye=new T.Vector3(...fleet.follow('android',0).position);
 fleet.update(0,eye);
 const version=mesh=>mesh.instanceMatrix.version;
 const before=fleet.instanced.map(version);
 fleet.update(5,eye,true);fleet.update(31,eye,true);
 const away=fleet.telemetry();
 assert.ok(away.steps>0&&away.deliveries>0);
 assert.deepEqual(fleet.instanced.map(version),before);
 // Even if time is paused and the eye has not changed, returning to
 // campus must draw the new rig positions on the very first frame.
 fleet.update(31,eye);
 assert.deepEqual(fleet.telemetry(),away);
 assert.notDeepEqual(fleet.instanced.map(version),before);
 assert.deepEqual(fleet.root.getObjectByName('android').position.toArray(),fleet.follow('android',31).position);
});

test('follow target and tile energy are independent of culling and camera sampling',()=>{
 const fleet=createFleets(campusRoads());
 const far=new T.Vector3(0,4000,0);
 fleet.update(0,far);
 const start=fleet.telemetry();
 assert.ok(start.tiles>0);
 fleet.update(13,far);
 const culled=fleet.telemetry();
 assert.ok(culled.steps>start.steps);
 assert.equal(culled.joules,culled.steps*culled.joulesPerStep);
 const target=fleet.follow('android',13);
 assert.ok(Math.abs(target.position[1]-.30)<1e-6);
 assert.ok(Math.abs(new T.Vector3(...target.roadSide).length()-1)<1e-6);
 fleet.follow('drone',60);
 assert.deepEqual(fleet.telemetry(),culled,'sampling future poses cannot advance the simulation');
 fleet.update(13,new T.Vector3(...target.position));
 assert.deepEqual(fleet.telemetry(),culled,'a second frame at the same time cannot add energy');
 assert.deepEqual(fleet.root.getObjectByName('android').position.toArray(),target.position);
});

test('stance anchors remain fixed on the paving through both straights and a turn',()=>{
 const fleet=createFleets(campusRoads());
 const walker=fleet.root.getObjectByName('android');
 const {legs}=walker.userData.rig;
 const eye=new T.Vector3();
 const previous=new Map();
 let locked=0,turning=0,raised=0;
 const initial=fleet.follow('android',0);
 // Walk far enough to reverse direction at the end of the first straight.
 for(let frame=0;frame<21*30;frame++){
  const time=frame/30,target=fleet.follow('android',time);
  fleet.update(time,eye.fromArray(target.position));
  let planted=false;
  for(const leg of legs){
   const sole=leg.foot.localToWorld(new T.Vector3(0,-.0865,.05));
   assert.ok(sole.y>=target.position[1]-.00751,'sole above maximum plate stroke');
   if(sole.y>target.position[1]+.03)raised++;
   if(sole.y>target.position[1]+1e-6||leg.pitch!==0){previous.delete(leg);continue;}
   planted=true;
   if(previous.has(leg)){
    const prev=previous.get(leg);
    assert.ok(Math.hypot(sole.x-prev.x,sole.z-prev.z)<1e-6,'no horizontal foot slide');
    locked++;
    if(Math.abs(new T.Vector3(...target.forward).dot(new T.Vector3(...initial.forward)))<.9)turning++;
   }
   previous.set(leg,sole);
  }
  assert.ok(planted,'at least one flat foot is in contact');
 }
 assert.ok(locked>500&&turning>10&&raised>200);
 assert.deepEqual(fleet.follow('android',21).roadSide,initial.roadSide);
});

test('the followed cargo airframe and the displayed parcel follow the same delivery timeline',()=>{
 const fleet=createFleets([]);
 assert.equal(fleet.follow('android',1),null);
 const drone=fleet.root.getObjectByName('cargo-drone');
 const {parcel}=drone.userData;
 let loaded=false,empty=false,lowering=false;
 for(let frame=0;frame<=240;frame++){
  const time=frame/4;
  const {position,forward}=fleet.follow('drone',time);
  fleet.update(time,new T.Vector3(...position));
  const status=fleet.telemetry();
  assert.deepEqual(drone.position.toArray(),position);
  assert.ok(Math.abs(Math.sin(drone.rotation.y)-forward[0])<1e-6);
  assert.equal(parcel.userData.hidden,!status.loaded);
  if(status.loaded)loaded=true;
  else empty=true;
  if(status.loaded&&parcel.position.y<-.01&&parcel.position.y>-.67){
   for(const bar of drone.userData.rails)
    assert.ok(Math.abs(bar.position.z)-.0325>.375,'rails clear the parcel during transfer');
   lowering=true;
  }
 }
 assert.ok(fleet.telemetry().deliveries>0&&loaded&&empty&&lowering);
});

test('aerial batches retain every vehicle and aircraft at a low geometry cost',()=>{
 const fleet=createFleets(campusRoads());
 fleet.update(5,new T.Vector3(0,720,1100));
 const distant=fleet.instanced.filter(mesh=>mesh.count>0);
 const {shuttles,freight,drones}=fleet.counts;
 assert.equal(distant.reduce((n,mesh)=>n+mesh.count,0),shuttles+freight+drones);
 const triangles=distant.reduce((n,m)=>n+m.count*m.geometry.attributes.position.count/3,0);
 assert.ok(triangles<15000,triangles+' triangles submitted by the fleet');
});
