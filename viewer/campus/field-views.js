import {secondsToTransfer} from './drone-routes.js';
import {simulationClock,pondArea,GARDENS,trackingShot,scenarioRecord} from './campus-operations.js';
import {districtView} from './district-view.js';
import {gardenRain} from './garden-rain.js';

const $=id=>document.getElementById(id);
const views=['android','drone','water','fleet','grid','new-albany'];
const fmt=new Intl.NumberFormat('en-US',{maximumFractionDigits:1});
const num=value=>fmt.format(value);
const titles={android:'Kinetic walkway',drone:'Cargo flight',water:'Water gardens',fleet:'Autonomous fleet',grid:'Campus energy','new-albany':'New Albany'};

function drawIcon(canvas,kind){
 const c=canvas.getContext('2d');if(!c)return;
 c.scale(3,3);c.lineWidth=1.55;c.strokeStyle='#66e4cd';c.lineJoin='round';c.lineCap='round';
 const line=(...points)=>{c.beginPath();for(let i=0;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);c.stroke();};
 const oval=(x,y,w,h)=>{c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.stroke();};
 if(kind==='android'){
  oval(14,4,2.3,2.3);line(6,12,8,8,13,8,16,12,20,12);line(13,8,11,14,16,17,16,22);line(11,14,8,19,4,20);
 }else if(kind==='drone'){
  for(const x of [5,19])for(const y of [5,19]){oval(x,y,3.6,3.6);line(x,y,12,12);}
  c.fillStyle='#d4a843';c.fillRect(9,9,6,6);
 }else if(kind==='fleet'){
  line(2,16,2,9,5,5,18,5,22,10,22,16,19,16);line(14,16,10,16);line(3,10,21,10);line(14,5,14,10);oval(7,16,2.5,2.5);oval(16.5,16,2.5,2.5);
 }else if(kind==='grid'){
  line(14,2,5,14,11,14,10,22,19,10,13,10,14,2);
 }else if(kind==='new-albany'){
  line(2,10,12,3,22,10);line(5,9,5,21,19,21,19,9);line(10,21,10,14,14,14,14,21);
 }else{
  for(const y of [6,12,18]){
   c.beginPath();c.moveTo(2,y);c.bezierCurveTo(9,y-8,13,y+8,22,y);c.stroke();
  }
 }
}

export function bindFieldViews({region,camera,controls,scene,infrastructure,landscape,fleets,reduced,invalidate,
  prepare,setView,announce,cycleSolar,getPhase,prepareGeometry}){
 const area=pondArea(landscape.root.getObjectByName('lake').geometry);
 const time=simulationClock(area,reduced),rain=gardenRain(scene);
 let active=null,prior=null,garden=0,last=-Infinity,angle=0;
 const vehicle=()=>$('vehicle-class').value;
 const aircraft=()=>$('aircraft').value;
 function change(){last=-Infinity;invalidate();}
 const district=districtView({region,scene,camera,controls,infrastructure,getPhase,prepareGeometry,invalidate,onChange:change,reframe:()=>frame(true)});
 const card=$('field-panel'),tabs=$('field-tabs'),buttons=views.map($);
 const metrics=Array.from(card.querySelectorAll('dl div'));
 const metric=(index,name,value)=>{
  const div=metrics[index];
  if(div.firstElementChild.textContent!==name)div.firstElementChild.textContent=name;
  if(div.lastElementChild.textContent!==value)div.lastElementChild.textContent=value;
 };
 const setRain=rate=>{time.setRain(rate);landscape.setRain(rate/15);$('field-rain').textContent=rate?'Stop rain':'Start rain';};
 function refresh(){
  if(!active)return;
  const d=fleets.telemetry();
  let note='';
  if(active==='android'){
   metric(0,'Fleet steps',num(d.steps));
   metric(1,'Recovered',num(d.joules)+' J');
   metric(2,'Power · 5 s',num(d.watts)+' W');
   note=d.joulesPerStep+' J per step across '+fleets.counts.androids+' androids · '+num(d.loadJoules)+' J used by lights and sensors · '+num(d.bufferJoules)+' J stored';
  }else if(district.active){
   note=district.readout(metric,d);
  }else if(active==='fleet'){
   const key=vehicle();
   const [length,width,height]=({shuttle:[6,2.1,2.7],freight:[10,2.5,3.5],rover:[1.2,.8,.65]})[key];
   metric(0,'Length',length+' m');metric(1,'Width',width+' m');metric(2,'Height',height+' m');
   note=({shuttle:'Passenger shuttle · R-103 · Campus loop',freight:'Autonomous freight · R-104 · Logistics route',rover:'Agricultural rover · R-105 · Terra Axis'})[key];
  }else if(active==='drone'&&aircraft()!=='drone'){
   const craft=fleets.follow(aircraft(),time.fleetSeconds);
   metric(0,'Aircraft',aircraft()==='survey'?'Hub':'Terra');
   metric(1,'Speed',num(craft?.speed||0)+' m/s');metric(2,'Altitude',num(craft?.position[1]||0)+' m');
   note=(aircraft()==='survey'?'Vector Hub':'Terra Axis')+' · '+(craft?.phase||'Survey flight');
  }else if(active==='drone'){
   metric(0,['Loading','Unloading'].includes(d.phase)?'At dock':'Next stop','CF-'+String(d.destination).padStart(2,'0'));
   metric(1,'Speed',num(d.speed)+' m/s');
   metric(2,'Fleet drops',num(d.deliveries));
   note=d.phase+' · '+(d.loaded?'Parcel aboard':'Empty hold')+' · Vector Hub / The Matter Works';
  }else{
   metric(0,'Rainfall',time.rain+' mm/h');
   metric(1,'Rain volume',num(time.rainfall().grossLitres)+' L');
   metric(2,'Fountains',landscape.fountainsEnabled?'On':'Off');
   note=GARDENS[garden].name+' · Gross rain on seven basin footprints, before losses or treatment.';
  }
  if($('field-note').textContent!==note)$('field-note').textContent=note;
  const seconds=new Date(time.seconds*1000).toISOString().slice(11,19);
  const label=time.paused?'Play':'Pause';
  if($('field-clock').textContent!==seconds)$('field-clock').textContent=seconds;
  if($('field-pause').textContent!==label)$('field-pause').textContent=label;
  if($('field-step').hidden===time.paused)$('field-step').hidden=!time.paused;
 }
 function stop(restore=true){
  if(!active)return;
  const was=active,restoreFocus=card.contains(document.activeElement);
  active=null;district.select(null);
  time.setPaused(reduced);
  setRain(0);rain(time.seconds,0);
  region.cancel();
  region.frame(0,0,was==='new-albany');
  infrastructure.setNetwork(prior.network);infrastructure.setEnergy(prior.energy);
  fleets.root.visible=prior.fleets;
  controls.minDistance=prior.minDistance;
  controls.enableDamping=prior.damping;
  if(restore){
   region.travel(prior.from.toArray(),prior.aim.toArray(),{instant:was!=='new-albany',regional:prior.view==='region'});
  }
  card.hidden=true;document.body.classList.remove('watching');
  for(const b of buttons)b.setAttribute('aria-pressed','false');
  setView(restore?prior.view:null);invalidate();
  if(restoreFocus)$(was).focus({preventScroll:true});
 }
 function start(kind,destination){
  if(active===kind){
   if(destination)district.visit(destination.id,destination.point,destination);
   else stop();
   return;
  }
  region.cancel();
  if(!active){
   const damping=controls.enableDamping;
   controls.enableDamping=false;controls.update();
   prior={from:camera.position.clone(),aim:controls.target.clone(),minDistance:controls.minDistance,damping,view:prepare(),network:infrastructure.network.visible,energy:infrastructure.flows.visible,fleets:fleets.root.visible};
   controls.minDistance=1;
   infrastructure.setEnergy(false);infrastructure.setNetwork(false);
  }
  if(kind!=='water'){
   fleets.root.visible=true;setRain(0);
  }
  else fleets.root.visible=prior.fleets;
  active=kind;last=-Infinity;

  card.scrollTop=0;
  $('field-fleet').hidden=kind!=='fleet';
  $('field-title').textContent=kind==='drone'&&aircraft()!=='drone'?'Survey flight':titles[kind];
  $('field-transfer').hidden=kind!=='drone';
  $('field-water').hidden=kind!=='water';
  document.body.classList.add('watching');card.hidden=false;
  for(const b of buttons)b.setAttribute('aria-pressed',String(kind===b.id));
  district.select(kind,destination);refresh();frame(true);setView(kind);
  announce(kind==='new-albany'?'Explore New Albany':titles[kind]+' simulation');invalidate();
 }
 function frame(force=false){
  // Use the open portion of the screen, including after rotating a phone.
  if(!active||district.walking)return;
  const w=innerWidth,h=innerHeight,bottom=card.getBoundingClientRect(),top=tabs.getBoundingClientRect();
  const sidePanel=bottom.right<w*.5;
  const x=sidePanel?(bottom.right+w)/2:w/2;
  const y=(top.bottom+(sidePanel?h:bottom.top))*.5;
  // A changing speed, cargo phase or energy total can wrap one extra line.
  // Keep a stationary subject still while the telemetry text changes.
  const view=camera.view;
  if(!force&&view?.enabled&&view.fullWidth===w&&view.fullHeight===h&&
   view.offsetX===w/2-x&&Math.abs(view.offsetY-(h/2-y))<14)return;
  region.frame(w/2-x,h/2-y,active==='new-albany');
  invalidate();
 }
 let previousWidth=innerWidth,previousHeight=innerHeight;
 const resize=new ResizeObserver(()=>{
  frame();
  if(previousWidth!==innerWidth||previousHeight!==innerHeight){
   previousWidth=innerWidth;previousHeight=innerHeight;
   if(!district.walking&&!district.roamed)district.aim();
  }
 });
 resize.observe(card);resize.observe(tabs);resize.observe(document.documentElement);
 function updateCamera(){
  if(!active)return;
  if(district.active)return;
  const subject=active==='fleet'?vehicle():active==='drone'?aircraft():active;
  const target=active==='water'?null:fleets.follow(subject,time.fleetSeconds);
  if(!target&&active!=='water')return;
  const shot=active==='water'?GARDENS[garden]:trackingShot(subject,target,camera.aspect<.85,angle);
  camera.position.fromArray(shot.position);controls.target.fromArray(shot.target);
 }
 function snapshot(){
  const record=scenarioRecord(time,fleets.telemetry(),fleets.counts,landscape.fountainsEnabled);
  record.energy={scope:'Illustrative 15-minute scenario. Electrical MW, thermal MWth, home meters in kW.',...district.state};
  record.community.proposal={place:'New Albany, Ohio',status:'Proposed test feeder only',...district.state.homes};
  return record;
 }
 $('vehicle-class').onchange=change;
 $('fleet-angle').onclick=()=>{angle=(angle+1)%3;change();};
 $('aircraft').onchange=()=>{
  $('field-handoff').hidden=aircraft()!=='drone';
  $('field-title').textContent=aircraft()==='drone'?titles.drone:'Survey flight';change();
 };
 function download(){
  const url=URL.createObjectURL(new Blob([JSON.stringify(snapshot(),null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='campus-simulation.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 for(const button of buttons){
  drawIcon(button.querySelector('canvas'),button.id);
  button.onclick=()=>start(button.id);
 }
 tabs.hidden=false;
 $('field-close').onclick=()=>stop();
 $('field-pause').onclick=()=>{time.setPaused(!time.paused);last=-Infinity;invalidate();};
 // Keep the log and readout coherent even if a user exports or jumps again
 // before the next GPU frame, particularly on a busy mobile device.
 function seek(seconds){
  time.setPaused(true);
  time.step(seconds,fleets.root.visible);
  updateCamera();
  fleets.update(time.fleetSeconds,camera.position,district.city);
  refresh();last=time.seconds;invalidate();
 }
 $('field-step').onclick=()=>seek(5);
 $('field-rain').onclick=()=>{setRain(time.rain?0:15);last=-Infinity;invalidate();};
 $('field-fountains').onclick=()=>{
  landscape.setFountains(!landscape.fountainsEnabled);
  $('field-fountains').textContent=landscape.fountainsEnabled?'Jets off':'Jets on';last=-Infinity;invalidate();
 };
 $('field-handoff').onclick=()=>seek(secondsToTransfer(time.fleetSeconds));
 $('field-garden').onclick=()=>{garden=(garden+1)%GARDENS.length;last=-Infinity;invalidate();};
 $('field-light').onclick=()=>cycleSolar();
 $('field-save').onclick=download;
 return {
  get district(){return district;},
  get active(){return active;},get exploring(){return district.active;},get power(){return district.state;},time,start,stop,snapshot,
  before(dt){time.tick(dt,fleets.root.visible);district.update(time.seconds,dt);updateCamera();},
  after(){
   if(!active)return;
   rain(time.seconds,time.rain/15,GARDENS[garden]);
   if(time.seconds-last>=.2){refresh();last=time.seconds;}
  }
 };
}
