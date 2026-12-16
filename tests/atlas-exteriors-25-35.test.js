import test from 'node:test';
import assert from 'node:assert/strict';
import {Raycaster, Vector3} from 'three';
import {FACILITIES} from '../viewer/campus/data.js';
import {createFacility25to35} from '../viewer/campus/facilities-25-35.js';

function shell(id, check) {
 const f=FACILITIES.find(item=>item.id===id);
 const model=createFacility25to35(f,{deferDetails:true});
 try {
  model.updateMatrixWorld(true);
  check(model,f);
 } finally {
  model.traverse(object=>object.geometry?.dispose());
 }
}

test('CF-25–35 silhouettes, nameplates and edge lighting remain on the mobile shell',()=>{
 let triangles=0;
 for(let id=25;id<=35;id++)shell(id,(root,f)=>{
  assert.equal(typeof root.userData.createNearDetail,'function',f.key);
  assert.ok(root.children.some(mesh=>mesh.material?.name==='CF25-35 amber edge light'),f.key);
  const {position,yaw}=root.userData.signAnchor;
  const point=new Vector3(...position);
  const inward=new Vector3(-Math.sin(yaw),0,-Math.cos(yaw));
  const backing=new Raycaster(point,inward,0,.20).intersectObject(root);
  assert.ok(backing.some(hit=>!hit.object.material.transparent),f.key+' nameplate backing');
  root.traverse(mesh=>{
   if(mesh.isMesh)triangles+=mesh.geometry.index.count/3;
  });
 });
 assert.ok(triangles<500_000,'avoid oversampling the curved trim and lattice');
});

test('CF-32 swept market canopy keeps clearance across the entire pedestrian arcade',()=>{
 shell(32,(root,{w,d})=>{
  for(let i=0;i<28;i++){
   const t=(i+.5)/28;
   const point=new Vector3(w*(-.36+.74*t),.3,d*(.47+.1*Math.sin(t*Math.PI)));
   const hits=new Raycaster(point,new Vector3(0,1,0),0,10).intersectObject(root);
   assert.ok(hits.length,'continuous roof at bay '+i);
   assert.ok(hits[0].distance>3.4,'headroom at bay '+i);
  }
 });
});

test('CF-33 public stair reaches a supported landing at the upper gallery',()=>{
 shell(33,(root,{d,h})=>{
  for(const z of [.275,.295,.31]){
   const ray=new Raycaster(new Vector3(0,h*.5+.5,z*d),new Vector3(0,-1,0),0,.6);
   assert.ok(ray.intersectObject(root).length,'missing landing or final tread at '+z);
  }
 });
});
