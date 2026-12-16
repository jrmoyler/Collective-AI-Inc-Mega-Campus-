import {MathUtils,Vector3} from 'three';

const motionKeys=new Set(['w','a','s','d','arrowup','arrowleft','arrowdown','arrowright','q','e','pageup','pagedown']);

// Use the existing renderer and the actual lot transform. All motion and
// collision happen in metres relative to the house, even at the district offset.
export function startHomeWalk({camera,controls,interior,name,dwelling,invalidate,onExit}){
 const {group,stops,move}=interior;
 const previous={
  enabled:controls.enabled,position:camera.position.clone(),target:controls.target.clone(),
  quaternion:camera.quaternion.clone(),near:camera.near,far:camera.far,fov:camera.fov,
  view:camera.view?.enabled?{...camera.view}:null
 };
 const dialog=document.createElement('dialog');
 dialog.id='home-walk';
 dialog.setAttribute('aria-labelledby','home-title');
 dialog.setAttribute('aria-describedby','home-guide');
 dialog.innerHTML=`
  <div id="home-look" tabindex="-1" autofocus></div>
  <div class="home-bar">
   <div id="home-title"><small>New Albany</small><strong></strong></div>
   <select id="home-room" aria-label="Go to a room"></select>
   <button id="home-exit" type="button">Exit home</button>
  </div>
  <div id="home-meter" hidden></div>
  <div id="home-guide">
   <span>WASD to walk · Q/E to turn · Drag to look · 1–${stops.length===10?'9, 0':stops.length} for rooms</span>
   <span>Use the stick to walk<br>Drag the view to look</span>
  </div>
  <div id="home-stick" aria-hidden="true"><i></i></div>
  <div class="sr-only" role="status"></div>`;
 const look=dialog.querySelector('#home-look'),picker=dialog.querySelector('#home-room');
 const stick=dialog.querySelector('#home-stick'),knob=stick.firstElementChild;
 const status=dialog.querySelector('[role=status]');
 dialog.querySelector('strong').textContent=name;
 if(dwelling){
  const meter=dialog.querySelector('#home-meter');
  const {exchangeKW:kw,unservedKW,curtailedKW,pv}=dwelling;
  const exchange=Math.abs(kw)>.001
   ?Math.abs(kw).toFixed(2)+' kW '+(kw<0?'to':'from')+' campus'
   :unservedKW>.001?unservedKW.toFixed(2)+' kW unmet'
   :curtailedKW>.001?curtailedKW.toFixed(2)+' kW unused':'Self-powered';
  meter.textContent='Model · '+pv.toFixed(2)+' kW solar · '+exchange;
  meter.hidden=false;
 }
 picker.add(new Option('Visit room',''));
 stops.forEach(({name},index)=>picker.add(new Option(`${(index+1)%10} · ${name}`,String(index))));
 document.body.append(dialog);
 document.body.classList.add('home-walking');
 dialog.showModal();
 controls.enabled=false;
 camera.clearViewOffset();
 camera.near=.075;
 camera.far=2700;

 const events=new AbortController();
 const listen=(node,type,fn,capture=false)=>node.addEventListener(type,fn,{capture,signal:events.signal});
 function resize(){
  camera.aspect=innerWidth/innerHeight;
  camera.fov=MathUtils.clamp(66+(1.18-camera.aspect)*24,60,86);
  camera.updateProjectionMatrix();
  invalidate();
 }
 listen(window,'resize',resize);
 resize();

 const eye=new Vector3(),keys=new Set();
 let yaw=0,pitch=0,drag=null,joystick=null,strafe=0,forward=0,pendingStep=false;
 function applyPose(){
  const horizontal=Math.cos(pitch);
  camera.position.copy(eye).applyMatrix4(group.matrixWorld);
  controls.target.set(Math.sin(yaw)*horizontal,Math.sin(pitch),-Math.cos(yaw)*horizontal)
   .add(eye).applyMatrix4(group.matrixWorld);
  camera.lookAt(controls.target);
  invalidate();
 }
 function resetStick(){
  strafe=forward=0;joystick=null;
  knob.style.transform='';
 }
 function stopMotion(){
  keys.clear();resetStick();drag=null;pendingStep=false;
 }
 function visit(index){
  const stop=stops[index];
  if(!stop)return;
  stopMotion();
  eye.fromArray(stop.position);
  const [x,y,z]=stop.target;
  yaw=Math.atan2(x-eye.x,eye.z-z);
  pitch=Math.atan2(y-eye.y,Math.hypot(x-eye.x,z-eye.z));
  group.updateWorldMatrix(true,false);
  applyPose();
  status.textContent=stop.name;
  picker.value='';
  look.focus({preventScroll:true});
 }
 listen(picker,'change',()=>{if(picker.value!=='')visit(Number(picker.value));});
 listen(dialog.querySelector('#home-exit'),'click',()=>onExit());
 listen(dialog,'cancel',event=>{event.preventDefault();onExit();});
 listen(window,'blur',stopMotion);
 listen(document,'visibilitychange',stopMotion);
 // Capture before the campus's global shortcuts. Leave the native select's
 // arrows, typeahead and ordinary browser shortcuts alone.
 listen(window,'keydown',event=>{
  event.stopImmediatePropagation();
  if(event.altKey||event.metaKey||event.ctrlKey||event.isComposing)return;
  const key=event.key.toLowerCase();
  if(key==='escape'){
   event.preventDefault();if(!event.repeat)onExit();
  }else if(event.target!==picker){
   if(motionKeys.has(key)){
    event.preventDefault();
    if(!keys.has(key)){keys.add(key);pendingStep=true;invalidate();}
   }else if(/^[0-9]$/.test(key)&&!event.repeat)visit((Number(key)||10)-1);
  }
 },true);
 // A short press can begin and end between frames on a busy GPU.
 listen(window,'keyup',event=>{
  const key=event.key.toLowerCase();
  if(pendingStep&&keys.has(key))update(1/30);
  keys.delete(key);
 },true);

 listen(look,'pointerdown',event=>{
  if(drag||event.button!==0)return;
  look.focus({preventScroll:true});
  look.setPointerCapture(event.pointerId);
  drag={id:event.pointerId,x:event.clientX,y:event.clientY};
 });
 listen(look,'pointermove',event=>{
  if(drag?.id!==event.pointerId)return;
  const sweep=MathUtils.degToRad(camera.fov)*1.6;
  yaw+=(event.clientX-drag.x)*sweep/Math.min(innerWidth,innerHeight);
  pitch=MathUtils.clamp(pitch-(event.clientY-drag.y)*sweep/innerHeight,-1.45,1.45);
  drag.x=event.clientX;drag.y=event.clientY;
  applyPose();
 });
 function steer(event){
  if(joystick?.id!==event.pointerId)return;
  const dx=event.clientX-joystick.x,dy=event.clientY-joystick.y;
  const distance=Math.hypot(dx,dy),radius=Math.max(distance,joystick.radius);
  strafe=distance<5?0:dx/radius;forward=distance<5?0:-dy/radius;
  knob.style.transform=`translate(${strafe*joystick.radius}px,${-forward*joystick.radius}px)`;
  invalidate();
 }
 listen(stick,'pointerdown',event=>{
  if(joystick||event.button!==0)return;
  const box=stick.getBoundingClientRect();
  joystick={id:event.pointerId,x:box.left+box.width/2,y:box.top+box.height/2,radius:box.width*.29};
  stick.setPointerCapture(event.pointerId);
  steer(event);pendingStep=true;
 });
 listen(stick,'pointermove',steer);
 for(const type of ['lostpointercapture','pointerup','pointercancel']){
  listen(look,type,event=>{if(event.pointerId===drag?.id)drag=null;});
  listen(stick,type,event=>{
   if(event.pointerId!==joystick?.id)return;
   if(type==='pointerup'&&pendingStep)update(1/30);
   resetStick();
  });
 }

 const pressed=(a,b)=>Number(keys.has(a)||keys.has(b));
 function update(dt){
  if(!(dt>0)||(!keys.size&&!joystick))return;
  pendingStep=false;
  dt=Math.min(dt,.08);
  const turn=pressed('e')-pressed('q'),tilt=pressed('pageup')-pressed('pagedown');
  yaw+=turn*dt*1.8;
  pitch=MathUtils.clamp(pitch+tilt*dt*1.5,-1.45,1.45);
  const f=forward+pressed('w','arrowup')-pressed('s','arrowdown');
  const r=strafe+pressed('d','arrowright')-pressed('a','arrowleft');
  if(!turn&&!tilt&&!f&&!r)return;
  if(f||r){
   // The interior resolves collision substeps and stair height.
   const stride=dt*1.65/Math.max(1,Math.hypot(f,r));
   const dx=stride*(Math.sin(yaw)*f+Math.cos(yaw)*r);
   const dz=stride*(Math.sin(yaw)*r-Math.cos(yaw)*f);
   eye.fromArray(move(eye.x,eye.z,eye.x+dx,eye.z+dz,eye.y));
  }
  applyPose();
 }
 function dispose(){
  if(events.signal.aborted)return;
  events.abort();stopMotion();
  document.body.classList.remove('home-walking');
  dialog.close();dialog.remove();
  controls.enabled=previous.enabled;controls.target.copy(previous.target);
  camera.position.copy(previous.position);camera.quaternion.copy(previous.quaternion);
  camera.near=previous.near;camera.far=previous.far;camera.fov=previous.fov;
  const v=previous.view;
  if(v)camera.setViewOffset(innerWidth,innerHeight,v.offsetX*innerWidth/v.fullWidth,v.offsetY*innerHeight/v.fullHeight,innerWidth,innerHeight);
  else camera.clearViewOffset();
  invalidate();
 }
 visit(0);
 return {update,dispose};
}
