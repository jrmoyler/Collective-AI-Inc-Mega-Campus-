import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {loadImage,createCanvas} from '@napi-rs/canvas';
import {Box3,Group,Vector3} from 'three';
import {FACILITIES} from '../viewer/campus/data.js';
import {createFacility} from '../viewer/campus/buildings.js';
import {loadHomes,placePrototype} from '../viewer/campus/smart-homes.js';
import {districtPower} from '../viewer/campus/district-power.js';

test('Terra Axis roof geometry matches the four modeled meters and fits the proposed lots',async()=>{
  // Decode the real embedded images with a Node bitmap backend.
  globalThis.self=globalThis;
  globalThis.document={createElement:()=>createCanvas(1,1)};
  globalThis.createImageBitmap=async blob=>loadImage(Buffer.from(await blob.arrayBuffer()));
  const bytes=await readFile(new URL('../public/models/terra-axis.glb',import.meta.url));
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
    const bounds=new Box3().setFromObject(home);
    const extent=bounds.getSize(new Vector3());
    assert.ok(extent.x<22&&extent.z<26&&extent.y>3.5);
    assert.ok(home.children.every(m=>Array.from(m.geometry.attributes.position.array).every(Number.isFinite)));
  }
  const scene=new Group();
  const yard=createFacility(FACILITIES[16],{deferDetails:true});
  scene.add(yard);
  assert.ok(yard.getObjectByName('CF-17-court-placeholder'));
  const prototype=placePrototype(scene,families);
  assert.ok(prototype.children.every(m=>m.userData.facility===17&&!m.userData.landscape));
  assert.ok(!yard.getObjectByName('CF-17-court-placeholder'));
  assert.equal(placePrototype(scene,families),null);
  assert.equal(prototype.children.find(m=>m.material.name==='PV laminate').geometry,
    families[0].children.find(m=>m.material.name==='PV laminate').geometry);
});
