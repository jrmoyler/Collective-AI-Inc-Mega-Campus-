import test from 'node:test';
import assert from 'node:assert/strict';
import {createCanvas} from '@napi-rs/canvas';
import {Group,Vector3} from 'three';
import {createLandscape,createInfrastructure} from '../viewer/campus/landscape.js';
import {createFacility} from '../viewer/campus/buildings.js';
import {FACILITIES} from '../viewer/campus/data.js';
import {createCampusLOD} from '../viewer/campus/region-campus-lod.js';

function triangles(group){
 let n=0;
 group.traverseVisible(m=>{
  if(m.isMesh){
   const g=m.geometry;
   n+=Math.min(g.drawRange.count,(g.index??g.attributes.position).count)*(m.count??1)/3;
  }
 });
 return n;
}

test('wide orbit keeps the 35 shells, roads, lakes, tree poses and user layers at lower draw cost',t=>{
 const root=new Group(),land=createLandscape(),power=createInfrastructure();
 root.add(land.root,power.root);
 const previous=globalThis.document;
 let buildings;
 try{
  globalThis.document={createElement:()=>createCanvas(32,32)};
  buildings=FACILITIES.map(f=>createFacility(f,{deferDetails:true}));
 }finally{
  if(previous===undefined)delete globalThis.document;
  else globalThis.document=previous;
 }
 root.add(...buildings);
 land.update(0,new Vector3(0,2500,2000));
 land.setFountains(false);power.setEnergy(false);power.setNetwork(true);
 const trees=[];
 land.root.traverse(m=>{
  if(m.name.endsWith('-woodland'))trees.push([m,m.count,m.geometry,m.instanceMatrix.version]);
 });
 const original=triangles(root);
 const lake=land.root.getObjectByName('lake'),asphalt=land.root.getObjectByName('asphalt');
 const water=triangles(lake),roads=triangles(asphalt);
 assert.ok(water>0&&roads>0&&trees.length>0);
 const update=createCampusLOD(root);
 const versions=new Map();
 root.traverse(m=>{if(m.geometry?.index)versions.set(m.geometry.index,m.geometry.index.version);});
 update(1850);assert.equal(triangles(root),original);
 update(2200);const near=triangles(root);
 update(2140);assert.equal(triangles(root),near,'small zoom reversals must not toggle detail');
 update(2700);const mid=triangles(root);
 update(4200);const far=triangles(root);
 t.diagnostic('Campus triangle counts (close to regional): '+[original,near,mid,far].join(' / '));
 assert.ok(original>near&&near>mid&&mid>far&&far<original*.45);
 for(const [mesh,count,geometry,version] of trees){
  assert.equal(mesh.count,count);
  assert.notEqual(mesh.geometry,geometry);
  assert.equal(mesh.instanceMatrix.version,version);
 }
 assert.equal(triangles(lake),water);
 assert.equal(triangles(asphalt),roads);
 for(const f of buildings)assert.ok(triangles(f)>500,f.name+' keeps an identifiable envelope');
 assert.equal(land.fountainsEnabled,false);
 assert.equal(power.flows.visible,false);
 assert.equal(power.network.visible,true);
 power.setEnergy(true);power.setNetwork(false);land.setFountains(true);
 update(500);
 for(const [mesh,,geometry] of trees)assert.equal(mesh.geometry,geometry);
 assert.equal(power.flows.visible,true);
 assert.equal(power.network.visible,false);
 assert.equal(land.fountainsEnabled,true);
 for(const [index,version] of versions)assert.equal(index.version,version,'no reuploads when crossing range boundaries');
 power.setEnergy(false);power.setNetwork(true);land.setFountains(false);
 assert.equal(triangles(root),original);
});
