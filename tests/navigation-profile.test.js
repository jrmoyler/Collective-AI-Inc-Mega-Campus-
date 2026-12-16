import test from 'node:test';
import assert from 'node:assert/strict';
import {navigationProfile,shadowRefresh} from '../viewer/campus/navigation-profile.js';
import {flightDuration} from '../viewer/campus/experience-camera.js';

test('touch navigation stays fast in portrait and landscape and can opt back into a walk',()=>{
 for(const [width,height] of [[412,860],[860,412],[390,844],[844,390]]){
  const touch={width,height,coarse:true};
  assert.deepEqual(navigationProfile(touch),{mobile:true,quickTravel:true});
  assert.equal(navigationProfile({...touch,override:'off'}).quickTravel,false);
  assert.equal(navigationProfile({...touch,override:'off',reduced:true}).quickTravel,true);
 }
 assert.equal(navigationProfile({width:1440,height:900,coarse:false}).quickTravel,false);
 assert.equal(flightDuration([0,0,0],[500,100,600],undefined,undefined,{quickTravel:true}),0);
});
test('cached shadows refresh on movement, zoom, daylight, new detail and elapsed time',()=>{
 const request=shadowRefresh(),at={x:2,y:4,z:10};
 assert.ok(request(0,at,704,'day'));
 assert.equal(request(16,at,704,'day'),false);
 assert.ok(request(18,at,704,'day',true));
 at.z++;
 assert.ok(request(25,at,704,'day'));
 assert.ok(request(30,at,100,'day'));
 assert.ok(request(35,at,100,'golden'));
 assert.equal(request(65,at,100,'golden'),false);
 assert.ok(request(110,at,100,'golden'));
});
