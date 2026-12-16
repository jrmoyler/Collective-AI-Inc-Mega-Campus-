import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {addLife,addParkedCars} from '../viewer/campus/village-life.js';
import {roadRoutes,walkRoutes} from '../viewer/campus/village-streets.js';

function state(root){
 return root.children.map(m=>{
  assert.ok(m.count<=m.instanceMatrix.count,m.name);
  const matrix=m.instanceMatrix.array.slice(0,m.count*16);
  assert.ok(matrix.every(Number.isFinite),m.name);
  return matrix;
 });
}

test('Village activity is deterministic on pause, camera changes and seek',()=>{
 const group=new T.Group();
 const update=addLife(group,(x,z)=>x*.03-z*.02,roadRoutes,walkRoutes);
 const root=group.children[0],{cars,bikes,walkers}=root.userData;
 assert.ok(cars>50&&bikes>0&&walkers>100);
 assert.ok(root.children.length<=10);
 const start=state(root);
 const contacts=root.getObjectByName('Contact shadows');
 const coverage=()=>contacts.geometry.attributes.coverage.array.slice(0,contacts.count);
 const initial=coverage();
 assert.ok(initial.some(alpha=>alpha>0&&alpha<255));
 for(const part of root.children){
  assert.equal(part.geometry.attributes.coverage.count,part.instanceMatrix.count);
 }
 update(.21);
 for(const name of ['Rolling tyres','People · articulated limbs','Bicycle rims']){
  const index=root.children.findIndex(m=>m.name===name);
  assert.notDeepEqual(root.children[index].instanceMatrix.array.slice(0,start[index].length),start[index]);
 }
 const camera=new T.Vector3(-214,2,60);
 update(6,camera);
 const paused=state(root);
 update(6,camera);
 assert.deepEqual(state(root),paused);
 update(62,new T.Vector3(160,335,670));
 assert.equal(root.getObjectByName('People · articulated limbs').count,0);
 update(0);
 assert.deepEqual(state(root),start);
 assert.deepEqual(coverage(),initial);
});

test('Cars stay separated on opposite lanes and walkers follow the raised Rose Run deck',()=>{
 const group=new T.Group();
 const update=addLife(group,()=>0,roadRoutes,walkRoutes);
 const root=group.children[0],{cars}=root.userData;
 const contacts=root.getObjectByName('Contact shadows');
 let crossings=0;
 for(let time=0;time<100;time+=2.35){
  update(time);
  const m=contacts.instanceMatrix.array;
  for(let i=0;i<contacts.count;i++){
   const x=m[i*16+12],y=m[i*16+13],z=m[i*16+14];
   if(i<cars){
    for(let j=0;j<i;j++){
     const dx=x-m[j*16+12],dz=z-m[j*16+14];
     assert.ok(dx*dx+dz*dz>2.6**2,'car clearance at '+time);
    }
   }else if(z>47&&z<77&&Math.abs(x+222-(z-46)*.46)<1.2){
    assert.ok(y>.54&&y<.57);
    crossings++;
   }
  }
 }
 assert.ok(crossings>30);
});

test('Parked cars honor the supplied ground and yaw without animation',()=>{
 const group=new T.Group();
 const parked=addParkedCars(group,[[4,1.5,8,Math.PI/2],[12,2,30,0]]);
 const shadow=parked.getObjectByName('Contact shadows');
 assert.equal(shadow.count,2);
 const m=new T.Matrix4();
 shadow.getMatrixAt(0,m);
 assert.ok(Math.abs(m.elements[0])<1e-6&&m.elements[2]<0);
 assert.ok(Math.abs(m.elements[13]-1.527)<1e-5);
 state(parked);
});

test('Market roundabout carries a continuous counterclockwise lane',()=>{
 const group=new T.Group();
 const update=addLife(group,()=>0,roadRoutes,walkRoutes);
 const contacts=group.getObjectByName('Contact shadows');
 const pos=new T.Matrix4();
 for(const t of [0,3,10,17,21]){
  update(t);
  let ring=0;
  for(let i=0;i<contacts.count;i++){
   contacts.getMatrixAt(i,pos);
   const m=pos.elements,x=m[12]+327.1,z=m[14]-337.7;
   if(Math.abs(Math.hypot(x,z)-14.8)>.05)continue;
   assert.ok(x*m[2]-z*m[0]<0);
   assert.ok(Math.abs(m[13]-.111)<1e-5);
   ring++;
  }
  assert.equal(ring,4);
 }
});
