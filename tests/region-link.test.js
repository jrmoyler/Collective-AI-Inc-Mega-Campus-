import test from 'node:test';
import assert from 'node:assert/strict';
import {Raycaster,Vector3} from 'three';
import {createRegionLink} from '../viewer/campus/region-link.js';
import {TOWN_X} from '../viewer/campus/region-layout.js';
import {rimHeight} from '../viewer/campus/town-ground.js';
import {districtPower} from '../viewer/campus/district-power.js';
import {plantingAxes} from '../viewer/campus/village-streets.js';

test('the boulevard spans the ring, both terrain seams and the western village street',()=>{
 const {group,update}=createRegionLink({rimHeight});
 const road=group.getObjectByName('Campus to New Albany · proposed boulevard');
 update(0,districtPower(),900,0);
 assert.ok(road.visible);
 const [x,z]=plantingAxes[0].points[0];
 const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0));
 for(const [u,v] of [[497.2,172.4],[711.1,122],[898.76,79],[967,56.7],[x+TOWN_X,z]]){
  // Both travel lanes have to meet each site, without a gap or hovering deck.
  for(const side of [-2,2]){
   ray.ray.origin.set(u,40,v+side);
   const [hit]=ray.intersectObject(road);
   assert.ok(hit,'missing pavement at '+u);
   const clearance=hit.point.y-rimHeight(u-TOWN_X,v+side);
   assert.ok(clearance>.02&&clearance<.23,'pavement offset at '+u+' is '+clearance);
  }
 }
});

test('regional energy exchange follows dispatch, regional fade and the shared motion clock',()=>{
 const {group,update}=createRegionLink({rimHeight});
 const trace=group.getObjectByName('Proposed district energy exchange');
 const {direction,opacity,clock}=trace.material.uniforms;
 const day=districtPower(),dusk=districtPower({phase:'dusk',ev:true});
 update(8,day,3800,0);
 assert.equal(trace.visible,false);
 update(8,day,3800,.5);
 assert.ok(trace.visible);
 assert.equal(opacity.value,.5);
 assert.equal(direction.value,-1);
 update(8,dusk,3800,1);
 assert.equal(direction.value,1);
 assert.equal(clock.value,8);
 for(const idle of [districtPower({phase:'dusk'}),districtPower({island:true})]){
  update(9,idle,3800,1);
  assert.equal(direction.value,0);
 }
 update(10,dusk,700,1);
 assert.equal(trace.visible,false);
});
