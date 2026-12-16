import test from 'node:test';
import assert from 'node:assert/strict';
import {Raycaster,Vector3} from 'three';
import {FACILITIES} from '../viewer/campus/data.js';
import {createFacility13to24} from '../viewer/campus/facilities-13-24.js';
import {materials} from '../viewer/campus/geometry.js';
import {ROOF_PLAN} from '../viewer/campus/arch-roof-plan.js';

function inspect(id,verify){
 const f=FACILITIES.find(f=>f.id===id);
 const root=createFacility13to24(f,{deferDetails:true});
 try{
  root.updateMatrixWorld(true);
  verify(root,f);
 }finally{root.traverse(o=>o.geometry?.dispose());}
}
const above=(root,x,z)=>new Raycaster(new Vector3(x,150,z),new Vector3(0,-1,0)).intersectObject(root)[0];

test('the Kinetic Edge lanes connect both straights through an uninterrupted bend',()=>{
 inspect(15,(root,{w,d,key})=>{
  const radius=d*.17,x=-w*.45+radius,z=d*.425-radius;
  for(let lane=0;lane<6;lane++){
   const r=(lane+.5)*radius/6;
   for(let step=0;step<=12;step++){
    const a=Math.PI/2+Math.PI/2*step/12;
    const hit=above(root,x+r*Math.cos(a)+(step===0?.3:0),z+r*Math.sin(a)-(step===12?.3:0));
    assert.equal(hit?.object.material.name,'reference-blue-sprint-track','lane '+lane+' at '+step);
   }
  }
  const turf=above(root,-w*.14,d*.08);
  assert.equal(turf.object.material.name,'reference-performance-turf');
  for(const plan of ROOF_PLAN[key]||[])assert.ok(plan.y>turf.point.y+1,'no mechanical plant on the running surface');
 });
});

test('Civic Core glass spans the outer half of each sloped canopy bay',()=>{
 inspect(16,(root,{w,d})=>{
  for(let i=0;i<13;i++){
   const a=Math.PI*(.32+.42*(i+.36)/18),r=d*.54+4;
   const hit=above(root,w*.22+Math.cos(a)*r,-d*.16+Math.sin(a)*r);
   assert.equal(hit?.object.material,materials.blueGlass,'canopy panel '+i);
  }
 });
});

test('the Terra Axis solar yard rises above the occupied lab and leaves the inspection pad open',()=>{
 inspect(17,(root,{w,d})=>{
  const sun=above(root,-w*.10,-d*.13),pad=above(root,w*.31,-d*.12);
  assert.ok(sun.point.y>pad.point.y+10);
  assert.equal(pad.object.material,materials.white);
 });
});

test('the Nomad map wall faces its terrace and the Aether nameplate clears the galleries',()=>{
 inspect(18,(root,{w,d,h})=>{
  const ray=new Raycaster(new Vector3(-w*.3425,h*.75,d),new Vector3(0,0,-1));
  const hit=ray.intersectObject(root)[0];
  assert.ok([materials.blueGlass,materials.cyan].includes(hit.object.material));
  assert.ok(hit.point.z<0);
 });
 inspect(20,(root,{d})=>{
  const {position:[x,y,z],width}=root.userData.signAnchor;
  for(const side of [-.45,0,.45]){
   const hit=new Raycaster(new Vector3(x+side*width,y,d),new Vector3(0,0,-1)).intersectObject(root)[0];
   assert.ok(hit.point.z<z&&z-hit.point.z<.5,'lettering sits on the outer face of the sign pier');
  }
 });
});
