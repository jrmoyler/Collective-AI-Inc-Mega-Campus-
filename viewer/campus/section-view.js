import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {createFacility} from './buildings.js';
import {createInteriorGeometry} from './interior-architecture.js';
import {registerFloor,planOverlay,sizeEnvelope} from './section-register.js';
import {vaultSection} from './vault-section.js';
import {applyDepthConvention} from './geometry.js';

export function roomAt(layout,x,z){
 return layout.rooms.findIndex(r=>Math.abs(x-r.x)<r.w/2&&Math.abs(z-r.z)<r.d/2);
}

export function sectionModel(f,level,mode){
 const sized=mode==='sized',comparing=sized||mode==='compare',building=mode==='building'||comparing;
 let {root,layout}=building?{root:createFacility(f)}:createInteriorGeometry(f,level);
 root.position.set(0,0,0);
 const vault=building&&f.id===3;
 if(vault){
  // The atlas opens the earth in front of the pavilion. Set the circular
  // excavation forward, placing the lift under the entrance landing.
  const pit=vaultSection();
  pit.position.z=30;
  root.add(pit);
 }
 let registration=null;
 if(sized)({root,registration}=sizeEnvelope(f,level,root));
 else if(comparing)registration=registerFloor(f,level,root);
 const bounds=new T.Box3().setFromObject(root);
 const overlay=registration?planOverlay(registration):null;
 const plane=new T.Plane(new T.Vector3(0,-1,0),1.4);
 const originals=new Map(),maps=new Map(),copies=new Set();
 // The campus and interiors share their material libraries. Give the section
 // its own clip state and texture handles for the lifetime of the dialog.
 root.traverse(o=>{
  if(!o.isMesh)return;
  const source=o.material;
  const architecture=o.parent.name.startsWith('architecture');
  const cut=building||architecture;
  if(!originals.has(source))originals.set(source,new Map());
  const variants=originals.get(source);
  if(!variants.has(cut)){
   const m=source.clone();
   for(const [key,t] of Object.entries(m))if(t?.isTexture){
    if(!maps.has(t))maps.set(t,t.isCanvasTexture?t:t.clone());
    m[key]=maps.get(t);
   }
   if(cut){m.clippingPlanes=[plane];m.clipShadows=true;if(!m.transparent)m.side=T.DoubleSide;}
   if(m.name==='contact'){m.vertexColors=true;m.opacity=.6;}
   if(/^(display|stageScreen|instrumentDisplay)$/.test(m.name)){
    m.color.set(0x143148);m.emissive.set(0x295774);
   }
   variants.set(cut,m);copies.add(m);
  }
  o.material=variants.get(cut);
 });
 applyDepthConvention(root,false);
 if(overlay){
  root.add(overlay.root);
  plane.constant=registration.height;
  // Fit to the horizontal cut, including any schedule outside the shell.
  bounds.max.y=registration.height;
  bounds.expandByObject(overlay.root);
 }
 function slice(value){
  if(overlay){overlay.opacity(value);return plane.constant;}
  const fraction=T.MathUtils.clamp(value/100,0,1);
  if(building){
   plane.normal.set(0,0,-1);
   plane.constant=T.MathUtils.lerp(bounds.max.z+.05,bounds.min.z*.7,fraction);
  }else plane.constant=T.MathUtils.lerp(.65,Math.max(3.8,layout.height+.25),fraction);
  return plane.constant;
 }
 function dispose(){
  overlay?.dispose();
  root.traverse(o=>o.geometry?.dispose());
  copies.forEach(m=>m.dispose());maps.forEach(t=>t.dispose());root.clear();
 }
 return {root,layout,bounds,slice,dispose,vault,overlay,registration};
}

// A single on-demand canvas survives floor switches, then releases its context
// on close. No animation loop or GPU work while the visitor reads the plan.
export function createSectionView(host,onPick,onFailure){
 const renderer=new T.WebGLRenderer({antialias:true,alpha:true});
 const canvas=renderer.domElement;
 canvas.setAttribute('aria-label','Drag to orbit. Pinch or scroll to zoom.');
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));
 renderer.localClippingEnabled=true;
 renderer.toneMapping=T.ACESFilmicToneMapping;
 renderer.toneMappingExposure=1.05;
 renderer.shadowMap.enabled=true;
 renderer.shadowMap.type=T.PCFShadowMap;
 renderer.shadowMap.autoUpdate=false;
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,1500);
 const sky=new T.HemisphereLight(0xfff9ef,0xc2d8f4,1.55);
 const sun=new T.DirectionalLight(0xffedcd,2.6);
 sun.castShadow=true;
 sun.shadow.mapSize.set(1024,1024);
 sun.shadow.normalBias=.025;sun.shadow.bias=-.00018;
 scene.add(sky,sun,sun.target);
 const pmrem=new T.PMREMGenerator(renderer),studio=new RoomEnvironment();
 const probe=pmrem.fromScene(studio,.04);
 scene.environment=probe.texture;scene.environmentIntensity=.45;
 studio.dispose();pmrem.dispose();
 const controls=new OrbitControls(camera,canvas);
 controls.enablePan=false;controls.maxPolarAngle=Math.PI*.485;controls.minZoom=.58;controls.maxZoom=14;
 const outline=new T.Mesh(new T.BoxGeometry(1,1,1),new T.MeshBasicMaterial({color:0xffb733,transparent:true,opacity:.32,depthWrite:false,toneMapped:false}));
 outline.visible=false;scene.add(outline);
 let model,active=0,pending=0,closed=false,closeUp=false,start;
 const ray=new T.Raycaster(),ground=new T.Plane(new T.Vector3(0,1,0),-.065);
 function render(){
  if(pending||closed)return;
  pending=requestAnimationFrame(()=>{
   pending=0;if(!model||!host.clientWidth||!host.clientHeight)return;
   try{renderer.render(scene,camera);}catch{onFailure();}
  });
 }
 function fit(){
  if(!model||!host.clientWidth||!host.clientHeight)return;
  const {bounds,layout}=model;
  const r=layout?.rooms[active];
  const target=bounds.getCenter(new T.Vector3());
  const size=bounds.getSize(new T.Vector3());
  if(r&&closeUp){target.set(r.x,.9,r.z);size.set(r.w,r.height,r.d);}
  const aspect=host.clientWidth/host.clientHeight;
  const view=model.overlay?new T.Vector3(0,1,.002):layout?new T.Vector3(.36,1.65,1):model.vault?new T.Vector3(.09,.58,1):new T.Vector3(.62,.5,1);
  const right=new T.Vector3().crossVectors(camera.up,view).normalize();
  const up=new T.Vector3().crossVectors(view,right).normalize();
  const span=axis=>Math.abs(axis.x)*size.x+Math.abs(axis.y)*size.y+Math.abs(axis.z)*size.z;
  const half=Math.max(span(right)/aspect,span(up))*.55;
  Object.assign(camera,{left:-half*aspect,right:half*aspect,top:half,bottom:-half,zoom:1});
  camera.updateProjectionMatrix();
  controls.target.copy(target);
  camera.position.copy(target).addScaledVector(view.normalize(),365);
  controls.update();render();
 }
 function resize(){
  if(!host.clientWidth||!host.clientHeight)return;
  renderer.setSize(host.clientWidth,host.clientHeight,false);fit();
 }
 function choose(i){
  active=i;
  model?.overlay?.choose(i);
  const r=model?.layout?.rooms[i];
  outline.visible=!!r;
  if(r){outline.scale.set(r.w-.24,.012,r.d-.24);outline.position.set(r.x,.073,r.z);}
  if(closeUp)fit();render();
 }
 function slice(value){
  const h=model.slice(value);
  if(!model.overlay)renderer.shadowMap.needsUpdate=true;
  render();return h;
 }
 function show(f,level,mode,i,value){
  if(model){scene.remove(model.root);model.dispose();model=null;}
  model=sectionModel(f,level,mode);scene.add(model.root);
  const radius=model.bounds.getSize(new T.Vector3()).length()*.55;
  model.bounds.getCenter(sun.target.position);
  sun.position.copy(sun.target.position).add(new T.Vector3(-98,235,124));
  Object.assign(sun.shadow.camera,{left:-radius,right:radius,top:radius,bottom:-radius,near:1,far:600});
  sun.shadow.camera.updateProjectionMatrix();
  renderer.shadowMap.needsUpdate=true;
  closeUp=false;choose(i);resize();return slice(value);
 }
 function pick(event){
  const layout=model?.layout??model?.registration?.layout;
  if(!layout||!start||start.id!==event.pointerId||Math.hypot(event.clientX-start.x,event.clientY-start.y)>5)return;
  const rect=canvas.getBoundingClientRect();
  ray.setFromCamera({x:(event.clientX-rect.left)*2/rect.width-1,y:1-(event.clientY-rect.top)*2/rect.height},camera);
  ground.constant=-(model.overlay?.root.position.y??.065);
  const p=ray.ray.intersectPlane(ground,new T.Vector3());
  if(p&&model.overlay)model.overlay.root.worldToLocal(p);
  if(p){const i=roomAt(layout,p.x,p.z);if(i>=0)onPick(i);}
 }
 host.replaceChildren(canvas);
 controls.addEventListener('change',render);
 canvas.addEventListener('pointerdown',e=>{start=e.isPrimary?{x:e.clientX,y:e.clientY,id:e.pointerId}:null;});
 canvas.addEventListener('pointerup',pick);
 canvas.addEventListener('webglcontextlost',onFailure);
 const observer=new ResizeObserver(resize);observer.observe(host);
 return {show,choose,slice,exceeds:()=>model?.registration?.overflow.some(x=>x>.05),readout:()=>model?.registration?.readout,frame(room){closeUp=room;fit();},
  dispose(){
   closed=true;cancelAnimationFrame(pending);observer.disconnect();controls.dispose();
   canvas.removeEventListener('webglcontextlost',onFailure);
   model?.dispose();sun.shadow.dispose();probe.dispose();outline.geometry.dispose();outline.material.dispose();
   renderer.dispose();renderer.forceContextLoss();canvas.remove();
  }};
}
