import test from 'node:test';
import assert from 'node:assert/strict';
import {createNewAlbany} from '../viewer/campus/new-albany.js';
import {materials,setDuskMaterials} from '../viewer/campus/geometry.js';

test('District glazing is physically inset behind instanced trim and responds to the solar cycle',t=>{
  const {group}=createNewAlbany();
  const lit=group.getObjectByName('Village · occupied rooms');
  const cool=group.getObjectByName('Village · sash glass');
  const trim=group.getObjectByName('Village · limestone reveals, storefronts and shades');
  for(const layer of [lit,cool,trim]){
    assert.ok(layer.isInstancedMesh);
    assert.ok(layer.instanceMatrix.array.every(Number.isFinite));
  }
  assert.ok(lit.count>200&&cool.count>lit.count);
  assert.ok(trim.count>5*(lit.count+cool.count));
  // A central sash bar should stand forward of each sampled pane.
  const bars=trim.instanceMatrix.array;
  for(const batch of [lit,cool]){
    const pane=batch.instanceMatrix.array;
    for(let k=0;k<batch.count;k+=77){
      const p=k*16;
      const x=pane[p+12]+.037*pane[p+8],z=pane[p+14]+.037*pane[p+10];
      let found=false;
      for(let i=0;i<bars.length;i+=16){
        if(Math.abs(bars[i+12]-x)<.001&&Math.abs(bars[i+14]-z)<.001&&
          Math.abs(bars[i+13]-pane[p+13])<.001){found=true;break;}
      }
      assert.ok(found,'missing projecting sash');
    }
  }
  const initial=Object.values(materials).map(m=>[m,m.emissiveIntensity]);
  t.after(()=>{for(const [material,intensity] of initial)material.emissiveIntensity=intensity;});
  setDuskMaterials(0);
  lit.onBeforeRender();
  const day=lit.material.emissiveIntensity;
  setDuskMaterials(1);
  lit.onBeforeRender();
  assert.ok(lit.material.emissiveIntensity>day);
  assert.equal(cool.material.emissive.getHex(),0);
  assert.equal(trim.material.emissive.getHex(),0);


  const roof=group.getObjectByName('Village Center · surveyed roof relief');
  assert.equal(roof.geometry.attributes.uv.count,roof.geometry.attributes.position.count);
  assert.ok(roof.geometry.attributes.uv.array.every(Number.isFinite));
  assert.ok(roof.material.map.generateMipmaps);
  const foot=group.getObjectByName('Village · foundation contact');
  assert.equal(foot.material.depthWrite,false);
  const rgba=foot.geometry.attributes.color;
  for(let i=0;i<rgba.count;i+=3){
    assert.ok(rgba.getW(i)>rgba.getW(i+1));
    assert.equal(rgba.getW(i+2),0);
  }
});
