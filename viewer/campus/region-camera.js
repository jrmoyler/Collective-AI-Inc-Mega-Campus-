import {Box3,Frustum,Matrix4,Vector3,Raycaster,Plane,Spherical,MathUtils} from 'three';
import {regionShot,zoomMix,clamp,smooth,TOWN_X,TOWN_EAST,JOIN_X} from './region-layout.js';

const lerp=MathUtils.lerp;
const ground=new Plane(new Vector3(0,1,0),0);
const angle=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
const spherical=(eye,focus)=>new Spherical().setFromVector3(eye.clone().sub(focus));

// Orbit around a moving focus, following the short arc even when a bearing
// crosses north. A little lift clears roofs between two street-level stops.
export function regionPath(eye,focus,destination,lookAt){
 const from=spherical(eye,focus),to=spherical(destination,lookAt);
 const travel=focus.distanceTo(lookAt);
 const lift=Math.min(440,travel*.41)*clamp(1-Math.min(eye.y,destination.y)/450,0,1);
 return function sample(u,position,target){
  if(u>=1){position.copy(destination);target.copy(lookAt);return;}
  const t=smooth(u);
  target.lerpVectors(focus,lookAt,t);
  // Ease magnification as well as position on the final approach to a home.
  const a=Math.sqrt(from.radius),b=Math.sqrt(to.radius);
  const radius=lerp(a,b,t)**2;
  position.setFromSphericalCoords(radius,lerp(from.phi,to.phi,t),from.theta+angle(from.theta,to.theta)*t).add(target);
  position.y+=lift*4*t*(1-t);
 };
}

export function createRegionCamera({camera,controls,reduced,invalidate,field,prepare,aerial,setView}){
 let fit=regionShot(innerWidth,innerHeight);
 controls.maxDistance=fit.distance;
 controls.screenSpacePanning=false;
 const eye=camera.position,focus=controls.target;
 let flight=null,offset=null,gesture=false,previous=null,fitLocked=false;
 let pointer=null,zoomSite=null;
 const canvas=controls.domElement,ray=new Raycaster(),hit=new Vector3();
 const fingers=new Map();
 const campusBounds=new Box3(new Vector3(-810,-20,-810),new Vector3(710,210,810));
 const clip=new Matrix4(),frustum=new Frustum();
 function campusInView(){
  camera.updateMatrixWorld();
  clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  return frustum.setFromProjectionMatrix(clip,camera.coordinateSystem,camera.reversedDepth).intersectsBox(campusBounds);
 }
 function point(x,y){
  pointer={x:2*x/innerWidth-1,y:1-2*y/innerHeight};
 }
 canvas.addEventListener('wheel',e=>point(e.clientX,e.clientY),{capture:true,passive:true});
 const track=e=>{
  if(e.type==='pointerdown'||fingers.has(e.pointerId))fingers.set(e.pointerId,e);
  if(fingers.size===2){
   const [a,b]=fingers.values();point((a.clientX+b.clientX)/2,(a.clientY+b.clientY)/2);
  }
 };
 canvas.addEventListener('pointerdown',track,true);canvas.addEventListener('pointermove',track,true);
 for(const evt of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(evt,e=>fingers.delete(e.pointerId),true);

 const radius=()=>eye.distanceTo(focus);
 const mix=()=>zoomMix(radius(),fit.distance);
 function cancel(){
  flight=null;fitLocked=false;previous=null;zoomSite=null;
 }
 controls.addEventListener('start',()=>{
  flight=null;gesture=true;
  previous??=radius();
 });
 controls.addEventListener('end',()=>{gesture=false;invalidate();});
 function frame(x,y,animate=true){
  const v=camera.view;
  const a=v?.enabled?v.offsetX:0,b=v?.enabled?v.offsetY:0;
  if(animate&&!reduced&&(Math.abs(a-x)+Math.abs(b-y)>1)){
   if(offset?.x===x&&offset?.y===y)return;
   offset={a,b,x,y,t:0};
  }else{
   offset=null;
   if(!x&&!y)camera.clearViewOffset();
   else camera.setViewOffset(innerWidth,innerHeight,x,y,innerWidth,innerHeight);
  }
  invalidate();
 }
 function travel(to,target,{instant=false,regional=false}={}){
  cancel();fitLocked=regional;
  const dest=new Vector3().fromArray(to),aim=new Vector3().fromArray(target);
  const damping=controls.enableDamping;
  controls.enableDamping=false;controls.update();controls.enableDamping=damping;
  if(reduced||instant){
   eye.copy(dest);focus.copy(aim);controls.update();
  }else{
   flight={sample:regionPath(eye.clone(),focus.clone(),dest,aim),t:0,
    duration:clamp(.66+Math.max(eye.distanceTo(dest),focus.distanceTo(aim))*.00021,.72,1.68)};
  }
  invalidate();
 }
 function before(dt){
  if(field()?.district.walking)return;
  if(offset){
   const o=offset;
   o.t=Math.min(1,o.t+dt/.42);
   const s=smooth(o.t);
   camera.setViewOffset(innerWidth,innerHeight,lerp(o.a,o.x,s),lerp(o.b,o.y,s),innerWidth,innerHeight);
   if(o.t===1){if(!o.x&&!o.y)camera.clearViewOffset();offset=null;}
   invalidate();
  }
  if(!flight)return;
  flight.t=Math.min(1,flight.t+dt/flight.duration);
  flight.sample(flight.t,eye,focus);
  if(flight.t===1)flight=null;
  invalidate();
 }
 function afterControls(){
  if(previous===null||flight)return;
  const d=radius(),start=previous,delta=d-start;
  previous=gesture?d:null;
  const active=field().active;
  if(active&&active!=='new-albany'&&active!=='grid')return;
  const a=zoomMix(start,fit.distance),b=zoomMix(d,fit.distance);
  if(active&&(d>1950||focus.x<JOIN_X&&active==='new-albany')){
   field().stop(false);
   if(gesture)previous=d;
  }
  if(Math.abs(delta)<.01){
   if(gesture)fitLocked=false;
   return;
  }
  if(a===b)return;
  // Blend only the incremental change in zoom. Additional pans and rotations
  // between zoom events still work and are not undone by a camera animation.
  const orbit=spherical(eye,focus);
  if(b>a){
   const u=clamp((b-a)/(1-a),0,1);
   focus.lerp(new Vector3().fromArray(fit.target),u);
   orbit.theta+=angle(orbit.theta,fit.yaw)*u;
   orbit.phi=lerp(orbit.phi,Math.PI/2-fit.elevation,u);
   zoomSite=null;
   fitLocked=b>.999;
   if(b>.55&&a<=.55)prepare();
   if(fitLocked)setView('region');
  }else{
   fitLocked=false;
   if(!zoomSite){
    ray.setFromCamera(pointer??{x:0,y:0},camera);
    const x=ray.ray.intersectPlane(ground,hit)?.x??focus.x;
    zoomSite=x>JOIN_X?new Vector3(TOWN_X-245,4,116):new Vector3(0,10,70);
   }
   const u=clamp((a-b)/a,0,1);
   focus.lerp(zoomSite,u);
   orbit.theta+=angle(orbit.theta,0)*u;
   orbit.phi=lerp(orbit.phi,.92,u);
  }
  eye.setFromSpherical(orbit).add(focus);camera.lookAt(focus);camera.updateMatrixWorld();
  invalidate();
 }
 function resize(){
  fit=regionShot(innerWidth,innerHeight);
  controls.maxDistance=fit.distance;
  if(fitLocked&&!field()?.active)travel(fit.position,fit.target,{instant:true,regional:true});
 }
 function go(wide){
  if(field().district.walking)return;
  field().stop(false);prepare();
  setView(wide?'region':'aerial');
  if(wide)travel(fit.position,fit.target,{regional:true});
  else travel(aerial(),[0,10,70]);
 }
 return {
  before,afterControls,frame,cancel,travel,resize,campusInView,
  fit:()=>go(true),campus:()=>go(false),
  get mix(){return mix();},
  get ready(){return !!field()?.district.ready;},
  get flying(){return !!flight;},
  // Resolve a tap against the shared ground first, avoiding raycasting every
  // facade and tree. Close-up picking stays with the individual site.
  pick(ray){
   if(!ray.ray.intersectPlane(ground,hit))return false;
   const {x,z}=hit;
   if(x>TOWN_X-853&&x<TOWN_EAST&&Math.abs(z)<777){
    if(field().active==='new-albany')return false;
    const id=field().district.homeAt(ray);
    field().start('new-albany',{id:id??'custom',point:{x:x-TOWN_X,z},explore:true});
    return true;
   }
   if((mix()>.45||field().active==='new-albany')&&Math.abs(x)<700&&Math.abs(z)<670){
    go(false);return true;
   }
   return false;
  }
 };
}
