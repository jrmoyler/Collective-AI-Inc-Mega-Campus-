import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3, Raycaster} from 'three';
import {createCanvas} from '@napi-rs/canvas';
import {FACILITIES, SPIRES} from '../viewer/campus/data.js';
import {createDroneRoutes, createDronePads} from '../viewer/campus/drone-routes.js';
import {trackingShot} from '../viewer/campus/campus-operations.js';

test('cargo arrives, transfers once at rest, returns empty and reloads',()=>{
  const [hero] = createDroneRoutes();
  const p = new Vector3(), d = new Vector3();
  const at = t => hero.sample(t,p,d);
  assert.equal(at(0).destination,27);
  assert.equal(at(0).loaded,true);
  assert.equal(at(16).phase,'Unloading');
  const dock = p.clone();
  assert.ok(at(17).cargoHeight<0);
  assert.equal(at(17.99).deliveries,0);
  assert.equal(at(18).deliveries,1);
  assert.equal(at(18).loaded,false);
  assert.equal(at(19.99).speed,0);
  assert.ok(dock.equals(p));
  assert.equal(at(30).destination,9);
  assert.equal(at(42).phase,'Loading');
  assert.equal(at(43).loaded,false);
  assert.equal(at(44).loaded,true);
  const future=44+5*hero.period;
  assert.equal(at(future).deliveries,6,'a large time step accounts for missed stops');
  assert.equal(at(future).deliveries,6,'a paused frame does not repeat a stop');
  assert.equal(at(0).deliveries,0);
});

test('all circuits are continuous, banked, and separated from masts and other aircraft',()=>{
  const routes = createDroneRoutes();
  assert.equal(routes.length,16);
  const towers = FACILITIES.filter(f=>f.h>60);
  const aircraft = routes.map(()=>new Vector3());
  const directions = aircraft.map(p=>p.clone());
  const previous = new Vector3(), facing = new Vector3();
  const cargo = [[],[],[],[]];
  const dt = 1/20;
  // Cover at least one full orbit of every surveyor and every cargo flight.
  for(let frame=0; frame*dt<=Math.max(...routes.map(r=>r.period)); frame++){
    for(const [i,route] of routes.entries()){
      const p = aircraft[i], d = directions[i];
      previous.copy(p); facing.copy(d);
      const v = route.sample(frame*dt,p,d);
      assert.ok(Math.abs(v.bank)<=.42 && Math.abs(v.pitch)<.5);
      assert.ok(Math.abs(d.length()-1)<1e-6 && d.y===0);
      assert.ok(!frame || (p.distanceTo(previous)<16*dt && d.angleTo(facing)<1.3*dt));
      for(const [x,z] of SPIRES) assert.ok(Math.hypot(x-p.x,z-p.z)>20);
      for(let j=0;j<i;j++) assert.ok(p.distanceTo(aircraft[j])>5);
      if(i%4===0 && frame%2===0 && frame*dt<route.period) cargo[i/4].push(p.clone());
      if(i%4!==0){
        assert.ok(p.y>60 && v.deliveries===0 && v.destination===null);
        for(const f of towers){
          assert.ok(p.y>f.h+6 || Math.abs(p.x-f.x)>f.w/2+6 || Math.abs(p.z-f.z)>f.d/2+6);
        }
      }
    }
  }
  // Different period lengths can cause paths to meet long after the first
  // service. Check independent time offsets for each pair of cargo routes.
  for(let i=0;i<cargo.length;i++) for(let j=0;j<i;j++)
    for(const p of cargo[i]) for(const q of cargo[j]) assert.ok(p.distanceToSquared(q)>100);
});

test('docks meet skids, and flight and follow camera clear the actual industrial roofs',async()=>{
  globalThis.document={createElement:()=>createCanvas(512,96)};
  const {createFacility}=await import('../viewer/campus/buildings.js');
  const {roofHeightField}=await import('../viewer/campus/arch-roofscape.js');
  const buildings=[3,8,9,10,19,26,27,31].map(id=>createFacility(FACILITIES[id-1]));
  const roofs=buildings.map(root=>roofHeightField(root,.5));
  function check(x,y,z,clearance){
    for(const {x0,z0,nx,nz,cell,top} of roofs){
      const i=Math.floor((x-x0)/cell), j=Math.floor((z-z0)/cell);
      if(i>=0 && i<nx && j>=0 && j<nz)
        assert.ok(y-top[j*nx+i]>clearance,`roof at ${x}, ${z} height ${top[j*nx+i]}`);
    }
  }
  const pads=createDronePads();
  pads.updateMatrixWorld(true);
  const ray=new Raycaster(new Vector3(), new Vector3(0,-1,0));
  const p=new Vector3(),d=new Vector3();
  for(const [i,route] of createDroneRoutes().entries()){
    if(i%4)continue;
    const stops=new Set();
    for(let t=0;t<route.period;t+=.1){
      const v=route.sample(t,p,d);
      check(p.x,p.y,p.z,1.2);
      if(['Loading','Unloading'].includes(v.phase) && !stops.has(v.destination)){
        const across = new Vector3(d.z,0,-d.x);
        for(const sign of [-1,1]){
          ray.ray.origin.copy(p).addScaledVector(across,sign*.62);
          const lift=ray.intersectObject(pads)[0];
          assert.ok(lift && Math.abs(lift.distance-1.228)<.002,'both skids land on the fixed side rails');
        }
        ray.ray.origin.copy(p).addScaledVector(across,1.10);
        const base=ray.intersectObject(pads)[0];
        assert.ok(base && Math.abs(base.distance-1.228-.85)<.002);
        ray.ray.origin.copy(p);
        const deck=buildings.find(b=>b.name===FACILITIES[v.destination-1].key);
        const roof=ray.intersectObject(deck)[0];
        const riser=v.destination===9 ? .11 : .59;
        assert.ok(roof && Math.abs(roof.distance-base.distance-riser)<.02,'the lift is seated on the authored deck');
        stops.add(v.destination);
      }
      if(i===0)for(const portrait of [true,false]){
        const shot=trackingShot('drone',{position:p.toArray(),forward:d.toArray()},portrait);
        const camera=new Vector3(...shot.position);
        for(let k=0;k<=10;k++)check(...camera.clone().lerp(p,k/10).toArray(),.5);
      }
    }
    assert.equal(stops.size,2);
  }
  for(const group of [...buildings,pads])group.traverse(o=>o.geometry?.dispose());
});

test('hatches open for the tray and shut above the parcel before each handoff',()=>{
  const pads=createDronePads(), routes=createDroneRoutes();
  const p=new Vector3(), d=new Vector3();
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0));
  pads.updateMatrixWorld(true);
  for(const [i,flight] of routes.entries()){
    if(i%4)continue;
    const stops=new Set();
    for(let frame=0;frame<flight.period*20;frame++){
      const t=frame/20;
      const v=flight.sample(t,p,d);
      if(!['Loading','Unloading'].includes(v.phase))continue;
      pads.update(t);
      const deck=p.y-1.228;
      function surface(x,z){
        ray.ray.origin.set(p.x+x*d.z+z*d.x,p.y,p.z-x*d.x+z*d.z);
        return ray.intersectObject(pads)[0].point.y-deck;
      }
      if(!v.loaded){
        assert.ok(Math.abs(surface(0,.1)+.03)<.001,'doors cover the empty shaft');
        continue;
      }
      const bottom=1.228-1.03+v.cargoHeight;
      if(v.cargoHeight<-.001 && v.cargoHeight>-.917){
        assert.ok(Math.abs(surface(0,.1)-bottom)<.001,'the tray supports the moving box');
        for(const x of [-.47,.47])for(const z of [-.37,.37])
          assert.ok(surface(x,z)<bottom,'all corners clear the retracted doors');
        if(bottom>-.45)assert.equal(v.railOpen,1);
        stops.add(v.destination);
      }
    }
    assert.equal(stops.size,2);
  }
  pads.traverse(o=>o.geometry?.dispose());
});
