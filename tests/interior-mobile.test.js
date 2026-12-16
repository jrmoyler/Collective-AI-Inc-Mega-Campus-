import test from 'node:test';
import assert from 'node:assert/strict';
import {createCanvas} from '@napi-rs/canvas';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {FACILITIES,floorLayout} from '../viewer/campus/data.js';
import {routeToRoom} from '../viewer/campus/floor-topology.js';
import {guidedPace,manualDistance,planFlight,roomFocus,touchSensibility} from '../viewer/campus/interior-camera.js';
import {finishSize} from '../viewer/campus/interior-materials.js';
import {createInterior} from '../viewer/campus/interior.js';

test('coarse pointer taps arrive immediately and can take over an animated walk',t=>{
 const noop=()=>{};
 globalThis.window={setTimeout,clearTimeout,addEventListener:noop,removeEventListener:noop};
 globalThis.document={createElement:()=>createCanvas(512,128),hidden:false,removeEventListener:noop};
 globalThis.matchMedia=query=>({matches:query==='(pointer: coarse)'});
 const engine=new NullEngine({renderWidth:600,renderHeight:950});
 let frame,selected;
 engine.runRenderLoop=cb=>{frame=cb;};
 engine.getDeltaTime=()=>1000/60;
 const canvas={clientWidth:402,clientHeight:874,addEventListener:noop,removeEventListener:noop};
 const tour=createInterior(canvas,FACILITIES[0],{engineOverride:engine,onRoom:(_,index)=>{selected=index;},onFloor:noop});
 t.after(()=>tour.dispose());
 const cam=tour.getCamera();
 assert.equal(cam.angularSensibility,touchSensibility(402,874));
 assert.equal(cam.movement.rotationInertia,0);
 const atStop=i=>{
  const [x,z]=tour.getLayout().rooms[i].arrival;
  return Math.hypot(cam.position.x-x,cam.position.z-z)<1e-6;
 };
 for(const i of [0,4,2,3,1,5]){
  tour.visit(i);
  assert.equal(selected,i);
  assert.ok(atStop(i));
 }
 tour.setQuickTravel(false);
 tour.visit(0);
 frame();
 assert.ok(!atStop(0));
 tour.setQuickTravel(true);
 assert.ok(atStop(0));
 tour.setQuickTravel(false);
 tour.visit(2);
 assert.ok(!atStop(2));
 tour.visit(2);
 assert.ok(atStop(2));
 tour.visit(1);
 tour.hold('forward',true);
 tour.setQuickTravel(true);
 assert.ok(!atStop(1),'a cancelled walk must not teleport on a later toggle');
});

test('brisk guided travel preserves all 444 arrival poses and reduces walk time',()=>{
 let count=0;
 for(const facility of FACILITIES)for(let floor=0;floor<facility.levels;floor++){
  const layout=floorLayout(facility,floor),from=layout.entry;
  layout.rooms.forEach((room,index)=>{
   const route=routeToRoom(layout,from,index);
   const args={from,route,focus:roomFocus(room,route.at(-1),index)};
   const before=planFlight(args),after=planFlight({...args,...guidedPace});
   assert.deepEqual(after.final,before.final);
   assert.deepEqual(after.points,before.points);
   assert.ok(after.duration<before.duration);
   count++;
  });
 }
 assert.equal(count,444);
});

test('touch travel preserves short steps, long hold pace and orientation-independent turning',()=>{
 assert.ok(Math.abs(manualDistance(.1)-.18)<1e-8);
 assert.ok(Math.abs(manualDistance(2)-manualDistance(1)-3.4)<1e-8);
 for(const hz of [30,60,90,120]){
  let distance=0;
  for(let i=0;i<2*hz;i++)distance+=manualDistance((i+1)/hz)-manualDistance(i/hz);
  assert.ok(Math.abs(distance-manualDistance(2))<1e-6);
 }
 assert.equal(touchSensibility(412,860),touchSensibility(860,412));
 assert.ok(Math.abs(206/touchSensibility(412,860)-Math.PI/3)<1e-6);
});

test('touch texture budget preserves screen lettering and High detail',()=>{
 for(const name of ['display','instrumentDisplay','stageScreen']){
  assert.equal(finishSize(name,'balanced',true),finishSize(name,'balanced',false));
 }
 for(const name of ['walnut','oak','fabric','porcelain','steel']){
  assert.ok(finishSize(name,'balanced',true)<finishSize(name,'balanced',false));
  assert.equal(finishSize(name,'high',true),finishSize(name,'high',false));
 }
});
