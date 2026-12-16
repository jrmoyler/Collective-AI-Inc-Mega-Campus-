import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {loadImage,createCanvas} from '@napi-rs/canvas';
import {Box3,Group,Vector3} from 'three';
import {FACILITIES} from '../viewer/campus/data.js';
import {createFacility} from '../viewer/campus/buildings.js';
import {loadHomes,placePrototype} from '../viewer/campus/smart-homes.js';
import {disposeSceneResources} from '../viewer/campus/render-lifecycle.js';
import {homeLots} from '../viewer/campus/town-map-lots.js';
import {installFeeder} from '../viewer/campus/feeder.js';
import {districtPower} from '../viewer/campus/district-power.js';

test('Terra Axis roof geometry matches the four modeled meters and fits the proposed lots',async()=>{
  // Decode the real embedded images with a Node bitmap backend.
  globalThis.self=globalThis;
  globalThis.document={createElement:()=>createCanvas(1,1)};
  globalThis.createImageBitmap=async blob=>loadImage(Buffer.from(await blob.arrayBuffer()));
  const bytes=await readFile(new URL('../public/models/terra-axis.glb',import.meta.url));
  assert.ok(bytes.length < 2.7e6,'Compress the web GLB before release');
  const families=await loadHomes(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
  const meters=districtPower().homes.dwellings;
  assert.deepEqual(families.map(f=>f.name),['Court','Gallery','Terrace','Canopy']);
  for(const [i,home] of families.entries()){
    const cells=home.children.find(m=>m.material.name==='PV laminate');
    const panelCount=cells.geometry.index.count/6;
    assert.equal(panelCount,home.userData.panelCount);
    assert.equal(panelCount*400,meters[i].solarKWp*1000);
    assert.equal(home.userData.solarKWp,meters[i].solarKWp);
    assert.ok(cells.material.map.image.width>128);
    assert.ok(cells.material.polygonOffsetUnits<0);
    // On each pitched rack, all four PV corners must sit above the roof
    // and face the street with a consistent rise across a module.
    cells.updateMatrixWorld(true);
    const geometry=cells.geometry;
    const vertex=k=>new Vector3().fromBufferAttribute(geometry.attributes.position,
      geometry.index.getX(k)).applyMatrix4(cells.matrixWorld);
    for(let j=0;j<geometry.index.count;j+=3){
      const a=vertex(j),b=vertex(j+1),c=vertex(j+2);
      assert.ok(Math.min(a.y,b.y,c.y)>(i<2?3.35:6.72));
      const normal=b.sub(a).cross(c.sub(a)).normalize();
      assert.ok(normal.y>.98 && normal.z>.09 && normal.z<.12);
    }
    const bounds=new Box3().setFromObject(home);
    const extent=bounds.getSize(new Vector3());
    assert.ok(extent.x<22&&extent.z<26&&extent.y>3.5);
    assert.ok(home.children.every(m=>Array.from(m.geometry.attributes.position.array).every(Number.isFinite)));
  }
  const scene=new Group();
  const yard=createFacility(FACILITIES[16],{deferDetails:true});
  scene.add(yard);
  const fallback=yard.getObjectByName('CF-17-court-placeholder');
  assert.equal(placePrototype(scene,families.slice(0,3)),null);
  assert.ok(fallback.visible);
  const prototype=placePrototype(scene,families);
  assert.equal(fallback.visible,false);
  scene.updateMatrixWorld(true);
  const village=prototype.parent;
  assert.equal(village.name,'CF-17-village');
  assert.equal(village.children.length,5);
  const f=FACILITIES[16];
  let edge=f.x-f.w/2;
  for(const exhibit of village.children){
    assert.ok(exhibit.children.every(m=>m.userData.facility===17&&!m.userData.landscape));
    const bounds=new Box3().setFromObject(exhibit,true);
    assert.ok(bounds.min.x>edge && bounds.max.x<f.x+f.w/2,exhibit.name+' bay overlap');
    assert.ok(bounds.min.z>f.z+f.d*.20 && bounds.max.z<f.z+f.d*.5,exhibit.name+' setback');
    edge=bounds.max.x;
  }
  assert.ok(families.every(family=>village.children.some(exhibit=>
    exhibit.children.some(m=>m.geometry===family.children.find(p=>p.material.name==='PV laminate').geometry))));
  assert.equal(placePrototype(scene,families),null);
  const shared=prototype.children.find(m=>m.material.name==='PV laminate');
  assert.equal(shared.geometry,families[0].children.find(m=>m.material.name==='PV laminate').geometry);
  // After a district visit, two Court exhibits and one district home share
  // this mesh. Cleanup must release its buffers and textures exactly once.
  scene.add(...families);
  const counts=[0,0,0];
  [shared.geometry,shared.material,shared.material.map].forEach((resource,i)=>{
    resource.addEventListener('dispose',()=>counts[i]++);
  });
  assert.deepEqual(disposeSceneResources(scene).errors,[]);
  assert.deepEqual(counts,[1,1,1]);
});

test('Free exploration keeps meter lights in sync and pulses vanish at route seams',()=>{
 const group=new Group();
 const homes=homeLots.map((_,i)=>{
  const home=new Group(),shell=new Group();
  shell.userData.landscape=false;
  home.name='House '+i;
  home.add(shell);
  return home;
 });
 const run=installFeeder(group,homeLots.map(([x,z,rotation])=>({x,z,rotation})),homes);
 const feeder=group.getObjectByName('Proposed solar feeder • point of common coupling');
 const indicators=homes[0].getObjectByName('House 0 · meter lights');
 const [,soc,charger]=indicators.children;
 const pulse=feeder.children[1];
 const demand=districtPower({phase:'dusk',ev:true});
 run(0,demand,false);
 assert.equal(feeder.visible,false);
 assert.equal(soc.scale.z,demand.homes.dwellings[0].soc);
 assert.equal(charger.material.color.getHex(),0x22efc6);
 run(0,demand,true);
 assert.ok(pulse.visible);
 assert.equal(pulse.scale.x,0);
 run(.6,demand,true);
 assert.equal(pulse.scale.x,1);
 const position=pulse.position.clone();
 run(1,demand,true);
 assert.notDeepEqual(pulse.position,position);
 run(.6,demand,true);
 assert.deepEqual(pulse.position,position);
 homes[0].children[0].visible=false;
 run(1,districtPower({island:true}),true);
 assert.equal(indicators.visible,false);
 assert.equal(charger.material.color.getHex(),0x162939);
 assert.equal(pulse.visible,false);
});
