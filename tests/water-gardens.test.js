import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {FACILITIES, LAKES} from '../viewer/campus/data.js';
import {createLandscape, shoreRadius} from '../viewer/campus/landscape.js';

const garden=createLandscape();
const mesh=name=>garden.root.getObjectByName(name);
const water=mesh('lake');
const shader={...T.ShaderLib.standard,uniforms:{}};
water.material.onBeforeCompile(shader);

test('all seven basins are connected by open channel geometry clear of building footprints',()=>{
  const {index,attributes:{position,waterDepth}}=mesh('water-channels').geometry;
  const graph=new Map();
  function link(a,b){
    if(!graph.has(a))graph.set(a,new Set());
    if(!graph.has(b))graph.set(b,new Set());
    graph.get(a).add(b);
    graph.get(b).add(a);
  }
  // Follow rendered channel centrelines, including seams between sweep spans.
  const points=[];
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),z=position.getZ(i);
    assert.ok(FACILITIES.every(f=>Math.abs(x-f.x)>f.w/2+2||Math.abs(z-f.z)>f.d/2+2));
    if(waterDepth.getX(i)<.5)continue;
    const key=points[i]=[x,z].join(',');
    for(const [lake,[cx,cz,rx,rz]] of LAKES.entries()){
      const dx=(x-cx)/rx,dz=(z-cz)/rz;
      if(Math.hypot(dx,dz)<shoreRadius(lake,Math.atan2(-dz,dx)))link(lake,key);
    }
  }
  for(let i=0;i<index.count;i+=3){
    const centre=[0,1,2].map(j=>points[index.getX(i+j)]).filter(Boolean);
    if(centre.length===2)link(...centre);
  }
  const reachable=new Set([0]);
  for(const p of reachable)for(const neighbour of graph.get(p)??[])reachable.add(neighbour);
  LAKES.forEach((_,i)=>assert.ok(reachable.has(i),'isolated garden '+i));
});

test('the fountain switch controls spray, foam and wakes independent of rainfall and the clock',()=>{
  const {uPump,uTime,uRain}=shader.uniforms;
  assert.equal(garden.fountainsEnabled,true);
  garden.setFountains(false);
  garden.setRain(2);
  garden.update(0);
  assert.equal(garden.fountainsEnabled,false);
  assert.equal(uPump.value,0);
  assert.equal(uRain.value,1);
  for(const name of ['fountain-spray','fountain-foam'])assert.equal(mesh(name).visible,false);
  garden.setFountains(true);
  assert.equal(mesh('fountain-foam').visible,true);
  assert.equal(uPump.value,1);
  assert.equal(uTime.value,0);
  assert.equal(uRain.value,1);
  garden.setRain(NaN);
  assert.equal(uRain.value,0);
});

test('water reflections share one cached pass across the lakes and channels and skip high aerials',()=>{
  const camera=new T.PerspectiveCamera();
  const renderer={
    isWebGLRenderer:true,domElement:new EventTarget(),autoClear:false,
    getRenderTarget:()=>null,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
    getClearAlpha:()=>1,getClearColor(){},setClearColor(){},setRenderTarget(){},
    calls:0,render(scene){
      this.calls++;
      assert.equal(scene.children.length,1);
      assert.ok(scene.children[0].geometry.attributes.position.array.every(Number.isFinite));
    },
  };
  function frame(){
    camera.updateMatrixWorld();
    for(const name of ['lake','water-channels'])mesh(name).onBeforeRender(renderer,{},camera);
  }
  camera.position.y=3;
  frame();
  frame();
  assert.equal(renderer.calls,1);
  assert.equal(renderer.autoClear,false);
  camera.position.x=8;
  frame();
  assert.equal(renderer.calls,2);
  camera.position.y=420;
  frame();
  assert.equal(renderer.calls,2);
  assert.equal(shader.uniforms.uBankMix.value,0);
});
