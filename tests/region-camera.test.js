import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,PerspectiveCamera,EventDispatcher} from 'three';
import {regionShot,TOWN_X,TOWN_WEST,TOWN_EAST,zoomMix} from '../viewer/campus/region-layout.js';
import {regionPath,createRegionCamera} from '../viewer/campus/region-camera.js';
import {createDepthRange,fixedDepthStep} from '../viewer/campus/depth-precision.js';
import {parseDeepLink,serializeDeepLink} from '../viewer/campus/experience-deeplink.js';

test('Both sites fit portrait and landscape while retaining depth precision',()=>{
 for(const [w,h] of [[402,874],[375,667],[430,932],[768,1024],[874,402],[980,680],[1180,740],[1920,1080],[2560,1080]]){
  const shot=regionShot(w,h),camera=new PerspectiveCamera(42,w/h,.5,14500);
  camera.position.fromArray(shot.position);camera.lookAt(...shot.target);camera.updateMatrixWorld();
  createDepthRange()(camera,shot.distance);
  assert.ok(fixedDepthStep(shot.distance,camera.near)<.03);
  for(const [ends,halfZ,height] of [[[-645,645],565,175],[[TOWN_WEST,TOWN_EAST],777,50]]){
   for(const x of ends)for(const z of [-halfZ,halfZ])for(const y of [0,height]){
    const p=new Vector3(x,y,z).project(camera);
    assert.ok(Math.abs(p.x)<1&&Math.abs(p.y)<.78&&Math.abs(p.z)<1,[w,h,x,y,z,p.toArray()].join(' '));
   }
  }
  assert.equal(zoomMix(1799,shot.distance),0);
  assert.equal(zoomMix(shot.distance,shot.distance),1);
 }
});

test('Moving from a low street camera to campus crosses the short bearing arc and clears roofs',()=>{
 const a=new Vector3(0,1,0),b=new Vector3(TOWN_X,2,0);
 const from=new Vector3(-2,6,-25),to=new Vector3(TOWN_X+2,7,-25);
 const trip=regionPath(from,a,to,b),eye=new Vector3(),target=new Vector3();
 let prev=from.clone();
 for(let i=0;i<=100;i++){
  trip(i/100,eye,target);
  assert.ok(eye.distanceTo(prev)<40);
  assert.ok(eye.z<-24&&eye.y>5);
  if(i===50)assert.ok(eye.y>400);
  prev.copy(eye);
 }
 assert.ok(eye.equals(to)&&target.equals(b));
});

test('A drag interrupts travel and panning back west releases New Albany without restoring a stale pose',()=>{
 globalThis.innerWidth=402;globalThis.innerHeight=874;
 const camera=new PerspectiveCamera(42,402/874,.5,14500);
 camera.position.set(40,1088,1510);
 const controls=Object.assign(new EventDispatcher(),{target:new Vector3(0,10,70),domElement:new EventTarget(),update(){camera.lookAt(this.target);}});
 const field={district:{walking:false},active:null,stop(restore){assert.equal(restore,false);this.active=null;}};
 const region=createRegionCamera({camera,controls,field:()=>field,prepare(){},invalidate(){},setView(){}});
 region.fit();region.before(.18);
 assert.ok(region.flying);
 controls.dispatchEvent({type:'start'});
 const pose=camera.position.clone();
 region.before(2);
 assert.ok(!region.flying&&camera.position.equals(pose));
 controls.dispatchEvent({type:'end'});region.afterControls();
 field.active='new-albany';camera.position.set(1000,110,40);controls.target.set(1000,1,0);
 controls.dispatchEvent({type:'start'});
 camera.position.x-=300;controls.target.x-=300;
 region.afterControls();
 assert.equal(field.active,null);
 assert.equal(controls.target.x,700);
});

test('The shared view can be bookmarked independently of a simulation',()=>{
 const link=serializeDeepLink('?debug=1',[],{view:'region'});
 assert.equal(parseDeepLink(link,[]).view,'region');
 assert.equal(new URLSearchParams(link).get('debug'),'1');
});
