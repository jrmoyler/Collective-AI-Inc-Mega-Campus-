import test from 'node:test';
import assert from 'node:assert/strict';
import {Raycaster,Vector3,Group} from 'three';
import {TOWN_X} from '../viewer/campus/region-layout.js';
import {createTownOverview} from '../viewer/campus/town-overview.js';
import {prepareNewAlbany} from '../viewer/campus/new-albany.js';
import {partitionTown} from '../viewer/campus/town-blocks.js';
import survey from '../viewer/campus/new-albany.json' with {type:'json'};

test('Wide view retains every surveyed roof, crown and home within six draw calls',()=>{
  const {aerial,lots,group}=createTownOverview();
  let calls=0,triangles=0;
  group.traverseVisible(m=>{
    if(!m.isMesh)return;
    calls++;
    const g=m.geometry;
    assert.ok(g.attributes.position.array.every(Number.isFinite));
    triangles+=(g.index??g.attributes.position).count/3*(m.count??1);
  });
  assert.ok(calls<=6&&triangles<240000);
  assert.equal(aerial.getObjectByName('New Albany · aerial canopy').count,survey.crownRadii.length);
  assert.equal(aerial.getObjectByName('New Albany · aerial Terra Axis homes').count,lots.length*4);
  const g=aerial.getObjectByName('New Albany · aerial roofs and walls').geometry;
  const p=g.attributes.position;
  let vertex=0,index=0;
  for(const [,datum,,xyz,faces,rings] of survey.buildings){
    for(const i of faces)assert.equal(g.index.array[index++],vertex+i);
    for(let i=0;i<xyz.length;i+=3,vertex++){
      assert.ok(Math.abs(p.getX(vertex)-xyz[i]/10)<.0001);
      assert.ok(Math.abs(p.getY(vertex)-(datum+xyz[i+2])/10)<.0001);
      assert.ok(Math.abs(p.getZ(vertex)-xyz[i+1]/10)<.0001);
    }
    for(const ring of rings){vertex+=ring.length*4;index+=ring.length*6;}
  }
  assert.equal(vertex,p.count);
  assert.equal(index,g.index.count);
});

test('Connected rim meets the shared ground plane and interpolation follows the rendered road approach',()=>{
  const {group,rimHeight}=createTownOverview();
  const rim=group.getObjectByName('Extrapolated terrain rim');
  assert.equal(group.getObjectByName('Landscape beyond survey'),undefined);
  const p=rim.geometry.attributes.position;
  for(let i=2;i<p.count;i+=3){
    assert.equal(p.getY(i),0);
    assert.ok(Math.abs(Math.max(Math.abs(p.getX(i))/853,Math.abs(p.getZ(i))/777)-1.3)<1e-6);
  }
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0));
  for(const k of [1.001,1.041,1.121,1.24,1.299]){
    for(const [a,b] of [[-853,56.5],[853,141],[216,-777],[-590,777]]){
      const x=a*k,z=b*k;
      ray.ray.origin.set(x,70,z);
      const [hit]=ray.intersectObject(rim);
      assert.ok(hit);
      assert.ok(Math.abs(rimHeight(x,z)-hit.point.y)<.0005);
    }
  }
});

test('Zooming out and back keeps the same terrain, clock and translation without doubling street geometry',async()=>{
  const overview=createTownOverview();
  const {group,aerial}=overview;
  group.position.x=TOWN_X;
  const ground=group.getObjectByName('USGS ground surface · USDA NAIP land cover');
  const initial=[...group.children];
  const pending=prepareNewAlbany(()=>{},overview);
  // The first preparation slice should leave the live scene untouched.
  assert.equal(group.children.length,initial.length);
  assert.ok(initial.every((item,i)=>item===group.children[i]&&item.visible));
  const town=await pending;
  assert.ok(aerial.visible);
  assert.ok(group.children.slice(initial.length).every(item=>!item.visible));
  partitionTown(group);
  const house=new Group();house.userData.panelCount=18;group.add(house);
  assert.equal(town.group,group);
  assert.equal(group.getObjectByName(ground.name),ground);
  const walls=group.getObjectByName('Village Center · masonry and clapboard');
  const walker=group.getObjectByName('People · articulated limbs');
  const view=y=>town.update(7,new Vector3(TOWN_X,y,0),'day');
  view(2600);
  assert.ok(ground.visible&&aerial.visible&&!walls.visible&&!house.visible);
  let draws=0;
  group.traverseVisible(o=>{if(o.isMesh&&o.layers.mask)draws++;});
  assert.equal(draws,6);
  const version=walker.instanceMatrix.version;
  view(790);
  assert.equal(walker.instanceMatrix.version,version);
  assert.ok(aerial.visible);
  view(600);
  assert.ok(ground.visible&&!aerial.visible&&walls.visible&&house.visible);
  assert.equal(group.userData.villageWind.value,7);
  view(790);
  assert.ok(!aerial.visible);
  view(1100);
  assert.ok(aerial.visible&&!walls.visible);
  assert.equal(group.position.x,TOWN_X);
});
