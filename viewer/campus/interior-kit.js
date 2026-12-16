// Physical components in metres. Shared by the Babylon tour and offline glTF review.
// The cutaways establish material/fixture families; unseen detail is an interpretation.
import * as T from 'three';
import {furnishResearch,researchInstrument} from './room-research.js';
import {furnishWorkplace,fitoutProfile} from './interior-program.js';
import {furnishSpecialist,specialistKind} from './interior-equipment.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
export const FINISHES={
 stone:{color:0xc6c5bd,roughness:.5}, plaster:{color:0xe2ddd2,roughness:.88},
 floorStone:{color:0xcdc6b8,roughness:.3}, plank:{color:0x9b7552,roughness:.4},
 graphite:{color:0x2b343c,metalness:.18,roughness:.4}, brass:{color:0xb49a65,metalness:.88,roughness:.22},
 oak:{color:0x937252,roughness:.43}, fabric:{color:0x36464b,roughness:.92}, leather:{color:0x6b5141,roughness:.48},
 porcelain:{color:0xe3e5df,roughness:.22}, steel:{color:0x929da1,metalness:.92,roughness:.22},
 glass:{color:0xa9ccd0,metalness:.05,roughness:.08,transparent:true,opacity:.17,depthWrite:false,side:T.DoubleSide},
 leaf:{color:0x3c6240,roughness:.84,side:T.DoubleSide}, soil:{color:0x30291d,roughness:1},
 warm:{color:0xffecc8,emissive:0xffdb98,emissiveIntensity:1.7,roughness:.3},
 blue:{color:0x5daab9,emissive:0x2b647b,emissiveIntensity:.75,roughness:.28},
 stageScreen:{color:0xffffff,emissive:0xffffff,emissiveIntensity:.3,roughness:.6},
 instrumentDisplay:{color:0xffffff,emissive:0xffffff,emissiveIntensity:.3,roughness:.3},
 display:{color:0xffffff,emissive:0xffffff,emissiveIntensity:.38,roughness:.28},
 rubber:{color:0x171e21,roughness:.88}, book:{color:0x826e47,roughness:.76},
 walnut:{color:0x5b4031,roughness:.46}, linen:{color:0xb9aa90,roughness:.90},
 terrazzo:{color:0xc2bdb2,roughness:.34}, slate:{color:0x4a5358,roughness:.55},
 sage:{color:0x78907a,roughness:.78}, clay:{color:0xa66f55,roughness:.70},
 // Soft ambient-occlusion footprint beneath furniture (runtime: unlit alpha gradient).
 contact:{color:0x000000,roughness:1,transparent:true,opacity:.45,depthWrite:false},
};
const mats=Object.fromEntries(Object.entries(FINISHES).map(([k,p])=>[k,new T.MeshStandardMaterial({...p,name:k,envMapIntensity:1.05})]));
const cache=new Map();
// RoundedBoxGeometry expands a regular box index. Restore that known topology
// directly, preserving UV seams and normals without a costly spatial weld.
function indexedRoundedBox(w,h,d,segments,radius){
 const source=new RoundedBoxGeometry(w,h,d,segments,radius);
 const n=segments*2+1,indexed=new T.BoxGeometry(1,1,1,n,n,n);
 for(const name of ['position','normal','uv']){
  const from=source.attributes[name],to=indexed.attributes[name];
  for(let i=0;i<indexed.index.count;i++){
   const dst=indexed.index.array[i]*to.itemSize,src=i*from.itemSize;
   for(let j=0;j<to.itemSize;j++)to.array[dst+j]=from.array[src+j];
  }
 }
 source.dispose();return indexed;
}
// Box finishes use metres, so a socket and a wall never share the same giant grain.
function metricBoxUV(g){
 const p=g.attributes.position,n=g.attributes.normal,uv=g.attributes.uv;
 for(let i=0;i<p.count;i++){
  const ax=Math.abs(n.getX(i)),ay=Math.abs(n.getY(i)),az=Math.abs(n.getZ(i));
  uv.setXY(i,ax>ay&&ax>az?p.getZ(i):p.getX(i),ay>ax&&ay>az?p.getZ(i):p.getY(i));
 }
 return g;
}
function geo(key,create){if(!cache.has(key))cache.set(key,create());return cache.get(key);}
export class InteriorKit{
 constructor(name){this.name=name;this.parts=[];this.root=new T.Group();this.root.name=name;}
 add(name,g,finish,x,y,z,rx=0,ry=0,rz=0){const m=new T.Mesh(g,mats[finish]);m.name=name;m.position.set(x,y,z);m.rotation.set(rx,ry,rz);m.castShadow=true;m.receiveShadow=true;this.parts.push(m);return m;}
 box(name,finish,x,y,z,w,h,d,r=.015,ry=0){const radius=Math.min(r,w*.2,h*.2,d*.2);const segments=radius>=.025?4:1;const g=geo(`b:${w}:${h}:${d}:${radius}`,()=>radius?indexedRoundedBox(w,h,d,segments,radius):new T.BoxGeometry(w,h,d));return this.add(name,['display','stageScreen','instrumentDisplay'].includes(finish)?g:geo(`metric:${g.uuid}`,()=>metricBoxUV(g.clone())),finish,x,y,z,0,ry);}
 cushion(name,finish,x,y,z,w,h,d,back=false){
  const g=geo(`upholstery:${w}:${h}:${d}:${back}`,()=>{
   const g=indexedRoundedBox(w,h,d,4,Math.min(.065,h*.32,d*.28));
   const p=g.attributes.position;
   for(let i=0;i<p.count;i++){
    const xx=p.getX(i),yy=p.getY(i),zz=p.getZ(i);
    const cross=Math.max(0,1-(xx/(w*.5))**2);
    if(back){const belly=cross*Math.max(0,1-(yy/(h*.5))**2);p.setZ(i,zz-Math.sign(zz)*.023*belly);}
    else {const basin=cross*Math.max(0,1-(zz/(d*.5))**2);p.setY(i,yy-(yy>0?.027:0)*basin);}
   }
   g.computeVertexNormals();return metricBoxUV(g);
  });
  return this.add(name,g,finish,x,y,z);
 }
 cylinder(name,finish,x,y,z,r,h,top=r,rx=0,rz=0){return this.add(name,geo(`c:${r}:${top}:${h}`,()=>new T.CylinderGeometry(top,r,h,Math.max(r,top)>=.15?32:16,1,false)),finish,x,y,z,rx,0,rz);}
 sphere(name,finish,x,y,z,sx,sy=sx,sz=sx,ry=0){const m=this.add(name,geo(Math.max(sx,sy,sz)>=.2?'sphere-hi':'sphere-small',()=>new T.SphereGeometry(1,Math.max(sx,sy,sz)>=.2?24:16,Math.max(sx,sy,sz)>=.2?16:10)),finish,x,y,z,0,ry);m.scale.set(sx,sy,sz);return m;}
 leaf(name,x,y,z,length,angle){
  const g=geo('curved-leaf',()=>{
   const pos=[],idx=[];
   for(let row=0;row<=8;row++){
    const t=row/8,width=Math.sin(t*Math.PI)*.22;
    for(const side of [-1,0,1])pos.push(side*width,t,Math.sin(t*Math.PI)*.16+(side===0?.028:0));
    if(row<8)for(let col=0;col<2;col++){const a=row*3+col;idx.push(a,a+3,a+1,a+1,a+3,a+4);}
   }
   const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new T.Float32BufferAttribute(pos.flatMap((_,i)=>i%3===0?[pos[i]+.5,pos[i+1]]:[]),2));geo.setIndex(idx);geo.computeVertexNormals();return geo;
  });
  const m=this.add(name,g,'leaf',x,y,z,.85,angle);m.scale.setScalar(length);return m;
 }
 bar(name,finish,a,b,r=.018){const mid=new T.Vector3(...a).lerp(new T.Vector3(...b),.5);const delta=new T.Vector3(...b).sub(new T.Vector3(...a));const m=this.cylinder(name,finish,mid.x,mid.y,mid.z,r,delta.length());m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());return m;}
 ring(name,finish,x,y,z,r,t=.018,rx=Math.PI/2){return this.add(name,geo(`r:${r}:${t}`,()=>new T.TorusGeometry(r,t,10,64)),finish,x,y,z,rx);}
 // Contact occlusion: soft footprints under floor-standing parts and broad low surfaces.
 // Screen-space AO haloes at depth edges; these quads ground furniture at any quality.
 contactShadows(){
  const quads=[],box=new T.Box3();
  for(const m of this.parts){
   if(['glass','warm','display','contact','leaf','soil'].includes(m.material.name))continue;
   if(!m.geometry.boundingBox)m.geometry.computeBoundingBox();m.updateMatrix();box.copy(m.geometry.boundingBox).applyMatrix4(m.matrix);
   const w=box.max.x-box.min.x,d=box.max.z-box.min.z,b=Math.max(0,box.min.y),area=w*d;
   if(b>.9||area>7||area<.0012||box.max.y-box.min.y<.004)continue;
   const touching=b<.14;if(!touching&&area<.35)continue;
   const margin=touching?.05+Math.min(w,d)*.18:.12+b*.3,strength=touching?.62:.32*(1-b/.9)+.08;
   quads.push([(box.min.x+box.max.x)/2,(box.min.z+box.max.z)/2,w/2+margin,d/2+margin,strength]);
  }
  if(!quads.length)return null;
  const pos=[],uv=[],nor=[],col=[],idx=[];
  quads.forEach(([x,z,hx,hz,a],i)=>{const y=.0615+i%7*.00012;for(const [sx,sz] of [[-1,-1],[1,-1],[1,1],[-1,1]]){pos.push(x+sx*hx,y,z+sz*hz);uv.push((sx+1)/2,(sz+1)/2);nor.push(0,1,0);col.push(0,0,0,a);}idx.push(i*4,i*4+2,i*4+1,i*4,i*4+3,i*4+2);});
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('color',new T.Float32BufferAttribute(col,4));g.setIndex(idx);
  const mesh=new T.Mesh(g,mats.contact);mesh.name=this.name+'/contact';mesh.userData={collision:false,components:['contact occlusion']};mesh.castShadow=false;mesh.receiveShadow=false;return mesh;
 }
 finish(collision=false){
  const contact=this.name.startsWith('room-')?this.contactShadows():null;
  const buckets=new Map();
  for(const m of this.parts){
   m.updateMatrix();
   if(!buckets.has(m.material))buckets.set(m.material,[]);
   buckets.get(m.material).push(m);
  }
  for(const [mat,parts] of buckets){
   const gs=parts.map(part=>part.geometry.clone().applyMatrix4(part.matrix));
   const mesh=new T.Mesh(mergeGeometries(gs,false),mat);
   // Merging preserves index order. Retain the exclusive end face of each part
   // so one draw call can still identify individual fixtures on a tap.
   let faces=0;
   const faceEnds=gs.map(g=>faces+=(g.index?.count??g.attributes.position.count)/3);
   mesh.name=this.name+'/'+mat.name;
   mesh.userData={collision,components:parts.map(part=>part.name),faceEnds};
   mesh.castShadow=!['glass','warm','blue','display'].includes(mat.name);
   mesh.receiveShadow=true;
   this.root.add(mesh);
   gs.forEach(g=>g.dispose());
  }
  if(contact)this.root.add(contact);
  this.root.userData.sculptRuntime={parts:this.parts.map(m=>m.name),clickable:true};
  return this.root;
 }
}
export function taskChair(k,x,z,angle=0){const s=k.parts.length;k.cylinder('chair gas lift','steel',x,.29,z,.035,.36);k.cylinder('chair column shroud','graphite',x,.22,z,.055,.2);for(let i=0;i<5;i++){const a=i*Math.PI*2/5;const xx=x+Math.sin(a)*.31,zz=z+Math.cos(a)*.31;k.bar('five-star base','steel',[x,.14,z],[xx,.10,zz],.026);k.cylinder('caster','rubber',xx,.065,zz,.045,.065,.045,Math.PI/2);}k.cushion('upholstered seat','fabric',x,.49,z,.52,.12,.49);k.box('lumbar shell','graphite',x,.78,z+.22,.49,.56,.065,.04);k.cushion('mesh back cushion','fabric',x,.79,z+.18,.45,.51,.065,true);for(const side of [-1,1]){k.bar('armrest support','graphite',[x+side*.23,.47,z],[x+side*.28,.71,z],.018);k.box('armrest pad','rubber',x+side*.28,.72,z-.04,.075,.055,.26,.025);}if(angle)for(const m of k.parts.slice(s)){m.position.sub(new T.Vector3(x,0,z)).applyAxisAngle(new T.Vector3(0,1,0),angle).add(new T.Vector3(x,0,z));m.rotateOnWorldAxis({x:0,y:1,z:0},angle);}}
export function monitor(k,x,z,y=.81){k.box('monitor foot','graphite',x,y+.018,z,.25,.035,.18,.025);k.bar('monitor stand','steel',[x,y+.03,z],[x,y+.23,z+.06],.021);k.box('monitor bezel','graphite',x,y+.40,z+.065,.66,.40,.035,.018);k.box('desktop display','display',x,y+.40,z+.044,.615,.355,.007,.002);k.box('keyboard','graphite',x,y+.018,z-.36,.42,.03,.14,.012);for(let i=0;i<11;i++)for(let j=0;j<3;j++)k.box('keycap','stone',x-.185+i*.037,y+.035,z-.407+j*.041,.028,.008,.025,.001);k.box('mouse','rubber',x+.34,y+.025,z-.34,.055,.035,.10,.014);k.cylinder('ceramic cup','porcelain',x-.52,y+.056,z-.18,.039,.10);k.ring('cup rolled lip','porcelain',x-.52,y+.11,z-.18,.035,.004);k.cylinder('coffee surface','soil',x-.52,y+.107,z-.18,.031,.001);k.ring('cup handle','porcelain',x-.57,y+.07,z-.18,.025,.008,0);}
export function desk(k,x,z,lab=false){k.box(lab?'laboratory worktop':'oak desk top',lab?'porcelain':'oak',x,.77,z,1.8,.07,.82,.027);for(const s of [-1,1]){k.box('desk leg','steel',x+s*.74,.38,z,.06,.71,.60,.018);k.box('leveling foot','rubber',x+s*.74,.04,z,.11,.045,.64,.01);}k.box('cable tray','graphite',x,.64,z+.28,1.4,.09,.12,.01);if(lab){k.box('instrument base','porcelain',x-.42,.94,z,.35,.26,.34,.03);k.cylinder('sample column','glass',x+.37,.97,z,.07,.32);k.box('sample rack','steel',x+.32,.84,z-.24,.38,.06,.16,.01);for(let i=0;i<5;i++)k.cylinder('sample vial','blue',x+.18+i*.065,.92,z-.24,.019,.14);}else {monitor(k,x,z+.05);
 k.box('felt desk mat','fabric',x,.808,z-.10,1.10,.004,.48,.008);
 k.box('closed notebook','leather',x+.60,.83,z-.15,.22,.028,.30,.009,-.15);
 k.box('notebook page block','porcelain',x+.60,.844,z-.15,.20,.008,.28,.004,-.15);
 k.bar('writing pen','brass',[x+.53,.854,z-.24],[x+.63,.854,z-.09],.004);
 k.cylinder('task lamp base','graphite',x-.68,.82,z+.22,.095,.018);
 k.bar('task lamp stem','steel',[x-.68,.83,z+.22],[x-.68,1.22,z+.22],.011);
 k.bar('task lamp arm','steel',[x-.68,1.22,z+.22],[x-.45,1.31,z+.13],.011);
 k.cylinder('task lamp shade','graphite',x-.45,1.28,z+.13,.065,.09,.032);
 k.cylinder('task lamp diffuser','warm',x-.45,1.231,z+.13,.054,.006);
 }taskChair(k,x,z-.84,Math.PI);k.box('storage pedestal','plaster',x+.61,.37,z+.04,.38,.65,.55,.025);for(let i=0;i<3;i++){k.box('drawer face','plaster',x+.61,.20+i*.19,z-.247,.35,.17,.018,.006);k.box('drawer pull','steel',x+.61,.20+i*.19,z-.266,.14,.012,.018,.004);}}
export function planter(k,x,z,size=.48){k.cylinder('ceramic planter','stone',x,.28,z,size*.72,.56,size);k.cylinder('soil','soil',x,.565,z,size*.93,.02);for(let i=0;i<15;i++){const a=i*2.39996,reach=size*(.35+(i%4)*.14),xx=x+Math.sin(a)*reach,zz=z+Math.cos(a)*reach,y=.78+(i%5)*.13+(i%2)*.05;k.bar('plant stem','leaf',[x+Math.sin(a)*.03,.55,z+Math.cos(a)*.03],[xx,y,zz],.006);k.leaf('leaves',xx,y,zz,.24+(i%3)*.07+(i%5)*.015,a);}}
export function server(k,x,z){k.box('server frame','graphite',x,1.10,z,.68,2.20,.92,.02);k.box('perforated door','rubber',x,1.1,z-.469,.60,2.06,.018,.008);for(let i=0;i<16;i++){const y=.19+i*.121;k.box('rack unit','steel',x,y,z-.488,.53,.093,.018,.005);for(let j=0;j<7;j++)k.box('vent slot','graphite',x-.15+j*.042,y,z-.499,.02,.061,.007,.001);k.box('status LED','blue',x-.225,y,z-.501,.018,.015,.01,.001);}for(const side of [-1,1])k.box('cabinet rail','blue',x+side*.306,1.1,z-.49,.012,2.01,.016,.001);}
export function shelving(k,x,z,books=true,face=1){const start=k.parts.length;k.box('cabinet back','graphite',x,1.15,z+.23,1.65,2.3,.08,.01);for(const side of [-1,1])k.box('cabinet stile','oak',x+side*.8,1.15,z,.06,2.3,.48,.007);for(let row=0;row<5;row++){const y=.11+row*.47;k.box('shelf','oak',x,y,z,1.65,.045,.48,.005);for(let j=0;j<12;j++)k.box(books?'bound records':'inventory bin',books?(j%3?'book':'graphite'):'porcelain',x-.71+j*.12,y+.19,z-.05,.075,.29+(j%3)*.024,.24,.003);}k.box('shelf lighting','warm',x,2.28,z-.18,1.5,.014,.024,.003);if(face<0)for(const m of k.parts.slice(start)){m.position.x=2*x-m.position.x;m.position.z=2*z-m.position.z;m.rotateOnWorldAxis({x:0,y:1,z:0},Math.PI);}}
export function sofa(k,x,z){k.box('sofa base','graphite',x,.22,z,2.15,.22,.84,.045);for(const side of [-1,1]){k.box('upholstered arm','leather',x+side*1.0,.51,z,.18,.57,.86,.065);k.box('sofa feet','brass',x+side*.84,.09,z,.06,.18,.6,.015);}for(let i=-1;i<=1;i++){k.cushion('seat cushion','fabric',x+i*.59,.43,z-.05,.57,.20,.64);const back=k.cushion('back cushion','fabric',x+i*.59,.73,z+.29,.57,.53,.20,true);back.rotation.x=-.10;k.bar('upholstery welt','leather',[x+i*.59-.23,.455,z-.37],[x+i*.59+.23,.455,z-.37],.0035);}}
export function demoConsole(k,x,z){k.cylinder('demonstration pedestal','graphite',x,.39,z,.72,.75,.96);k.cylinder('round interactive table','porcelain',x,.79,z,1.06,.10);k.cylinder('table glass','glass',x,.85,z,.89,.03);k.ring('interface ring','blue',x,.87,z,.75,.025);k.cylinder('central instrument','steel',x,.99,z,.16,.25);for(let i=0;i<8;i++){const a=i*Math.PI/4;k.box('table interface','display',x+Math.sin(a)*.85,.853,z+Math.cos(a)*.85,.16,.007,.12,.002,a);}}
export function robot(k,x,z){k.cylinder('robot pedestal','graphite',x,.29,z,.35,.55);const joints=[[x,.58,z],[x,1.18,z],[x+.48,1.51,z],[x+.66,1.05,z]];for(let i=0;i<3;i++){k.bar('robot arm','porcelain',joints[i],joints[i+1],.075);k.sphere('robot joint','graphite',...joints[i],.115);}k.box('robot gripper','steel',x+.66,.97,z,.15,.14,.11,.015);}
export function roomKind(name){const special=specialistKind(name);if(special)return special;const n=name.toLowerCase();if(/gpu|data hall|faraday|network|routing|telemetry|backup|server|compute|cold storage/.test(n))return 'servers';if(/records|library|reading|archive/.test(n))return 'library';if(/visitor|demonstration|gallery|exhibit|observation/.test(n))return 'demo';if(/grow|crop|algae|plant|seed|hydropon/.test(n))return 'grow';if(/assembly|fabric|manufact|robot|receiv|storage|inventory|loading|packag|workshop|material|machine|processing/.test(n))return 'industrial';if(/lab|research|clinical|diagnostic|testing|nutrition|treatment/.test(n))return 'lab';if(/theater|theatre|auditorium|classroom|seminar|training/.test(n))return 'teaching';if(/conference|meeting|review|collaboration|consent|board|planning/.test(n))return 'meeting';if(/gym|fitness|performance|recovery|exercise/.test(n))return 'fitness';if(/kitchen|dining|food|cafe/.test(n))return 'dining';if(/lounge|reception|event|commons|care|family|wellness|arrival/.test(n))return 'lounge';return 'office';}
export function furnishRoom(k,r){const kind=researchInstrument(r)?'research':roomKind(r.name);const x=r.x,z=r.z,side=Math.sign(z);const clear=.95;const xs=[x-Math.min(3,r.w*.27),x+Math.min(3,r.w*.27)];const zs=[z-r.d*.27,z+r.d*.27];if(furnishResearch(k,r,{taskChair})){}else if(furnishSpecialist(k,r,{taskChair,desk,sofa,shelving})){}else if(kind==='demo'){demoConsole(k,x,z+side*Math.min(1.8,r.d*.18));for(const xx of xs){taskChair(k,x+(xx<x?-1.9:1.9),z+side*1.6,xx<x?Math.PI/2:-Math.PI/2);desk(k,xx,z-side*r.d*.22);shelving(k,xx,z+side*r.d*.34,true,side);}}else if(kind==='meeting'&&r.fitout?.privateRoom){furnishWorkplace(k,r,{desk,taskChair,sofa,shelving});}else if(kind==='meeting'){k.box('conference table','oak',x,.77,z,Math.min(3.3,r.w*.55),.10,1.12,.045);for(const xx of [x-.95,x+.95]){k.box('conference pedestal','graphite',xx,.37,z,.11,.70,.65,.02);for(const zz of [-.96,.96])taskChair(k,xx,z+zz,zz<0?Math.PI:0);}k.box('conference speaker','graphite',x,.855,z,.28,.06,.24,.018);for(const xx of xs){shelving(k,xx,z+side*r.d*.35,true,side);sofa(k,xx,z-side*r.d*.28);}}else if(kind==='lounge'){for(const xx of xs){sofa(k,xx,z+side*r.d*.2);k.cylinder('coffee table','oak',xx,.39,z+side*r.d*.2-1.15,.50,.06);k.cylinder('coffee table pedestal','brass',xx,.19,z+side*r.d*.2-1.15,.16,.34);planter(k,xx,z-side*r.d*.3);}}else if(kind==='servers'){for(const xx of xs)for(let j=0;j<Math.min(4,Math.floor(r.d/1.4));j++)server(k,xx,z-r.d*.3+j*1.13);}else if(kind==='library'){for(const xx of xs){shelving(k,xx,z+side*r.d*.36,true,side);desk(k,xx,z-side*r.d*.14);}}else if(kind==='grow'){for(const xx of xs)for(const zz of zs){for(const dx of [-.65,.65])for(const dz of [-.42,.42])k.box('grow rack upright','steel',xx+dx,1.2,zz+dz,.04,2.4,.04,.005);for(let j=0;j<4;j++){const y=.3+j*.54;k.box('cultivation tray','porcelain',xx,y,zz,1.35,.10,.9,.02);k.box('grow light','warm',xx,y+.42,zz,1.2,.018,.05,.004);for(let a=0;a<5;a++)k.sphere('crop rosette','leaf',xx-.5+a*.25,y+.14,zz,.14,.14,.25);}}}else if(kind==='industrial'){for(const xx of xs)for(const zz of zs){k.box('machine base','graphite',xx,.43,zz,1.3,.85,.95,.025);k.box('work cell top','steel',xx,.9,zz,1.45,.09,1.1,.015);robot(k,xx,zz);k.box('safety enclosure','glass',xx,1.55,zz+.43,1.3,1.2,.012,.001);}}else if(kind==='fitness'){for(const xx of xs)for(const zz of zs){k.box('treadmill chassis','graphite',xx,.16,zz,.85,.25,1.75,.05);k.box('running belt','rubber',xx,.29,zz,.65,.025,1.5,.01);for(const s of [-1,1])k.bar('treadmill handrail','steel',[xx+s*.36,.2,zz+.65],[xx+s*.36,1.1,zz+.45],.025);k.box('fitness console','display',xx,1.15,zz+.5,.56,.28,.08,.02);}}else if(kind==='dining'){for(const xx of xs)for(const zz of zs){k.cylinder('dining table','oak',xx,.76,zz,.62,.055);k.cylinder('table pedestal','steel',xx,.37,zz,.065,.72);taskChair(k,xx,zz-.9,Math.PI);taskChair(k,xx,zz+.9);}}else if(kind==='teaching'){for(const xx of xs)for(const zz of zs)taskChair(k,xx,zz,Math.PI);k.box('lectern','oak',x,.61,z+side*r.d*.35,.7,1.22,.55,.035);}else{furnishWorkplace(k,r,{desk,taskChair,sofa,shelving});}const wallZ=z+side*(r.d/2-.12);if(['meeting','teaching','demo','office'].includes(kind)&&!r.fitout?.privateRoom){const sy=1.8;for(const offset of [-.42,.42]){k.box('display structural mount','graphite',x+offset,1.38,wallZ+side*.05,.032,2.7,.032,.006);k.box('display mounting foot','graphite',x+offset,.07,wallZ-side*.07,.16,.035,.32,.006);}k.box('wall display bezel','graphite',x,sy,wallZ,Math.min(2.5,r.w*.42),1.18,.075,.025);k.box('wall display','display',x,sy,wallZ-side*.043,Math.min(2.4,r.w*.40),1.08,.012,.004);}if(!r.fitout?.technical)for(const xx of [x-r.w/2+clear,x+r.w/2-clear])planter(k,xx,z+side*(r.d/2-.8),.34);return kind;}
