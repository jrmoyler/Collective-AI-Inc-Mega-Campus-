import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {shoreRadius,outerTerrainHeight,createLandscape,TREE_SPECIES} from '../viewer/campus/landscape.js';
import {speciesTemplates,foliageAtlas,botanicalMaterial} from '../viewer/campus/botanical.js';
import {LAKES,SITE,FACILITIES} from '../viewer/campus/data.js';

test('individual shorelines close and stay inside canonical planting clearance envelopes',()=>{
 const profiles=LAKES.map((_,index)=>Array.from({length:128},(_,i)=>shoreRadius(index,i*Math.PI/64)));
 assert.equal(new Set(profiles.map(p=>p.map(n=>n.toFixed(6)).join(','))).size,LAKES.length);
 for(const [i,profile] of profiles.entries()){
  assert.ok(Math.abs(shoreRadius(i,0)-shoreRadius(i,Math.PI*2))<1e-12);
  assert.ok(profile.every(r=>Number.isFinite(r)&&r>=.81-1e-12&&r<=1.01+1e-12));
 }
});
test('expanded terrain preserves level campus foundations',()=>{
 for(let x=-SITE.width/2;x<=SITE.width/2;x+=50)for(let z=-SITE.depth/2;z<=SITE.depth/2;z+=50){
  if(Math.hypot(x/(SITE.width*.52),z/(SITE.depth*.52))<=1.4)assert.equal(outerTerrainHeight(x,z),0);
 }
});

const landscape=createLandscape();
const meshes=[];landscape.root.traverse(o=>{if(o.isMesh)meshes.push(o);});
const byName=name=>meshes.filter(m=>m.name===name);

test('trees are instanced species with real branching wood, not per-tree meshes',()=>{
 const canopies=meshes.filter(m=>m.isInstancedMesh&&/-canopy$/.test(m.name));
 const species=new Set(canopies.map(m=>m.name.replace(/(Lite)?-canopy$/,'')));
 for(const s of ['oak','lime','cherry','column','conifer'])assert.ok(species.has(s),`missing ${s}`);
 assert.equal(canopies.reduce((n,m)=>n+m.count,0),landscape.treeCount);
 assert.ok(landscape.treeCount>=3000,'dense layered canopy');
 assert.ok(meshes.length<80,'landscape stays a small number of draw calls');
 const tpl=speciesTemplates();
 for(const name of ['oak','lime','cherry','column','conifer']){
  assert.ok(tpl[name].wood.index.count/3>100,`${name} has branching limbs`);
  assert.ok(tpl[name].leaves.attributes.position.count/6>=40,`${name} has leaf clusters`);
  const box=new T.Box3().setFromBufferAttribute(tpl[name].leaves.attributes.position);
  assert.ok(box.max.y<=1.1&&box.min.y>-.05,`${name} canopy normalised to unit height`);
 }
 // Leaf cards are alpha-tested atlas cutouts with wind in the vertex stage.
 const material=botanicalMaterial('oak',{value:0});
 assert.ok(material.alphaTest>0&&material.map===foliageAtlas());
 const shader={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};
 material.onBeforeCompile(shader);
 assert.match(shader.vertexShader,/botanicalTime/);
 const atlas=foliageAtlas().image.data;let opaque=0;for(let i=3;i<atlas.length;i+=4)if(atlas[i])opaque++;
 const coverage=opaque/(atlas.length/4);assert.ok(coverage>.2&&coverage<.85,`atlas coverage ${coverage}`);
});

test('tree heights are physically scaled and plantings respect water, roads and facades',()=>{
 for(const t of landscape.trees){
  const [lo,hi]=TREE_SPECIES[t.species].height;
  assert.ok(t.height>=lo&&t.height<=hi&&lo>=8&&hi<=20,`${t.species} ${t.height}`);
  for(const f of FACILITIES)assert.ok(!(Math.abs(t.x-f.x)<f.w/2+1&&Math.abs(t.z-f.z)<f.d/2+1),'tree inside facility');
  for(const [i,[lx,lz,rx,rz]] of LAKES.entries()){
   const a=Math.atan2(-(t.z-lz)/rz,(t.x-lx)/rx),r=shoreRadius(i,a);
   assert.ok(((t.x-lx)/(rx*r+1))**2+((t.z-lz)/(rz*r+1))**2>=1,'tree in pond');
  }
 }
 for(const road of landscape.roads)for(let i=0;i<=200;i++){
  const p=road.curve.getPoint(i/200);
  for(const t of landscape.trees)if(Math.abs(t.x-p.x)<road.width&&Math.abs(t.z-p.z)<road.width)assert.ok(Math.hypot(t.x-p.x,t.z-p.z)>road.width/2+3,'trunk on carriageway');
 }
});

test('water is flat, depth-tinted and shaded with ripples and fresnel sky reflection',()=>{
 const [lake]=byName('lake');
 const pos=lake.geometry.attributes.position,depth=lake.geometry.attributes.waterDepth;
 let minY=Infinity,maxY=-Infinity,minD=Infinity,maxD=-Infinity;
 for(let i=0;i<pos.count;i++){minY=Math.min(minY,pos.getY(i));maxY=Math.max(maxY,pos.getY(i));minD=Math.min(minD,depth.getX(i));maxD=Math.max(maxD,depth.getX(i));}
 assert.ok(maxY-minY<1e-6,'no vertex displacement lifting water into the coping');
 assert.ok(minD<.05&&maxD>.95,'depth ramps from shoreline to centre');
 const shader={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};
 lake.material.onBeforeCompile(shader);
 assert.match(shader.fragmentShader,/varying vec3 waterWorld;/);
 assert.match(shader.fragmentShader,/uRipple/);
 assert.match(shader.fragmentShader,/wF=\.02\+\.98\*pow/);
 assert.ok(shader.uniforms.uRipple.value.isTexture);
 for(const name of ['pond-coping','pond-rocks','pond-reeds','fountain-spray','fountain-foam','water-channels'])assert.equal(byName(name).length,1,name);
});

test('ground and streets carry material variation, markings, kerbs and pavers',()=>{
 for(const name of ['forest-floor','campus-lawn']){
  const [m]=byName(name);const shader={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};
  m.material.onBeforeCompile(shader);assert.match(shader.fragmentShader,/lsFbm/);assert.ok(shader.uniforms.uSite.value.isTexture);
 }
 const asphalt=byName('asphalt');assert.equal(asphalt.length,landscape.roads.length);
 for(const m of asphalt)assert.ok(m.geometry.attributes.junction,'junction flags suppress markings at crossings');
 assert.equal(byName('curbs').length,1);assert.equal(byName('walk').length,1);
 assert.deepEqual(landscape.roads[0].curve.points[0].toArray(),[-462,.22,-345]);
 assert.ok(byName('shrubs')[0].count>1000);
});

test('each basin has a shore-connected viewing deck clear of facilities and fountain jets',()=>{
 assert.equal(landscape.overlooks.length,LAKES.length);
 for(const [index,site] of landscape.overlooks.entries()){
  assert.ok(site,`missing overlook at basin ${index}`);
  const [cx,cz,rx,rz]=LAKES[index];
  const radius=(x,z)=>{
   const angle=Math.atan2(-(z-cz)/rz,(x-cx)/rx);
   return Math.hypot((x-cx)/rx,(z-cz)/rz)/shoreRadius(index,angle);
  };
  const project=(u,v)=>[site.x+Math.cos(site.yaw)*u+Math.sin(site.yaw)*v,site.z-Math.sin(site.yaw)*u+Math.cos(site.yaw)*v];
  assert.ok(radius(...project(0,-3.35))>1,'ramp meets land');
  for(const side of [-1,1])for(const v of [4.7,4.7+site.depth]){
   const [x,z]=project(side*site.width/2,v);
   assert.ok(radius(x,z)<1,'deck lies inside pond');
   assert.ok(Math.hypot(x-cx,z-cz)>5,'deck clears fountain');
   assert.ok(FACILITIES.every(f=>Math.abs(x-f.x)>f.w/2||Math.abs(z-f.z)>f.d/2),'building clearance');
  }
 }
});

test('pond crossings keep the road, footway and fleet above water and clear of shoreline obstacles',()=>{
 const [asphalt]=byName('asphalt'),[lawn]=byName('campus-lawn');
 const roadY=asphalt.geometry.attributes.position.getY(0);
 const [lake]=byName('lake'),[channel]=byName('water-channels');
 const pondY=lake.geometry.attributes.position.getY(0),channelY=channel.geometry.attributes.position.getY(0);
 assert.ok(lawn.position.y<channelY&&channelY<pondY&&pondY<roadY,'water must not cover crossings or coincide with the lawn');
 const obstacles=[],matrix=new T.Matrix4();
 for(const name of ['pond-rocks','pond-reeds']){
  const [mesh]=byName(name);
  assert.ok(mesh.count>0);
  for(let i=0;i<mesh.count;i++){
   mesh.getMatrixAt(i,matrix);
   obstacles.push(new T.Vector3().setFromMatrixPosition(matrix));
  }
 }
 for(const {curve,width} of landscape.roads){
  const clearance=width/2+.7+2.6;
  for(const p of curve.getSpacedPoints(Math.ceil(curve.getLength()/2))){
   for(const q of obstacles)if(Math.abs(p.x-q.x)<clearance){
    assert.ok(Math.hypot(p.x-q.x,p.z-q.z)>clearance,'rock or reed in carriageway or footway');
   }
  }
 }
});

test('each channel face interpolates from a shallow bank to a deeper centreline',()=>{
 const {index,attributes:{waterDepth,uv}}=byName('water-channels')[0].geometry;
 assert.ok(index.count>0);
 for(let i=0;i<index.count;i+=3){
  const depths=[0,1,2].map(k=>waterDepth.getX(index.getX(i+k)));
  assert.ok(Math.min(...depths)<.001&&Math.max(...depths)>.45,'missing cross-channel depth gradient');
 }
 assert.ok(uv.array.every(v=>v===0),'no fountain waves in connecting channels');
});

test('basin triangles face up and carry offsets from the correct fountain',()=>{
 const {index,attributes:{position,uv}}=byName('lake')[0].geometry;
 const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
 for(let i=0;i<index.count;i+=3){
  a.fromBufferAttribute(position,index.getX(i));
  b.fromBufferAttribute(position,index.getX(i+1));
  c.fromBufferAttribute(position,index.getX(i+2));
  assert.ok(b.sub(a).cross(c.sub(a)).y>0,'degenerate or inverted pond face');
 }
 const origins=new Set();
 for(let i=0;i<position.count;i++){
  const x=position.getX(i)-uv.getX(i),z=position.getZ(i)-uv.getY(i);
  const origin=LAKES.findIndex(([cx,cz])=>Math.hypot(cx-x,cz-z)<.001);
  assert.notEqual(origin,-1);
  origins.add(origin);
 }
 assert.equal(origins.size,LAKES.length);
});

test('foam, spray and water share solar light and animation time across preset changes',()=>{
 const [lake]=byName('lake');
 const shader={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};
 lake.material.onBeforeCompile(shader);
 landscape.setSolar(new T.Vector3(0,1,1),0xffae6a);
 lake.onBeforeRender(null,{fog:new T.Fog(0x2c2b3d)});
 landscape.update(42);
 for(const name of ['fountain-spray','fountain-foam']){
  const {uniforms}=byName(name)[0].material;
  for(const key of ['uTime','uSunDir','uSunColor','uHorizon'])assert.equal(uniforms[key],shader.uniforms[key]);
  assert.equal(uniforms.uTime.value,42);
  assert.equal(uniforms.uSunColor.value.getHex(),0xffae6a);
  assert.equal(uniforms.uHorizon.value.getHex(),0x2c2b3d);
 }
});

test('all embedded road guidance strips face the aerial and street cameras',()=>{
 const strips=[...byName('kinetic-road'),...byName('gold-ring-road')];
 assert.equal(strips.length,landscape.roads.length);
 for(const strip of strips){
  const rank=strip.material.userData.surfaceOffset;
  assert.ok(rank.factor<0&&rank.factor>-6&&rank.units<0&&rank.units>-24,'embed guidance below traffic markings');
  const {normal}=strip.geometry.attributes;
  for(let i=0;i<normal.count;i++)assert.ok(normal.getY(i)>.99,'guidance ribbon culled from above');
 }
});

test('broadleaf canopy fill stays adjacent to clusters on the twig tips',()=>{
 for(const [name,{leaves}] of Object.entries(speciesTemplates())){
  if(!/^(oak|lime|cherry|column)/.test(name))continue;
  const p=leaves.attributes.position,centres=[];
  for(let i=0;i<p.count;i+=6){
   const start=new T.Vector3().fromBufferAttribute(p,i),end=new T.Vector3().fromBufferAttribute(p,i+2);
   centres.push(start.lerp(end,.5));
  }
  const fill=centres.splice(name.endsWith('Lite')?-9:-18);
  for(const cluster of fill){
   assert.ok(centres.some(tip=>tip.distanceTo(cluster)<.15),name+' detached canopy cluster');
  }
 }
});
