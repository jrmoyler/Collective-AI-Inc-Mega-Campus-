import test from 'node:test';
import assert from 'node:assert/strict';
import {createCanvas} from '@napi-rs/canvas';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {FACILITIES} from '../viewer/campus/data.js';
import {createInterior} from '../viewer/campus/interior.js';
import {drawInteriorMinimap} from '../viewer/campus/interior-minimap.js';

function events(){
 const listeners=new Map();
 return {
  addEventListener(type,fn){listeners.set(type,fn);},
  removeEventListener(type){listeners.delete(type);},
  dispatch(type,event){listeners.get(type)?.(event);},
 };
}
function open(t,reduced=false){
 globalThis.window={...events(),setTimeout,clearTimeout};
 globalThis.document={...events(),hidden:false,createElement:()=>createCanvas(512,128)};
 globalThis.devicePixelRatio=2;
 const engine=new NullEngine({renderWidth:800,renderHeight:600});
 const canvas={...events(),getBoundingClientRect:()=>({left:20,top:30,width:400,height:300})};
 let frame;
 engine.runRenderLoop=cb=>{frame=cb;};
 engine.getDeltaTime=()=>20;
 const poses=[],hits=[];
 const tour=createInterior(canvas,FACILITIES[0],{
  engineOverride:engine,reduced,quality:'high',onFloor(){},onRoom(){},
  onPose:pose=>poses.push(pose),onInspect:hit=>hits.push(hit),onError:err=>{throw err;},
 });
 t.after(()=>tour.dispose());
 return {tour,canvas,frame,poses,hits,scene:tour.getScene(),cam:tour.getCamera()};
}

test('instant jumps move the key light and cancel previous motion',t=>{
 const {tour,frame,scene,cam}=open(t,true);
 window.dispatch('keydown',{key:'q'});
 tour.hold('forward',true);
 frame();
 const key=scene.getLightByName('room key light');
 for(const index of [4,1,5,0]){
  tour.visit(index);
  assert.ok(key.includedOnlyMeshes.some(m=>m.name.startsWith('architecture room '+(index+1)+'/')));
  const position=cam.position.clone(),rotation=cam.rotation.clone();
  frame();
  assert.ok(cam.position.equalsWithEpsilon(position,1e-5));
  assert.ok(cam.rotation.equalsWithEpsilon(rotation,1e-5));
 }
});

test('keyboard and touch share walking pace, preserve eye level and take over the guided path',t=>{
 const {tour,frame,poses,cam}=open(t);
 const start=cam.position.clone();
 window.dispatch('keydown',{key:'w',target:{tagName:'SELECT'}});
 window.dispatch('keydown',{key:'2',target:{closest:()=>true}});
 frame();
 assert.ok(cam.position.equalsWithEpsilon(start,1e-5));
 window.dispatch('keydown',{key:'w',target:{tagName:'BUTTON'}});
 frame();
 const step=cam.position.subtract(start).length();
 assert.ok(Math.abs(step-.036)<1e-5,'1.8 metres per second');
 window.dispatch('keyup',{key:'w'});
 const second=cam.position.clone();
 tour.hold('forward',true);tour.hold('right',true);
 frame();
 assert.ok(Math.abs(cam.position.subtract(second).length()-step)<1e-5);
 assert.equal(cam.position.y,1.67);
 tour.visit(3);
 frame();
 const pose=poses.at(-1),layout=tour.getLayout();
 assert.equal(pose.destination,3);
 assert.ok(pose.nextPoint>0);
 assert.deepEqual(pose.route.at(-1),layout.rooms[3].arrival);
 const ctx=createCanvas(214,126).getContext('2d');
 drawInteriorMinimap(ctx,214,126,layout,{pose});
 const traced=ctx.getImageData(0,0,214,126).data;
 drawInteriorMinimap(ctx,214,126,layout,{pose:{...pose,route:null}});
 assert.notDeepEqual(ctx.getImageData(0,0,214,126).data,traced);
 window.dispatch('keydown',{key:'ArrowLeft'});
 frame();
 assert.equal(poses.at(-1).destination,undefined);
});

test('inspection uses CSS coordinates and the exact tapped component in a merged batch',t=>{
 const {scene,canvas,hits,tour,cam,frame}=open(t);
 for(const m of scene.meshes){
  const ends=m.metadata?.faceEnds;
  if(!ends)continue;
  assert.equal(ends.length,m.metadata.components.length);
  assert.equal(ends.at(-1)*3,m.getTotalIndices());
 }
 const target=scene.meshes.find(m=>m.name==='architecture room 3/porcelain');
 const index=target.metadata.components.indexOf('room thermostat');
 assert.ok(index>0,'thermostat shares its porcelain batch with other items');
 // NullEngine normally reports 1 regardless of DPR. Simulate an 800 × 600
 // hardware buffer rendered into a 400 × 300 CSS canvas and cast a real ray.
 scene.getEngine().getHardwareScalingLevel=()=>.5;
 const room=tour.getLayout().rooms[2],sin=Math.sin(room.angle),cos=Math.cos(room.angle);
 const x=room.doorX-(room.doorWidth/2+.28)*cos,z=room.doorZ+(room.doorWidth/2+.28)*sin;
 cam.position.set(x+.68*sin,1.67,z+.68*cos);
 cam.setTarget(new cam.position.constructor(x+.12*sin,1.38,z+.12*cos));
 frame();
 const point={clientX:220,clientY:180,pointerId:42};
 canvas.dispatch('pointerdown',point);
 canvas.dispatch('pointerup',{...point,clientX:233});
 assert.equal(hits.length,0,'a drag should not inspect');
 canvas.dispatch('pointerdown',point);
 canvas.dispatch('pointerup',point);
 assert.deepEqual(hits,[{fixture:'room thermostat',roomIndex:2,roomName:tour.getLayout().rooms[2].name}]);
});
