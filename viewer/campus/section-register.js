import * as T from 'three';
import {floorLayout} from './data.js';

// Sample the actual envelope at the selected storey, not its site allotment or
// a bounding box that includes roof plant, grade beams and ground aprons.
export function sectionSpan(root,y){
 const bounds=new T.Box3(),vertices=[new T.Vector3(),new T.Vector3(),new T.Vector3()];
 const p=new T.Vector3();
 root.updateWorldMatrix(true,true);
 function visit(node){
  if(node.userData.nearDetail||node.name==='anchored architectural nameplate'||
     /-(path|trunk|leaf|water|solar)$/.test(node.name))return;
  if(node.isMesh){
   const {index,attributes:{position}}=node.geometry;
   const count=index?.count??position.count;
   for(let i=0;i<count;i+=3){
    for(let j=0;j<3;j++)vertices[j].fromBufferAttribute(position,index?index.getX(i+j):i+j).applyMatrix4(node.matrixWorld);
    for(let j=0;j<3;j++){
     const a=vertices[j],b=vertices[(j+1)%3];
     if((a.y>y)===(b.y>y))continue;
     bounds.expandByPoint(p.lerpVectors(a,b,(y-a.y)/(b.y-a.y)));
    }
   }
  }
  node.children.forEach(visit);
 }
 visit(root);
 return bounds;
}

// The Prism has twelve modeled decks beneath its crown. The radial Vault
// has two known slab elevations in vault-section.js. Elsewhere stack the
// schedule from grade with 0.5 m allowed for structure and services.
export function floorDatum(f,level){
 if(f.id===1)return .26+level*f.h*.88/12;
 if(f.id===3)return [-8,-15.8][level];
 let y=.26;
 for(let i=0;i<level;i++)y+=floorLayout(f,i).height+.5;
 return y;
}

export function registerFloor(f,level,root){
 const layout=floorLayout(f,level),datum=floorDatum(f,level);
 const height=datum+1.2;
 const span=sectionSpan(root,height);
 if(span.isEmpty())throw Error('No shell at selected elevation for '+f.key);
 const size=span.getSize(new T.Vector3()),center=span.getCenter(new T.Vector3());
 // Center the plan with the least overhang. A tie retains the drawing axes.
 const excess=(w,d)=>Math.max(0,w-size.x,d-size.z);
 const turn=excess(layout.d,layout.w)<excess(layout.w,layout.d);
 const w=turn?layout.d:layout.w,d=turn?layout.w:layout.d;
 // The cutaway deliberately omits part of the Vault retaining ring. Use its
 // axis instead of shifting the plan toward the remaining back wall.
 if(f.id===3)center.set(0,height,30);
 if(f.id===1)center.set(-f.w*.16,height,0);
 const left=Math.max(0,span.min.x-center.x+w/2),right=Math.max(0,center.x+w/2-span.max.x);
 const back=Math.max(0,span.min.z-center.z+d/2),front=Math.max(0,center.z+d/2-span.max.z);
 const overflow=[left+right,back+front];
 const dims=(a,b)=>a.toFixed(1)+' × '+b.toFixed(1)+' m';
 const readout=[
  'Cut '+height.toFixed(1)+' m relative to grade',
  'Section '+dims(size.x,size.z),
  'Plan '+dims(w,d)+(turn?' (90°)':''),
  ...(overflow.some(v=>v>.05)?['Excess '+dims(...overflow)]:[]),
  ...(f.assumedArea?['Area unresolved']:[])
 ].join(' · ');
 return {layout,height,span,turn,center,overflow,readout};
}

// Optional massing study. Use a single horizontal factor for the whole
// facility, including setbacks on upper storeys. Keep grade, heights, plan
// geometry, campus placements and the original source meshes untouched.
export function sizeEnvelope(f,level,shell){
 const cuts=Array.from({length:f.levels},(_,i)=>registerFloor(f,i,shell));
 const factor=Math.max(1,...cuts.map(({turn,layout,span})=>{
  const size=span.getSize(new T.Vector3());
  return Math.max((turn?layout.d:layout.w)/size.x,(turn?layout.w:layout.d)/size.z);
 }));
 const reg=cuts[level];
 const wrapper=new T.Group();
 const scale=new T.Vector3(factor,1,factor);
 shell.scale.multiply(scale);
 wrapper.add(shell);
 reg.span.min.multiply(scale);reg.span.max.multiply(scale);
 reg.center=reg.span.getCenter(new T.Vector3());
 const dims=reg.span.getSize(new T.Vector3());
 const w=reg.turn?reg.layout.d:reg.layout.w,d=reg.turn?reg.layout.w:reg.layout.d;
 reg.overflow=[Math.max(0,w-dims.x),Math.max(0,d-dims.z)];
 reg.factor=factor;
 reg.readout='Proposed span '+dims.x.toFixed(1)+' × '+dims.z.toFixed(1)+' m · Horizontal scale '+(100*factor).toFixed(1)+'% · Plan '+w.toFixed(1)+' × '+d.toFixed(1)+' m'+(f.assumedArea?' · Area unresolved':'');
 return {root:wrapper,registration:reg};
}

// A translucent plan sits just above the cut. Its depth is independent of
// the building materials, including transparent curtain walls.
export function planOverlay(reg){
 const {layout,center,turn}=reg;
 const root=new T.Group(),plane=new T.PlaneGeometry().rotateX(-Math.PI/2);
 root.position.copy(center);root.position.y+=.015;
 root.rotation.y=turn?Math.PI/2:0;
 const materials=[];
 function mat(color,opacity){
  const m=new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,
   depthTest:false,toneMapped:false,side:T.DoubleSide});
  materials.push([m,opacity]);return m;
 }
 const ink=mat(0x082335,.77),room=mat(0x40dfcc,.54),gold=mat(0xffbd42,.94),edge=mat(0xc3fcf5,1);
 function rect(x,z,w,d,m,order){
  const mesh=new T.Mesh(plane,m);mesh.scale.set(w,1,d);
  mesh.position.set(x,0,z);mesh.renderOrder=order;root.add(mesh);return mesh;
 }
 root.renderOrder=100;
 const {w,d}=layout;
 rect(0,0,w,d,ink,1);
 for(const s of [-1,1]){
  rect(s*(w/2-.09),0,.18,d,edge,3);
  rect(0,s*(d/2-.09),w,.18,edge,3);
 }
 const zones=layout.rooms.map(r=>rect(r.x,r.z,r.w-.16,r.d-.16,room,2));
 return {root,
  choose(i){zones.forEach((m,j)=>m.material=i===j?gold:room);},
  opacity(value){for(const [m,a] of materials)m.opacity=a*value/100;},
  dispose(){plane.dispose();materials.forEach(([m])=>m.dispose());root.clear();}
 };
}
