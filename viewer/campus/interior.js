import {Engine} from '@babylonjs/core/Engines/engine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Color3,Color4} from '@babylonjs/core/Maths/math.color.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {HemisphericLight} from '@babylonjs/core/Lights/hemisphericLight.js';
import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight.js';
import {SpotLight} from '@babylonjs/core/Lights/spotLight.js';
import {ShadowGenerator} from '@babylonjs/core/Lights/Shadows/shadowGenerator.js';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent.js';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData.js';
import {CreatePlane} from '@babylonjs/core/Meshes/Builders/planeBuilder.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {DynamicTexture} from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import '@babylonjs/core/Collisions/collisionCoordinator.js';
import '@babylonjs/core/Culling/ray.js';
import {planFlight,roomFocus,approach,manualDistance,touchSensibility,guidedPace} from './interior-camera.js';
import {levelCode} from './wayfinding.js';
import {arrivalBoards,signMount} from './interior-gallery.js';
import {routeToRoom} from './floor-topology.js';
import {createInteriorGeometry} from './interior-architecture.js';
import {createInteriorMaterials} from './interior-materials.js';
import {createInteriorEnvironment,createInteriorPipeline,createExteriorBackdrop} from './interior-lighting.js';
import {CreateCylinder} from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js';
import {interiorPixelRatio} from './quality.js';
// three.js authors counter-clockwise front faces; Babylon's right-handed mode culls the
// opposite winding. Without reversal every box renders its far (inside) faces, so floors
// shade with downward normals and lights/IBL appear to come from below.
export function frontFacing(indices){const out=new indices.constructor(indices.length);for(let i=0;i<indices.length;i+=3){out[i]=indices[i];out[i+1]=indices[i+2];out[i+2]=indices[i+1];}return out;}
export function createInterior(canvas,f,{onRoom,onFloor,onPose=()=>{},onInspect=()=>{},reduced=false,quickTravel,engineOverride=null,initialFloor=0,quality='balanced',solarMode='day',onFrame=()=>{},onLifecycle=()=>{},onError=error=>console.error(error)}){
 const coarse=globalThis.matchMedia?.('(pointer: coarse)').matches??false;
 quickTravel??=coarse;
 const engine=engineOverride||new Engine(canvas,true,{preserveDrawingBuffer:false,stencil:true});
 const scale=()=>{
  const density=interiorPixelRatio(globalThis.devicePixelRatio||1,quality);
  engine.setHardwareScalingLevel(1/(coarse&&quality==='balanced'?Math.min(1.25,density):density));
 };
 function updateLook(){
  camera.angularSensibility=coarse?touchSensibility(canvas.clientWidth,canvas.clientHeight):1100;
  camera.movement.rotationInertia=coarse?0:.5;
 }
 let scene,camera,layout,level=0,flight=null,currentRoom=null,disposed=false,shadow=null,shadowLight=null,lights=[],post=null;const held=new Set();let contextLost=false,awaitingFrame='floor-first-frame',roomKinds=[],lightRoom;
 function roomSign(room,index,floor){
  const mount=signMount(room);
  const tex=new DynamicTexture('room-sign',{width:768,height:240},scene,true);
  const ctx=tex.getContext();
  ctx.fillStyle='#18232a';ctx.fillRect(0,0,768,240);
  ctx.fillStyle='#d5b06c';ctx.fillRect(0,0,10,240);
  ctx.font='600 28px sans-serif';
  ctx.fillText(f.key+'   /   '+levelCode(f,floor)+'   /   '+String(index+1).padStart(2,'0'),42,51);
  ctx.fillRect(42,72,683,2);
  ctx.fillStyle='#f4f1e8';ctx.font='600 55px sans-serif';
  const lines=[''];
  for(const word of room.name.split(/\s+/)){
   const candidate=(lines.at(-1)+' '+word).trim();
   if(lines.at(-1)&&ctx.measureText(candidate).width>681)lines.push(word);
   else lines[lines.length-1]=candidate;
  }
  lines.forEach((line,i)=>ctx.fillText(line,42,lines.length===1?167:131+i*58,681));
  tex.update();
  const material=new StandardMaterial('room plaque lettering',scene);
  material.diffuseTexture=tex;material.emissiveTexture=tex;material.emissiveColor=new Color3(.48,.48,.48);
  material.specularColor=Color3.Black();material.backFaceCulling=false;
  const sign=CreatePlane('Program: '+room.name,{width:mount.width,height:mount.width/3.2},scene);
  const sin=Math.sin(room.angle),cos=Math.cos(room.angle);
  sign.position.set(room.doorX+cos*mount.x-sin*.201,mount.y,room.doorZ-sin*mount.x-cos*.201);
  sign.rotation.y=room.angle+Math.PI;sign.material=material;sign.isPickable=false;
 }
 function arrivalIdentity(floor) {
  const tex=new DynamicTexture('arrival identity',{width:1200,height:240},scene,true);
  const ctx=tex.getContext();
  ctx.fillStyle='#13222b';ctx.fillRect(0,0,1200,240);
  ctx.fillStyle='#d6b473';ctx.fillRect(0,0,200,240);
  ctx.fillStyle='#142129';ctx.textAlign='center';
  ctx.font='600 28px sans-serif';ctx.fillText('FLOOR',100,76);
  ctx.font='bold 67px sans-serif';ctx.fillText(levelCode(f,floor),100,157,180);
  ctx.textAlign='left';ctx.fillStyle='#dec89e';ctx.font='600 31px sans-serif';ctx.fillText(f.key,236,67);
  ctx.fillStyle='#fff5e4';
  let font=72;
  do{ctx.font='600 '+font+'px sans-serif';font-=2;}while(ctx.measureText(f.name).width>925&&font>38);
  ctx.fillText(f.name,236,170,925);tex.update();
  const material=new StandardMaterial('arrival enamel lettering',scene);
  material.diffuseTexture=tex;material.emissiveTexture=tex;material.emissiveColor=new Color3(.50,.50,.50);
  material.specularColor=Color3.Black();material.backFaceCulling=false;
  for(const board of arrivalBoards(layout)){
   const sign=CreatePlane('Arrival: '+f.name,{width:board.width,height:board.height},scene);
   sign.position.set(board.x-Math.sin(board.angle)*.041,board.y,board.z-Math.cos(board.angle)*.041);
   sign.rotation.y=board.angle+Math.PI;sign.material=material;sign.isPickable=false;
  }
 }
 function build(l){
  onLifecycle('floor-request',{facility:f.key,floor:l+1});
  const assembly=createInteriorGeometry(f,l); // Validate floor before disposing the active scene.
  try{
  flight=null;resetMovement();prevX=prevZ=NaN;post?.dispose();post=null;shadow?.dispose();shadow=null;scene?.dispose();level=l;currentRoom=null;layout=assembly.layout;scene=new Scene(engine);scene.useRightHandedSystem=true;scene.clearColor=new Color4(.27,.35,.40,1);scene.collisionsEnabled=true;
  // The custom tap handler is the only consumer of picking. Dragging the view
  // should never raycast the entire furnished floor on every pointer move.
  scene.skipPointerMovePicking=scene.skipPointerDownPicking=scene.skipPointerUpPicking=true;
  scene.imageProcessingConfiguration.toneMappingEnabled=true;scene.imageProcessingConfiguration.toneMappingType=1;scene.imageProcessingConfiguration.exposure=1.1;scene.imageProcessingConfiguration.contrast=1.1;
  if(!engineOverride)createInteriorEnvironment(scene,engine,{quality});
  const finishes=createInteriorMaterials(scene,new Set(assembly.root.children.flatMap(g=>g.children.map(m=>m.material.name))),{quality,coarse,textureScale:engineOverride?.25:1});for(const m of Object.values(finishes))m.maxSimultaneousLights=8;
  for(const source of assembly.root.children.flatMap(g=>g.children)){
   const mesh=new Mesh(source.name,scene),data=new VertexData(),g=source.geometry;
   data.positions=g.attributes.position.array;data.normals=g.attributes.normal.array;data.uvs=g.attributes.uv.array;if(g.attributes.color)data.colors=g.attributes.color.array;data.indices=frontFacing(g.index?.array||Uint32Array.from({length:g.attributes.position.count},(_,i)=>i));data.applyToMesh(mesh);
   mesh.freezeWorldMatrix();
   mesh.material=finishes[source.material.name];if(g.attributes.color){mesh.hasVertexAlpha=true;mesh.isPickable=false;}mesh.checkCollisions=!!source.userData.collision;mesh.receiveShadows=true;mesh.metadata={components:source.userData.components,faceEnds:source.userData.faceEnds};
  }
  camera=new FreeCamera('visitor',new Vector3(layout.entry[0],1.67,layout.entry[1]),scene);camera.minZ=.06;camera.maxZ=160;camera.fov=.9;camera.speed=.26;camera.inertia=.5;camera.checkCollisions=true;camera.applyGravity=false;camera.ellipsoid=new Vector3(.26,.76,.26);
  // Share a horizontal, collision-checked walk vector across keyboard and pad.
  // Babylon's default keyboard input runs only while the canvas has focus.
  camera.inputs.removeByType('FreeCameraKeyboardMoveInput');
  camera.movement.panInertia=0;updateLook();
  camera.setTarget(new Vector3(layout.circulation[0].x,1.67,layout.circulation[0].z));camera.attachControl(canvas,true);
  // Image-based light carries the ambient; the hemisphere is only a faint bounce floor.
  const hemi=new HemisphericLight('daylight fill',new Vector3(0,1,0),scene);hemi.intensity=engineOverride?.38:solarMode==='dusk'?.36:.42;hemi.diffuse=solarMode==='dusk'?new Color3(.46,.50,.58):new Color3(.55,.52,.48);hemi.groundColor=new Color3(.62,.52,.4);hemi.specular=Color3.Black();scene.environmentIntensity=solarMode==='dusk'?.72:.8;
  const roomMeshes=layout.rooms.map((_,i)=>scene.meshes.filter(m=>m.name.startsWith('room-'+(i+1)+':')||m.name.startsWith('occupants room '+(i+1)+'/')||m.name.startsWith('architecture room '+(i+1)+'/')));
  const daylit=layout.rooms.map((_,i)=>assembly.root.children.find(g=>g.name==='architecture room '+(i+1))?.userData.daylightDirection);
  roomKinds=layout.rooms.map((_,i)=>assembly.root.children.find(g=>g.name.startsWith('room-'+(i+1)+':'))?.userData.kind||'workplace');
  const circulationMeshes=scene.meshes.filter(m=>m.name.startsWith('architecture circulation'));
  // Physically attenuated luminaires follow the ceiling diffuser grid of each room.
  lights=[];
  layout.rooms.forEach((r,i)=>{
   const kind=roomKinds[i];const technical=r.fitout?.technical||['lab','clinical','servers','industrial','electrical','process','fabrication','maintenance','stage','shielded','aerospace','logistics','algae','test-track'].includes(kind);
   const fx=Math.sin(r.angle),fz=Math.cos(r.angle),lx=Math.cos(r.angle),lz=-Math.sin(r.angle);
   const perRoom=quality==='high'||r.localWidth*r.localDepth>300?6:4,nx=r.localWidth>6.5?2:1,nz=Math.max(1,Math.min(Math.floor(perRoom/nx),Math.round(r.localDepth/4.6)));
   for(let a=0;a<nx;a++)for(let b=0;b<nz;b++){
    const lat=nx===1?0:(a?1:-1)*r.localWidth*.26,dep=(b+.5)/nz*r.localDepth;
    const lamp=new SpotLight('room luminaire '+i+'.'+(a*nz+b),new Vector3(r.doorX+fx*dep+lx*lat,r.height-.3,r.doorZ+fz*dep+lz*lat),new Vector3(0,-1,0),2.4,1.6,scene);lamp.innerAngle=1.3;
    const area=r.localWidth*r.localDepth/(nx*nz),duskBoost=solarMode==='dusk'?1.14:1;lamp.intensity=(technical?38:30)*duskBoost*Math.min(1.5,.75+area/40)*((r.height-.3)/3.6)**2;lamp.range=r.height*3.2;
    lamp.diffuse=technical?new Color3(.95,.97,1):new Color3(1,.84,.66);lamp.specular=lamp.diffuse.scale(.85);lamp.includedOnlyMeshes=roomMeshes[i];lights.push(lamp);
   }
  });
  // Keep a bounded pool over the visitor's route, including the doorway faces
  // seen from that route. Floor-wide fixed lights miss remote forks on large plans.
  const corridorSpots=[];
  const shellMeshes=layout.rooms.map((_,i)=>roomMeshes[i].filter(m=>m.name.startsWith('architecture room ')));
  for(const passage of layout.circulation){
   const horizontal=passage.axis==='H',length=horizontal?passage.w:passage.d;
   const count=Math.max(1,Math.ceil(length/5.6));
   for(let n=0;n<count;n++){
    const t=((n+.5)/count-.5)*length;
    const x=passage.x+(horizontal?t:0),z=passage.z+(horizontal?0:t);
    const surfaces=circulationMeshes.slice();
    layout.rooms.forEach((room,i)=>{
     const dx=Math.max(0,Math.abs(room.x-x)-room.w/2);
     const dz=Math.max(0,Math.abs(room.z-z)-room.d/2);
     if(Math.hypot(dx,dz)<3.6)surfaces.push(...shellMeshes[i]);
    });
    corridorSpots.push({x,z,surfaces});
   }
  }
  const downlights=Array.from({length:Math.min(6,corridorSpots.length)},(_,i)=>{
   const lamp=new SpotLight('corridor downlight '+i,Vector3.Zero(),new Vector3(0,-1,0),2.35,1.4,scene);
   lamp.intensity=26;lamp.range=9;lamp.diffuse=new Color3(1,.86,.72);lights.push(lamp);return lamp;
  });
  const assignedSpots=new Map();
  let lastX=Infinity,lastZ=Infinity;
  function lightPassage(){
   const {x,z}=camera.position;
   if(Math.hypot(x-lastX,z-lastZ)<1.4)return;
   lastX=x;lastZ=z;
   const distance=p=>(p.x-x)**2+(p.z-z)**2;
   corridorSpots.sort((a,b)=>distance(a)-distance(b));
   downlights.forEach((lamp,i)=>{
    const point=corridorSpots[i];
    if(assignedSpots.get(lamp)===point)return;
    assignedSpots.set(lamp,point);
    lamp.position.set(point.x,3.46,point.z);lamp.includedOnlyMeshes=point.surfaces.slice();
   });
  }
  lightPassage();
  // The visited room receives a shadowed key: solar-mode daylight through glazing, or a soft overhead key in internal rooms.
  const key=new DirectionalLight('room key light',new Vector3(0,-1,0),scene);key.intensity=0;key.renderPriority=1;key.includedOnlyMeshes=[];shadowLight=key;
  function assignShadow(index){
   const r=layout.rooms[index],meshes=roomMeshes[index];if(!r)return;
   const daylight=daylit[index];
   const fx=Math.sin(r.angle),fz=Math.cos(r.angle),lx=Math.cos(r.angle),lz=-Math.sin(r.angle);
   const sunY=solarMode==='golden'?-.48:solarMode==='dawn'?-.52:-.72;
   const dir=daylight?new Vector3(daylight[0]*.62-daylight[1]*.32,sunY,daylight[1]*.62+daylight[0]*.32):new Vector3(lx*.22+fx*.3,-1,lz*.22+fz*.3);dir.normalize();
   key.direction=dir;key.position=new Vector3(r.x,r.height,r.z).subtract(dir.scale(30));
   if(daylight){
    key.intensity=solarMode==='dusk'?1.25:solarMode==='dawn'?3.5:solarMode==='golden'?4.75:4.5;
    key.diffuse=solarMode==='dusk'?new Color3(.64,.75,.96):solarMode==='golden'?new Color3(1,.79,.55):solarMode==='dawn'?new Color3(1,.84,.74):new Color3(1,.9,.76);
   }else{
    key.intensity=.95;key.diffuse=new Color3(1,.88,.74);
   }
   key.specular=key.diffuse.clone();
   key.includedOnlyMeshes=meshes;key.shadowMinZ=1;key.shadowMaxZ=70;
   if(engineOverride)return;
   if(!shadow){
    shadow=new ShadowGenerator(quality==='high'?2048:1024,key);shadow.bias=.0012;shadow.normalBias=.02;
    if(quality==='high'){shadow.useContactHardeningShadow=true;shadow.contactHardeningLightSizeUVRatio=.035;shadow.filteringQuality=ShadowGenerator.QUALITY_MEDIUM;}
    else{shadow.usePercentageCloserFiltering=true;shadow.filteringQuality=ShadowGenerator.QUALITY_MEDIUM;}
    shadow.darkness=0;shadow.transparencyShadow=false;
   }
   // All casts in this room are static. Babylon retries until their shaders
   // are ready; normal walking and looking need no new depth pass.
   const map=shadow.getShadowMap();map.renderList.length=0;
   map.refreshRate=0;map.resetRefreshCounter();
   for(const mesh of meshes)if(mesh.material&&mesh.material.alpha===1&&!['warm','blue','display','stageScreen','instrumentDisplay','contact'].includes(mesh.material.name))map.renderList.push(mesh);
  }
  lightRoom=assignShadow;
  lightRoom(0);
  scene.onBeforeRenderObservable.add(()=>{lightPassage();const r=layout.rooms.findIndex(room=>Math.abs(camera.position.x-room.x)<room.w/2&&Math.abs(camera.position.z-room.z)<room.d/2);if(r>=0){if(currentRoom!==r){currentRoom=r;onRoom(layout.rooms[r].name,r,{...layout.rooms[r],kind:roomKinds[r]});lightRoom(r);}}else if(currentRoom!==null){currentRoom=null;onRoom('Arrival corridor',-1,null);}});
  if(!engineOverride){createExteriorBackdrop(scene,layout,l,{CreateCylinder,StandardMaterial,DynamicTexture,Color3,Mesh},f,{quality,solarMode});post=createInteriorPipeline(scene,camera,quality);}
  layout.rooms.forEach((room,index)=>roomSign(room,index,l));
  arrivalIdentity(l);

  onFloor(l,layout.rooms,layout);onRoom('Arrival corridor',-1,null);
  if(!engineOverride)onPose({x:camera.position.x,z:camera.position.z,yaw:gaze().yaw,roomIndex:-1,roomKind:'corridor',moving:false});
  awaitingFrame='floor-first-frame';
  }finally{assembly.root.traverse(object=>object.geometry?.dispose());}
 }
 function stop(){flight=null;}
 function finishTrip(){
  if(!flight)return;
  const {plan,arrive}=flight;
  pose(plan.final.x,plan.final.z,plan.final.yaw,plan.final.pitch);
  arrive();
 }
 function setQuickTravel(enabled){
  quickTravel=!!enabled;
  if(quickTravel&&!disposed)finishTrip();
 }
 // Current gaze as plan yaw/pitch (yaw = atan2(dx,dz)); the right-handed camera looks down local -Z.
 function gaze(){const d=camera.getDirection(new Vector3(0,0,-1));return {yaw:Math.atan2(d.x,d.z),pitch:Math.atan2(d.y,Math.hypot(d.x,d.z)||1e-6)};}
 function pose(x,z,yaw,pitch){
  camera.position.set(x,1.67,z);const c=Math.cos(pitch);camera.setTarget(new Vector3(x+Math.sin(yaw)*c,1.67+Math.sin(pitch),z+Math.cos(yaw)*c));
 }
 // Room stops walk a filleted route at a steady pace, then settle the gaze on the room.
 function visit(index){if(disposed||!Number.isInteger(index))return;const r=layout.rooms[index];if(!r)return;
  if(flight?.index===index){finishTrip();return;}
  stop();resetMovement();
  const route=routeToRoom(layout,[camera.position.x,camera.position.z],index);const {yaw,pitch}=gaze();
  const plan=planFlight({from:[camera.position.x,camera.position.z],yaw,pitch,route,focus:roomFocus(r,route.at(-1),index),focusHeight:1.32,...guidedPace});
  camera.detachControl();
  const arrive=()=>{if(disposed)return;flight=null;camera.attachControl(canvas,true);
   // A direct jump never crosses a doorway in onBeforeRender.
   if(currentRoom!==index){
    currentRoom=index;lightRoom(index);onRoom(r.name,index,{...r,kind:roomKinds[index]});
   }
   if(!engineOverride)onPose({x:camera.position.x,z:camera.position.z,yaw:gaze().yaw,roomIndex:index,roomKind:roomKinds[index],moving:false});};
  flight={plan,t:0,index,arrive};
  if(reduced||quickTravel||plan.duration<=0)finishTrip();
 }
 function fly(dt){if(!flight)return;flight.t+=dt;const p=flight.plan.sample(flight.t);flight.nextPoint=p.nextPoint;pose(p.x,p.z,p.yaw,p.pitch);if(p.done)flight.arrive();}
 // Keyboard look (Q/E, or held 'turn-left'/'turn-right') with an eased turn rate.
 let turnRate=0,walkingTime=0;
 function turn(dt){const target=(held.has('turn-left')?1:0)-(held.has('turn-right')?1:0);turnRate=approach(turnRate,target*2.1,14,dt);if(Math.abs(turnRate)<1e-3){turnRate=0;return;}const {yaw,pitch}=gaze();pose(camera.position.x,camera.position.z,yaw+turnRate*dt,pitch);}
 function resetMovement(){
  held.clear();turnRate=0;walkingTime=0;tapStart=null;
  if(!camera)return;
  camera.cameraDirection.setAll(0);camera.cameraRotation.setAll(0);
  camera.movement.resetPanVelocity();camera.movement.resetRotationVelocity();
 }
 function interrupt(){
  if(!flight)return;
  stop();camera.attachControl(canvas,true);
 }
 const walkKeys=new Map([
  ['q','turn-left'],['e','turn-right'],['w','forward'],['s','back'],['a','left'],['d','right'],
  ['arrowup','forward'],['arrowdown','back'],['arrowleft','left'],['arrowright','right'],
 ]);
 const typing=e=>e.target?.isContentEditable||e.target?.closest?.('dialog')||
  /^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName||'')||e.ctrlKey||e.metaKey||e.altKey;
 const onKey=e=>{
  if(typing(e)||e.defaultPrevented)return;
  if(/^[1-6]$/.test(e.key)){
   e.preventDefault?.();
   if(!e.repeat)visit(Number(e.key)-1);
   return;
  }
  const action=walkKeys.get(e.key?.toLowerCase());
  if(!action)return;
  e.preventDefault?.();
  if(!e.repeat){interrupt();held.add(action);}
 };
 const onKeyUp=e=>held.delete(walkKeys.get(e.key?.toLowerCase()));
 function walk(dt){
  const forward=Number(held.has('forward'))-Number(held.has('back'));
  const right=Number(held.has('right'))-Number(held.has('left'));
  if(!forward&&!right){walkingTime=0;return;}
  const {yaw}=gaze(),sin=Math.sin(yaw),cos=Math.cos(yaw);
  const step=(manualDistance(walkingTime+dt)-manualDistance(walkingTime))/Math.hypot(forward,right);
  walkingTime+=dt;
  camera.cameraDirection.set((sin*forward-cos*right)*step,0,(cos*forward+sin*right)*step);
 }
 let tapStart=null;
 const onPointerDown=e=>{
  tapStart=e.isPrimary===false||e.button>0?null:e;
  interrupt();
 };
 const onPointerUp=e=>{
  const start=tapStart;tapStart=null;
  if(!start||start.pointerId!==e.pointerId||!scene||!canvas?.getBoundingClientRect)return;
  if(Math.hypot(e.clientX-start.clientX,e.clientY-start.clientY)>5)return;
  const rect=canvas.getBoundingClientRect();
  // Babylon converts CSS pixels to buffer pixels using hardware scaling.
  const hit=scene.pick(e.clientX-rect.left,e.clientY-rect.top);
  const m=hit?.pickedMesh;
  if(!m?.metadata?.faceEnds||!Number.isInteger(hit.faceId)||hit.faceId<0)return;
  const part=m.metadata.faceEnds.findIndex(end=>hit.faceId<end);
  const fixture=m.metadata.components[part]?.replace(/^CF-\d+-L\d+-R\d+\s+/,'');
  if(!fixture||/floor|wall|ceiling|skirting|plinth|jamb|lintel|mullion|sill|head|diffuser|outlet|sprinkler|smoke/i.test(fixture))return;
  const match=m.name.match(/^(?:room-|architecture room |occupants room )(\d+)[:/]/);
  const roomIndex=match?Number(match[1])-1:-1;
  onInspect({fixture,roomIndex,roomName:layout.rooms[roomIndex]?.name??null});
 };
 const resize=()=>{scale();engine.resize();updateLook();};
 const blur=()=>{stop();resetMovement();camera?.detachControl();camera?.attachControl(canvas,true);};
 const lostObserver=engine.onContextLostObservable.add(()=>{contextLost=true;blur();onLifecycle('interior-context-lost',{facility:f.key,floor:level+1});});
 const restoredObserver=engine.onContextRestoredObservable.add(()=>{if(disposed)return;contextLost=false;shadow?.getShadowMap()?.resetRefreshCounter();awaitingFrame='interior-context-restored';});
 function dispose(){if(disposed)return;disposed=true;stop();held.clear();engine.stopRenderLoop();engine.onContextLostObservable.remove(lostObserver);engine.onContextRestoredObservable.remove(restoredObserver);canvas.removeEventListener('pointerdown',onPointerDown);canvas.removeEventListener?.('pointerup',onPointerUp);window.removeEventListener('keydown',onKey);window.removeEventListener('keyup',onKeyUp);window.removeEventListener('resize',resize);window.removeEventListener('blur',blur);post?.dispose();shadow?.dispose();scene?.dispose();engine.dispose();}
 let prevX=NaN,prevZ=NaN;
 try{
  scale();canvas.addEventListener('pointerdown',onPointerDown);canvas.addEventListener?.('pointerup',onPointerUp);window.addEventListener('keydown',onKey);window.addEventListener('keyup',onKeyUp);window.addEventListener('resize',resize);window.addEventListener('blur',blur);
  build(initialFloor);
  engine.runRenderLoop(()=>{
   if(!scene||disposed||contextLost||document.hidden||document.querySelector?.('#plan-dialog')?.open)return;
   try{
    // A dropped frame should not slow the entire walk. Keep each manual
    // step below the visitor diameter, even after an interrupted frame.
    const dt=Math.min(engine.getDeltaTime()/1000,.10);
    fly(dt);turn(dt);walk(dt);
    camera.position.y=1.67;
    scene.render();
    if(awaitingFrame&&!engineOverride&&!scene.isReady())return;
    const {x,z}=camera.position;
    const moving=Number.isFinite(prevX)&&Math.hypot(x-prevX,z-prevZ)>.008;
    prevX=x;prevZ=z;
    onPose({
     x,z,yaw:gaze().yaw,roomIndex:currentRoom??-1,roomKind:currentRoom!==null?roomKinds[currentRoom]:'corridor',
     moving:moving||!!flight,route:flight?.plan.points,nextPoint:flight?.nextPoint,destination:flight?.index,
    });
    if(awaitingFrame){onLifecycle(awaitingFrame,{facility:f.key,floor:level+1});awaitingFrame=null;}
    onFrame({engine:'Babylon.js',facility:f.key,floor:level+1,frameMs:engine.getDeltaTime(),width:engine.getRenderWidth(),height:engine.getRenderHeight(),meshes:scene.meshes.length});
   }catch(error){dispose();onError(error);}
  });
 }catch(error){dispose();throw error;}
 return {getCanvas:()=>canvas,getScene:()=>scene,getCamera:()=>camera,getFloor:()=>level,getLayout:()=>layout,setFloor(l){if(disposed)return;const previous=scene;try{build(l);}catch(error){if(scene===previous&&!previous.isDisposed)throw error;dispose();onError(error);}},visit,setQuickTravel,setQuality(value){if(disposed)return;quality=value;scale();if(scene&&camera&&!engineOverride){post?.dispose();post=createInteriorPipeline(scene,camera,quality);}engine.resize();},setSolarMode(mode){if(disposed||solarMode===mode)return;solarMode=mode;if(scene&&!engineOverride)build(level);},hold(key,value){if(disposed)return;if(value){interrupt();held.add(key);}else held.delete(key);},dispose};
}
