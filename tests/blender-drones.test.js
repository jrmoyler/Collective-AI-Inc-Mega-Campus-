import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3, Euler, Quaternion, Box3, Raycaster} from 'three';
import {createFleets} from '../viewer/campus/fleets.js';
import {loadFleetModel} from './helpers/fleet-models.js';

const drones=await loadFleetModel('campus-drones.glb');
const close=(a,b,eps=.00001)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b);

test('native rotor spacing, linked parts and full-scale dock contact',()=>{
  for(const [type,diagonal] of [['SkyVector',.915],['VectorHub',.65],['TerraAxis',.65]]){
    const aircraft=drones.getObjectByName(type);
    const motor=i=>aircraft.getObjectByName(type+'Motor'+i);
    close(motor(0).position.distanceTo(motor(2).position),diagonal);
    const prop=i=>aircraft.getObjectByName(type+'Rotor'+i).children[0].geometry;
    assert.equal(prop(0),prop(2));
    assert.equal(prop(1),prop(3));
    assert.notEqual(prop(0),prop(1));
    if(type==='SkyVector'){
      const rotor=aircraft.getObjectByName(type+'Rotor0');
      const shaft=rotor.getWorldPosition(new Vector3());
      let radius=0;
      rotor.traverse(mesh=>{
        if(!mesh.isMesh)return;
        const p=mesh.geometry.attributes.position;
        for(let i=0;i<p.count;i++)radius=Math.max(radius,Math.hypot(p.getX(i),p.getZ(i)));
      });
      close((Math.abs(shaft.x)+radius)*2,.980);
      close((Math.abs(shaft.z)+radius)*2,.915);
      close(new Box3().setFromObject(aircraft,true).getSize(new Vector3()).y,.420);
    }
    for(let i=0;i<4;i++){
      const rotor=aircraft.getObjectByName(type+'Rotor'+i);
      const arm=aircraft.getObjectByName(type+'Arm'+i);
      close(rotor.position.x,motor(i).position.x);
      close(rotor.position.z,motor(i).position.z);
      close(motor(i).position.distanceTo(arm.position.clone().multiplyScalar(2)),0);
      assert.equal(motor(i).children[0].geometry,motor(0).children[0].geometry);
    }
  }
  const fleet=createFleets([],{drones});
  const craft=fleet.root.getObjectByName('cargo-drone');
  close(new Box3().setFromObject(craft,true).min.y,-1.228/3.6);
  close(new Box3().setFromObject(craft.userData.parcel,true).min.y,-1.03/3.6);
  assert.equal(fleet.root.children.filter(o=>o.name==='Vector Hub · charging').length,6);
  assert.equal(fleet.counts.drones,16);
});

test('every cargo surface releases together and rotors stop during transfers',()=>{
  const fleet=createFleets([],{drones});
  const craft=fleet.root.getObjectByName('cargo-drone');
  const {packSurfaces,blurs}=craft.userData;
  const angle=t=>{
    const shot=fleet.follow('drone',t);
    assert.equal(shot.model,'SkyVector');
    fleet.update(t,new Vector3(...shot.position));
    for(const m of packSurfaces)assert.equal(m.userData.hidden,!fleet.telemetry().loaded);
    return craft.rotorBlades[0].rotation.y;
  };
  const stopped=angle(16.9);
  assert.ok(blurs.every(o=>o.userData.hidden));
  close(angle(17.3),stopped);
  assert.ok(craft.userData.parcel.position.y<0);
  close(angle(19),stopped);
  assert.ok(packSurfaces.every(o=>o.userData.hidden));
  assert.notEqual(angle(20),stopped);
  assert.ok(blurs.every(o=>!o.userData.hidden));
  close(angle(16.9),stopped);
  angle(45);
  assert.ok(packSurfaces.every(o=>!o.userData.hidden));
});

test('both survey shots follow the live camera rigs with stabilized roll',()=>{
  const fleet=createFleets([],{drones});
  for(const [key,name] of [['survey','VectorHub'],['terra','TerraAxis']]){
    const craft=fleet.root.children.find(o=>o.userData.aircraft===name);
    for(const t of [0,1.4,6,55]){
      const target=fleet.follow(key,t);
      assert.equal(target.model,name);
      assert.ok(target.speed>0);
      fleet.update(t,new Vector3(...target.position));
      assert.deepEqual(craft.position.toArray(),target.position);
      const q=craft.userData.gimbal.getWorldQuaternion(new Quaternion());
      close(new Euler().setFromQuaternion(q,'YXZ').z,0);
    }
  }
  fleet.update(5,new Vector3(0,3000,0));
  const shown=fleet.instanced.filter(o=>o.count);
  assert.equal(shown.reduce((n,o)=>n+o.count,0),16);
  assert.ok(shown.reduce((n,o)=>n+o.count*o.geometry.attributes.position.count/3,0)<4000);
});

test('the native Sky Vector and moving tray meet at the redesigned cradle',()=>{
  const fleet=createFleets([],{drones});
  const pads=fleet.root.getObjectByName('Rooftop parcel lifts');
  const craft=fleet.root.getObjectByName('cargo-drone');
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0));
  for(const t of [16.7,17,17.2,17.4,17.6,44.7,45]){
    const shot=fleet.follow('drone',t),p=new Vector3(...shot.position);
    fleet.update(t,p);
    pads.updateMatrixWorld(true);
    const [fx,,fz]=shot.forward;
    for(const sign of [-1,1]){
      ray.ray.origin.copy(p).addScaledVector(new Vector3(fz,0,-fx),sign*.62/3.6);
      close(ray.intersectObject(pads)[0].distance,1.228/3.6,.002);
    }
    ray.ray.origin.copy(p);
    close(ray.intersectObject(pads)[0].distance,1.03/3.6-craft.userData.parcel.position.y,.002);
  }
});

test('Sky Vector grip clears the well, seats on the magnetic pickup and leaves a finger recess',()=>{
  const hull=drones.getObjectByName('Monocoque'), pack=drones.getObjectByName('Payload');
  const box=new Box3().setFromObject(pack,true);
  assert.ok(box.max.x<.475/3.6 && box.min.x>-.475/3.6);
  const ray=new Raycaster(new Vector3(0,-.18,0),new Vector3(0,1,0));
  const underside=ray.intersectObject(pack)[0];
  close(underside.distance,.009);
  const pickup=ray.intersectObject(hull)[0];
  close(pickup.point.y,box.max.y);
  ray.ray.direction.set(0,-1,0);
  const lid=ray.intersectObject(pack)[0];
  assert.ok(underside.point.y-lid.point.y>.017);
  // Sight through the grip from the front, but hit the side post off centre.
  ray.ray.origin.set(0,-.18,.15);
  ray.ray.direction.set(0,0,-1);
  assert.equal(ray.intersectObject(pack).length,0);
  ray.ray.origin.x=.057;
  assert.ok(ray.intersectObject(pack).length>0);
});

test('the two survey aircraft have distinct silhouettes and the same ground contact',()=>{
  const hull=name=>new Box3().setFromObject(drones.getObjectByName(name+'Hull'),true);
  const white=hull('VectorHub'), field=hull('TerraAxis');
  close(white.min.y,-.1245);
  close(field.min.y,white.min.y);
  const w=white.getSize(new Vector3()), f=field.getSize(new Vector3());
  assert.ok(f.x>w.x && f.y>w.y && f.z<w.z);
  const height=name=>drones.getObjectByName(name+'Motor0').position.y;
  assert.ok(height('TerraAxis')>height('VectorHub'));
});

test('aircraft primitives contain finite triangles with nonzero area',()=>{
  const seen=new Set();
  const a=new Vector3(), b=new Vector3(), c=new Vector3();
  drones.traverse(o=>{
    if(!o.isMesh || seen.has(o.geometry))return;
    const {index,attributes:{position}}=o.geometry;
    seen.add(o.geometry);
    for(let i=0;i<index.count;i+=3){
      a.fromBufferAttribute(position,index.getX(i));
      b.fromBufferAttribute(position,index.getX(i+1));
      c.fromBufferAttribute(position,index.getX(i+2));
      const area=b.sub(a).cross(c.sub(a)).lengthSq();
      assert.ok(Number.isFinite(area) && area>1e-22,o.name+' triangle '+i/3);
    }
  });
});
