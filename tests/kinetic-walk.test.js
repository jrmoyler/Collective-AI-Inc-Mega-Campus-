import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createKineticWalk} from '../viewer/campus/kinetic-walk.js';
import {createFleets} from '../viewer/campus/fleets.js';
import {roadDefs} from '../viewer/campus/road-layout.js';

const roads=()=>roadDefs.map(([pts,width,closed=false])=>({
 curve:new T.CatmullRomCurve3(pts.map(([x,z])=>new T.Vector3(x,.22,z)),closed,'catmullrom',.25),
 width,walkY:.28
}));
const fixture=()=>{
 const curve=new T.LineCurve3(new T.Vector3(850,.22,0),new T.Vector3(850,.22,56));
 const walk=createKineticWalk([{curve,width:12,walkY:.28}]);
 const android={route:walk.routes[0],s0:0,stride:1.2,speed:1.2};
 return {walk,android};
};
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`);
const color=(mesh,id)=>{const c=new T.Color();mesh.getColorAt(id,c);return c;};

test('plate compression, charge trace and edge lighting follow the contact sensor',()=>{
 const {walk,android}=fixture();
 const [,plate,trace,light]=walk.root.children,m=new T.Matrix4();
 walk.update(0,[android]);
 const dark=color(light,0),idle=color(trace,0);
 assert.equal(walk.telemetry().steps,0);
 walk.update(.49,[android]);
 assert.equal(walk.telemetry().joules,0);
 walk.update(.62,[android]);
 const {steps,joules,lastStep,bufferJoules,loadJoules}=walk.telemetry();
 assert.equal(steps,1);
 assert.equal(joules,3);
 assert.equal(lastStep.side,-1);
 close(lastStep.time,.5);
 close(loadJoules,.6);
 close(bufferJoules,2.4);
 plate.getMatrixAt(lastStep.tile,m);
 close(m.elements[13],.30-.0075);
 assert.ok(color(trace,lastStep.tile).g>idle.g);
 assert.ok(color(trace,lastStep.tile+2).g>idle.g,'trace travels along the lane');
 plate.getMatrixAt(lastStep.tile+2,m);
 close(m.elements[13],.30);
 assert.ok(color(light,0).r>dark.r);
 walk.update(8,[{...android,speed:0}]);
 const stopped=walk.telemetry();
 assert.equal(stopped.joules,3);
 assert.equal(stopped.bufferJoules,0);
 assert.equal(stopped.watts,0);
 assert.deepEqual(color(light,0),dark);
 assert.deepEqual(color(trace,lastStep.tile),idle);
});

test('repeated frozen frames, off-route agents and missing roads cannot create energy',()=>{
 const {walk,android}=fixture();
 walk.update(0,[android]);
 const initial=walk.telemetry();
 for(let i=0;i<4;i++)walk.update(0,[android],new T.Vector3(i*100,10,0));
 walk.update(10,[{...android,route:null},{...android,speed:0}]);
 walk.update(NaN,[android]);
 assert.deepEqual(walk.telemetry(),initial);
 const empty=createKineticWalk([]);
 empty.update(20,[android]);
 assert.equal(empty.telemetry().tiles,0);
 assert.equal(empty.telemetry().joules,0);
});

test('skipped frames and replay preserve step counts, local storage, load and rolling power',()=>{
 const {walk,android}=fixture();
 const actors=[android,{...android,s0:.14,speed:1.35}];
 const far=new T.Vector3(0,1200,0);
 walk.update(80,actors,far);
 const skipped=walk.telemetry();
 assert.equal(walk.root.children[0].count,0);
 assert.equal(skipped.heroSteps,160);
 assert.equal(skipped.steps,340);
 assert.equal(skipped.joules,3*340);
 assert.ok(skipped.bufferJoules>0&&skipped.bufferJoules<=30);
 close(skipped.bufferJoules+skipped.loadJoules,skipped.joules);
 for(let i=0;i<=800;i++)walk.update(i/10,actors);
 assert.deepEqual(walk.telemetry(),skipped);
 walk.update(6,[android]);
 assert.equal(walk.telemetry().steps,12);
 assert.equal(walk.telemetry().watts,6);
 walk.update(6,[android]);
 assert.equal(walk.telemetry().steps,12);
 walk.update(0,[android]);
 assert.equal(walk.telemetry().joules,0);
 assert.equal(walk.telemetry().lastStep,null);
});

test('campus strips lie on the walkway, clear intersections and remain tiled through turns',()=>{
 const network=roads(),walk=createKineticWalk(network);
 assert.equal(walk.routes.length,24);
 const p=new T.Vector3(),d=new T.Vector3();
 const centrelines=network.map(({curve})=>curve.getSpacedPoints(Math.ceil(curve.getLength()/2.5)));
 for(const route of walk.routes){
  for(let s=0;s<route.total;s+=.3){
   route.sample(s,p,d);
   close(p.y,.30);
   close(d.length(),1);
   for(const side of [-1,1]){
    const id=route.tileAt(s,side);
    assert.ok(id>=route.offset&&id<route.offset+2*route.rows);
   }
   if(Math.round(s/.3)%10)continue;
   const gaps=centrelines.map((samples,i)=>{
    let dist=Infinity;
    for(const c of samples)dist=Math.min(dist,p.distanceToSquared(c));
    return Math.sqrt(dist)-network[i].width/2;
   }).sort((a,b)=>a-b);
   assert.ok(gaps[0]>1.5&&gaps[0]<2.95,'on sidewalk');
   assert.ok(gaps[1]>9,'clear of junctions and tactile crossing approaches');
  }
 }
});

test('visible hero foot lands on the actual metered plate on straights and bends',()=>{
 const fleet=createFleets(roads()),android=fleet.root.getObjectByName('android');
 const plate=fleet.root.getObjectByName('kinetic · compression plates');
 const sole=new T.Vector3(),m=new T.Matrix4();
 // At 1.2 m/s the first bend begins at 16.5 s and the second near 51 s.
 for(const t of [.62,16.62,17.12,17.62,25.12,51.12,51.62,52.12]){
  fleet.update(t);
  const {heroSteps}=fleet.telemetry();
  const foot=android.userData.rig.legs.find(l=>l.side===(heroSteps%2?1:-1)).foot;
  sole.set(0,-.0865,.05).applyMatrix4(foot.matrixWorld);
  close(sole.y,.30-.0075);
  let underfoot=false;
  for(let i=0;i<140;i++){
   plate.getMatrixAt(i,m);
   const local=sole.clone().applyMatrix4(m.invert());
   if(Math.abs(local.x)<=.48&&Math.abs(local.z)<=.30&&Math.abs(local.y)<1e-5)underfoot=true;
  }
  assert.ok(underfoot,'planted foot and compressed plate coincide at '+t);
 }
});
