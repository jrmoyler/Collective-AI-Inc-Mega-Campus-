import {createRegionCamera} from './campus/region-camera.js';
import {bindRegionUI} from './campus/region-ui.js';
import './campus/region-ui.css';
import {createCampusLOD} from './campus/region-campus-lod.js';
import './campus/home-walk.css';
import {bindTownMap,addTownInset} from './campus/town-map.js';
import {bindFieldViews} from './campus/field-views.js';
import {navigationProfile,shadowRefresh} from './campus/navigation-profile.js';
import {loadInterior} from './campus/load-interior.js';
import {bindVisitorAtlas} from './campus/visitor-atlas.js';
import {xp,bindExperience,shotFor,pickFacility,showSelection,syncUrl,GROUND_SHOT} from './campus/experience-controller.js';
import {planFlight,flightDuration,obstaclesFrom} from './campus/experience-camera.js';
import {createArrivalCourts} from './campus/arrival-courts.js';
// @ts-nocheck
import {createFrameLoop,withRendererState,disposeSceneResources} from './campus/render-lifecycle.js';
import {exteriorPixelRatio,renderProfile} from './campus/quality.js';
import {createAcceptancePanel} from './campus/acceptance-panel.js';
import {createPerformanceReport} from './campus/performance-report.js';
import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Sky} from 'three/addons/objects/Sky.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {FXAAPass} from 'three/addons/postprocessing/FXAAPass.js';
import {animate} from 'animejs';
import {renderDirectory,levelCode} from './campus/wayfinding.js';
import {FACILITIES,DISTRICTS,SPIRES,LAKES} from './campus/data.js';
import {createFacility} from './campus/buildings.js';
import {configureFacilityDetails} from './campus/facility-details.js';
import {createSunShadowFitter,setShadowMapSize} from './campus/sun-shadows.js';
import {getPostprocessingSamples,validatePostprocessingTargets,disablePostprocessingMSAA,validateRenderTargets} from './campus/postprocessing-capabilities.js';
import {createLandscape,createInfrastructure} from './campus/landscape.js';
import {createFleets} from './campus/fleets.js';
import {beginFleetPreload} from './campus/fleet-models.js';
import {createStreetFurniture} from './campus/street-furniture.js';
import {setDuskMaterials,applyDepthConvention} from './campus/geometry.js';
import {createDepthRange,skyDepthVertexShader} from './campus/depth-precision.js';
import {createCampusMap,createPlanViewer} from './campus/plans.js';
import {installAerialPerspective,atmospherePreset,solarPreset,SOLAR_ORDER} from './campus/render-atmosphere.js';
import {createGradePass,gradePreset} from './campus/post-grade.js';
import {bindInteriorMinimap} from './campus/interior-minimap.js';

const $=s=>document.querySelector(s);const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;let renderer,scene,camera,controls,composer,landscape,infrastructure,fleets,streetFurniture,interior=null,selected=null,flight=null,flyover=false,showLabels=true,entering=false,clock=0;
let field,region,regionUI,exteriorDirty=true;
function invalidateExterior(){exteriorDirty=true;}
let quality='balanced',solarMode='day';const performanceReport=createPerformanceReport({metadata:()=>({build:__CAMPUS_BUILD__,userAgent:navigator.userAgent,viewport:[innerWidth,innerHeight],devicePixelRatio})});let acceptancePanel=null,pendingReadyEvent=null;
const buildings=[],markers=[];const coarse=matchMedia('(pointer: coarse)').matches;
const travelKey='campus.quick-travel';
let override;
try{override=localStorage.getItem(travelKey);}catch{/* blocked storage */}
let {mobile,quickTravel}=navigationProfile({coarse,width:innerWidth,height:innerHeight,override,reduced});
let sun,hemi,rim,sky,bloom,ambient,prismFill=null,aetherFill=null;let graphicsReady=false;
let minimap={setFloor(){},setPose(){},setActiveRoom(){}};
const planViewer=createPlanViewer({
 onEnterRoom:async(f,level,roomIndex)=>{
  if(!graphicsReady)return;
  if(selected?.id!==f.id||arrivalFloor!==level)select(f.id,level);
  if(interior){
   if(interior.getFloor()!==level)interior.setFloor(level);
   interior.visit(roomIndex);
   $('#interior-canvas')?.focus();
  }else{
   await enter(roomIndex);
  }
 },
});
// ?legacyDepth reproduces the previous fixed 0.5 m / 24-bit depth setup for A/B review on devices.
const legacyDepth=typeof location!=='undefined'&&new URLSearchParams(location.search).has('legacyDepth');
let reversedDepth=false;const depthRange=createDepthRange();
let booted=false,frameLoop=null,tourRequest=0,resizeHandler=null,graphicsGeneration=0;
let statusTimer;
function message(text){clearTimeout(statusTimer);const el=$('#status');if(el)el.textContent=text;}
function sheet(){document.body.classList.toggle('sheet-open',!$('#detail')?.hidden||!$('#directory')?.hidden);}
function closeDirectory(){if($('#directory'))$('#directory').hidden=true;$('#directory-toggle')?.setAttribute('aria-expanded','false');sheet();}
let arrivalFloor=0, arrivalRoom=null, updateTrip=()=>{};
function updateDirectory(){
 const list=$('#facility-list');
 if(!list)return;
 renderDirectory({list,count:$('#directory-count'),reset:$('#reset-search'),facilities:FACILITIES,
  districts:DISTRICTS,query:$('#search').value,district:Number($('#district').value),select});
}
function chooseFloor(level,room=null){
 arrivalRoom=room;
 const destination=$('#destination-room');
 destination.replaceChildren(new Option('Arrival corridor',''),...selected.program[level].split(';').map((name,i)=>new Option(name,i)));
 destination.value=room??'';
 arrivalFloor=level;
 if($('#destination-floor'))$('#destination-floor').value=String(level);

 syncUrl();
}
function setView(id){
 xp.view=id;
 const touring=!!xp.tour?.state.active;
 document.body.classList.toggle('touring',touring);
 for(const control of ['aerial','north','ground','tour']){
  const button=$('#'+control),on=control==='tour'?touring:control===id;
  button?.classList.toggle('active',on);
  button?.setAttribute('aria-pressed',String(on));
 }
 syncUrl();
}
function setLayers(open){
 if($('#layers'))$('#layers').hidden=!open;
 $('#layers-toggle')?.setAttribute('aria-expanded',String(open));
}
function select(id,level=0,{fromTour=false,sheet:openSheet=true,room=null}={}){
 if(entering)exit();
 const f=FACILITIES.find(facility=>facility.id===id);
 if(!f)return;
 if(!fromTour)xp.tour?.stop();
 xp.dismissWelcome?.();
 region?.cancel();field?.stop(false);
 selected=f;invalidateExterior();
 updateTrip(id);
 setLayers(false);
 document.body.classList.add('exploring');
 if($('#detail')&&(openSheet||innerWidth>760))$('#detail').hidden=false;
 if(mobile)closeDirectory();
 sheet();
 if($('#facility-key'))$('#facility-key').textContent=f.key;
 if($('#facility-name'))$('#facility-name').textContent=f.name;
 if($('#facility-district'))$('#facility-district').textContent=DISTRICTS[f.district];
 if($('#facility-area'))$('#facility-area').textContent=f.design_area.toLocaleString();
 if($('#facility-floors'))$('#facility-floors').textContent=f.levels;
 const floors=$('#destination-floor');
 if(floors)floors.replaceChildren(...f.program.map((_,i)=>{
  const option=document.createElement('option');
  option.textContent=levelCode(f,i);
  option.value=String(i);
  return option;
 }));
 chooseFloor(level,room);
 if($('#area-note'))$('#area-note').textContent=f.assumedArea?'Area is a design-package assumption; original allowance remains unresolved.':'Program and floor count from the supplied schematic design package.';
 markers.forEach(({el,f})=>el.classList.toggle('selected',f.id===id));
 if(!fromTour){
  $('#facility-name')?.focus({preventScroll:true});
  // Reuse the same module and request cache on entry. Respect data saver.
  if(graphicsReady&&!interior&&!navigator.connection?.saveData)loadInterior().catch(()=>{});
 }
 showSelection(xp.api,f);xp.sound?.cue();syncUrl();
 message(graphicsReady?`${f.key} ${f.name} selected · exterior or interior tour available`:`${f.key} ${f.name} selected · schematic floor plans available`);
 statusTimer=setTimeout(()=>message(''),3500);
}
// Only a deliberate tap on the scene or a marker reframes the view. Directory
// search and shared room links can enter the interior without an extra flight.
function selectFromScene(id){
 select(id);
 if(coarse&&quickTravel&&graphicsReady)focus();
}
function aerialPosition(){
 const zoom=Math.min(1.6,Math.max(1,1.52/(innerWidth/innerHeight)));
 return [40,680*zoom,70+900*zoom];
}
function moveCamera(position,target,view=null,{onComplete=null}={}){
 if(!graphicsReady)return;if(entering)exit();
 region?.cancel();field?.stop(false);
 if(view!=='tour')xp.tour?.stop();
 document.body.classList.add('exploring');flight?.pause();flight=null;flyover=false;setView(view);
 // Arc over intervening roofs; the look-at point leads so the destination resolves early.
 const from=camera.position.toArray(),fromTarget=controls.target.toArray();
 const duration=flightDuration(from,position,fromTarget,target,{reduced,quickTravel});
 if(!duration){
  // Flush residual orbit damping before an instant reposition.
  const damping=controls.enableDamping;
  controls.enableDamping=false;controls.update();controls.enableDamping=damping;
  camera.position.fromArray(position);controls.target.fromArray(target);
  controls.update();invalidateExterior();onComplete?.();return;
 }
 const path=planFlight({from,to:position,fromTarget,toTarget:target,obstacles:obstaclesFrom(FACILITIES,facilityHeight)});
 const apply=t=>{const p=path.sample(t);camera.position.fromArray(p.position);controls.target.fromArray(p.target);controls.update();invalidateExterior();};
 const state={t:0};
 flight=animate(state,{t:1,duration,ease:'inOutCubic',onUpdate:()=>apply(state.t),onComplete:()=>{flight=null;onComplete?.();}});
}
function facilityHeight(f){return buildings.find(group=>group.userData.facility===f.id)?.userData.envelopeHeight??f.h;}
function focus({view=null,shot:overrides={},onComplete=null}={}){if(!selected||!graphicsReady)return;const shot=shotFor(xp.api,selected,overrides);if(shot)moveCamera(shot.position,shot.target,view,{onComplete});}
function disposePostprocessing(){
 if(!composer)return;
 const disposing=composer;composer=null;bloom=null;
 if(scene)applyDepthConvention(scene,reversedDepth,false);
 try{renderer?.setRenderTarget(null);}catch(error){console.warn('Render target cleanup failed',error);}
 for(const pass of disposing.passes)try{pass.dispose?.();}catch(error){console.warn('Render pass cleanup failed',error);}
 try{disposing.dispose();}catch(error){console.warn('Composer cleanup failed',error);}
}
function checkPostprocessing(){
 if(!composer||!renderer||renderer.getContext().isContextLost())return;
 try{
  const samples=getPostprocessingSamples(renderer,4,{floatDepth:reversedDepth});
  if(samples===null)throw new Error('HDR effects targets are unavailable');
  for(const target of [composer.renderTarget1,composer.renderTarget2])if(target.samples!==samples){target.samples=samples;target.dispose();}
  try{validatePostprocessingTargets(renderer,composer);}
  catch(error){if(!disablePostprocessingMSAA(composer))throw error;validatePostprocessingTargets(renderer,composer);}
 }catch(error){console.warn('Effects framebuffer unavailable; using base rendering',error);disposePostprocessing();message('Effects unavailable · base 3D rendering active');}
}
function failGraphics(error){
 field?.stop();field=null;
 performanceReport.event('graphics-failed',{message:String(error?.message||error)});performanceReport.pause('graphics-failed');
 console.error(error);graphicsGeneration++;graphicsReady=false;planViewer.setTourAvailable(false);frameLoop?.stop();flight?.pause();flyover=false;
 try{exit();}catch(cleanupError){console.warn('Interior cleanup failed',cleanupError);interior=null;if($('#interior'))$('#interior').hidden=true;}
 disposePostprocessing();
 for(const resource of [controls,environmentTarget])try{resource?.dispose();}catch(cleanupError){console.warn('Graphics cleanup failed',cleanupError);}
 environmentTarget=null;controls=null;
 const cleanup=disposeSceneResources(scene);if(cleanup.errors.length)console.warn('Some scene resources failed to dispose',cleanup.errors);
 scene=null;landscape=null;infrastructure=null;fleets=null;streetFurniture=null;sky=null;sun=null;hemi=null;rim=null;ambient=null;prismFill=null;aetherFill=null;camera=null;flight=null;buildings.length=0;
 for(const {el} of markers)el.remove();markers.length=0;
 if(resizeHandler)window.removeEventListener('resize',resizeHandler);
 try{renderer?.dispose();}catch(cleanupError){console.warn('Renderer cleanup failed',cleanupError);}renderer=null;
 xp.tour?.stop();
 xp.dismissWelcome?.(false);
 setLayers(false);
 createCampusMap($('#app'),select);
 addTownInset($('#map-fallback'));
 $('#retry-graphics').hidden=false;
 reveal();
 for(const id of ['toolbar','scene-caption','hint','focus','markers'])if($('#'+id))$('#'+id).hidden=true;
 if($('#enter')){$('#enter').disabled=true;$('#enter').textContent='3D tour unavailable';}
 message('Schematic view · 3D graphics unavailable');
}
function renderFailure(error){
 // A postprocessing failure must not take a functioning base renderer down.
 if(composer){console.error(error);disposePostprocessing();message('Effects unavailable · base 3D rendering active');frameLoop?.start();}
 else failGraphics(error);
}
function createAtmosphere(){
 const dome=new Sky();dome.name='physical-daylight-atmosphere';dome.scale.setScalar(8000);
 // Draw first and stay on the far plane under either depth convention.
 dome.material.vertexShader=skyDepthVertexShader(dome.material.vertexShader);dome.renderOrder=-1;dome.frustumCulled=false;
 const u=dome.material.uniforms;
 u.turbidity.value=1.6;u.rayleigh.value=1.8;u.mieCoefficient.value=.0025;u.mieDirectionalG.value=.78;
 u.cloudCoverage.value=.25;u.cloudDensity.value=.22;u.cloudElevation.value=.42;
 return dome;
}
function createEnvGroundTexture(baseHex){
 const S=64,data=new Uint8Array(S*S*4),base=new T.Color(baseHex);
 const br=Math.round(base.r*255),bg=Math.round(base.g*255),bb=Math.round(base.b*255);
 for(let y=0;y<S;y++)for(let x=0;x<S;x++){
  const dx=(x+.5)/S*2-1,dz=(y+.5)/S*2-1,r=Math.hypot(dx,dz),ang=Math.atan2(dz,dx);
  const stone=Math.abs(Math.sin(r*14))<.16?.14:0;
  const pond=r>.18&&r<.38&&Math.sin(ang*3+.8)>.45?.18:0;
  const canopy=.88+.22*Math.sin(dx*9+dz*7)*Math.cos(dx*5-dz*11);
  const o=(y*S+x)*4;
  data[o]=Math.min(255,Math.round((br*canopy*(1-pond)+br*1.28*stone+br*.65*pond)));
  data[o+1]=Math.min(255,Math.round((bg*canopy*(1-pond)+bg*1.22*stone+bg*.85*pond)));
  data[o+2]=Math.min(255,Math.round((bb*canopy*(1-pond)+bb*1.12*stone+bb*1.12*pond)));
  data[o+3]=255;
 }
 const tex=new T.DataTexture(data,S,S);
 tex.colorSpace=T.SRGBColorSpace;tex.needsUpdate=true;
 return tex;
}
let environmentTarget=null;
function setSolar(mode){
 invalidateExterior();
 const solar=solarPreset(mode),air=atmospherePreset(solar.id);
 solarMode=solar.id;
 if($('#solar-mode'))$('#solar-mode').value=solar.id;
 if($('#day')){
  $('#day').setAttribute('aria-pressed',String(solar.id==='day'));
  $('#day').textContent=solar.id==='day'?'Daylight':solar.label;
 }
 interior?.setSolarMode?.(solar.id);
 if(!sky||!sun||!hemi||!rim)return solar.label;
 const direction=new T.Vector3().setFromSphericalCoords(1,T.MathUtils.degToRad(solar.polar),T.MathUtils.degToRad(solar.azimuth));
 sun.userData.direction=direction;
 sun.position.copy(direction).multiplyScalar(1400);
 sky.material.uniforms.sunPosition.value.copy(direction);
 sky.material.uniforms.turbidity.value=solar.turbidity;
 sky.material.uniforms.rayleigh.value=solar.rayleigh;
 sky.material.uniforms.mieCoefficient.value=solar.mie;
 hemi.intensity=solar.hemiIntensity;hemi.color.set(solar.hemiSky);hemi.groundColor.set(solar.hemiGround);
 sun.intensity=solar.sunIntensity;sun.color.set(solar.sunColor);
 rim.intensity=solar.rimIntensity;rim.color.set(solar.rimColor);
 if(prismFill)prismFill.intensity=1800*(.06+.94*solar.duskLevel);
 if(aetherFill)aetherFill.intensity=1400*(.06+.94*solar.duskLevel);
 scene.background.set(solar.bgColor);scene.fog.color.set(air.fogColor);
 scene.fog.near=air.fogNear;scene.fog.far=air.fogFar;
 setDuskMaterials(solar.duskLevel);
 streetFurniture?.userData.setDusk?.(solar.duskLevel>.5);
 fleets?.setDusk?.(solar.duskLevel);
 landscape?.setSolar?.(direction,solar.sunColor);
 if(bloom){bloom.enabled=solar.bloomStrength>0;bloom.strength=solar.bloomStrength;bloom.radius=.3;bloom.threshold=1.08;}
 composer?.grade?.setPreset(gradePreset(solar.id));
 renderer.toneMappingExposure=air.exposure;
 if(ambient)ambient.intensity=solar.duskLevel>.5?.03:.04;
 if(getPostprocessingSamples(renderer)===null){scene.environment=null;environmentTarget?.dispose();environmentTarget=null;return solar.label;}
 let pmrem,envSky,envGround,envGroundTex,next;
 try{
  pmrem=new T.PMREMGenerator(renderer);const envScene=new T.Scene();envSky=sky.clone();
  envSky.material=sky.material.clone();envSky.material.uniforms.showSunDisc.value=false;
  envSky.position.set(0,0,0);envScene.add(envSky);
  // Lower hemisphere: multi-zone lawn, stone promenade and pond albedo so glass
  // and clearcoat vehicles reflect structured campus ground below the horizon.
  envGroundTex=createEnvGroundTexture(air.envGround);
  envGround=new T.Mesh(new T.CircleGeometry(7000,48),new T.MeshBasicMaterial({map:envGroundTex,side:T.DoubleSide,fog:false,toneMapped:false}));
  envGround.rotation.x=-Math.PI/2;envGround.position.y=-2;envScene.add(envGround);
  next=withRendererState(renderer,()=>pmrem.fromScene(envScene,.04,.1,10000));validateRenderTargets(renderer,[next]);scene.environment=next.texture;
  environmentTarget?.dispose();environmentTarget=next;
  scene.environmentIntensity=air.environmentIntensity;
 }catch(e){if(next!==environmentTarget)next?.dispose();console.warn('Atmosphere reflections unavailable',e);}
 finally{pmrem?.dispose();if(envSky?.material!==sky.material)envSky?.material.dispose();envGroundTex?.dispose();envGround?.geometry.dispose();envGround?.material.dispose();}
 return solar.label;
}
function setDay(day){setSolar(day?'day':'dusk');}
function cycleSolar(){
 const idx=SOLAR_ORDER.indexOf(solarMode);
 return setSolar(SOLAR_ORDER[(idx+1)%SOLAR_ORDER.length]);
}
async function enter(initialRoom=null){
 field?.stop();
 if(!graphicsReady)return;if(!selected||entering||interior)return;
 entering=true;if($('#enter')){$('#enter').disabled=true;$('#enter').textContent='Opening interior…';}
 const f=selected,request=++tourRequest;
 performanceReport.pause('tour-load');performanceReport.event('tour-request',{facility:f.key});
 try{
  const {createInterior}=await loadInterior();
  if(request!==tourRequest||!graphicsReady)return;
  flight?.pause();flyover=false;setView(null);
  $('#interior').hidden=false;setCampusInert(true);
  $('#inside-key').textContent=f.key;$('#inside-name').textContent=f.name;
  $('#floor-select').replaceChildren();
  for(let i=0;i<f.levels;i++){
   const option=document.createElement('option');option.value=i;
   option.textContent=f.id===3?`B${i+1}`:`L${String(i+1).padStart(2,'0')}`;
   $('#floor-select').append(option);
  }
  const setRoomButtonsActive=activeIdx=>{
   document.querySelectorAll('#room-list button').forEach((btn,i)=>{
    if(i===activeIdx)btn.setAttribute('aria-current','location');
    else btn.removeAttribute('aria-current');
   });
  };
  interior=createInterior($('#interior-canvas'),f,{
   initialFloor:arrivalFloor,reduced,quality,solarMode,quickTravel,
   onError:error=>{performanceReport.event('interior-error',{message:String(error.message)});exit();message('Interior graphics stopped. You can reopen the tour.');console.error(error);},
   onLifecycle:(type,detail)=>{performanceReport.event(type,detail);if(type==='floor-request'||type==='interior-context-lost')performanceReport.pause(type);},
   onFrame:sample=>{performanceReport.record({...sample,quality});acceptancePanel?.frame($('#interior-canvas'),sample);},
   onPose:pose=>{
    minimap.setPose(pose);
    if(xp.sound?.enabled){
     xp.sound.updateScene({interior:true,roomKind:pose.roomKind});
     if(pose.moving)xp.sound.step();
    }
   },
   onInspect:({fixture,roomName})=>{
    if(!fixture)return;
    if($('#room-detail'))$('#room-detail').textContent=`Inspecting: ${fixture}${roomName?' · '+roomName:''}`;
    xp.sound?.cue(784);
   },
   onRoom:(name,roomIdx=-1,meta=null)=>{
    arrivalRoom=roomIdx<0?null:roomIdx;
    $('#destination-room').value=arrivalRoom??'';
    syncUrl();
    $('#room-status').textContent=name;
    minimap.setActiveRoom(roomIdx);
    setRoomButtonsActive(roomIdx);
    if($('#room-detail')){
     if(meta)$('#room-detail').textContent=`Zone ${String(roomIdx+1).padStart(2,'0')} · ${(meta.w/.3048).toFixed(0)} × ${(meta.d/.3048).toFixed(0)} ft · ${meta.height.toFixed(1)} m clear height`;
     else $('#room-detail').textContent='6 programmed zones · keys 1–6 visit rooms';
    }
   },
   onFloor:(l,rooms,layout)=>{
    chooseFloor(l);$('#floor-select').value=l;
    if(layout)minimap.setFloor(layout);
    showRoomNavigation(!mobile);
    $('#room-list').replaceChildren();
    rooms.forEach((r,i)=>{
     const button=document.createElement('button');
     button.textContent=`${i+1}. ${r.name}`;
     button.onclick=()=>{interior?.visit(i);if(mobile)showRoomNavigation(false);};
     $('#room-list').append(button);
    });
   },
  });
  if(Number.isInteger(initialRoom)&&initialRoom>=0)interior?.visit(initialRoom);
  $('#interior-canvas').focus();message('');
 }catch(e){
  if(request!==tourRequest)return;
  console.error(e);exit();
  message('Interior could not open. Please try again.');
 }finally{
  if(request===tourRequest){entering=false;if($('#enter')){$('#enter').disabled=false;$('#enter').textContent='Explore inside';}}
 }
}
function setCampusInert(active){
 for(const panel of document.querySelectorAll('body > header, #app, #directory, #detail, #layers, #toolbar, #markers, #field-tabs, #field-panel')){
  panel.inert=active;
 }
}
function exit(){invalidateExterior();setCampusInert(false);if(interior||entering){performanceReport.event('tour-exit',{facility:selected?.key});performanceReport.pause('tour-exit');}tourRequest++;entering=false;if($('#enter')){$('#enter').disabled=!graphicsReady;$('#enter').textContent='Explore inside';}interior?.dispose();interior=null;if($('#interior'))$('#interior').hidden=true;if(graphicsReady){renderer?.setSize(innerWidth,innerHeight);composer?.setSize(innerWidth,innerHeight);checkPostprocessing();}$('#enter')?.focus();}
function showRoomNavigation(open){
 $('#room-list').hidden=!open;
 $('#interior-minimap').hidden=!open;
 $('#rooms-toggle').setAttribute('aria-expanded',String(open));
}
function bind(){
 for(const id of ['directory-toggle','atlas-open','layers-toggle','tour']){
  $('#'+id)?.addEventListener('click',()=>field?.stop());
 }
 const switches=document.querySelectorAll('[data-quick-travel]');
 for(const toggle of switches){
  toggle.checked=quickTravel;
  toggle.disabled=reduced;
  if(reduced)toggle.parentElement.title='Quick travel follows your reduced motion preference.';
  toggle.onchange=()=>{
   quickTravel=toggle.checked;
   for(const control of switches)control.checked=quickTravel;
   try{localStorage.setItem(travelKey,quickTravel?'on':'off');}catch{/* session only */}
   interior?.setQuickTravel(quickTravel);
   if(quickTravel)flight?.complete();
  };
 }

 for(const id of ['toolbar','directory-toggle','atlas-open']){
  $('#'+id)?.addEventListener('click',()=>{
   xp.dismissWelcome?.();
   document.body.classList.add('exploring');
  },true);
 }
 $('#destination-room').onchange=e=>{if(entering)exit();arrivalRoom=e.target.value===''?null:Number(e.target.value);syncUrl();};
 $('#retry-graphics').onclick=()=>location.reload();
 minimap=bindInteriorMinimap($('#interior-minimap'),{onVisit:index=>interior?.visit(index)});
 bindExperience({cancelFlight:()=>{flight?.pause();flight=null;},select,chooseFloor,setView,moveCamera,focus:options=>focus(options),reduced,mobile,facilityHeight,invalidate:invalidateExterior,cycleSolar,
  get selected(){return selected;},get arrivalFloor(){return arrivalFloor;},get arrivalRoom(){return arrivalRoom;},get graphicsReady(){return graphicsReady;},get busy(){return !!(interior||entering||field?.district.walking||$('#town-map')?.open);},
  get camera(){return camera;},get scene(){return scene;},get buildings(){return field?.exploring?[]:buildings;},get reversedDepth(){return reversedDepth;},get trees(){return landscape?.trees;}});
 updateTrip=bindVisitorAtlas((id,floor)=>{
  if(entering)exit();
  closeDirectory();select(id,floor);
  focus({view:'ground',shot:GROUND_SHOT});
 });
 bindTownMap({
  onCampus:()=>region?.campus(),
  getPower:()=>field?.power,
  getTarget:()=>field?.district.mapTarget,
  visit(place,point){
   if(!graphicsReady||!field)return;
   field.start('new-albany',{id:place,point,explore:true});
  }
 });
 // Panel-only actions need no new WebGL frame when motion is reduced.
 for(const id of ['labels','energy-layer','mesh-layer','fleet-layer']){
  $('#'+id)?.addEventListener('click',invalidateExterior);
 }
 acceptancePanel=createAcceptancePanel({report:performanceReport,getCanvas:()=>interior?.getCanvas()||renderer?.domElement});
 document.addEventListener('visibilitychange',()=>performanceReport.pause(document.hidden?'hidden':'visible'));
 performanceReport.event('startup-begin');
 const setQuality=value=>{invalidateExterior();performanceReport.pause('quality-change');performanceReport.event('quality-change',{quality:value});quality=value;document.querySelectorAll('[data-quality]').forEach(s=>s.value=value);renderer?.setPixelRatio(exteriorPixelRatio(devicePixelRatio,value,mobile));renderer?.setSize(innerWidth,innerHeight);composer?.setPixelRatio(renderer.getPixelRatio());composer?.setSize(innerWidth,innerHeight);checkPostprocessing();interior?.setQuality(value);};
 document.querySelectorAll('[data-quality]').forEach(s=>s.onchange=e=>setQuality(e.target.value));
 if($('#solar-mode'))$('#solar-mode').onchange=e=>{const label=setSolar(e.target.value);xp.announce?.(label);};
 if($('#rooms-toggle'))$('#rooms-toggle').onclick=()=>{showRoomNavigation($('#room-list').hidden);};
 if($('#performance-report'))$('#performance-report').onclick=()=>{if(performanceReport.active){const report=performanceReport.finish();$('#performance-report').textContent='Record device performance';message(report.segments.length?'Device report downloaded.':'No rendered frames recorded.');}else{performanceReport.start();$('#performance-report').textContent='Finish & download report';message('Recording locally · explore the campus and interiors, then finish in Systems.');}};
 const dist=$('#district');if(dist){dist.replaceChildren();DISTRICTS.forEach((name,i)=>{const option=document.createElement('option');option.value=i;option.textContent=name;dist.append(option);});}
 updateDirectory();if($('#search'))$('#search').oninput=updateDirectory;if(dist)dist.onchange=updateDirectory;
 if($('#reset-search'))$('#reset-search').onclick=()=>{
  $('#search').value='';dist.value='0';updateDirectory();$('#search').focus();
 };
 if($('#destination-floor'))$('#destination-floor').onchange=e=>{if(entering)exit();chooseFloor(Number(e.target.value));};
 if($('#directory-toggle'))$('#directory-toggle').onclick=()=>{setLayers(false);const open=$('#directory').hidden;if(open&&entering)exit();$('#directory').hidden=!open;$('#directory-toggle').setAttribute('aria-expanded',String(open));if(open&&mobile&&$('#detail'))$('#detail').hidden=true;sheet();if(open&&!coarse)$('#search')?.focus();};
 if($('#directory-close'))$('#directory-close').onclick=()=>{closeDirectory();$('#directory-toggle').focus();};if($('#detail-close'))$('#detail-close').onclick=()=>{if(entering)exit();$('#detail').hidden=true;sheet();$('#directory-toggle')?.focus();};
 if($('#focus'))$('#focus').onclick=()=>focus();
 if($('#view-plan'))$('#view-plan').onclick=()=>{if(entering)exit();if(selected)planViewer.open(selected,arrivalFloor,arrivalRoom);};
 if($('#interior-plan'))$('#interior-plan').onclick=()=>{if(selected)planViewer.open(selected,interior?.getFloor?.()??arrivalFloor,arrivalRoom);};
 if($('#enter'))$('#enter').onclick=()=>enter(arrivalRoom);
 if($('#exit-interior'))$('#exit-interior').onclick=exit;
 if($('#floor-select'))$('#floor-select').onchange=e=>interior?.setFloor(Number(e.target.value));
 if($('#aerial'))$('#aerial').onclick=()=>moveCamera(aerialPosition(),[0,10,70],'aerial');if($('#north'))$('#north').onclick=()=>moveCamera([-80,620,-980],[20,20,-40],'north');if($('#ground'))$('#ground').onclick=()=>{if(selected&&!$('#detail')?.hidden)focus({view:'ground',shot:GROUND_SHOT});else moveCamera([-280,8,285],[-130,25,110],'ground');};
 // #tour starts the curated guided tour (experience-controller); the old orbit flyover is retired.
 if($('#day'))$('#day').onclick=()=>setSolar(solarMode==='day'?'dusk':'day');
 if($('#layers-toggle'))$('#layers-toggle').onclick=()=>{const open=$('#layers').hidden;if(open){closeDirectory();if($('#detail'))$('#detail').hidden=true;sheet();}setLayers(open);};
 if($('#labels'))$('#labels').onclick=()=>{showLabels=!showLabels;$('#labels').setAttribute('aria-pressed',String(showLabels));if($('#markers'))$('#markers').hidden=!showLabels;};
 if($('#mesh-layer'))$('#mesh-layer').onchange=e=>infrastructure?.setNetwork(e.target.checked);
 if($('#energy-layer'))$('#energy-layer').onchange=e=>infrastructure?.setEnergy(e.target.checked);
 if($('#fleet-layer'))$('#fleet-layer').onchange=e=>{if(fleets)fleets.root.visible=e.target.checked;};
 document.querySelectorAll('[data-move]').forEach(b=>{b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);interior?.hold(b.dataset.move,true);};for(const event of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(event,()=>interior?.hold(b.dataset.move,false));});
 window.addEventListener('blur',()=>{document.querySelectorAll('[data-move]').forEach(b=>interior?.hold(b.dataset.move,false));});
 window.addEventListener('keydown',e=>{if(e.key!=='Escape'||field?.district.walking||$('#town-map')?.open||$('#plan-dialog')?.open||$('#visitor-atlas')?.open||$('#shortcut-help')?.open)return;
  if(field?.active){field.stop();return;}
  if(interior||entering){exit();return;}
  if(xp.tour?.state.active){xp.tour.stop();$('#tour')?.focus();return;}
  if($('#welcome')&&!$('#welcome').hidden){xp.dismissWelcome?.();$('#directory-toggle')?.focus();return;}
  if($('#layers')&&!$('#layers').hidden){setLayers(false);$('#layers-toggle')?.focus();return;}
  if($('#detail')&&!$('#detail').hidden){$('#detail').hidden=true;sheet();($('#directory')?.hidden?$('#directory-toggle'):$('#search'))?.focus();return;}
  if($('#directory')&&!$('#directory').hidden){closeDirectory();$('#directory-toggle')?.focus();}});
}
function attachCanvas(){
 const app=document.getElementById('app');
 if(app&&renderer&&renderer.domElement.parentNode!==app)app.append(renderer.domElement);
}
function reveal(){
 document.body.classList.add('campus-ready');
 const loading=document.getElementById('loading');
 if(loading)loading.hidden=true;
}
const yieldFrame=()=>new Promise(r=>requestAnimationFrame(()=>r()));
async function boot(){
 const app=document.getElementById('app');
 if(!app)return;
 if(booted){
  attachCanvas();
  if(graphicsReady)reveal();
  return;
 }
 booted=true;
 try{
 bind();
 const canvas=document.createElement('canvas');canvas.addEventListener('webglcontextcreationerror',event=>performanceReport.event('context-creation-error',{message:event.statusMessage}));
 // Reversed float depth removes the metre-scale depth steps that made layered
 // facades, copings and bands z-fight at the ~1.2 km aerial distance.
 renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',preserveDrawingBuffer:false,alpha:false,reversedDepthBuffer:!legacyDepth});reversedDepth=renderer.capabilities.reversedDepthBuffer===true;renderer.debug.onShaderError=(gl,program)=>{throw new Error('WebGL shader compilation failed: '+gl.getProgramInfoLog(program));};renderer.setPixelRatio(exteriorPixelRatio(devicePixelRatio,quality,mobile));renderer.setSize(innerWidth,innerHeight);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.NeutralToneMapping;renderer.toneMappingExposure=1;renderer.shadowMap.enabled=true;renderer.shadowMap.autoUpdate=!mobile;renderer.shadowMap.type=T.PCFShadowMap;attachCanvas();
 // Khronos PBR Neutral: ACES desaturated the bright daylight sky to grey-white
 // and shifted sunlit masonry hues; Neutral keeps base colours and a blue sky.
 // Height-dependent aerial perspective replaces three's depth-only fog chunks
 // before any exterior material compiles (render-atmosphere.js).
 installAerialPerspective(T.ShaderChunk);
 // Download the fleet in parallel with terrain and building construction.
 const finishFleetPreload=beginFleetPreload();
 {const gl=renderer.getContext(),debug=gl.getExtension('WEBGL_debug_renderer_info');performanceReport.event('graphics-capabilities',{api:gl.getParameter(gl.VERSION),vendor:gl.getParameter(debug?debug.UNMASKED_VENDOR_WEBGL:gl.VENDOR),renderer:gl.getParameter(debug?debug.UNMASKED_RENDERER_WEBGL:gl.RENDERER),maxTextureSize:gl.getParameter(gl.MAX_TEXTURE_SIZE)});}
 renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();performanceReport.event('exterior-context-lost');performanceReport.pause('exterior-context-lost');flight?.pause();flyover=false;graphicsGeneration++;graphicsReady=false;planViewer.setTourAvailable(false);frameLoop?.stop();environmentTarget?.dispose();environmentTarget=null;if(scene)scene.environment=null;exit();message('Graphics paused · waiting for the browser to restore them');});
 // One visibility switch keeps campus-only meshes, including unculled instances,
 // out of both the district colour pass and its shadow pass.
 const campusRoot=new T.Group();campusRoot.name='Campus grounds';
 scene=new T.Scene();scene.add(campusRoot);scene.background=new T.Color(0x6a2848);scene.fog=new T.Fog(0xe88870,1700,4000);sky=createAtmosphere();scene.add(sky);camera=new T.PerspectiveCamera(42,innerWidth/innerHeight,.5,14500);camera.position.fromArray(aerialPosition());controls=new OrbitControls(camera,renderer.domElement);controls.target.set(0,10,70);controls.enableDamping=!reduced;
 if(coarse){controls.dampingFactor=.22;controls.zoomSpeed=1.65;controls.rotateSpeed=1.18;controls.panSpeed=1.3;}
 controls.maxPolarAngle=Math.PI/2-.02;controls.minDistance=8;controls.update();controls.addEventListener('start',()=>{if(field?.exploring)return;field?.stop(false);xp.dismissWelcome?.();document.body.classList.add('exploring');flight?.pause();flight=null;flyover=false;setView(null);});
 ambient=new T.AmbientLight(0xffead4,.28);scene.add(ambient);
 hemi=new T.HemisphereLight(0xffc090,0x3a2818,.85);scene.add(hemi);sun=new T.DirectionalLight(0xff9a48,2.4);sun.position.set(-400,180,-1200);{sun.castShadow=true;sun.shadow.mapSize.set(mobile?1024:2048,mobile?1024:2048);sun.shadow.camera.left=-700;sun.shadow.camera.right=700;sun.shadow.camera.top=700;sun.shadow.camera.bottom=-700;sun.shadow.camera.far=2400;sun.shadow.normalBias=.6;}scene.add(sun);rim=new T.DirectionalLight(0xb08cff,1.15);rim.position.set(420,180,380);scene.add(rim);
 prismFill=new T.PointLight(0xffc070,1800,220,2);prismFill.position.set(0,70,-315);scene.add(prismFill);
 aetherFill=new T.PointLight(0x66f0ff,1400,180,2);aetherFill.position.set(437,90,212);scene.add(aetherFill);

 if($('#load-message'))$('#load-message').textContent='Sculpting the living campus…';
 landscape=createLandscape();campusRoot.add(landscape.root);scene.add(landscape.groundGroup);
 try{
  const samples=mobile?null:getPostprocessingSamples(renderer,4,{floatDepth:reversedDepth});
  if(samples!==null){
   // A 32-bit float depth attachment is what gives reversed depth its precision.
   const target=new T.WebGLRenderTarget(innerWidth,innerHeight,{type:T.HalfFloatType,samples,depthTexture:reversedDepth?new T.DepthTexture(innerWidth,innerHeight,T.FloatType):null});target.resolveDepthBuffer=false;
   composer=new EffectComposer(renderer,target);
   composer.setPixelRatio(renderer.getPixelRatio());
   composer.setSize(innerWidth,innerHeight);
   composer.addPass(new RenderPass(scene,camera));
   bloom=new UnrealBloomPass(new T.Vector2(innerWidth,innerHeight),.42,.55,.62);
   composer.addPass(bloom);
   composer.addPass(new OutputPass());
   // Display-referred finishing: FXAA only stands in when the HDR target has
   // no MSAA samples; the grade (S-curve, split tone, vignette, dither) is a
   // single cheap full-screen pass and never adds light.
   composer.fxaa=new FXAAPass();composer.fxaa.enabled=samples===0;composer.addPass(composer.fxaa);
   composer.grade=createGradePass();composer.addPass(composer.grade);
   checkPostprocessing();
  }
 }catch(error){console.warn('Postprocessing initialization failed',error);disposePostprocessing();}
 setSolar('day');
 scene.add(sun.target);const fitSunShadow=createSunShadowFitter(sun);renderer.info.autoReset=false;
 // Quality gates the shadow budget (map size and PCF softness). Applied from the
 // render loop so any quality change, from any control, takes effect next frame.
 let renderQuality=null;
 const needsShadows=shadowRefresh(),shadowAnchor=new T.Vector3(Infinity,0,0);
 let moving=false,lastGesture=-Infinity;
 controls.addEventListener('start',()=>{moving=true;});
 controls.addEventListener('end',()=>{moving=false;lastGesture=performance.now();invalidateExterior();});
 const applyRenderProfile=()=>{
  renderQuality=quality;const profile=renderProfile(quality,mobile,{maxTextureSize:renderer.capabilities.maxTextureSize});
  if(setShadowMapSize(sun,profile.shadowMapSize))invalidateExterior();
  fitSunShadow.setSoftness({penumbra:profile.shadowPenumbra,maxRadius:profile.shadowRadiusMax});
 };
 let last=performance.now(),frames=0;const projected=new T.Vector3(),viewPoint=new T.Vector3();
 controls.addEventListener('change',invalidateExterior);
 function render(now){
  const elapsed=T.MathUtils.clamp((now-last)/1000,0,.16),dt=Math.min(elapsed,.05);
  last=now;
  if(interior||entering||document.hidden||!graphicsReady||(($('#plan-dialog')?.open||$('#town-map')?.open)&&!pendingReadyEvent))return;
  region.before(elapsed);field.before(dt);clock=field.time.seconds;

  if(flyover&&!reduced){camera.position.set(Math.sin(clock*.032)*1100,720,Math.cos(clock*.032)*1100);controls.target.set(0,12,-40);}
  const district=field.district;
  if(!district.walking){
   controls.update();
   region.afterControls();
   district.boundCamera();
  }
  // With motion reduced, the fleet and landscape have a fixed clock. A stationary
  // view can retain its last GPU frame until camera, layers or loaded assets change.
  const steering=moving||!!flight||region.flying||now-lastGesture<160;
  if(mobile&&quality==='balanced'){
   const ratio=steering?1:exteriorPixelRatio(devicePixelRatio,quality,true);
   if(renderer.getPixelRatio()!==ratio){renderer.setPixelRatio(ratio);invalidateExterior();}
  }
  if(field.time.paused&&!exteriorDirty&&!performanceReport.active&&!acceptancePanel&&!pendingReadyEvent)return;
  const changed=exteriorDirty;
  exteriorDirty=false;
  const orbitDistance=camera.position.distanceTo(controls.target);
  // Cull only when the campus is outside the view. Looking back down
  // the boulevard from the town should still reveal the campus skyline.
  const offsite=district.walking||(controls.target.x>960&&!region.campusInView());
  landscape.setTownVisible(district.ready);
  district.syncWorld(clock,orbitDistance,region.mix,offsite);
  campusRoot.visible=!offsite;
  if(campusRoot.visible){
   landscape?.update(clock,camera.position);
   updateCampusLOD(camera.position.length());
   infrastructure?.update(clock,field.power);
   streetFurniture?.userData.update(camera.position);
   for(const building of buildings)building.userData.updateDetails?.(camera.position);
  }
  fleets?.update(field.time.fleetSeconds,camera.position,offsite);
  field.after();
  sky.position.copy(camera.position);sky.material.uniforms.time.value=clock;
  if(!legacyDepth&&!district.walking)depthRange(camera,orbitDistance);
  if(renderQuality!==quality)applyRenderProfile();
  // checkPostprocessing may drop MSAA after a resize or context restore.
  if(composer?.fxaa)composer.fxaa.enabled=composer.renderTarget1.samples===0&&!mobile;
  // Track the moving subject within a stable light-space window. The map
  // remains valid for nearby steps while animated shadows refresh at 15 Hz.
  const tracking=mobile&&field.active&&!field.time.paused;
  if(!tracking||shadowAnchor.distanceToSquared(controls.target)>36)shadowAnchor.copy(controls.target);
  const {extent}=fitSunShadow(shadowAnchor,orbitDistance,sun.userData.direction);
  if(mobile)renderer.shadowMap.needsUpdate=needsShadows(now,sun.target.position,extent,solarMode,
   !sun.shadow.map||!!pendingReadyEvent||(changed&&!steering&&!tracking));
  // Keep the two-kilometre survey edge behind atmospheric perspective.
  // Reapply the campus preset as soon as the district is left.
  const air=atmospherePreset(solarMode);
  const village=T.MathUtils.smoothstep(controls.target.x,700,1140)*(1-T.MathUtils.smoothstep(orbitDistance,650,1850));
  scene.fog.near=T.MathUtils.lerp(air.fogNear,153,village);
  scene.fog.far=T.MathUtils.lerp(air.fogFar,2640,village);
  renderer.info.autoReset=false;renderer.info.reset();
  if(composer)composer.render();else renderer.render(scene,camera);
  regionUI.update(camera,field.power,field.active?0:region.mix);
  if(district.city&&changed)district.projectHomes();
  if(pendingReadyEvent){performanceReport.event(pendingReadyEvent,{effects:!!composer,width:renderer.domElement.width,height:renderer.domElement.height});if(pendingReadyEvent==='exterior-context-restored')message('Graphics restored');pendingReadyEvent=null;reveal();}
  acceptancePanel?.frame(renderer.domElement,{engine:'Three.js',facility:selected?.key||'campus',quality,camera:camera.position.toArray(),target:controls.target.toArray()});
  if(performanceReport.active){let meshes=0;scene.traverseVisible(object=>{if(object.isMesh)meshes++;});performanceReport.record({engine:'Three.js',quality,width:renderer.domElement.width,height:renderer.domElement.height,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,meshes});}
  frames++;
  if(xp.sound?.enabled&&frames%12===0){
   let nearestLake=Infinity;
   for(const [lx,lz,rx,rz] of LAKES){const d=Math.hypot(camera.position.x-lx,camera.position.z-lz)-Math.max(rx,rz);if(d<nearestLake)nearestLake=d;}
   const waterFactor=Math.max(0,1-Math.max(0,nearestLake)/140);
   xp.sound.updateScene({altitude:Math.max(0,camera.position.y),waterFactor:waterFactor*(landscape.fountainsEnabled?1:.3),interior:district.walking,dusk:solarPreset(solarMode).duskLevel});
  }
  if(showLabels&&!field.active&&region.mix<=.55&&(changed||!!flight||frames===1)){
   const far=camera.position.length()>800;const occupied=[];const host=document.getElementById('markers');
   // Place the selected marker first so a nearby label cannot hide it.
   const ordered=selected?markers.slice().sort((a,b)=>Number(b.f.id===selected.id)-Number(a.f.id===selected.id)):markers;
   for(const {el,f} of ordered){
    if(!el.isConnected&&host)host.append(el);
    projected.set(f.x,facilityHeight(f)+8,f.z);
    const ahead=viewPoint.copy(projected).applyMatrix4(camera.matrixWorldInverse).z<-camera.near;
    projected.project(camera);
    const x=(projected.x*.5+.5)*innerWidth,y=(-projected.y*.5+.5)*innerHeight;
    let visible=ahead&&viewPoint.z>-camera.far&&x>16&&x<innerWidth-16&&y>90&&y<innerHeight-135;
    if(innerWidth<=760&&far&&f.id%2===0&&selected?.id!==f.id)visible=false;
    if(visible&&occupied.some(p=>Math.hypot(p[0]-x,p[1]-y)<(coarse?35:28)))visible=false;
    if(visible){occupied.push([x,y]);el.style.transform=`translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-50%)`;}
    el.hidden=!visible;
   }
  }
 }
 frameLoop=createFrameLoop(render,{onError:renderFailure});
 // Inspection hook for automated visual review only (?debug); not used by the UI.
 if(new URLSearchParams(location.search).has('debug'))window.__campus={get region(){return region;},get operations(){return field;},get renderer(){return renderer;},get scene(){return scene;},get camera(){return camera;},get controls(){return controls;},get composer(){return composer;},get bloom(){return bloom;},get sun(){return sun;},get hemi(){return hemi;},get ambient(){return ambient;},get sky(){return sky;},reversedDepth:()=>reversedDepth,solarMode:()=>solarMode,setDay,setSolar};
 resizeHandler=()=>{invalidateExterior();if(!renderer||!camera)return;camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();region?.resize();renderer?.setSize(innerWidth,innerHeight);composer?.setPixelRatio(renderer.getPixelRatio());composer?.setSize(innerWidth,innerHeight);checkPostprocessing();};
 window.addEventListener('resize',resizeHandler);

 if($('#load-message'))$('#load-message').textContent='Raising 35 facilities…';
 await yieldFrame();
 const markerHost=document.getElementById('markers');
 for(let i=0;i<FACILITIES.length;i++){
  const f=FACILITIES[i];
  const group=createFacility(f,{deferDetails:true});applyDepthConvention(group,reversedDepth,!!composer);group.userData.updateDetails=configureFacilityDetails(group,{onCreate:detail=>applyDepthConvention(detail,reversedDepth,!!composer)});buildings.push(group);campusRoot.add(group);
  const el=document.createElement('button');el.className='marker';el.textContent=String(f.id).padStart(2,'0');el.setAttribute('aria-label',`${f.key} ${f.name}`);el.title=`${f.key} · ${f.name}`;el.onclick=()=>selectFromScene(f.id);
  if(markerHost)markerHost.append(el);markers.push({el,f});
  if(i%5===4)await yieldFrame();
 }
 campusRoot.add(createArrivalCourts(FACILITIES));
 infrastructure=createInfrastructure();campusRoot.add(infrastructure.root);
 fleets=createFleets(landscape.roads,await finishFleetPreload());fleets.setDusk(solarPreset(solarMode).duskLevel);campusRoot.add(fleets.root);
 new GLTFLoader().load(`${import.meta.env.BASE_URL}models/synergy-node.glb`,g=>{if(!renderer){disposeSceneResources(g.scene);return;}invalidateExterior();for(const [x,z] of SPIRES){const node=g.scene.clone(true);node.position.set(x+13,0,z);node.name='Blender physical synergy node';campusRoot.add(node);}},undefined,e=>{console.warn('Synergy node detail unavailable',e);message('Some node detail failed to load; mesh towers remain available.');});
 new GLTFLoader().load(`${import.meta.env.BASE_URL}models/campus-street-furniture.glb`,g=>{if(!renderer){disposeSceneResources(g.scene);return;}invalidateExterior();streetFurniture=createStreetFurniture(g.scene);applyDepthConvention(streetFurniture,reversedDepth,!!composer);streetFurniture.userData.update(camera.position);streetFurniture.userData.setDusk?.(solarPreset(solarMode).duskLevel>.5);campusRoot.add(streetFurniture);},undefined,e=>console.warn('Street furniture detail unavailable',e));
 const ray=new T.Raycaster(),pointer=new T.Vector2();
 let start=null;
 canvas.addEventListener('pointermove',e=>{
  if(start&&Math.hypot(e.clientX-start[0],e.clientY-start[1])>7)start=null;
 });
 canvas.addEventListener('pointerdown',e=>{
  start=e.isPrimary&&e.button===0?[e.clientX,e.clientY,e.pointerId]:null;
 });
 canvas.addEventListener('pointercancel',()=>{start=null;});
 canvas.addEventListener('pointerup',e=>{
  const origin=start;
  start=null;
  if(!origin||origin[2]!==e.pointerId||Math.hypot(e.clientX-origin[0],e.clientY-origin[1])>7)return;
  pointer.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2);
  ray.setFromCamera(pointer,camera);
  if(!field)return;
  if((!field.active||field.active==='new-albany')&&region.pick(ray))return;
  if(field?.exploring){field.district.pick(ray);return;}
  const id=pickFacility(ray,buildings);
  if(id!=null)selectFromScene(id);
 });
 renderer.domElement.addEventListener('webglcontextrestored',async event=>{
  if(!renderer||renderer.domElement!==event.currentTarget)return;
  const restoringRenderer=renderer,generation=++graphicsGeneration;
  try{checkPostprocessing();setSolar(solarMode);await restoringRenderer.compileAsync(scene,camera);if(renderer!==restoringRenderer||generation!==graphicsGeneration||restoringRenderer.getContext().isContextLost())return;graphicsReady=true;planViewer.setTourAvailable(true);last=performance.now();pendingReadyEvent='exterior-context-restored';if($('#enter'))$('#enter').disabled=false;try{render(performance.now());}catch(error){if(!composer)throw error;disposePostprocessing();render(performance.now());}frameLoop.start();}
  catch(error){if(generation===graphicsGeneration&&renderer===restoringRenderer)failGraphics(error);}
 });
 if($('#load-message'))$('#load-message').textContent='Preparing materials and lighting…';
 const updateCampusLOD=createCampusLOD(campusRoot);
 function prepareRegion(){
   xp.tour?.stop();xp.dismissWelcome?.();flight?.pause();flight=null;flyover=false;
   document.body.classList.add('exploring');
   closeDirectory();$('#detail').hidden=true;setLayers(false);sheet();message('');
   showSelection(xp.api,null);
   return xp.view;
 }
 region=createRegionCamera({camera,controls,reduced,invalidate:invalidateExterior,field:()=>field,
  prepare:prepareRegion,aerial:aerialPosition,setView});
 field=bindFieldViews({camera,controls,scene,infrastructure,landscape,fleets,reduced,cycleSolar,setView,
  getPhase:()=>solarMode,prepareGeometry:g=>applyDepthConvention(g,reversedDepth,!!composer),
  invalidate:invalidateExterior,announce:text=>xp.announce?.(text),
  region,prepare:prepareRegion
 });
 regionUI=bindRegionUI({onCampus:region.campus,onFit:region.fit,
  onTown:()=>field.start('new-albany',{id:'city',explore:true})});
 applyDepthConvention(scene,reversedDepth,!!composer);
 const startupRenderer=renderer,startupGeneration=graphicsGeneration;
 if(startupRenderer.getContext().isContextLost()){reveal();return;}
 await startupRenderer.compileAsync(scene,camera);
 if(renderer!==startupRenderer||startupGeneration!==graphicsGeneration||startupRenderer.getContext().isContextLost())return;
 // Render once under the loading overlay so link/shader errors cannot expose a broken first frame.
 pendingReadyEvent='startup-first-frame';graphicsReady=true;planViewer.setTourAvailable(true);if($('#enter'))$('#enter').disabled=false;
 try{render(performance.now());}catch(error){if(!composer)throw error;console.warn('Initial postprocessing failed; using base rendering',error);disposePostprocessing();render(performance.now());}
 frameLoop.start();
 field.district.preload().catch(error=>console.warn('Regional terrain unavailable',error));
 }catch(e){failGraphics(e);}
}
export {boot};
if(typeof document!=='undefined' && document.getElementById('app') && !document.getElementById('app').dataset.react){
 boot().catch(failGraphics);
}
