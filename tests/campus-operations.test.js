import test from 'node:test';
import assert from 'node:assert/strict';
import {PlaneGeometry} from 'three';
import {simulationClock,scenarioRecord,trackingShot,pondArea} from '../viewer/campus/campus-operations.js';
import {parseDeepLink,serializeDeepLink} from '../viewer/campus/experience-deeplink.js';
import {FACILITIES} from '../viewer/campus/data.js';

test('rainfall uses projected water area and only counts elapsed simulation time',()=>{
 const surface=new PlaneGeometry(5,4,4,4).rotateX(-Math.PI/2).translate(140,.11,-46);
 const area=pondArea(surface);
 assert.equal(area,20);
 const clock=simulationClock(area,true);
 clock.setRain(15);clock.tick(3600,true);
 assert.equal(clock.rainfall().grossLitres,0);
 clock.step(360,true);
 assert.equal(clock.rainfall().grossLitres,30);
 clock.setPaused(false);clock.step(10,true);clock.tick(360,false);
 assert.equal(clock.rainfall().grossLitres,60);
 assert.equal(clock.fleetSeconds,360);
 clock.setRain(0);clock.tick(360,true);
 assert.equal(clock.rainfall().grossLitres,60);
 assert.equal(clock.seconds,1080);
 assert.equal(clock.fleetSeconds,720);
 surface.dispose();
});

test('activity exports gross tile energy, local usage and campus-only drops independently',()=>{
 const telemetry={steps:1200,joules:3600,joulesPerStep:3,watts:100,loadJoules:3000,bufferJoules:600,
  tiles:3096,deliveries:1,phase:'Loading',destination:9,loaded:false};
 const record=scenarioRecord(simulationClock(10,false),telemetry,{androids:24,drones:16},false);
 assert.equal(record.source,'simulation');
 assert.equal(record.kinetics.recoveredWh,1);
 assert.equal(record.kinetics.storedJ+record.kinetics.localLightingAndSensorsJ,record.kinetics.recoveredJ);
 assert.equal(record.logistics.trackedFlight.destination,'CF-09');
 assert.equal(record.logistics.campusDeliveries,1);
 assert.deepEqual(record.community.serviceTransfers,[]);
 assert.equal(record.community.partner,null);
 assert.equal(record.community.measuredPopulationOutcomes,null);
});

test('follow views round-trip through shared URLs without retaining a previous room',()=>{
 for(const view of ['android','drone','water']){
  const next=serializeDeepLink('?debug&room=6&inside=1&facility=CF-03',FACILITIES,{view});
  assert.equal(next,'?debug=&view='+view);
  assert.equal(parseDeepLink(next,FACILITIES).view,view);
  assert.equal(parseDeepLink(next,FACILITIES).inside,false);
 }
});

test('android camera keeps clear of the tracked subject through both tight end turns',()=>{
 for(const portrait of [true,false])for(let i=0;i<100;i++){
  const angle=i*Math.PI/50;
  const params={position:[-20,.3,30],forward:[Math.cos(angle),0,Math.sin(angle)],roadSide:[0,0,1]};
  const {position:[x,y,z]}=trackingShot('android',params,portrait);
  assert.ok(z>30&&z<34&&y>1.7&&Math.hypot(x+20,z-30)>4.8);
 }
});

test('next handoff alternates between the receiving facility and Vector Hub without rewinding',async()=>{
 const {secondsToTransfer,createDroneRoutes}=await import('../viewer/campus/drone-routes.js');
 const {Vector3}=await import('three');
 const primary=createDroneRoutes()[0],p=new Vector3(),dir=new Vector3();
 let seconds=0;
 for(let visit=0;visit<12;visit++){
  const advance=secondsToTransfer(seconds);
  assert.ok(advance>0&&advance<primary.period);
  seconds+=advance;
  const pose=primary.sample(seconds,p,dir);
  assert.equal(pose.phase,visit%2?'Loading':'Unloading');
  assert.ok(pose.railOpen>.9&&pose.loaded);
  assert.equal(pose.deliveries,Math.ceil(visit/2));
 }
});
