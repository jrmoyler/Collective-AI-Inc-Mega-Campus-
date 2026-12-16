import test from 'node:test';
import assert from 'node:assert/strict';
import {createNewAlbany} from '../viewer/campus/new-albany.js';
import {plantingAxes} from '../viewer/campus/village-streets.js';

test('Village trees retain each canopy and clear the deck, roads and sidewalks',()=>{
  const {group,canopy}=createNewAlbany();
  const stems=group.children.filter(item=>item.name==='Village canopy trunks'||
    (item.name==='Rose Run and Main Street planting'&&item.material.bumpMap));
  assert.equal(stems.reduce((n,m)=>n+m.count,0),canopy+9);
  const roads=plantingAxes.map(({points,radius})=>{
    const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);
    return {points,radius,minX:Math.min(...xs)-radius,maxX:Math.max(...xs)+radius,
      minZ:Math.min(...zs)-radius,maxZ:Math.max(...zs)+radius};
  });
  for(const batch of stems){
    const matrix=batch.instanceMatrix.array;
    for(let i=0;i<batch.count;i++){
      const x=matrix[16*i+12],z=matrix[16*i+14];
      if(z>=26&&z<=84)assert.ok(Math.abs((x+222)*.908-(z-46)*.418)>3.7,'blocked crossing');
      for(const {points,radius,minX,minZ,maxX,maxZ} of roads){
        if(x<minX||x>maxX||z<minZ||z>maxZ)continue;
        assert.ok(points.every(([u,v])=>(x-u)**2+(z-v)**2>radius**2),'tree on pavement');
      }
    }
  }
  assert.ok(group.getObjectByName('Rose Run · shrub layer').count>0);
  assert.ok(group.getObjectByName('Rose Run · tufted sedges').count>0);
  assert.equal(group.getObjectByName('Village tree contact shade').geometry.attributes.color.itemSize,4);
});
