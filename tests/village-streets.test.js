import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import survey from '../viewer/campus/new-albany.json' with {type:'json'};
import {addStreets,roadRoutes,walkRoutes} from '../viewer/campus/village-streets.js';

test('Village streets batch raised kerbs, walks, crossings and asphalt at terrain grade',()=>{
  const group=new T.Group();
  const grade=(x,z)=>.05*x-.03*z;
  const {geometry}=addStreets(group,grade,survey);
  assert.equal(group.children.length,1);
  assert.ok(geometry.index.count/3<52000);
  const {position,color,uv,lane}=geometry.attributes;
  for(const attribute of [position,color,uv,lane]){
    assert.equal(attribute.count,position.count);
    assert.ok(attribute.array.every(Number.isFinite));
  }
  let asphalt=0,stone=0;
  for(let i=0;i<position.count;i++){
    const rise=position.getY(i)-grade(position.getX(i),position.getZ(i));
    // Markings share asphalt vertices, including over steep grades.
    if(lane.getW(i)!==0){
      const endDistance=Math.min(lane.getY(i),Math.abs(lane.getW(i))-lane.getY(i));
      if(endDistance>=6)assert.ok(Math.abs(rise-.077)<.0001);
      else assert.ok(rise>.037&&rise<.078);
      assert.ok(Math.abs(lane.getX(i))<=Math.abs(lane.getZ(i)));
      assert.ok(lane.getY(i)<=Math.abs(lane.getW(i)));
      asphalt++;
    }
    if(Math.abs(rise-.19)<.0001)stone++;
    assert.ok(rise>-.021&&rise<.251);
  }
  assert.ok(asphalt>10000&&stone>5000);
});

test('Both directions of traffic and pedestrian paths clear the surveyed building outlines',()=>{
  // Cull by local grid before crossing each outline. Include both displaced
  // lanes rather than just the trace down the centre of the pavement.
  const key=(x,z)=>Math.floor(x/20)+1000*Math.floor(z/20);
  const buckets=new Map();
  for(const [id,,,xyz,,rings] of survey.buildings){
    const ring=rings[0].map(j=>[xyz[3*j]*.1,xyz[3*j+1]*.1]);
    const xs=ring.map(p=>Math.floor(p[0]/20)),zs=ring.map(p=>Math.floor(p[1]/20));
    for(let u=Math.min(...xs);u<=Math.max(...xs);u++)
      for(let v=Math.min(...zs);v<=Math.max(...zs);v++){
        const k=u+1000*v;
        if(!buckets.has(k))buckets.set(k,[]);
        buckets.get(k).push({id,ring});
      }
  }
  assert.ok(roadRoutes.length>=12&&walkRoutes.length>=20);
  for(const [routes,d] of [[roadRoutes,1.95],[walkRoutes,.48]]){
    for(const path of routes){
      for(let i=0;i<path.length;i++){
        const [a,b]=path[Math.max(0,i-1)],[c,e]=path[Math.min(path.length-1,i+1)];
        const len=Math.hypot(c-a,e-b);
        assert.ok(len>.1&&len<7);
        for(const side of [-d,d]){
          const x=path[i][0]-(e-b)*side/len,z=path[i][1]+(c-a)*side/len;
          for(const {id,ring} of buckets.get(key(x,z))??[]){
            let inside=false,[u,v]=ring.at(-1);
            for(const [r,s] of ring){
              if((s>z)!==(v>z)&&x<(u-r)*(z-s)/(v-s)+r)inside=!inside;
              u=r;v=s;
            }
            assert.ok(!inside,'Route overlaps county building '+id);
          }
        }
      }
    }
  }
});
