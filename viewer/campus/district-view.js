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
const location=()=>towns.find(s=>s[0]===$('town-stop').value);
const numHome=()=>Number($('town-stop').value);
const homeSelected=()=>Number.isInteger(numHome());
const isDistrict=k=>k==='grid'||k==='new-albany';

// Independent coordinate frames. Keep the proposal outside both the campus
// camera frustum and its shadow volume, with no implied campus parcel location.
const OFFSET=16000;
export function districtView({scene,camera,controls,infrastructure,getPhase,invalidate,onChange,prepareGeometry}){
 const equipment=createEnergyInfrastructure(infrastructure);
 scene.add(equipment.root);
 let active=null,city=null,loading=false,loadError=false,homes=null,homeTask,feeder;
 // Keep the five houses batched at campus scale. Approaching CF-17
 // requests the same asset as the energy view and the New Albany lots.
 const yard=scene.getObjectByName('CF-17');
 const proxy=yard?.getObjectByName('CF-17-court-placeholder');
 let village=null,nearYard=false;
 let storage=initialStorage(),options={profile:'campus'},state,lastPhase,displayKey;
 const places=$('grid-places'),ledger=$('power-ledger'),meter=$('flow-meter');
 $('grid-stop').replaceChildren(...ENERGY_STOPS.map(s=>new Option(s.title,s.id)));
 $('town-stop').replaceChildren(...towns.map(([id,name])=>new Option(name,id)));
 const place=new URLSearchParams(window.location.search).get('place');
 if(towns.some(([id])=>id===place))$('town-stop').value=place;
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
 function aim(){
  if(!isDistrict(active))return;
  let position,target,offset=0;
  if(active==='grid'){
   ({position,target}=stop());
  }else{
   if(!city)return;
   offset=OFFSET;
   if(homeSelected()){
    const {x,z,rotation}=city.lots[numHome()];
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
  controls.target.fromArray(target);camera.position.fromArray(position);
  camera.position.sub(controls.target).multiplyScalar(scale).add(controls.target);
  camera.position.x+=offset;controls.target.x+=offset;
  controls.update();invalidate();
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
 async function showPlace(){
  const town=active==='new-albany';
  if(city)city.group.visible=town;
  if(!town)aim();
  if(!town&&(active!=='grid'||stop().id!=='yard'))return;
  if(loading)return;
  loading=true;loadError=false;onChange();
  try{
   if(town&&!city){
    const [mod,designs]=await Promise.all([import('./new-albany.js'),prototypes()]);
    const district=await mod.createNewAlbany(invalidate);
    feeder=installFeeder(district.group,district.lots,designs);
    prepareGeometry(district.group);
    district.group.position.x+=OFFSET;
    district.group.visible=active==='new-albany';
    scene.add(district.group);city=district;
   }else if(!homes)await prototypes();
   if(active==='new-albany')aim();
  }catch(error){
   loadError=true;console.warn('Neighborhood detail unavailable',error);
  }finally{
   loading=false;onChange();invalidate();
   if(!town&&active==='new-albany'&&!city&&!loadError)showPlace();
  }
 }
 for(const id of ['grid-stop','town-stop','place-reset']){
  $(id)[id==='place-reset'?'onclick':'onchange']=()=>{
   showPlace();onChange();invalidate();
  };
 }
 function select(kind){
  active=kind;
  const visible=isDistrict(kind);
  $('field-panel').toggleAttribute('data-district',visible);
  $('power-controls').hidden=places.hidden=meter.hidden=!visible;
  $('grid-stop').hidden=kind!=='grid';$('town-stop').hidden=kind!=='new-albany';
  ledger.open=false;
  if(city)city.group.visible=kind==='new-albany';
  if(visible)showPlace();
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
  select,readout,aim,
  get active(){return isDistrict(active);},
  get city(){return active==='new-albany'&&!!city;},
  get state(){return state;},
  update(t){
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
   equipment.update(t,state);
   if(city?.group.visible){
    city.update(t,camera.position,lastPhase);
    feeder(t,state,location()[0]==='homes'||homeSelected());
   }
  }
 };
}
