import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import {createEnergyInfrastructure,ENERGY_STOPS} from '../viewer/campus/energy-infrastructure.js';
import {ENERGY_PADS,inEnergyYard} from '../viewer/campus/energy-sites.js';
import {createInfrastructure} from '../viewer/campus/landscape.js';
import {roadDefs} from '../viewer/campus/road-layout.js';
import {FACILITIES,SITE} from '../viewer/campus/data.js';
import {districtPower} from '../viewer/campus/district-power.js';

const stations=createEnergyInfrastructure();

test('each equipment pad has an inspection camera and clears buildings and fleet routes',()=>{
 const samples=roadDefs.map(([pts,width,closed=false])=>{
   const route=new T.CatmullRomCurve3(pts.map(([x,z])=>new T.Vector3(x,.22,z)),closed,'catmullrom',.25);
   return {points:route.getSpacedPoints(Math.ceil(route.getLength())),margin:width/2+3.3};
 });
 assert.equal(new Set(ENERGY_STOPS.map(s=>s.id)).size,ENERGY_STOPS.length);
 for(const stop of ENERGY_STOPS){
   assert.ok([...stop.position,...stop.target].every(Number.isFinite));
   assert.ok(stop.position[1]>stop.target[1]&&stop.target[1]>0);
 }
 for(const [id,[x,z,w,d]] of Object.entries(ENERGY_PADS)){
   const {target}=ENERGY_STOPS.find(stop=>stop.id===id);
   assert.ok(Math.abs(target[0]-x)<w/2&&Math.abs(target[2]-z)<d/2,id);
   assert.ok(inEnergyYard(x,z),id);
   assert.ok(Math.abs(x)+w/2<SITE.width/2&&Math.abs(z)+d/2<SITE.depth/2,id);
   for(const f of FACILITIES){
     assert.ok(Math.abs(x-f.x)>(w+f.w)/2+4||Math.abs(z-f.z)>(d+f.d)/2+4,id+' overlaps '+f.key);
   }
   for(const {points,margin} of samples)for(const p of points){
     const dx=Math.max(0,Math.abs(x-p.x)-w/2),dz=Math.max(0,Math.abs(z-p.z)-d/2);
     assert.ok(Math.hypot(dx,dz)>margin,id+' encroaches on road or walk');
   }
 }
});

test('equipment stays batched, finite and responsive to reserve depletion and outages',()=>{
 const {root,update}=stations;
 const mesh=root.getObjectByName('Energy status indicators'),fans=root.getObjectByName('Air cooler impellers');
 assert.ok(root.children.length<=20);
 for(const part of root.children){
   assert.ok(part.geometry.attributes.position.array.every(Number.isFinite));
   if(part.isInstancedMesh)assert.ok(part.instanceMatrix.array.every(Number.isFinite));
 }
 const colors=()=>mesh.instanceColor.array.slice();
 const power=districtPower(),outage=districtPower({island:true,phase:'dusk'});
 update(1,power);
 const base=colors(),rotated=fans.instanceMatrix.array.slice(),version=fans.instanceMatrix.version;
 update(1,power);
 assert.deepEqual(colors(),base);
 assert.deepEqual(fans.instanceMatrix.array,rotated,'paused fans moved');
 assert.equal(fans.instanceMatrix.version,version,'paused fans requested another matrix upload');
 update(2,outage);
 assert.notDeepEqual(colors(),base);
 assert.notDeepEqual(fans.instanceMatrix.array,rotated);
 update(3,{...power,battery:0});
 const empty=colors();
 update(3,{...power,battery:1});
 assert.equal(colors().filter((value,i)=>value!==empty[i]).length,8*10*3);
});

test('wind resource and active flows follow the selected dispatch',()=>{
 const site=createInfrastructure();
 const rotor=site.root.children.find(item=>item.position.y===52);
 const traces=site.root.getObjectByName('Energy route flow');
 const base=districtPower(),wind=districtPower({windPilot:true});
 site.update(3,base);const count=traces.count;
 assert.equal(rotor.rotation.z,0);
 site.update(4,wind);
 assert.ok(rotor.rotation.z>0);
 assert.ok(traces.count>count);
 const angle=rotor.rotation.z;
 site.update(5,base);
 assert.equal(rotor.rotation.z,angle);
 assert.ok(traces.instanceMatrix.array.every(Number.isFinite));
 site.setEnergy(false);assert.ok(!traces.visible&&!site.flows.visible);
 site.setEnergy(true);assert.ok(traces.visible&&site.flows.visible);
});
