import {TOWN_X as OFFSET} from './region-layout.js';
import {partitionTown} from './town-blocks.js';
import {Vector3,MathUtils} from 'three';
import {bindHomeImpact} from './home-impact.js';
import {ENERGY_STOPS,createEnergyInfrastructure} from './energy-infrastructure.js';
import {districtPower,initialStorage} from './district-power.js';
import {installFeeder} from './feeder.js';

const $=id=>document.getElementById(id);
const towns=[
 ['street','Street level',[-305,6.3,329],[-234,1,238]],
 ['homes','Solar neighborhood',[-143,36,520],[-122,2.5,433]],
 ['0','01 · Court'],['1','02 · Gallery'],['2','03 · Terrace'],['3','04 · Canopy'],
 ['west','Village shops',[-346,10,323],[-425,0,251]],
 ['square','Roundabout',[-276,43,379],[-327,0,329]],
 ['city','Town center',[82,237,552],[-245,4,116]],
 ['market','Market Square',[-229,56,358],[-322,-1,282]],
 ['rose','Rose Run',[-205,.5,81],[-216,-2.5,60]],
 ['arts','Arts district',[-116,36,36],[-167,3,-48]],
 ['library','Library',[-459,6,158],[-435,0,129]],
];
const n=x=>Math.abs(x).toFixed(2);
const mw=x=>n(x)+' MW',kw=x=>n(x)+' kW',pct=x=>Math.round(x*100)+'%';
const set=(el,value)=>{if(el.textContent!==value)el.textContent=value;};
const controlKeys=['island','clouds','ev','windPilot','recharge'];
const keyId=k=>k==='windPilot'?'power-wind':'power-'+k;
const stop=()=>ENERGY_STOPS.find(s=>s.id===$('grid-stop').value);
const location=()=>towns.find(s=>s[0]===$('town-stop').value)??['custom','Map point'];
const numHome=()=>Number($('town-stop').value);
const homeSelected=()=>/^[0-3]$/.test($('town-stop').value);
const isDistrict=k=>k==='grid'||k==='new-albany';

export function districtView({region,scene,camera,controls,infrastructure,getPhase,invalidate,onChange,prepareGeometry,reframe}){
 const equipment=createEnergyInfrastructure(infrastructure);
 scene.add(equipment.root);
 let active=null,city=null,loadError=false,homes=null,homeTask,feeder;
 // Keep the five houses batched at campus scale. Approaching CF-17
 // requests the same asset as the energy view and the New Albany lots.
 const yard=scene.getObjectByName('CF-17');
 const proxy=yard?.getObjectByName('CF-17-court-placeholder');
 let overview,overviewTask,link,cityTask,visitId=0;
 let village=null,nearYard=false;
 let storage=initialStorage(),options={profile:'campus'},state,lastPhase,displayKey;
 const places=$('grid-places'),ledger=$('power-ledger'),meter=$('flow-meter');
 $('grid-stop').replaceChildren(...ENERGY_STOPS.map(s=>new Option(s.title,s.id)));
 $('town-stop').replaceChildren(...towns.map(([id,name])=>new Option(name,id)));
 const params=new URLSearchParams(window.location.search);
 const place=params.get('place');
 let enterOnLoad=params.get('walk')==='1'&&params.get('view')==='new-albany'&&/^[0-3]$/.test(place);
 let custom=null,walker=null,interior=null,request=0,roamed=false;
 const panel=$('field-panel'),guide=$('town-guide'),entry=$('enter-home'),pins=$('home-pins');
 const updateImpact=bindHomeImpact($('town-impact'));
 const homeName=i=>towns.find(t=>t[0]===String(i))[1].split(' · ')[1];
 const anchor=new Vector3();
 const labels=Array.from({length:4},(_,i)=>{
  const b=document.createElement('button');
  b.textContent=homeName(i);b.setAttribute('aria-label','Inspect '+homeName(i));
  b.onclick=()=>visit(String(i));
  pins.append(b);return b;
 });
 function savePlace(){
  const url=new URL(window.location.href);
  url.searchParams.delete('mapPoint');
  if(active==='new-albany'){
   url.searchParams.set('place',location()[0]);
   if(location()[0]==='custom'&&custom)url.searchParams.set('mapPoint',custom.x.toFixed(2)+','+custom.z.toFixed(2));
   if(walker)url.searchParams.set('walk','1');else url.searchParams.delete('walk');
  }else{
   url.searchParams.delete('place');url.searchParams.delete('walk');
  }
  if(url.href!==window.location.href)history.replaceState(history.state,'',url);
 }
 function explore(on){
  panel.toggleAttribute('data-explore',on);
  $('town-meter').setAttribute('aria-expanded',String(!on));
  $('town-meter').textContent=on?'Impact':'Explore';
  panel.scrollTop=0;invalidate();
 }
 $('town-meter').onclick=()=>{
  const open=panel.hasAttribute('data-explore');
  explore(!open);townControls();
  if(open){
   const comparison=$('town-impact');
   comparison.firstElementChild.open=true;
   if(comparison.getBoundingClientRect().bottom>panel.getBoundingClientRect().bottom)
    panel.scrollTop+=comparison.getBoundingClientRect().top-panel.getBoundingClientRect().top-50;
  }
 };
 function townControls(){
  const town=active==='new-albany';
  $('town-actions').hidden=$('town-impact').hidden=!town;
  guide.hidden=!town||(!panel.hasAttribute('data-explore')&&!!city);
  entry.hidden=!town||!homeSelected();
  entry.disabled=!city;
  $('town-homes').hidden=homeSelected();
  pins.hidden=!town||!!walker||location()[0]!=='homes'||!city;
  if(!town)return;
  if(!city)guide.textContent=loadError?'Town unavailable. Select Recenter to retry.':'Loading New Albany…';
  else if(homeSelected())guide.textContent=homeName(numHome())+' · '+(numHome()<2?'One level':'Two levels')+' · '+state.homes.dwellings[numHome()].solarKWp+' kWp solar. Select Impact for energy use.';
  else guide.textContent=location()[0]==='homes'?'Select a house or its name to go inside.':'Drag to orbit. Use two fingers or right-drag to pan. Pinch or scroll to zoom.';
 }
 function leave(){
  request++;
  walker?.dispose();walker=null;
  interior?.dispose();interior=null;
  townControls();savePlace();invalidate();
 }
 async function enter(){
  if(!city||walker||active!=='new-albany'||!homeSelected())return;
  const ticket=++request,index=numHome(),width=innerWidth,height=innerHeight;
  entry.disabled=true;entry.textContent='Opening…';
  try{
   const [{createHomeInterior},{startHomeWalk}]=await Promise.all([
    import('./home-interior.js'),import('./home-walk.js')
   ]);
   if(ticket!==request)return;
   if(region.flying)aim(true);
   interior=createHomeInterior(index,homes[index]);
   prepareGeometry(interior.group);
   walker=startHomeWalk({camera,controls,interior,name:homeName(index),dwelling:state.homes.dwellings[index],invalidate,onExit(){
    leave();reframe();
    if(!roamed&&(innerWidth!==width||innerHeight!==height))aim();
    entry.focus({preventScroll:true});
   }});
   pins.hidden=true;savePlace();invalidate();
  }catch(error){
   if(ticket!==request)return;
   console.error('Home walkthrough unavailable',error);leave();
   guide.hidden=false;guide.textContent='This home could not open. Select Enter home to retry.';
  }finally{
   entry.textContent='Enter home';entry.disabled=false;
  }
 }
 entry.onclick=enter;
 $('town-homes').onclick=()=>visit('homes');
 function visit(id,point,{explore:quiet=panel.hasAttribute('data-explore')}={}){
  if(active!=='new-albany'||walker)return;
  if(id==='custom'){
   if(!Number.isFinite(point?.x)||!Number.isFinite(point?.z))return;
   custom={x:MathUtils.clamp(point.x,-853,853),z:MathUtils.clamp(point.z,-777,777)};
   if(!$('town-stop').querySelector('[value=custom]'))$('town-stop').add(new Option('Map point','custom'));
  }else if(!towns.some(t=>t[0]===id))return;
  request++;enterOnLoad=false;
  $('town-stop').value=id;
  explore(quiet);townControls();savePlace();
  showPlace();onChange();invalidate();
  (homeSelected()&&city?entry:$('town-stop')).focus({preventScroll:true});
 }
 function homeAt(ray){
  if(!city||walker)return null;
  // Pick actual lot geometry, including carports and driveways. Skip hidden
  // surfaces and ignore the independently cloned prototypes at CF-17.
  for(const hit of ray.intersectObjects(homes,true)){
   let part=hit.object;
   while(part&&part.visible&&part.parent!==city.group)part=part.parent;
   const index=homes.indexOf(part);
   if(index<0||!part.visible)continue;
   return String(index);
  }
  return null;
 }
 function pick(ray){
  if(active!=='new-albany')return;
  const id=homeAt(ray);
  if(id===null)return;
  if(homeSelected()&&id===String(numHome()))enter();
  else visit(id);
 }
 function projectHomes(){
  if(pins.hidden)return;
  const rect=panel.getBoundingClientRect(),top=$('field-tabs').getBoundingClientRect().bottom;
  const occupied=[];
  for(const [i,b] of labels.entries()){
   anchor.set(0,i<2?4.7:7.6,0).applyMatrix4(homes[i].matrixWorld).project(camera);
   const x=(1+anchor.x)*innerWidth/2,y=(1-anchor.y)*innerHeight/2-12;
   b.hidden=anchor.z< -1||anchor.z>1||x<37||x>innerWidth-37||y<top+45||y>innerHeight||
     (x<rect.right+38&&x>rect.left-38&&y>rect.top)||
     occupied.some(([a,h])=>Math.abs(x-a)<78&&Math.abs(y-h)<48);
   if(!b.hidden){
    b.style.transform='translate('+Math.round(x)+'px,'+Math.round(y)+'px) translate(-50%,-100%)';
    occupied.push([x,y]);
   }
  }
 }
 controls.addEventListener('start',()=>{if(active==='new-albany')roamed=true;});
 function boundCamera(){
  if(!overview||active!=='new-albany'||!roamed||walker)return;
  const t=controls.target,p=camera.position;
  const x=MathUtils.clamp(t.x-OFFSET,-OFFSET-660,853),z=MathUtils.clamp(t.z,-777,777);
  const ground=overview.heightAt(x,z);
  const y=MathUtils.clamp(t.y,ground+.2,ground+45);
  p.x+=OFFSET+x-t.x;p.z+=z-t.z;p.y+=y-t.y;
  t.set(OFFSET+x,y,z);
  const floor=overview.heightAt(p.x-OFFSET,p.z)+1.4;
  if(p.y<floor){p.y=floor;camera.lookAt(t);}
 }

 if(towns.some(([id])=>id===place))$('town-stop').value=place;
 if(place==='custom'&&params.has('mapPoint')){
  const values=params.get('mapPoint').split(',').map(Number);
  const [x,z]=values;
  if(values.length===2&&Math.abs(x)<=853&&Math.abs(z)<=777){
   custom={x,z};
   $('town-stop').add(new Option('Map point','custom'));
   $('town-stop').value='custom';
  }
 }
 function calculate(){
  lastPhase=getPhase();
  state=districtPower({...options,phase:lastPhase},storage);
  displayKey=null;
 }
 calculate();
 function refresh(){
  calculate();onChange();invalidate();
 }
 function reset(){storage=initialStorage();refresh();}
 for(const key of controlKeys){
  const button=$(keyId(key));
  button.onclick=()=>{
   options[key]=!options[key];button.setAttribute('aria-pressed',String(options[key]));
   refresh();
  };
 }
 $('power-profile').onchange=e=>{options.profile=e.target.value;reset();};
 $('power-reset').onclick=()=>{
  options={profile:'campus'};$('power-profile').value='campus';
  for(const k of controlKeys)$(keyId(k)).setAttribute('aria-pressed','false');
  reset();
 };
 $('power-next').onclick=()=>{storage=state.next;refresh();};
 function aim(instant=false){
  if(!isDistrict(active)||walker)return;
  roamed=false;
  let position,target,offset=0;
  if(active==='grid'){
   ({position,target}=stop());
  }else{
   if(!overview)return;
   offset=OFFSET;
   if(location()[0]==='custom'&&custom){
    const {x,z}=custom,y=overview.heightAt(x,z);
    position=[x+28,y+85,z+74];target=[x,y+2,z];
   }else if(homeSelected()){
    const {x,z,rotation}=overview.lots[numHome()];
    const a=rotation+.46;
    position=[x+Math.sin(a)*23,10.8,z+Math.cos(a)*23];target=[x,2.4,z+1];
   }else{
    [,,position,target]=location();
   }
  }
  // Frame the full row of homes in the viewport left by the meter panel.
  const panel=$('field-panel').getBoundingClientRect();
  const viewWidth=innerWidth-(panel.right<innerWidth*.5?panel.right:0);
  const aspect=viewWidth/innerHeight;
  const street=active==='new-albany'&&location()[0]==='homes';
  const single=active==='new-albany'&&homeSelected();
  // Keep the crossing camera under the canopy on narrow screens.
  const crossing=active==='new-albany'&&['rose','street','square','west','library'].includes(location()[0]);
  const scale=crossing?1:street?Math.max(.92,1.62/aspect):single?Math.max(1,1.13/aspect):Math.max(1,.94/aspect);
  const look=[target[0]+offset,target[1],target[2]];
  const eye=look.map((v,i)=>v+(position[i]-target[i])*scale);
  region.travel(eye,look,{instant:instant||enterOnLoad||active==='grid'});
 }
 function prototypes(){
  homeTask??=import('./smart-homes.js').then(async mod=>{
   const designs=await mod.loadHomes();
   for(const model of designs)prepareGeometry(model);
   const centre=mod.placePrototype(scene,designs);
   if(centre){
    village=centre.parent;
    village.visible=nearYard;
    proxy.visible=!nearYard;
   }
   homes=designs;invalidate();return designs;
  }).catch(error=>{homeTask=null;throw error;});
  return homeTask;
 }
 function preload(){
  overviewTask??=Promise.all([import('./town-overview.js'),import('./region-link.js')]).then(([town,route])=>{
   const base=town.createTownOverview(invalidate);
   base.group.position.x=OFFSET;
   const connection=route.createRegionLink(base);
   prepareGeometry(base.group);prepareGeometry(connection.group);
   scene.add(base.group,connection.group);
   overview=base;link=connection;invalidate();
  }).catch(error=>{overviewTask=null;throw error;});
  return overviewTask;
 }
 function ensureCity(){
  cityTask??=Promise.all([import('./new-albany.js'),prototypes(),preload()]).then(async ([mod,designs])=>{
   const district=await mod.prepareNewAlbany(invalidate,overview);
   partitionTown(district.group);
   feeder=installFeeder(district.group,district.lots,designs);
   prepareGeometry(district.group);
   city=district;invalidate();
  }).catch(error=>{cityTask=null;loadError=true;throw error;});
  return cityTask;
 }
 async function showPlace(){
  const town=active==='new-albany',ticket=++visitId;
  loadError=false;
  if(!town)aim();
  if(!town&&(active!=='grid'||stop().id!=='yard'))return;
  townControls();onChange();
  try{
   if(town){
    roamed=false;
    if(!overview)await preload();
    if(ticket!==visitId)return;
    if(!roamed)aim();
    await ensureCity();
   }else await prototypes();
  }catch(error){
   loadError=true;console.warn('Neighborhood detail unavailable',error);
  }finally{
   if(ticket===visitId){
    townControls();onChange();invalidate();
    if(active==='new-albany'&&city&&enterOnLoad){enterOnLoad=false;enter();}
   }
  }
 }
 for(const id of ['grid-stop','town-stop','place-reset']){
  $(id)[id==='place-reset'?'onclick':'onchange']=()=>{
   if(id==='town-stop'){visit(location()[0],custom);return;}
   showPlace();onChange();invalidate();
  };
 }
 function select(kind,destination){
  visitId++;
  if(active==='new-albany'){enterOnLoad=false;leave();roamed=false;}
  const wasTown=active==='new-albany';
  active=kind;
  explore(false);townControls();
  if(wasTown||kind==='new-albany')savePlace();
  const visible=isDistrict(kind);
  $('field-panel').toggleAttribute('data-district',visible);
  $('power-controls').hidden=places.hidden=meter.hidden=!visible;
  $('grid-stop').hidden=kind!=='grid';$('town-stop').hidden=kind!=='new-albany';
  ledger.open=false;
  if(destination)visit(destination.id,destination.point,destination);
  else if(visible)showPlace();
 }
 function balance(){
  if(displayKey===state)return;
  displayKey=state;
  $('power-recharge').disabled=state.island;
  const s=state,h=s.homes;
  set($('scope-note'),(s.profile==='campus'?'35 facilities · 40.42 MW connected · 75% coincidence. CF-24 and CF-25 use estimated areas.':'Earlier v3 load study · 102.5 MW average, 24 MWdc solar, 40 MW / 160 MWh storage.')+
   ' Each step holds this lighting and load for 15 minutes. Simulated capacities and flows only.');
  const rows=[
   ['Campus demand',mw(s.load)],['Utility import',mw(s.grid)],['Helios solar',mw(s.solar)],
   ['Wind pilot',mw(s.windMW)],['Gas cogeneration',mw(s.chp)],['Bioelectricity',mw(s.bio)],
   ['Standby power',mw(s.backupMW)],[s.batteryMW<0?'Battery charge':'Battery discharge',mw(s.batteryMW)],
   ['Stored electricity',n(s.battery*s.capacityMWh)+' MWh'],['Unserved demand',mw(s.unservedMW)],
   ['Curtailed supply',mw(s.curtailedMW)],['Useful district heat',n(s.heat)+' MWth'],
   ['Ground loop savings',mw(s.geothermal)],['Residential solar',kw(h.pvKW)],
   ['Residential loads',kw(h.demandKW)],['Feeder losses',kw(h.feederLossKW)],
   [h.feederKW>=0?'Sent to homes':'Received from homes',kw(h.feederKW)],
   ['Unserved at homes',kw(h.unservedKW)],['Curtailed at homes',kw(h.curtailedKW)]
  ];
  $('power-rows').replaceChildren(...rows.map(([label,value])=>{
   const row=document.createElement('tr');
   for(const [tag,content] of [['th',label],['td',value]]){
    const cell=document.createElement(tag);cell.textContent=content;row.append(cell);
   }
   return row;
  }));
 }
 function readout(metric,telemetry){
  const s=state,h=s.homes,town=active==='new-albany';
  const d=town&&homeSelected()?h.dwellings[numHome()]:null;
  const soc=d?d.soc:town?h.dwellings.reduce((v,w)=>v+w.soc,0)/h.dwellings.length:s.battery;
  const text=(town?'Home':'Campus')+' storage '+pct(soc)+'  ·  '+(s.island?'Isolated':'Grid connected')+'  ·  '+(s.elapsedHours*60)+' min';
  set(meter.lastElementChild,text);
  meter.firstElementChild.style.background='linear-gradient(to right,#00d9b5 '+pct(soc)+',#354056 '+pct(soc)+')';
  balance();
  if(town){
   updateImpact(state,d?numHome():null);
   const flow=d?d.exchangeKW:h.feederKW,unserved=d?d.unservedKW:h.unservedKW;
   metric(0,'Rooftop PV',kw(d?d.pv:h.pvKW));metric(1,'Demand',kw(d?d.demand:h.demandKW));
   metric(2,unserved>0?'Unserved':Math.abs(flow)<.001?'Balanced':flow<0?'To campus':'From campus',kw(unserved||flow));
   if(loadError&&!city)return 'Neighborhood assets could not load. Select Recenter to retry.';
   if(!city)return 'Loading the town center, terrain and four proposed solar homes…';
   if(d)return 'Proposed '+n(d.solarKWp)+' kWp home · 13.5 kWh battery · '+
    (d.curtailedKW>0?kw(d.curtailedKW)+' curtailed.':Math.abs(d.batteryKW)<.001?'Battery idle.':kw(d.batteryKW)+(d.batteryKW<0?' charging.':' discharging.'));
   return location()[0]==='homes'?'Four proposed homes. Teal shows export to campus, gold shows supply to homes. The feeder is simulated.':'Simulated street activity on Franklin County terrain. Power readings cover the four proposed homes.';
  }
  const id=stop().id;
  metric(0,'Utility',mw(s.grid));metric(1,'Solar',mw(s.solar));
  metric(2,s.unservedMW?'Unserved':'Demand',mw(s.unservedMW||s.load));
  const focus={
   heat:['Reused heat',n(s.heat)+' MWth'],farm:['District heat',n(s.heat)+' MWth'],
   geothermal:['Avoided load',mw(s.geothermal)],chp:['Turbines',mw(s.chp)],bio:['Bioelectric',mw(s.bio)],
   storage:[s.batteryMW<0?'Charging':'Discharge',mw(s.batteryMW)],wind:['Wind pilot',mw(s.windMW)],backup:['Standby',mw(s.backupMW)],
   kinetic:['Local only',n(telemetry.watts)+' W'],yard:['Home PV',kw(h.dwellings[0].pv)],
  }[id];
  if(focus)metric(1,...focus);
  if(id==='yard'&&!homes)return loadError?'Prototype unavailable. Select Recenter to retry.':'Loading the Terra Axis prototype…';
  return stop().note;
 }
 return {
  select,readout,aim,visit,pick,boundCamera,projectHomes,preload,homeAt,
  get ready(){return !!overview;},
  get walking(){return !!walker;},
  get mapTarget(){return active==='new-albany'&&city?{x:controls.target.x-OFFSET,z:controls.target.z}:null;},
  get roamed(){return roamed;},
  get active(){return isDistrict(active);},
  get city(){return active==='new-albany'&&!!city;},
  get state(){return state;},
  update(t,dt){
   walker?.update(dt);
   if(getPhase()!==lastPhase){calculate();onChange();}
   if(proxy){
    const near=camera.position.distanceToSquared(yard.position)<(nearYard?245:210)**2;
    if(near!==nearYard){
     nearYard=near;
     if(village){
      village.visible=near;
      proxy.visible=!near;
      invalidate();
     }else if(near&&!homeTask){
      // A failed approach leaves the fallback intact. Only a new approach
      // or an explicit visit retries, never each frame.
      prototypes().catch(error=>console.warn('Terra Axis models unavailable',error));
     }
    }
   }
  },
  syncWorld(t,distance,mix,offsite){
   if(overview&&!cityTask&&!loadError&&controls.target.x>900&&distance<1500){
    ensureCity().catch(error=>console.warn('Town detail unavailable',error));
   }
   equipment.root.visible=!offsite;
   if(!offsite)equipment.update(t,state);
   (city??overview)?.update(t,camera.position,lastPhase,camera);
   link?.update(t,state,distance,mix);
   feeder?.(t,state,active==='new-albany'&&!walker&&distance<650&&(location()[0]==='homes'||homeSelected()));
  }
 };
}
