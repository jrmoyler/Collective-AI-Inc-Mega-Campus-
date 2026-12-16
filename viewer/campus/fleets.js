// @ts-nocheck
import * as T from 'three';
import {blenderVehicle} from './vehicle-models.js';
import {FACILITIES} from './data.js';
import {serviceAndroid,serviceDocks} from './android-model.js';
import {createKineticWalk} from './kinetic-walk.js';
import {blenderDrone,parkedSurveyors} from './drone-models.js';
import {createDroneRoutes,createDronePads,SKY_COUPLER} from './drone-routes.js';
import {setSurfaceOffset} from './geometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

// Everything that moves outdoors: autonomous shuttles, freight trucks, androids,
// drones and campus pedestrians. Each agent keeps a real articulated scene graph
// (wheels, joints, rotors) that is posed on the CPU, while drawing goes through
// shared InstancedMeshes keyed by geometry + material: ~50 draws for ~290 agents.

// ---------------------------------------------------------------- textures
// DataTextures only, so Node tests and GLB export work without a DOM canvas.
function dataTexture(size,fn,{srgb=true,wrap=false}={}){
 const data=new Uint8Array(size*size*4);let seed=91813;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const [r,g,b,a=255]=fn((x+.5)/size,(y+.5)/size,rand);const o=(y*size+x)*4;data[o]=r;data[o+1]=g;data[o+2]=b;data[o+3]=a;}
 const tex=new T.DataTexture(data,size,size);tex.needsUpdate=true;if(srgb)tex.colorSpace=T.SRGBColorSpace;
 tex.wrapS=tex.wrapT=wrap?T.RepeatWrapping:T.ClampToEdgeWrapping;tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.generateMipmaps=true;return tex;
}
const smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
const TEX={
 // Superellipse contact shadow: dense under the chassis, soft penumbra outside.
 contact:dataTexture(64,(u,v)=>{const x=Math.abs(u*2-1),y=Math.abs(v*2-1),d=Math.pow(x**4+y**4,.25);return [0,0,0,Math.round(255*.78*Math.pow(1-smooth(.35,1,d),1.4))];},{srgb:false}),
 blob:dataTexture(32,(u,v)=>{const d=Math.hypot(u*2-1,v*2-1);return [0,0,0,Math.round(255*.55*Math.pow(1-smooth(.1,1,d),1.6))];},{srgb:false}),
 // Rotor disc as a long exposure: transparent hub, faint banded sweep, dark tips.
 rotorBlur:dataTexture(128,(u,v)=>{const r=Math.hypot(u*2-1,v*2-1);if(r>1||r<.16)return [20,22,24,0];const band=.06+.035*Math.sin(r*46)+.2*smooth(.86,.95,r)*(1-smooth(.97,1,r));return [26,28,31,Math.round(255*band)];}),
 // Moulded shell seams for android panels (capsule UV: u around, v along).
 seams:dataTexture(128,(u,v)=>{const line=(p,c,w)=>Math.abs(p-c)<w;const seam=line(v,.26,.006)||line(v,.74,.006)||line(u,.25,.004)||line(u,.75,.004);const n=244+Math.sin(u*40)*1.2;return seam?[150,154,158]:[n,n+1,n-1];}),
 cloth:dataTexture(64,(u,v,r)=>{const w=128+((Math.floor(u*64)+Math.floor(v*64))%2?14:-14)+(r()-.5)*40;return [w,w,w];},{srgb:false,wrap:true}),
 kraft:dataTexture(64,(u,v,r)=>{const tape=Math.abs(u-.5)<.09;const n=(r()-.5)*18;return tape?[214+n*.3,190+n*.3,150]:[176+n,132+n,86+n*.6];}),
};
TEX.cloth.repeat.set(6,6);

// ---------------------------------------------------------------- materials
// Local, cloned-from-nothing materials: fleets never mutate the shared palette.
const phys=p=>new T.MeshPhysicalMaterial({envMapIntensity:1.15,...p});
const std=p=>new T.MeshStandardMaterial({envMapIntensity:1,...p});
export const FLEET_MATERIALS={
 paint:phys({name:'pearl white clearcoat',color:0xd9dcd8,roughness:.36,clearcoat:1,clearcoatRoughness:.05}),
 cabPaint:phys({name:'graphite clearcoat',color:0x2c3237,roughness:.38,metalness:.08,clearcoat:1,clearcoatRoughness:.08}),
 glass:phys({name:'tinted laminated glass',color:0x0b141a,roughness:.035,metalness:.25,clearcoat:1,clearcoatRoughness:.02,envMapIntensity:2.3}),
 trim:std({name:'satin black trim',color:0x15181b,roughness:.55,metalness:.15}),
 sensor:phys({name:'sensor glass',color:0x07090b,roughness:.1,clearcoat:1,clearcoatRoughness:.03,envMapIntensity:1.8}),
 alu:std({name:'brushed aluminium',color:0xc3c8cc,metalness:1,roughness:.26}),
 tire:std({name:'tyre rubber',color:0x151617,roughness:.9}),
 rim:std({name:'machined alloy',color:0xa9b0b5,metalness:.95,roughness:.28}),
 brake:std({name:'brake disc',color:0x3b3f43,metalness:.8,roughness:.45}),
 head:std({name:'LED headlamp',color:0xffffff,emissive:0xfff3dc,emissiveIntensity:2.4,roughness:.2}),
 tail:std({name:'LED tail lamp',color:0x3a0503,emissive:0xff2414,emissiveIntensity:2.1,roughness:.25}),
 amber:std({name:'LED indicator',color:0x3a2000,emissive:0xff9a1f,emissiveIntensity:1.5,roughness:.25}),
 status:std({name:'autonomy status teal',color:0x0a2a25,emissive:0x00d9b5,emissiveIntensity:1.6,roughness:.3}),
 gold:std({name:'gold accent',color:0xd4a843,metalness:.9,roughness:.3}),
 contact:setSurfaceOffset(new T.MeshBasicMaterial({name:'contact shadow',color:0x000000,map:TEX.contact,transparent:true,depthWrite:false}),-4,-4),
 blob:setSurfaceOffset(new T.MeshBasicMaterial({name:'foot shadow',color:0x000000,map:TEX.blob,transparent:true,depthWrite:false}),-4,-4),
 carbon:std({name:'carbon fibre',color:0x1d2024,roughness:.38,metalness:.3}),
 droneShell:phys({name:'drone shell',color:0xe9ebea,roughness:.36,clearcoat:.6,clearcoatRoughness:.1}),
 motor:std({name:'anodised motor bell',color:0x2c3036,metalness:.85,roughness:.33}),
 prop:std({name:'propeller',color:0x131517,roughness:.45,transparent:true,opacity:.55,depthWrite:false}),
 rotorBlur:new T.MeshBasicMaterial({name:'rotor blur',color:0xffffff,map:TEX.rotorBlur,transparent:true,depthWrite:false,side:T.DoubleSide}),
 navRed:std({name:'port nav light',color:0x300000,emissive:0xff2010,emissiveIntensity:3}),
 navGreen:std({name:'starboard nav light',color:0x002a08,emissive:0x19ff5a,emissiveIntensity:3}),
 strobe:std({name:'anti-collision strobe',color:0xffffff,emissive:0xffffff,emissiveIntensity:4}),
 kraft:std({name:'corrugated parcel',color:0xffffff,map:TEX.kraft,roughness:.92}),
 androidShell:phys({name:'android white shell',color:0xe4e6e3,map:TEX.seams,roughness:.3,clearcoat:.55,clearcoatRoughness:.12}),
 androidJoint:std({name:'android graphite joint',color:0x2b3036,metalness:.6,roughness:.36}),
 visor:phys({name:'android visor',color:0x040608,roughness:.05,metalness:.2,clearcoat:1,clearcoatRoughness:.02,envMapIntensity:2.2}),
 rubber:std({name:'elastomer',color:0x1a1c1e,roughness:.75}),
 skin:std({name:'skin',color:0xffffff,roughness:.55}),
 cloth:std({name:'woven cloth',color:0xffffff,roughness:.88,bumpMap:TEX.cloth,bumpScale:.35}),
 hair:std({name:'hair',color:0xffffff,roughness:.52}),
 shoe:std({name:'footwear',color:0xffffff,roughness:.5}),
};
const M=FLEET_MATERIALS;

// ---------------------------------------------------------------- geometry kit
const cache=new Map();
function cached(key,build){if(!cache.has(key))cache.set(key,build());return cache.get(key);}
const tmpM=new T.Matrix4(),tmpQ=new T.Quaternion(),tmpE=new T.Euler(),tmpV=new T.Vector3(),tmpS=new T.Vector3();
function bake(geometry,p=[0,0,0],r=[0,0,0],s=[1,1,1]){
 const g=geometry.index?geometry.toNonIndexed():geometry.clone();
 tmpM.compose(tmpV.set(...p),tmpQ.setFromEuler(tmpE.set(r[0],r[1],r[2])),tmpS.set(...s));g.applyMatrix4(tmpM);
 for(const k of Object.keys(g.attributes))if(!['position','normal','uv'].includes(k))g.deleteAttribute(k);
 if(!g.attributes.uv)g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count*2),2));
 g.clearGroups();return g;
}
// Merges baked parts by material. Returned meshes share immutable buffers.
class Kit{
 constructor(){this.parts=new Map();}
 add(material,geometry,p,r,s,dispose=true){if(!this.parts.has(material))this.parts.set(material,[]);this.parts.get(material).push(bake(geometry,p,r,s));if(dispose)geometry.dispose();return this;}
 box(material,w,h,d,p,radius=0,r){return this.add(material,radius>0?new RoundedBoxGeometry(w,h,d,2,Math.min(radius,w/2-.001,h/2-.001,d/2-.001)):new T.BoxGeometry(w,h,d),p,r);}
 cyl(material,rt,rb,h,p,r,n=20,open=false){return this.add(material,new T.CylinderGeometry(rt,rb,h,n,1,open),p,r);}
 sphere(material,rad,p,s,n=16){return this.add(material,new T.SphereGeometry(rad,n,Math.max(8,n*.6|0)),p,[0,0,0],s);}
 capsule(material,rad,len,p,r,s){return this.add(material,new T.CapsuleGeometry(rad,len,4,12),p,r,s);}
 build(){const out=[];for(const [material,gs] of this.parts){const g=mergeGeometries(gs,false);gs.forEach(x=>x.dispose());g.computeBoundingSphere();out.push({geometry:g,material});}this.parts.clear();return out;}
}
function meshesFrom(defs,name){return defs.map(({geometry,material})=>{const m=new T.Mesh(geometry,material);m.name=name;m.castShadow=!material.transparent;m.receiveShadow=true;return m;});}

// Rounded side-profile silhouettes extruded across the vehicle width give real
// beveled coachwork (wheel arches, raked glass) instead of stacked boxes.
function roundedShape(pts){
 const s=new T.Shape(),n=pts.length,P=i=>pts[(i+n)%n];
 const along=(a,b,d)=>{const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1;return [a[0]+dx/l*d,a[1]+dy/l*d];};
 for(let i=0;i<n;i++){
  const c=P(i),a=P(i-1),b=P(i+1);const r=Math.min(c[2]||0,Math.hypot(a[0]-c[0],a[1]-c[1])/2,Math.hypot(b[0]-c[0],b[1]-c[1])/2);
  const p1=along(c,a,r),p2=along(c,b,r);if(i===0)s.moveTo(...p1);else s.lineTo(...p1);if(r>0)s.quadraticCurveTo(c[0],c[1],p2[0],p2[1]);
 }
 s.closePath();return s;
}
function sideExtrude(pts,width,bevel=.06){
 const shape=roundedShape(pts.map(([z,y,r])=>[-z,y,r])),depth=Math.max(.01,width-2*bevel);
 const g=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:bevel>0,bevelThickness:bevel,bevelSize:bevel,bevelOffset:-bevel,bevelSegments:3,curveSegments:10});
 g.translate(0,0,-depth/2);g.rotateY(Math.PI/2);return g;
}
function arch(points,cz,cy,r,bottom){points.push([cz+r+.02,bottom,0]);for(let i=0;i<=12;i++){const a=i/12*Math.PI;points.push([cz+r*Math.cos(a),cy+r*Math.sin(a)+.02,0]);}points.push([cz-r-.02,bottom,0]);}

// ---------------------------------------------------------------- wheels
function wheelDefs(r,tw){
 return cached(`wheel-${r}-${tw}`,()=>{
  const k=new Kit(),h=tw/2;
  const profile=[[r*.64,-h],[r*.9,-h],[r*.975,-h+.03],[r,-h+.075],[r,h-.075],[r*.975,h-.03],[r*.9,h],[r*.64,h]].map(([x,y])=>new T.Vector2(x,y));
  k.add(M.tire,new T.LatheGeometry(profile,36),[0,0,0],[0,0,-Math.PI/2]);
  k.cyl(M.brake,r*.56,r*.56,.03,[h*.1,0,0],[0,0,Math.PI/2],28);
  k.cyl(M.rim,r*.645,r*.645,tw*.86,[0,0,0],[0,0,Math.PI/2],32,true);
  k.add(M.rim,new T.TorusGeometry(r*.64,.022,8,36),[h*.82,0,0],[0,Math.PI/2,0]);
  for(let i=0;i<5;i++){const a=i/5*Math.PI*2;k.box(M.rim,.035,r*.5,.075,[h*.72,Math.cos(a)*r*.37,Math.sin(a)*r*.37],.012,[a,0,0]);}
  k.cyl(M.rim,r*.15,r*.17,.07,[h*.76,0,0],[0,0,Math.PI/2],20);
  k.cyl(M.trim,r*.08,r*.08,.02,[h*.8,0,0],[0,0,Math.PI/2],16);
  return k.build();
 });
}
function wheel(root,x,y,z,r,tw){
 const assembly=new T.Group();assembly.name='rolling wheel';assembly.position.set(x,y,z);root.add(assembly);
 for(const m of meshesFrom(wheelDefs(r,tw),'wheel')){if(x<0)m.rotation.y=Math.PI;assembly.add(m);}
 return assembly;
}

// ---------------------------------------------------------------- vehicles
function shuttleDefs(){
 return cached('shuttle',()=>{
  const k=new Kit(),L=5.6,W=2.2,a=1.85,wr=.42,belt=1.2;
  const lower=[[L/2,belt,.12],[L/2,.44,.24],[L/2-.34,.25,.14]];arch(lower,a,wr,.5,.25);arch(lower,-a,wr,.5,.25);lower.push([-L/2+.34,.25,.14],[-L/2,.44,.24],[-L/2,belt,.12]);
  k.add(M.paint,sideExtrude(lower,W,.035));
  k.add(M.glass,sideExtrude([[L/2-.03,belt-.04,0],[L/2-.14,2.3,.36],[-L/2+.14,2.3,.36],[-L/2+.03,belt-.04,0]],W-.07,.05));
  k.add(M.paint,sideExtrude([[L/2-.11,2.2,0],[L/2-.2,2.43,.16],[-L/2+.2,2.43,.16],[-L/2+.11,2.2,0]],W-.02,.07));
  // Corner pillars, black B-pillar door frames and flush panel gaps.
  for(const sx of [-1,1])for(const sz of [-1,1])k.box(M.trim,.1,1.04,.1,[sx*(W/2-.075),1.72,sz*(L/2-.1)],.035,[sz*.05,0,0]);
  for(const sx of [-1,1]){
   for(const z of [-1.28,0,1.28])k.box(M.trim,.03,1.0,z===0?.05:.035,[sx*(W/2-.025),1.72,z]);
   for(const z of [-1.28,0,1.28])k.box(M.trim,.012,.86,.012,[sx*(W/2+.004),.74,z]);
   k.box(M.trim,.012,.012,2.56,[sx*(W/2+.004),.3+.02,0]);
   k.box(M.gold,.012,.028,L*.86,[sx*(W/2+.006),belt-.03,0]);
   k.box(M.trim,.07,.12,.16,[sx*(W/2+.04),1.92,L/2-.32],.03);
   k.box(M.sensor,.02,.07,.07,[sx*(W/2+.075),1.92,L/2-.28],.01);
  }
  for(const sz of [-1,1]){
   const face=sz*(L/2+.012);
   k.box(M.sensor,W*.62,.2,.04,[0,.64,face],.06);
   k.box(sz>0?M.head:M.tail,W*.8,.042,.03,[0,.98,face+sz*.004],.01);
   for(const sx of [-1,1]){k.box(sz>0?M.head:M.tail,.3,.1,.035,[sx*(W/2-.32),.92,face],.03);k.box(M.amber,.12,.05,.03,[sx*(W/2-.12),.82,face],.015);}
   k.box(M.trim,W*.94,.12,.08,[0,.33,sz*(L/2-.02)],.04);
   k.box(M.status,.5,.035,.02,[0,2.28,sz*(L/2-.2)]);
  }
  // The split door has a recessed threshold, a flush reader and two grab rails.
  for(const side of [-1,1]){
   const skin=side*(W/2+.018);
   k.box(M.trim,.09,.12,1.56,[skin,.27,0],.015);
   for(const z of [-.21,.21]){
    k.box(M.trim,.035,.26,.055,[skin,.97,z],.01);
    k.box(M.gold,.04,.17,.018,[skin+side*.017,.97,z]);
   }
   k.box(M.sensor,.04,.17,.13,[skin,1.36,.38],.012);
   k.box(M.status,.018,.015,.08,[skin+side*.027,1.41,.38]);
  }
  // Two low-profile condenser cassettes are legible even from the aerial view.
  for(const z of [-1.18,1.18]){
   k.box(M.paint,1.28,.17,1.42,[0,2.50,z],.07);
   k.box(M.trim,.96,.03,1.13,[0,2.595,z],.012);
   for(let slat=-3;slat<=3;slat++)
    k.box(M.alu,.94,.032,.045,[0,2.617,z+slat*.137],0,[-.19,0,0]);
  }
  k.box(M.trim,W-.3,.12,2*a-1.1,[0,.3,0]);
  for(const sx of [-1,1])for(const sz of [-1,1]){k.cyl(M.trim,.1,.11,.05,[sx*(W/2-.25),2.47,sz*(L/2-.4)]);k.cyl(M.sensor,.085,.085,.12,[sx*(W/2-.25),2.55,sz*(L/2-.4)],undefined,24);}
  k.box(M.trim,.95,.1,.46,[0,2.47,0],.04);k.cyl(M.sensor,.13,.13,.14,[0,2.58,0],undefined,24);
  k.add(M.contact,new T.PlaneGeometry(W+1.1,L+1.2),[0,.035,0],[-Math.PI/2,0,0]);
  return {defs:k.build(),wheels:[[W/2-.15,wr,a],[W/2-.15,wr,-a]],wr,tw:.25,L};
 });
}
function freightDefs(){
 return cached('freight',()=>{
  const k=new Kit(),L=8.4,W=2.45,wr=.5,af=L/2-1.35,ar=-L/2+1.7,cabBack=L/2-2.15;
  const cab=[[L/2,1.3,.14],[L/2,.5,.22],[L/2-.35,.36,.12]];arch(cab,af,wr,.6,.36);cab.push([cabBack,.36,0],[cabBack,2.78,0],[L/2-1.05,2.78,.35],[L/2-.14,1.62,.22]);
  k.add(M.cabPaint,sideExtrude(cab,W,.035));
  k.add(M.cabPaint,sideExtrude([[L/2-1.0,2.7,0],[cabBack-.05,2.7,0],[cabBack-.05,3.42,0],[L/2-1.55,3.34,.4]],W-.24,.08));
  const s=Math.atan2(1.16,.91);k.box(M.glass,W-.36,1.36,.05,[0,2.22,L/2-.6],.03,[-(Math.PI/2-s),0,0]);
  for(const sx of [-1,1]){
   k.box(M.glass,.04,.72,.95,[sx*(W/2+.004),2.05,L/2-1.55],.02);
   k.box(M.trim,.05,.78,.035,[sx*(W/2+.006),2.05,L/2-1.05]);
   k.box(M.trim,.012,1.5,.012,[sx*(W/2+.004),1.3,L/2-2.0]);
   k.box(M.trim,.05,.12,.28,[sx*(W/2+.05),2.2,L/2-.95],.03);k.box(M.sensor,.03,.08,.08,[sx*(W/2+.09),2.2,L/2-.84],.01);
   k.box(M.amber,.02,.06,.14,[sx*(W/2+.01),1.1,L/2-.6],.01);
  }
  // Cargo box: panel posts, aluminium corner cappings, roll-up door slats.
  const bz=(-L/2+cabBack-.08)/2,bl=cabBack-.08+L/2,by=2.3,bh=2.4;
  k.box(M.paint,W,bh,bl,[0,by,bz],.05);
  for(const sx of [-1,1]){
   for(let z=-L/2+.6;z<cabBack-.3;z+=.62)k.box(M.alu,.018,bh-.14,.045,[sx*(W/2+.006),by,z]);
   for(const y of [by-bh/2+.04,by+bh/2-.04])k.box(M.alu,.06,.07,bl,[sx*(W/2-.012),y,bz],.02);
   for(const z of [-L/2+.02,cabBack-.1])k.box(M.alu,.07,bh,.07,[sx*(W/2-.02),by,z],.02);
   k.box(M.gold,.012,.05,bl*.92,[sx*(W/2+.012),1.36,bz]);
   k.box(M.trim,.05,.36,af-ar-2.6,[sx*(W/2-.12),.78,(af+ar)/2-.1]);
   k.box(M.trim,.3,.12,1.35,[sx*(W/2-.14),1.06,ar],.05);
   k.box(M.rubber,.28,.34,.02,[sx*(W/2-.15),.5,ar-.78]);
  }
  for(let y=1.25;y<3.45;y+=.19)k.box(M.alu,W-.22,.018,.012,[0,y,-L/2-.006]);
  k.box(M.alu,W-.16,.05,.03,[0,1.16,-L/2-.01]);
  for(const sx of [-1,1]){k.box(M.tail,.1,.34,.03,[sx*(W/2-.12),1.0,-L/2-.02],.02);k.box(M.amber,.1,.1,.03,[sx*(W/2-.12),.76,-L/2-.02],.02);}
  // Rear lift gate in its transit position, with folded arms and traction ribs.
  k.box(M.alu,W*.76,.51,.075,[0,.91,-L/2-.065],.028);
  for(const side of [-1,1]){
   k.box(M.trim,.085,.38,.09,[side*W*.28,.83,-L/2-.12],.016,[0,0,side*.18]);
   k.box(M.amber,.19,.035,.025,[side*W*.32,1.09,-L/2-.116]);
   k.box(M.alu,.055,.08,.44,[side*(W/2+.025),.65,af-.75]);
  }
  for(let rib=-4;rib<=4;rib++)
   k.box(M.trim,.026,.29,.012,[rib*.12,.92,-L/2-.11]);
  k.box(M.trim,W*.96,.16,.14,[0,.62,-L/2+.02],.04);
  k.box(M.trim,W-.95,.28,L-1.1,[0,.72,-.3]);
  k.box(M.sensor,W*.56,.46,.04,[0,.82,L/2+.01],.04);
  k.box(M.head,W*.82,.04,.03,[0,1.16,L/2+.02],.01);
  for(const sx of [-1,1]){k.box(M.head,.34,.13,.04,[sx*(W/2-.36),.98,L/2+.012],.04);k.box(M.amber,.12,.06,.03,[sx*(W/2-.12),.9,L/2+.012],.02);}
  k.box(M.trim,W*.98,.18,.12,[0,.46,L/2-.02],.05);
  k.box(M.status,.6,.035,.02,[0,2.72,L/2-1.02]);
  for(const sx of [-1,1]){k.cyl(M.trim,.1,.11,.05,[sx*(W/2-.3),2.8,L/2-1.2]);k.cyl(M.sensor,.09,.09,.13,[sx*(W/2-.3),2.88,L/2-1.2],undefined,24);}
  k.add(M.contact,new T.PlaneGeometry(W+1.1,L+1.2),[0,.035,0],[-Math.PI/2,0,0]);
  return {defs:k.build(),wheels:[[W/2-.18,wr,af],[W/2-.18,wr,ar]],wr,tw:.3,L};
 });
}
function fallbackRover(){
 const root=new T.Group();root.name='rover';
 const k=new Kit();
 k.box(M.trim,.49,.26,1.14,[0,.23,0],.04);
 k.box(M.paint,.76,.1,1.18,[0,.35,0],.028);
 k.box(M.cabPaint,.62,.2,.75,[0,.505,-.105],.018);
 k.cyl(M.sensor,.09,.09,.21,[0,.51,.44]);
 for(const mesh of meshesFrom(k.build(),'coachwork'))root.add(mesh);
 root.userData.wheels=[];root.userData.wheelRadius=.143;
 for(const side of [-1,1])for(const axle of [-.36,.36])
  root.userData.wheels.push(wheel(root,side*.335,.143,axle,.143,.13));
 return root;
}
function vehicle(freight){
 const spec=freight?freightDefs():shuttleDefs();
 const root=new T.Group();root.name=freight?'freight':'shuttle';
 for(const m of meshesFrom(spec.defs,'coachwork'))root.add(m);
 root.userData.wheels=[];
 for(const [x,y,z] of spec.wheels)for(const side of [-1,1])root.userData.wheels.push(wheel(root,side*x,y,z,spec.wr,spec.tw));
 root.userData.wheelRadius=spec.wr;return root;
}

// ---------------------------------------------------------------- drones
function bladeGeometry(r){
 return cached(`blade-${r}`,()=>{
  const shape=new T.Shape();shape.moveTo(.03,-.022);shape.quadraticCurveTo(r*.3,-.05,r*.92,-.022);shape.quadraticCurveTo(r,0,r*.92,.018);shape.quadraticCurveTo(r*.35,.034,.03,.02);shape.closePath();
  const one=new T.ExtrudeGeometry(shape,{depth:.01,bevelEnabled:false,curveSegments:6});one.rotateX(-Math.PI/2);
  const two=one.clone().rotateY(Math.PI);const hub=new T.CylinderGeometry(.035,.035,.03,12);
  const g=mergeGeometries([bake(one),bake(two),bake(hub)]);one.dispose();two.dispose();hub.dispose();return g;
 });
}
function rotor(root,x,z,r){
 const hyp=Math.hypot(x,z),ar=.045;
 const arm=new T.Mesh(cached(`arm-${hyp}`,()=>new T.CapsuleGeometry(ar,hyp-ar*2,4,10)),M.carbon);arm.position.set(x*.5,0,z*.5);arm.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(x,0,z).normalize());arm.name='rotor arm';arm.castShadow=true;root.add(arm);
 const motor=new T.Mesh(cached('motor',()=>{const k=new Kit();k.cyl(M.motor,.1,.12,.13,[0,.07,0],undefined,20);k.cyl(M.motor,.075,.075,.06,[0,-.02,0],undefined,16);return k.build()[0].geometry;}),M.motor);motor.name='rotor motor';motor.position.set(x,0,z);motor.castShadow=true;root.add(motor);
 const blade=new T.Mesh(bladeGeometry(r),M.prop);blade.name='rotor blade';blade.position.set(x,.16,z);root.add(blade);
 const blur=new T.Mesh(cached(`blur-${r}`,()=>new T.CircleGeometry(r,40).rotateX(-Math.PI/2)),M.rotorBlur);blur.name='rotor blur';blur.position.set(x,.165,z);root.add(blur);
 return blade;
}
function droneBodyDefs(cargo){
 return cached(`drone-${cargo}`,()=>{
  const k=new Kit(),s=cargo?1.35:1;
  k.box(M.droneShell,.62*s,.24*s,.92*s,[0,.02,0],.11*s);
  k.box(M.carbon,.44*s,.06*s,.55*s,[0,.15*s,-.05],.03);
  k.cyl(M.droneShell,.09,.1,.05,[0,.2*s,-.25*s],undefined,20);
  k.box(M.carbon,.34*s,.12*s,.52*s,[0,-.15*s,-.05],.04);
  // Raised shoulders protect the battery tray and give the two classes
  // distinct profiles from the roof camera as well as from ground level.
  for(const side of [-1,1]){
   const shoulder=cargo?M.carbon:M.droneShell;
   k.add(shoulder,sideExtrude([[-.56*s,.025,0],[-.43*s,.18,.06],
    [.09*s,.19,.05],[.45*s,.045,.035],[.3*s,-.055,.04],[-.4*s,-.07,.025]],.15*s,.024),
    [side*.27*s,0,0]);
   for(let vent=0;vent<4;vent++)
    k.box(M.carbon,.018,.052,.027,[side*.349*s,.057,-.28*s+vent*.056],0,[.3,0,0]);
  }
  if(cargo){
   k.sphere(M.sensor,.07,[0,-.12,.62],[1,.7,1],16);
   // A reusable four-corner lifting cradle carries the parcel under the airframe.
   for(const side of [-1,1]){
    for(const end of [-1,1]){
     k.box(M.alu,.045,.69,.045,[side*.495,-.67,end*.385]);
     k.box(M.alu,.059,.082,.12,[side*.507,-1.025,end*.36],.016);
    }
    // Struts tie the landing skids and cradle back to the airframe.
    k.box(M.carbon,1.17,.055,.078,[0,-.16,side*.375],.012);
    k.box(M.alu,.055,.05,.99,[side*.507,-1.048,0]);
   }
  }else{
   for(const side of [-1,1])
    k.box(M.carbon,.038,.14,.045,[side*.134,-.17,.30],.009);
  }
  const legY=cargo?-1.2:-.55,legX=cargo?.62:.3;
  for(const sx of [-1,1]){
   for(const sz of [-1,1])k.capsule(M.carbon,.022,Math.abs(legY)-.12,[sx*legX*.92,(legY-.1)/2,sz*.28*s],[0,0,sx*.08]);
   k.capsule(M.carbon,.028,.95*s,[sx*legX,legY,0],[Math.PI/2,0,0]);
  }
  if(cargo){
   k.box(M.kraft,.95,.62,.75,[0,-.72,0],.03);
   for(const sx of [-1,1]){k.box(M.alu,.04,.5,.05,[sx*.5,-.45,0]);k.box(M.alu,.042,.04,.5,[sx*.5,-.7,0]);}
   k.box(M.alu,.9,.04,.08,[0,-.2,0]);
  }
  return k.build();
 });
}
function surveyGimbal(){
 const pivot=new T.Group();
 pivot.name='stabilized survey camera';
 pivot.position.set(0,-.245,.30);
 const defs=cached('survey optics',()=>{
  const kit=new Kit();
  kit.sphere(M.carbon,.13,[0,0,0],[1,.89,1],18);
  kit.box(M.droneShell,.19,.106,.052,[0,-.01,.093],.025);
  for(const side of [-1,1]){
   kit.cyl(M.carbon,.038,.04,.044,[side*.05,-.01,.122],[Math.PI/2,0,0],16);
   kit.sphere(M.sensor,.028,[side*.05,-.01,.147],[1,1,.34],14);
  }
  return kit.build();
 });
 pivot.add(...meshesFrom(defs,'stereo optics'));
 return pivot;
}
function drone(cargo=false){
 const root=new T.Group();root.name=cargo?'cargo-drone':'survey-drone';root.rotation.order='YXZ';
 for(const m of meshesFrom(droneBodyDefs(cargo),'airframe')){
  if(m.material===M.kraft){m.name='parcel';root.userData.parcel=m;}
  root.add(m);
 }
 if(cargo){
  const rail=cached('parcel rail',()=>new T.BoxGeometry(1.02,.05,.065));
  root.userData.rails=[-1,1].map(side=>{
   const bar=new T.Mesh(rail,M.carbon);
   bar.name='sliding cradle rail';
   bar.position.set(0,-1.056,side*.325);
   bar.castShadow=true;
   root.add(bar);
   return bar;
  });
 }else{
  const gimbal=surveyGimbal();
  root.add(gimbal);
  root.userData.gimbal=gimbal;
 }
 const blades=[],span=cargo?1.25:.9,rr=cargo?.62:.46;
 // Front pair first so nav lights sit on the correct side: +x is port (left).
 for(const [x,z] of [[1,1],[-1,1],[-1,-1],[1,-1]])blades.push(rotor(root,x*span,z*span,rr));
 const lights=[[M.navRed,span,span],[M.navGreen,-span,span],[M.strobe,span,-span],[M.strobe,-span,-span]];
 for(const [mat,x,z] of lights){const l=new T.Mesh(cached('nav',()=>new T.SphereGeometry(.035,10,8)),mat);l.name='nav light';l.position.set(x,-.07,z);root.add(l);}
 const strobe=new T.Mesh(cached('strobe',()=>new T.SphereGeometry(.045,10,8)),M.strobe);strobe.name='strobe';strobe.position.set(0,cargo?.25:.19,cargo?.2:.14);root.add(strobe);
 root.rotorBlades=blades;root.userData.strobe=strobe;return root;
}

// ---------------------------------------------------------------- humanoids
// Shared rig for androids and people. Proportions are for a 1.75 m adult and
// scaled per individual; limbs hinge at hip/knee/ankle and shoulder/elbow.
const BODY={thigh:.44,shin:.43,ankle:.085,hipHalf:.1,torsoBase:.07,shoulderY:.44,shoulderHalf:.19,upper:.29,fore:.26,neck:.5};
function personParts(style){
 return cached(`person-${style.hair}`,()=>{
  const pk=(fn)=>{const k=new Kit();fn(k);return k.build()[0].geometry;};
  const torsoProfile=[[0,-.03],[.15,-.03],[.158,.08],[.168,.22],[.18,.33],[.178,.4],[.15,.455],[.09,.492],[.05,.505],[0,.51]].map(([x,y])=>new T.Vector2(x,y));
  const hairShort=k=>{k.add(M.hair,new T.SphereGeometry(.108,22,12,0,Math.PI*2,0,Math.PI*.6),[0,.004,-.012],[-.2,0,0],[.97,1.12,1.08]);};
  const hair=style.hair==='none'?null:pk(k=>{hairShort(k);if(style.hair==='long')k.capsule(M.hair,.085,.16,[0,-.1,-.06],[.12,0,0],[1.1,1,.62]);if(style.hair==='bun')k.sphere(M.hair,.052,[0,.09,-.1],[1,1,1],14);});
  return {
   pelvis:cached('p-pelvis',()=>pk(k=>k.box(M.cloth,.33,.2,.21,[0,.02,0],.08))),
   torso:cached('p-torso',()=>pk(k=>k.add(M.cloth,new T.LatheGeometry(torsoProfile,22),[0,0,0],[0,0,0],[1,1,.64]))),
   neck:cached('p-neck',()=>pk(k=>k.cyl(M.skin,.05,.056,.13,[0,.05,0],undefined,14))),
   head:cached('p-head',()=>pk(k=>{k.sphere(M.skin,.1,[0,0,0],[.93,1.13,1.04],24);k.add(M.skin,new T.ConeGeometry(.017,.05,8),[0,-.01,.108],[Math.PI/2,0,0]);for(const sx of [-1,1])k.sphere(M.skin,.02,[sx*.09,0,-.008],[.35,.9,.7],8);})),
   hair,
   upper:cached('p-upper',()=>pk(k=>k.capsule(M.cloth,.047,.22,[0,-.14,0]))),
   fore:cached('p-fore',()=>pk(k=>k.capsule(M.cloth,.039,.19,[0,-.13,0]))),
   hand:cached('p-hand',()=>pk(k=>k.sphere(M.skin,.046,[0,-.07,.006],[.78,1.6,.62],12))),
   thigh:cached('p-thigh',()=>pk(k=>k.capsule(M.cloth,.076,.33,[0,-.22,0]))),
   shin:cached('p-shin',()=>pk(k=>k.capsule(M.cloth,.055,.34,[0,-.215,0]))),
   shoe:cached('p-shoe',()=>pk(k=>k.box(M.shoe,.105,.085,.27,[0,-.043,.055],.035))),
   backpack:cached('p-pack',()=>pk(k=>{k.box(M.cloth,.28,.38,.13,[0,.27,-.165],.05);k.box(M.cloth,.2,.14,.05,[0,.18,-.235],.02);})),
   blob:cached('p-blob',()=>new T.PlaneGeometry(.9,.9).rotateX(-Math.PI/2)),
  };
 });
}
// Radius stations follow the silhouette of the actuator underneath. The
// shell flares at bearing housings and narrows where the joints articulate.
function actuatorShell(kit,stations,depth,offset=0){
 const profile=stations.map(([y,radius])=>new T.Vector2(radius,y));
 kit.add(M.androidShell,new T.LatheGeometry(profile,18),[0,0,offset],[0,0,0],[1,1,depth]);
}
function androidParts(){
 return cached('android-parts',()=>{
  const part=fn=>{const k=new Kit();fn(k);return k.build();};
  const chestProfile=[[0,.12],[.13,.12],[.16,.2],[.175,.32],[.17,.41],[.14,.46],[.07,.49],[0,.495]].map(([x,y])=>new T.Vector2(x,y));
  return {
   pelvis:part(k=>{k.box(M.androidJoint,.3,.16,.19,[0,.02,0],.06);k.box(M.androidShell,.34,.1,.21,[0,.06,0],.045);}),
   torso:part(k=>{k.cyl(M.androidJoint,.11,.12,.16,[0,.06,0],undefined,20);for(const y of [.02,.07,.12])k.add(M.androidJoint,new T.TorusGeometry(.117,.01,6,24),[0,y,0],[Math.PI/2,0,0]);
    k.add(M.androidShell,new T.LatheGeometry(chestProfile,24),[0,0,0],[0,0,0],[1,1,.66]);k.box(M.androidJoint,.24,.28,.08,[0,.31,-.12],.03);k.box(M.status,.06,.018,.01,[0,.36,.118]);
    // Split breastplate, flexible centre reveal and dorsal cooling vanes.
    for(const side of [-1,1]){
     k.sphere(M.androidShell,.07,[side*.19,.44,0],[1,.8,1],16);
     k.box(M.androidShell,.129,.13,.043,[side*.077,.335,.098],.019,[0,side*.22,-side*.12]);
     k.box(M.androidJoint,.016,.079,.019,[side*.112,.345,.128],.006,[0,.17*side,-side*.12]);
     for(let vent=0;vent<4;vent++)
      k.box(M.androidJoint,.08,.011,.038,[side*.072,.24+vent*.029,-.148],0,[-.29,0,side*.10]);
    }
    k.box(M.status,.046,.012,.008,[0,.415,.089]);
    k.box(M.status,.108,.012,.009,[0,.407,-.162]);
    for(const side of [-1,1])
     k.cyl(M.gold,.039,.039,.012,[side*.248,.44,0],[0,0,Math.PI/2],20);
   }),
   neck:part(k=>{k.cyl(M.androidJoint,.042,.05,.12,[0,.05,0],undefined,14);}),
   head:part(k=>{
    k.sphere(M.androidShell,.112,[0,0,0],[.9,1.08,1],24);
    k.add(M.visor,new T.SphereGeometry(.114,24,12,Math.PI/2-.95,1.9,Math.PI*.36,Math.PI*.27),
     [0,0,.002],[0,0,0],[.9,1.08,1]);
    for(const side of [-1,1]){
     k.cyl(M.androidJoint,.035,.035,.03,[side*.1,0,-.01],[0,0,Math.PI/2],14);
     k.box(M.androidShell,.034,.067,.055,[side*.084,-.043,.032],.012,[.25,0,side*.19]);
     k.sphere(M.status,.009,[side*.041,.016,.107],[1,.74,.53],10);
    }
    k.box(M.androidJoint,.043,.016,.014,[0,-.061,.093],.004);
   }),
   upper:part(k=>{
    k.sphere(M.androidJoint,.055,[0,0,0],[1,1,1],14);
    actuatorShell(k,[[-.26,.023],[-.235,.038],[-.165,.051],[-.084,.058],[-.045,.042],[-.034,.025]],.90);
    k.capsule(M.androidJoint,.015,.18,[0,-.15,-.04],[-.08,0,0]);
   }),
   fore:part(k=>{
    k.cyl(M.androidJoint,.043,.043,.085,[0,0,0],[0,0,Math.PI/2],16);
    actuatorShell(k,[[-.237,.024],[-.214,.033],[-.127,.049],[-.068,.055],[-.042,.044],[-.028,.02]],.84,.007);
    k.box(M.androidJoint,.028,.155,.022,[0,-.135,-.033],.008);
    k.cyl(M.androidJoint,.033,.033,.035,[0,-.244,0],undefined,12);
   }),
   hand:part(k=>{
    k.box(M.androidJoint,.07,.086,.034,[0,-.05,0],.012);
    k.box(M.androidShell,.057,.052,.013,[0,-.053,-.018],.005);
    for(let digit=0;digit<4;digit++){
     const x=-.026+digit*.017, length=[.042,.051,.048,.036][digit];
     k.capsule(M.androidJoint,.0075,length,[x,-.099,.005],[-.22,0,0]);
     k.capsule(M.androidJoint,.0065,.018,[x,-.117-length*.35,.018],[-.68,0,0]);
    }
    k.capsule(M.androidJoint,.01,.04,[.042,-.055,.015],[0,0,.48]);
   }),
   thigh:part(k=>{
    k.sphere(M.androidJoint,.068,[0,0,0],[1,1,1],14);
    actuatorShell(k,[[-.386,.033],[-.361,.053],[-.276,.071],[-.153,.086],[-.077,.083],[-.051,.049]],.88,.007);
    for(const side of [-1,1])
     k.capsule(M.androidJoint,.018,.25,[side*.047,-.22,-.049],[.04,0,side*.06]);
   }),
   shin:part(k=>{
    k.cyl(M.androidJoint,.056,.056,.102,[0,0,0],[0,0,Math.PI/2],18);
    k.sphere(M.androidShell,.055,[0,-.024,.043],[.82,1.2,.54],14);
    actuatorShell(k,[[-.366,.028],[-.33,.035],[-.213,.048],[-.115,.064],[-.071,.058],[-.045,.032]],.85,.007);
    k.capsule(M.androidJoint,.025,.23,[0,-.204,-.048],[.07,0,0]);
    k.cyl(M.androidJoint,.020,.022,.09,[0,-.373,-.009],[-.17,0,0],12);
   }),
   foot:part(k=>{
    k.cyl(M.androidJoint,.035,.035,.077,[0,0,0],[0,0,Math.PI/2],14);
    k.box(M.androidShell,.103,.068,.22,[0,-.043,.046],.028,[-.04,0,0]);
    k.box(M.rubber,.109,.019,.25,[0,-.077,.05],.007);
    k.box(M.androidShell,.099,.033,.079,[0,-.058,.132],.012);
   }),
  };
 });
}
function attach(parent,defs,name,tint){const list=Array.isArray(defs)?defs:[{geometry:defs,material:null}];for(const d of list){if(!d.geometry)continue;const m=new T.Mesh(d.geometry,d.material||tint.material);m.name=name;m.castShadow=true;m.receiveShadow=true;if(tint)m.userData.tint=tint.color;parent.add(m);}}
function soleShadow(root,leg){
 leg.shadow=new T.Mesh(cached('sole',()=>new T.PlaneGeometry(.34,.51).rotateX(-Math.PI/2)),M.blob);
 leg.shadow.name='sole shadow';root.add(leg.shadow);
}
function humanoid(kind,style={}){
 if(kind==='android'){
  const operator=serviceAndroid(style.scene,style.carrying);
  if(operator){
   for(const leg of operator.rig.legs)soleShadow(operator.root,leg);
   return operator;
  }
 }
 const root=new T.Group();root.name=kind;
 const android=kind==='android',P=android?androidParts():personParts(style);
 const tint=(material,color)=>android?null:{material,color:new T.Color(color)};
 const skin=tint(M.skin,style.skin),shirt=tint(M.cloth,style.shirt),pants=tint(M.cloth,style.pants),shoes=tint(M.shoe,style.shoes),hair=tint(M.hair,style.hairColor);
 const body=new T.Group();body.name='pelvis and articulated torso';root.add(body);attach(body,P.pelvis,'pelvis',pants);
 const torso=new T.Group();torso.position.y=BODY.torsoBase;body.add(torso);attach(torso,P.torso,'torso',shirt);
 if(!android&&style.bag)attach(torso,P.backpack,'backpack',tint(M.cloth,style.bag));
 const headPivot=new T.Group();headPivot.position.y=BODY.neck;torso.add(headPivot);attach(headPivot,P.neck,'neck',skin);
 const head=new T.Group();head.position.y=.14;headPivot.add(head);attach(head,P.head,'head',skin);if(P.hair)attach(head,P.hair,'hair',hair);
 if(!android){const blob=new T.Mesh(P.blob,M.blob);blob.name='foot shadow';blob.position.y=.012;root.add(blob);}
 const rig={body,torso,headPivot,head,legs:[],arms:[]};
 for(const side of [-1,1]){
  const arm=new T.Group();arm.position.set(side*BODY.shoulderHalf,BODY.shoulderY,0);torso.add(arm);attach(arm,P.upper,'upper arm',shirt);
  const elbow=new T.Group();elbow.position.y=-BODY.upper;arm.add(elbow);attach(elbow,P.fore,'forearm',style.shortSleeve?skin:shirt);
  const wrist=new T.Group();wrist.position.y=-BODY.fore;elbow.add(wrist);attach(wrist,P.hand,'hand',skin);
  if(android && side===1)wrist.rotation.y=Math.PI; // turn both thumbs inward
  rig.arms.push({arm,elbow,wrist,side});
  const thigh=new T.Group();thigh.position.set(side*BODY.hipHalf,0,0);body.add(thigh);attach(thigh,P.thigh,'thigh',pants);
  const shin=new T.Group();shin.position.y=-BODY.thigh;thigh.add(shin);attach(shin,P.shin,'shin',pants);
  const foot=new T.Group();foot.position.y=-BODY.shin;shin.add(foot);attach(foot,android?P.foot:P.shoe,'foot',shoes);
  const leg={thigh,shin,foot,side};
  if(android)soleShadow(root,leg);
  rig.legs.push(leg);
 }
 root.userData.rig=rig;return {root,rig};
}
// Pedestrian gait. Joint curves follow
// clinical gait data over one cycle c (heel strike at 0, toe-off near 0.6):
// hip flexion is sinusoidal, the knee shows loading response and a ~60 degree
// swing peak, the ankle rolls heel-flat-toe, and pelvis height is solved each
// frame so the lowest ankle rests on the path (natural bob, no floating).
const bump=(c,mu,sigma)=>{const d=Math.min(Math.abs(c-mu),Math.abs(c-mu+1),Math.abs(c-mu-1))/sigma;return Math.exp(-d*d);};
function poseHumanoid(rig,{phase=0,walk=1,t=0,seed=0,gesture=0}){
 const idleShift=Math.sin(t*.31+seed*5.1),cycle=phase/(Math.PI*2);
 let low=0;
 for(const leg of rig.legs){
  const c=((cycle+(leg.side===1?0:.5))%1+1)%1;
  const θw=.08+.34*Math.cos(c*Math.PI*2);
  const κw=.04+.26*bump(c,.14,.1)+bump(c,.72,.155);
  const αw=-.12*bump(c,0,.06)+.36*bump(c,.6,.065)-.06*bump(c,.83,.08);
  const bent=(leg.side===1?1:-1)*idleShift>0?Math.abs(idleShift):0;
  const θs=.02+.03*bent,κs=.03+.2*bent,αs=.04*bent;
  const θ=θw*walk+θs*(1-walk),κ=κw*walk+κs*(1-walk),α=αw*walk+αs*(1-walk);
  leg.thigh.rotation.x=-θ;leg.shin.rotation.x=κ;leg.foot.rotation.x=α+θ-κ;
  leg.drop=BODY.thigh*Math.cos(θ)+BODY.shin*Math.cos(θ-κ);low=Math.max(low,leg.drop);
 }
 rig.body.position.y=low+BODY.ankle;
 const cL=Math.cos(cycle*Math.PI*2);
 rig.body.rotation.y=-.07*cL*walk;rig.torso.rotation.y=.11*cL*walk;rig.body.rotation.z=.022*Math.sin(cycle*Math.PI*2)*walk+.02*idleShift*(1-walk);
 rig.torso.rotation.x=.045*walk+.012*Math.sin(t*1.7+seed)*(1-walk);
 rig.headPivot.rotation.y=-.04*cL*walk+Math.sin(t*.23+seed*3.3)*(walk?.12:.32);rig.head.rotation.x=-.04*walk;
 for(const {arm,elbow,wrist,side} of rig.arms){
  const c=cycle+(side===1?0:.5),swing=.3*Math.cos(c*Math.PI*2);
  const g=side===1?gesture:0;
  arm.rotation.x=swing*walk+(.03+.02*Math.sin(t*.5+seed))*(1-walk)-.35*g;arm.rotation.z=side*(.07+.03*(1-walk));
  elbow.rotation.x=-(.2+.3*Math.max(0,-Math.cos(c*Math.PI*2)))*walk-(.16+1.05*g)*(1-walk);wrist.rotation.x=-.1*g;
 }
}

// Each half-stride begins with a contact. During stance the ankle stays at
// a fixed *world* point on the tile, even as the chassis rounds a bend.
// During swing the foot advances along the lane with zero end velocities.
const ankle=new T.Vector3(),facing=new T.Vector3(),soleOrientation=new T.Quaternion();
function poseAndroid(a,t,s,yaw){
 const {rig,route,stride,object}=a;
 const {thigh:A,shin:B,hipHalf}=BODY;
 const phase=s/stride,angle=phase*2*Math.PI;
 const sway=Math.sin(angle),twist=Math.cos(angle);
 rig.body.position.set(.024*sway,.879+.053*sway*sway,0);
 for(const leg of rig.legs){
  const cycle=T.MathUtils.euclideanModulo(phase+(leg.side===1?0:.5),1);
  const swing=Math.max(0,2*cycle-1);
  const lift=Math.sin(Math.PI*swing)**2;
  const distance=s+stride*(.25-cycle+smooth(0,1,swing));
  route.sample(distance,ankle,facing);
  const compression=route.sink?.(distance,t,leg.side)??0;
  const x=ankle.x+leg.side*hipHalf*facing.z-object.position.x;
  const z=ankle.z-leg.side*hipHalf*facing.x-object.position.z;
  const footX=x*Math.cos(yaw)-z*Math.sin(yaw);
  const footZ=x*Math.sin(yaw)+z*Math.cos(yaw);
  const floor=ankle.y-object.position.y-compression;
  const footYaw=Math.atan2(facing.x,facing.z)-yaw;
  leg.shadow.position.set(footX+.05*Math.sin(footYaw),floor+.003,footZ+.05*Math.cos(footYaw));
  leg.shadow.rotation.y=footYaw;
  leg.dx=footX-leg.side*hipHalf-rig.body.position.x;
  leg.dz=footZ;
  leg.y=floor+.0865+.104*lift; // underside of the rubber sole is at y=-.0865
  leg.pitch=lift*(.13+.31*Math.cos(Math.PI*swing));
  leg.yaw=footYaw;
  // Keep both targets reachable on tight turns. Leave a little knee flex.
  const maxDrop=Math.sqrt(Math.max(0,(A+B-.004)**2-leg.dx**2-leg.dz**2));
  rig.body.position.y=Math.min(rig.body.position.y,leg.y+maxDrop);
 }
 for(const leg of rig.legs){
  const down=rig.body.position.y-leg.y;
  const radial=Math.hypot(down,leg.dx);
  const knee=Math.acos(T.MathUtils.clamp((radial**2+leg.dz**2-A*A-B*B)/(2*A*B),-1,1));
  const hip=Math.atan2(-leg.dz,radial)-Math.atan2(B*Math.sin(knee),A+B*Math.cos(knee));
  leg.thigh.rotation.set(hip,0,Math.atan2(leg.dx,down),'ZXY');
  leg.shin.rotation.x=knee;
  soleOrientation.setFromEuler(tmpE.set(leg.pitch,leg.yaw,0,'YXZ'));
  leg.foot.quaternion.copy(leg.thigh.quaternion).multiply(leg.shin.quaternion).invert().multiply(soleOrientation);
 }
 rig.torso.rotation.set(.056,.095*twist,-.026*sway);
 rig.headPivot.rotation.y=-.072*twist+.11*Math.sin(.52*t+a.seed);
 rig.head.rotation.x=rig.carrying ? .13 : -.045;
 for(const {arm,elbow,side} of rig.arms){
  if(rig.carrying){
   // Both palms remain on the carton as the torso counters the pelvis.
   arm.rotation.set(-.18,0,0);
   elbow.rotation.x=-.98;
   continue;
  }
  const swing=side*Math.cos(angle-.12);
  arm.rotation.set(.31*swing,0,side*(.12+.02*swing));
  elbow.rotation.x=-.31+.14*swing;
 }
}

// ---------------------------------------------------------------- routes
// Arc-length routes. Open roads become a continuous loop: out on the right-hand
// lane, a U-turn, back on the other lane and a U-turn home, so an agent never
// flips sides, reverses heading instantly or teleports at a path end.
const _a=new T.Vector3(),_b=new T.Vector3(),_r=new T.Vector3();
const rightOf=(d,out)=>out.set(-d.z,0,d.x).normalize();
class Route{
 constructor(curve,{center=0,half=0,dy=0,reverse=false}={}){
  this.curve=curve;this.L=curve.getLength();this.center=center;this.half=Math.max(half,curve.closed?0:.3);this.dy=dy;this.reverse=reverse;this.closed=!!curve.closed;
  this.total=this.closed?this.L:2*this.L+2*Math.PI*this.half;
 }
 sample(s,pos,dir){
  const {L,center:c,half:h,curve}=this;s=((s%this.total)+this.total)%this.total;
  if(this.closed){const u=this.reverse?1-s/L:s/L;curve.getPointAt(u,pos);curve.getTangentAt(u,dir);pos.addScaledVector(rightOf(dir,_r),this.reverse?c-h:c+h);if(this.reverse)dir.negate();}
  else if(s<L){const u=s/L;curve.getPointAt(u,pos);curve.getTangentAt(u,dir);pos.addScaledVector(rightOf(dir,_r),c+h);}
  else if(s<L+Math.PI*h){const θ=(s-L)/h;curve.getPointAt(1,_a);curve.getTangentAt(1,_b);rightOf(_b,_r);pos.copy(_a).addScaledVector(_r,c+h*Math.cos(θ)).addScaledVector(_b,h*Math.sin(θ));dir.copy(_b).multiplyScalar(Math.cos(θ)).addScaledVector(_r,-Math.sin(θ));}
  else if(s<2*L+Math.PI*h){const u=1-(s-L-Math.PI*h)/L;curve.getPointAt(u,pos);curve.getTangentAt(u,dir);pos.addScaledVector(rightOf(dir,_r),c-h);dir.negate();}
  else{const θ=(s-2*L-Math.PI*h)/h;curve.getPointAt(0,_a);curve.getTangentAt(0,_b);rightOf(_b,_r);pos.copy(_a).addScaledVector(_r,c-h*Math.cos(θ)).addScaledVector(_b,-h*Math.sin(θ));dir.copy(_b).multiplyScalar(-Math.cos(θ)).addScaledVector(_r,Math.sin(θ));}
  pos.y+=this.dy;dir.y=0;return dir.normalize();
 }
 yaw(s){this.sample(s,_a,_b);return Math.atan2(_b.x,_b.z);}
}
const wrapAngle=a=>Math.atan2(Math.sin(a),Math.cos(a));

// ---------------------------------------------------------------- instancing
// At a distance the wheel spokes alone used to cost more triangles than
// every visible walker. Preserve each vehicle's position and silhouette
// with one vertex-coloured batch per class, including the cargo drone.
const distantFinish=std({name:'distant fleet',vertexColors:true,roughness:.57});
function distantModel(name){
 return cached('distant-'+name,()=>{
  const k=new Kit();
  if(name==='freight'||name==='shuttle'){
   const freight=name==='freight';
   // R-103 / R-104 dimensions also govern the distant shells.
   const titanium=cached('distant titanium',()=>std({color:0x8794aa}));
   if(freight){
    k.box(titanium,2.5,2.44,7.1,[0,2.28,-1.45]);
    k.box(titanium,2.48,2.96,2.78,[0,1.82,3.58]);
    k.box(M.glass,2.49,1.04,1.61,[0,2.04,4.19]);
    k.box(M.trim,2.18,.52,5.5,[0,.82,-1.38]);
   }else{
    k.box(titanium,2.1,.83,6,[0,.58,0]);
    k.box(M.glass,2.1,1.32,5.78,[0,1.62,0]);
    k.box(titanium,1.93,.38,5.25,[0,2.44,0]);
    k.box(M.trim,1.56,.07,2.3,[0,2.66,.24]);
   }
   const radius=freight?.462:.395,x=freight?1.1:.93,z=freight?3:1.8,end=freight?5:3;
   for(const axle of [-z,z])for(const side of [-1,1])
    k.cyl(M.tire,radius,radius,.25,[side*x,radius,axle],[0,0,Math.PI/2],8);
   k.box(M.head,1.68,.08,.035,[0,.54,end]);
   k.box(M.tail,1.68,.08,.035,[0,.54,-end]);
  }else{
   const sky=name==='SkyVector',cargo=name==='cargo-drone'||sky;
   const survey=name==='TerraAxis'||name==='VectorHub';
   const span=sky?1.165:cargo?1.25:survey?.23:.9,r=sky?.603:cargo?.62:survey?.123:.46;
   const scale=survey?.26:1;
   k.box(sky||name==='TerraAxis'?M.cabPaint:M.droneShell,sky?1.17:.76*span,sky?.72:.32*span,sky?1.58:1.12*span,[0,sky?-.09:0,0]);
   if(sky)for(const sign of [-1,1]){
    k.box(M.carbon,.1,.07,1.35,[sign*.62,-1.19,0]);
    for(const end of [-1,1])k.box(M.alu,.06,.8,.06,[sign*.52,-.8,end*.39],0,[0,0,sign*.24]);
   }
   k.box(M.carbon,.59*span,.19*span,.62*span,[0,-.21*span,.14*scale]);
   for(const side of [-1,1]){
    k.box(M.carbon,.105*scale,.1*scale,span*Math.sqrt(8),[0,0,0],0,[0,side*Math.PI/4,0]);
    for(const end of [-1,1]){
     k.cyl(M.motor,.11*scale,.12*scale,.17*scale,[side*span,.06*scale,end*span],undefined,6);
     k.box(M.carbon,r*2,.02*scale,.072*scale,[side*span,.15*scale,end*span],0,[0,end*.78,0]);
    }
   }
  }
  const parts=k.build().map(({geometry,material})=>{
   const colors=new T.BufferAttribute(new Float32Array(geometry.attributes.position.count*3),3);
   for(let i=0;i<colors.count;i++)colors.setXYZ(i,material.color.r,material.color.g,material.color.b);
   return geometry.setAttribute('color',colors);
  });
  const merged=mergeGeometries(parts);
  if(name==='SkyVector')merged.scale(SKY_COUPLER,SKY_COUPLER,SKY_COUPLER);
  parts.forEach(g=>g.dispose());
  return merged;
 });
}
class Instancer{
 constructor(root){this.root=root;this.groups=new Map();this.meshes=[];}
 adopt(agent){
  // The renderer can skip this entire hierarchy, including in shadow passes.
  agent.object.visible=false;
  if(agent.kind==='vehicle'||agent.kind==='drone'){
   const geometry=distantModel(agent.object.userData.aircraft??agent.object.name),key=geometry.uuid;
   if(!this.groups.has(key))this.groups.set(key,{geometry,material:distantFinish,
    name:agent.object.name+' silhouette',sources:[],distant:true});
   this.groups.get(key).sources.push({mesh:agent.object,agent});
   agent.detailRange=agent.kind==='vehicle'?180:135;
  }
  agent.object.traverse(mesh=>{
   if(!mesh.isMesh)return;const key=mesh.geometry.uuid+'|'+mesh.material.uuid;
   if(!this.groups.has(key))this.groups.set(key,{geometry:mesh.geometry,material:mesh.material,name:mesh.name,sources:[],tinted:false});
   const g=this.groups.get(key);g.sources.push({mesh,agent});if(mesh.userData.tint)g.tinted=true;
   mesh.visible=false;// articulation source; drawn by the shared batch below
  });
 }
 build(){
  for(const g of this.groups.values()){
   const mesh=new T.InstancedMesh(g.geometry,g.material,g.sources.length);mesh.name=`fleet batch · ${g.name} · ${g.material.name}`;
   mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.frustumCulled=false;mesh.castShadow=!g.material.transparent;mesh.receiveShadow=!g.material.transparent;
   if(g.tinted){for(let i=0;i<g.sources.length;i++)mesh.setColorAt(i,g.sources[i].mesh.userData.tint||new T.Color(1,1,1));mesh.instanceColor.setUsage(T.DynamicDrawUsage);}
   mesh.count=0;g.mesh=mesh;this.meshes.push(mesh);this.root.add(mesh);
  }
 }
 sync(){
  for(const g of this.groups.values()){
   const {mesh}=g;let n=0;
   for(const s of g.sources){
    if(!s.agent.shown||s.mesh.userData.hidden||!!g.distant!==s.agent.distant)continue;
    mesh.setMatrixAt(n,s.mesh.matrixWorld);
    if(g.tinted)mesh.setColorAt(n,s.mesh.userData.tint);
    n++;
   }
   mesh.count=n;
   if(!n)continue;
   mesh.instanceMatrix.clearUpdateRanges();mesh.instanceMatrix.addUpdateRange(0,n*16);mesh.instanceMatrix.needsUpdate=true;
   if(g.tinted){mesh.instanceColor.clearUpdateRanges();mesh.instanceColor.addUpdateRange(0,n*3);mesh.instanceColor.needsUpdate=true;}
  }
 }
}

// ---------------------------------------------------------------- population
const SKIN=[0xf2cfae,0xe3b48f,0xcd9670,0xb27552,0x8e5a3c,0x6b4029,0x4e2d1d,0xd9a47c];
const HAIR=[0x17110d,0x2b1d14,0x4a3222,0x6d4c2e,0xa47f4f,0xc8a36a,0x8d8c88,0x5e2518];
const SHIRT=[0x223047,0xe9e7e1,0x8fb3d4,0x5d6b3f,0x6e2635,0x3a3d42,0xc9b89a,0xc1932d,0x1f6d6a,0x16171a,0xa84a3a,0x7b8794];
const PANTS=[0x27344d,0x37425a,0xa99470,0x1b1c1f,0x55595f,0x2c3a2c,0x6b5a45,0xd5d0c4];
const SHOES=[0xeeeeea,0x1a1a1c,0x5a3a25,0x7c8288,0x2d3b52];
function styleFor(i){
 const pick=(a,k)=>a[(i*k+(i>>2))%a.length];
 const hairStyles=['short','short','long','bun','none','short','long'];
 return {height:1.6+((i*37)%31)/100,build:.93+((i*13)%15)/100,skin:pick(SKIN,5),hairColor:pick(HAIR,3),hair:hairStyles[(i*5+1)%hairStyles.length],shirt:pick(SHIRT,7),pants:pick(PANTS,5),shoes:pick(SHOES,3),shortSleeve:i%3===0,bag:i%4===1?[0x1c1f24,0x3b4a3a,0x7a3b2a,0x2e4a6b][(i>>2)%4]:null};
}

function walkHeight(road){
 return road.walkY??.12;
}

export function createFleets(roads,models={}){
 const root=new T.Group();root.name='autonomous-fleets';const agents=[];const instancer=new Instancer(root);
 const validRoads=(roads||[]).filter(r=>r.curve&&r.curve.getLength()>1);
 const counts={shuttles:0,freight:0,rovers:0,androids:0,drones:0,people:0};
 const roadTargets=new Map();
 const add=(object,agent)=>{object.userData.proxy=true;object.matrixAutoUpdate=true;root.add(object);const a={object,shown:true,cull:Infinity,detailRange:Infinity,...agent};agents.push(a);return a;};

 // Road vehicles: campus speed 7 m/s (25 km/h) for every class, so nothing overtakes through another.
 for(let i=0;i<38&&validRoads.length;i++){
  const road=validRoads[i%validRoads.length],freight=i%5===0;
  const key=freight?'freight':'shuttle';
  const object=blenderVehicle(models.vehicles,key,M)??vehicle(freight),lane=Math.min(road.width*.25,3);
  const route=road.curve.closed?new Route(road.curve,{half:lane,reverse:i%2===1,dy:-.06}):new Route(road.curve,{half:lane,dy:-.06});
  counts[freight?'freight':'shuttles']++;
  const agent=add(object,{kind:'vehicle',route,s0:(i/38)*route.total,speed:7,metersPerSecond:7});
  if(!roadTargets.has(key)||(!roadTargets.get(key).route.closed&&route.closed))roadTargets.set(key,agent);
 }
 // R-105 travels on the shoulder of the greenhouse corridor, away
 // from the passenger lane. Keep its two-way loop within the road.
 const corridor=validRoads[2]??validRoads[0];
 if(corridor&&corridor.width>=11){
  const route=new Route(corridor.curve,{center:corridor.width/2-1,half:.72,dy:-.06});
  const rover=blenderVehicle(models.vehicles,'rover',M)??fallbackRover();
  roadTargets.set('rover',add(rover,{kind:'rover',route,s0:route.L*.26,speed:1.1,cull:155}));
  counts.rovers++;
 }
 // Animated tiles and foot placement share the same routes and clock.
 const walk=createKineticWalk(validRoads),androids=[];
 root.add(walk.root);
 for(let i=0;i<24&&validRoads.length;i++){
  const road=validRoads[i%validRoads.length],a=humanoid('android',{scene:models.android,carrying:i%3===0});
  // Very short roads can lack enough clear sidewalk for a tiled circuit.
  const index=i%Math.max(1,walk.routes.length);
  const lane=walk.routes[index];
  const route=lane??new Route(road.curve,{center:-(road.width/2+2.15),half:.48,dy:walkHeight(road)-.22});
  const copies=lane?Math.ceil((24-index)/walk.routes.length):24;
  // Stagger the circuits so feet land throughout the second.
  const shift=(index*13%23)/23;
  const offset=lane?lane.length/2+shift+Math.floor(i/walk.routes.length)*route.total/copies:((i*.37)%1)*route.total;
  androids.push(add(a.root,{kind:'humanoid',android:true,rig:a.rig,route,s0:offset,
   speed:1.2+(index*7%9)*.018,stride:1.2,seed:i*.13,cull:260}));
  counts.androids++;
 }
 for(const [object,x,yaw] of serviceDocks(models.android)){
  add(object,{kind:'moored',standing:{x,y:.25,z:-123,yaw},cull:190});
 }
 let person=0;
 const personAgent=(route,s0,speed,extra={})=>{const style=styleFor(person++);const p=humanoid('pedestrian',style);const h=style.height/1.75;p.root.scale.set(h*style.build,h,h*(style.build*.5+.5));counts.people++;
  return add(p.root,{kind:'humanoid',rig:p.rig,route,s0,speed,stride:1.33*h,seed:person*.71,cull:240,...extra});};
 validRoads.forEach((road,r)=>{
  const route=new Route(road.curve,{center:road.width/2+2.15,half:.4,dy:walkHeight(road)-.22});
  for(let j=0;j<6;j++)personAgent(route,((j+r*.37)/6)*route.total,1.15+((r*6+j)*7%9)*.05);
 });
 for(const f of FACILITIES){
  const front=f.z+f.d/2+4.2,y=.2;
  const facade=new T.LineCurve3(new T.Vector3(f.x-f.w*.38,y,front+2.8),new T.Vector3(f.x+f.w*.38,y,front+2.8));
  personAgent(new Route(facade,{half:.4}),(f.id*.29%1)*2*f.w*.76,1.1+(f.id%5)*.06);
  const group=[2,1,3][f.id%3],cx=f.x-f.w*.23,cz=front+1.8;
  for(let j=0;j<group;j++){
   const a=group===1?0:j/group*Math.PI*2+f.id,rad=group===1?0:.55;
   const px=cx+Math.sin(a)*rad,pz=cz+Math.cos(a)*rad,yaw=group===1?Math.PI+(f.id%4-1.5)*.4:a+Math.PI;
   personAgent(null,0,0,{standing:{x:px,y,z:pz,yaw},gesture:j===0&&group>1});
  }
 }
 const flights=createDroneRoutes().map((route,flight)=>{
  counts.drones++;
  return add(blenderDrone(models.drones,flight,M)??drone(flight%4===0),{kind:'drone',route,flight});
 });
 parkedSurveyors(models.drones,M,FACILITIES[8],add);
 const coupler=flights[0].object.userData.aircraft==='SkyVector'?SKY_COUPLER:1;
 const pads=createDronePads(coupler);
 root.add(pads);
 for(const a of agents)instancer.adopt(a);instancer.build();

 // Proxies are posed explicitly in update(); skip them in the scene-wide
 // matrix pass so articulation is computed once per frame, not twice.
 root.updateMatrixWorld=function(force){
  if(this.matrixAutoUpdate)this.updateMatrix();
  if(this.matrixWorldNeedsUpdate||force){if(this.parent)this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix);else this.matrixWorld.copy(this.matrix);this.matrixWorldNeedsUpdate=false;force=true;}
  for(const c of this.children)if(!c.userData.proxy)c.updateMatrixWorld(force);else if(force&&!this.userData.posed)c.updateMatrixWorld(true);
 };
 // Camera for distance LOD: explicit argument, else captured from the last
 // perspective render (shadow passes use orthographic cameras and are ignored).
 const eye=new T.Vector3(0,720,1100);let eyeKnown=false;
 if(instancer.meshes[0])instancer.meshes[0].onBeforeRender=(r,s,camera)=>{if(camera.isPerspectiveCamera){eye.setFromMatrixPosition(camera.matrixWorld);eyeKnown=true;}};

 const pos=new T.Vector3(),dir=new T.Vector3(),lastEye=new T.Vector3(Infinity,0,0);let lastT=NaN,lastKnown=false;
 const surveyAim=new T.Euler(),surveyOrientation=new T.Quaternion();
 function follow(kind,t){
  if(!Number.isFinite(t))return null;
  const a=kind==='android'?androids[0]:kind==='drone'||kind==='sky'?flights[0]:
    kind==='survey'?flights[1]:kind==='terra'?flights[2]:roadTargets.get(kind==='vehicle'?'shuttle':kind);
  if(!a)return null;
  const sample=a.route.sample(a.kind==='drone'?t:a.s0+a.speed*t,pos,dir);
  const target={position:pos.toArray(),forward:dir.toArray()};
  if(a.kind==='drone'){
   target.name=a.flight===0?'Sky Vector':a.flight===1?'Vector Hub':'Terra Axis';
   target.phase=sample.phase;
   target.speed=sample.speed;
   target.model=a.object.userData.aircraft??null;
  }
  if(a.route.across)target.roadSide=a.route.across.clone().negate().toArray();
  return target;
 }
 function telemetry(){
  const hero=flights[0].object.userData.telemetry??flights[0].route.sample(0,pos,dir);
  const deliveries=flights.reduce((sum,a)=>sum+(a.object.userData.telemetry?.deliveries??0),0);
  return {...walk.telemetry(),...hero,deliveries};
 }
 function pose(a,t,s){
  const o=a.object;
  if(a.standing){const st=a.standing;o.position.set(st.x,st.y,st.z);o.rotation.set(0,st.yaw,0);
   if(a.kind==='moored')return;
   const g=a.gesture?smooth(.55,.8,Math.sin(t*.37+a.seed*4)):0;poseHumanoid(a.rig,{walk:0,t,seed:a.seed,gesture:g});return;}
  o.position.copy(pos);
  const yaw=Math.atan2(dir.x,dir.z);
  if(a.kind==='vehicle'||a.kind==='rover'){
   const sample=a.kind==='rover'?.35:3;
   const curv=wrapAngle(a.route.yaw(s+sample)-a.route.yaw(s-sample))/(2*sample);
   o.rotation.set(0,yaw,T.MathUtils.clamp(curv*a.speed*.016,-.028,.028));
   const roll=a.speed*t/o.userData.wheelRadius;
   for(const wheel of o.userData.wheels){
    if(o.userData.axles){
     const {x,z}=wheel.position;
     // The outside wheel takes a wider turn. Use the real axle spacing.
     const steer=z>0?Math.atan2(2*z*curv,1-x*curv):0;
     wheel.rotation.set(roll,(x<0?Math.PI:0)+steer,0,'YXZ');
    }else wheel.rotation.x=roll;
   }
  }
  else if(a.kind==='humanoid'){
   o.rotation.set(0,yaw,0);
   if(a.android)poseAndroid(a,t,s,yaw);
   else poseHumanoid(a.rig,{phase:s/a.stride*Math.PI*2,t,seed:a.seed});
  }
  else{
   const {pitch,bank,loaded,cargoHeight,railOpen}=o.userData.telemetry;
   o.rotation.set(pitch,yaw,-bank);
   const parcel=o.userData.parcel;
   if(parcel){
    parcel.userData.hidden=!loaded;
    if(o.userData.packSurfaces)for(const m of o.userData.packSurfaces)m.userData.hidden=!loaded;
    parcel.position.y=cargoHeight*coupler;
    const spread=(.325+.126*railOpen)*coupler;
    o.userData.rails[0].position.z=-spread;
    o.userData.rails[1].position.z=spread;
   }
   if(o.userData.gimbal){
    // Invert body attitude before applying the camera's inspection sweep.
    const gimbal=o.userData.gimbal;
    gimbal.quaternion.copy(o.quaternion).invert();
    surveyAim.set(.20+.06*Math.cos(t*.42+a.flight),yaw+.28*Math.sin(t*.37+a.flight),0,'YXZ');
    gimbal.quaternion.multiply(surveyOrientation.setFromEuler(surveyAim));
   }
   const {rotorTime=t,rotorSpeed=1}=o.userData.telemetry;
   o.rotorBlades.forEach((blade,i)=>{blade.rotation.y=rotorTime*(58+i*3.7)*(i%2?1:-1);});
   if(o.userData.blurs)for(const disc of o.userData.blurs)disc.userData.hidden=rotorSpeed<.46;
   o.userData.strobe.userData.hidden=((t+a.flight*.137)%1.2)>.08;
  }
 }
 function setDusk(dusk){
  const k=typeof dusk==='number'?Math.max(0,Math.min(1,dusk)):(dusk?1:0);
  M.head.emissiveIntensity=.65+2.15*k;
  for(const mesh of instancer.meshes)if(mesh.material.name==='Ice')mesh.material.emissiveIntensity=1.25+M.head.emissiveIntensity;
  M.tail.emissiveIntensity=.55+1.85*k;
  M.amber.emissiveIntensity=.45+1.25*k;
  M.status.emissiveIntensity=.75+1.10*k;
  M.navRed.emissiveIntensity=.85+2.35*k;
  M.navGreen.emissiveIntensity=.85+2.35*k;
  M.strobe.emissiveIntensity=1.2+3.0*k;
  M.contact.opacity=.78-.26*k;
  M.blob.opacity=.55-.18*k;
 }
 let wasOffsite=false;
 return {root,counts,instanced:instancer.meshes,setDusk,follow,telemetry,update(t,cameraPosition,offsite=false){
  if(!Number.isFinite(t))return;
  if(cameraPosition){eye.copy(cameraPosition);eyeKnown=true;}
  // Reduced motion freezes the clock: re-pose only when the view moves enough to change LOD.
  if(t===lastT&&offsite===wasOffsite&&(offsite||(eyeKnown===lastKnown&&eye.distanceToSquared(lastEye)<16)))return;
  lastT=t;lastKnown=eyeKnown;lastEye.copy(eye);wasOffsite=offsite;
  root.userData.posed=true;
  // New Albany hides the entire campus. Continue counting contacts and
  // deliveries without sampling road traffic or uploading hidden instances.
  if(!offsite)pads.update(t);
  walk.update(t,androids,eyeKnown?eye:null,offsite);
  for(const a of offsite?flights:agents){
   const o=a.object;
   const s=a.kind==='drone'?t:a.s0+a.speed*t;
   if(a.kind==='drone'){
    // The flight sampler reuses its result. Keep the rendered frame intact
    // if the camera samples a different time via follow().
    o.userData.telemetry=Object.assign(o.userData.telemetry??{},a.route.sample(t,pos,dir));
    if(offsite)continue;
   }else if(!a.standing)a.route.sample(s,pos,dir);
   const q=a.standing||pos;
   const distance2=eyeKnown?eye.distanceToSquared(q):0;
   a.shown=distance2<a.cull*a.cull;
   if(!a.shown)continue;
   a.distant=distance2>a.detailRange*a.detailRange;
   pose(a,t,s);
   o.updateMatrix();o.matrixWorld.copy(o.matrix);
   if(!a.distant)for(const c of o.children)c.updateMatrixWorld(true);
  }
  if(!offsite)instancer.sync();
 }};
}
