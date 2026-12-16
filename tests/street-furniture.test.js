import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createStreetFurniture,FURNITURE_RANGE} from '../viewer/campus/street-furniture.js';
import {FACILITIES} from '../viewer/campus/data.js';

test('shipped Blender furnishings load with finite transforms and cull during aerial views',async()=>{
 const bytes=fs.readFileSync('public/models/campus-street-furniture.glb');
 const gltf=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
 const group=createStreetFurniture(gltf.scene);
 // 13 Blender part batches plus procedural luminaires, wayfinding, bins and planting.
 assert.ok(group.children.length>=13+4&&group.children.length<=40,`bounded batches (${group.children.length})`);
 assert.ok(group.children.every(m=>m.isInstancedMesh));
 const n=FACILITIES.length;
 assert.deepEqual(group.userData.placements,{Bench:n,Bollard:2*n,Planter:2*n,Planting:2*n,Wayfinding:n,Luminaire:2*n,Bin:n});
 group.userData.update(new T.Vector3(40,720,980));
 assert.ok(group.children.every(m=>!m.visible&&m.count===0));
 const eye=new T.Vector3(0,5,-280);group.userData.update(eye);
 assert.ok(group.children.some(m=>m.visible&&m.count>0));
 const near=FACILITIES.filter(f=>Math.hypot(f.x-eye.x,f.z+f.d/2+4.2-eye.z)<FURNITURE_RANGE+30).length;
 assert.ok(group.children.every(m=>m.count<=near*2),'only nearby furnishings are submitted');
 const matrix=new T.Matrix4(),p=new T.Vector3();
 for(const mesh of group.children)for(let i=0;i<mesh.count;i++){
  mesh.getMatrixAt(i,matrix);assert.ok(matrix.elements.every(Number.isFinite));
  p.setFromMatrixPosition(matrix);assert.ok(p.distanceTo(eye)<FURNITURE_RANGE+6);
 }
 // Blender flat colours are upgraded to textured physical surfaces.
 const slat=group.children.find(m=>m.material.name.startsWith('Oiled ash'));
 assert.ok(slat.material.map&&slat.geometry.attributes.uv,'wood carries grain on metric UVs');
 const concrete=group.children.find(m=>m.material.name==='Warm sand precast concrete');
 assert.ok(concrete.material.map&&concrete.geometry.attributes.uv,'precast concrete has aggregate texture');
 const lamp=group.children.find(m=>m.material.name==='Luminaire opal diffuser');
 const day=lamp.material.emissiveIntensity;group.userData.setDusk(true);assert.ok(lamp.material.emissiveIntensity>day);group.userData.setDusk(false);
 gltf.scene.traverse(o=>o.geometry?.dispose());
});

test('shipped GLB matches the Blender manifest, meets the ground and preserves UVs after upgrade', async () => {
 const bytes = fs.readFileSync('public/models/campus-street-furniture.glb');
 assert.ok(bytes.length < 260 * 1024);
 const {scene} = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
 const report = JSON.parse(fs.readFileSync('public/models/campus-street-furniture.json'));
 for (const name of ['Bench','Bollard','Planter']) {
  const obj = scene.getObjectByName(name);
  const {meshParts, triangles, boundsBlenderZUp:[lo,hi]} = report[name];
  const {min,max} = new T.Box3().setFromObject(obj, true);
  assert.ok(Math.abs(min.y) < 1e-5, name);
  assert.ok(min.distanceTo(new T.Vector3(lo[0],lo[2],-hi[1])) < 1e-5);
  assert.ok(max.distanceTo(new T.Vector3(hi[0],hi[2],-lo[1])) < 1e-5);
  assert.equal(obj.children.length, meshParts);
  assert.equal(obj.children.reduce((sum,m)=>sum+m.geometry.index.count/3,0), triangles);
 }
 const group = createStreetFurniture(scene);
 for(const {geometry, material} of group.children){
  if(material.map || material.bumpMap)assert.ok(geometry.attributes.uv?.array.every(Number.isFinite),material.name);
 }
 const optic = group.children.find(m=>m.material.name==='Frosted path optic').material;
 group.userData.setDusk(false);
 const day = optic.emissiveIntensity;
 group.userData.setDusk(true);
 assert.ok(optic.emissiveIntensity > day);
});

test('all 35 directory plates keep their facility when instances are compacted', async () => {
 const {createCanvas} = await import('@napi-rs/canvas');
 const bytes = fs.readFileSync('public/models/campus-street-furniture.glb');
 const {scene} = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
 const group = createStreetFurniture(scene, createCanvas(1,1));
 const plates = group.getObjectByName('Directory plates');
 const attr = plates.geometry.attributes.plateOffset;
 const {x:du,y:dv} = plates.material.map.repeat;
 const matrix = new T.Matrix4();
 const visited = new Set();
 for(const facility of FACILITIES){
  group.userData.update(new T.Vector3(facility.x,1.7,facility.z + facility.d/2));
  for(let i=0;i<plates.count;i++){
   plates.getMatrixAt(i,matrix);
   const col = Math.round(attr.getX(i)/du);
   const row = Math.round((1-attr.getY(i))/dv)-1;
   const entry = FACILITIES[row*Math.round(1/du)+col];
   assert.ok(Math.abs(matrix.elements[12]-entry.x-6.5)<.001,entry.key);
   assert.ok(Math.abs(matrix.elements[14]-entry.z-entry.d/2-4.491)<.001,entry.key);
   visited.add(entry.key);
  }
 }
 assert.equal(visited.size, FACILITIES.length);
});
