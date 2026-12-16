import {BufferGeometry,Color,Float32BufferAttribute} from 'three';
import {CROWN_RATIO} from './botanical.js';

// The shell batches contain independent panels, bolts, balusters and plant.
// Partition their existing opaque indices once, largest patches first. A
// partition can end only where the indices to the right are ALL greater
// than the indices to the left, so we never tear a connected surface apart.
// A change of scale then needs only a draw range, never a GPU buffer upload.
function orderShell(geometry){
 const index=geometry.index,p=geometry.attributes.position.array;
 if(!index||index.count<300||geometry.groups.length||geometry.drawRange.start||
    geometry.drawRange.count!==Infinity||geometry.attributes.position.itemSize!==3)return null;
 const src=index.array,n=src.length;
 const suffix=new Uint32Array(n/3),tier=new Uint8Array(n/3);
 let min=Infinity;
 for(let i=n-3;i>=0;i-=3){
  min=Math.min(min,src[i],src[i+1],src[i+2]);
  suffix[i/3]=min;
 }
 let max=-1,area=0,start=0;
 const sizes=[0,0,0,0];
 for(let i=0;i<n;i+=3){
  const a=3*src[i],b=3*src[i+1],c=3*src[i+2];
  const u=p[b]-p[a],v=p[b+1]-p[a+1],w=p[b+2]-p[a+2];
  const x=p[c]-p[a],y=p[c+1]-p[a+1],z=p[c+2]-p[a+2];
  area+=.5*Math.sqrt((v*z-w*y)**2+(w*x-u*z)**2+(u*y-v*x)**2);
  max=Math.max(max,src[i],src[i+1],src[i+2]);
  if(i+3<n&&max>=suffix[i/3+1])continue;
  // Area in square metres. At 4 km a pixel on a 1080px display is
  // approximately 2.8 m wide at our 42 degree vertical field of view.
  const level=area>=3.8?0:area>=.85?1:area>=.2?2:3;
  tier.fill(level,start/3,i/3+1);
  sizes[level]+=i+3-start;
  area=0;start=i+3;
 }
 if(sizes[0]===n)return null;
 const ends=[sizes[0],sizes[0]+sizes[1],n-sizes[3]];
 const write=[0,...ends],sorted=new src.constructor(n);
 for(let i=0;i<n;i+=3){
  const t=tier[i/3],at=write[t];
  sorted[at]=src[i];sorted[at+1]=src[i+1];sorted[at+2]=src[i+2];write[t]+=3;
 }
 src.set(sorted);index.needsUpdate=true;
 return [Infinity,ends[2],ends[1],ends[0]];
}

// A distant crown has the same species, instance colour, footprint and top
// height as the woodland it replaces. Only the subpixel trunk and twigs go.
function crown(species){
 const r=CROWN_RATIO[species],pine=species==='conifer',column=species==='column';
 const center=pine?.23:column?.55:species==='cherry'?.63:.66;
 const positions=[0,pine?.1:column?.145:center-.32,0,0,1,0];
 const tint=new Color({oak:0x476830,lime:0x608139,cherry:0xe899b4,column:0x456535,conifer:0x335843}[species]);
 const colors=[],indices=[];
 const shade=k=>colors.push(tint.r*k,tint.g*k,tint.b*k);
 shade(.48);shade(1.24);
 for(let i=0;i<5;i++){
  const a=2*Math.PI*i/5;
  positions.push(r*Math.cos(a),center+.05*Math.sin(a*2),r*Math.sin(a));
  shade(.82+.09*Math.sin(2*a));
  const j=2+(i+1)%5;
  indices.push(0,i+2,j,1,j,i+2);
 }
 const geometry=new BufferGeometry();
 geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
 geometry.setAttribute('color',new Float32BufferAttribute(colors,3));
 geometry.setIndex(indices);geometry.computeVertexNormals();
 return geometry;
}

const shell=/^CF-([0-9]{2})-(?:reference-envelope|reference-architecture|atlas-shell)-/;
const crowns=/^(oak|cherry|lime|column|conifer)(?:Lite)?-woodland$/;
const fine=new Set(['lamps','lamp-heads','gully-grates','access-covers','pond-rocks','pond-reeds']);
const boundaries=[2000,2500,3400];

export function createCampusLOD(root){
 const groups=Array.from({length:10},()=>({level:0,changes:[]}));
 const seen=new Set(),canopies=new Map();
 root.traverse(mesh=>{
  if(!mesh.isMesh||!mesh.geometry)return;
  const original=mesh.geometry,stand=crowns.exec(mesh.name);
  if(mesh.isInstancedMesh&&stand){
   if(!canopies.has(original)){
    const reduced=crown(stand[1]);
    // The two foliage levels share one owner (including Lite instances).
    mesh.addEventListener('dispose',()=>{(mesh.geometry===original?reduced:original).dispose();});
    canopies.set(original,reduced);
   }
   const reduced=canopies.get(original);
   groups[stand[1].length].changes.push(level=>{mesh.geometry=level>=2?reduced:original;});
   return;
  }
  if(seen.has(original))return;
  seen.add(original);
  if(fine.has(mesh.name)&&original.drawRange.count===Infinity){
   groups[4].changes.push(level=>original.setDrawRange(0,level?0:Infinity));
   return;
  }
  const match=shell.exec(mesh.name);
  if(!match&&!mesh.name.startsWith('mesh-spires-and-energy-sources-'))return;
  if(mesh.isInstancedMesh||mesh.material.transparent||Array.isArray(mesh.material))return;
  const counts=orderShell(original);
  if(!counts)return;
  const bucket=match?Number(match[1])%groups.length:0;
  groups[bucket].changes.push(level=>original.setDrawRange(0,counts[level]));
 });
 return distance=>{
  // Stagger blocks and retain a 110 m buffer when reversing the zoom.
  // Never change object visibility, simulation state or system layers.
  for(let i=0;i<groups.length;i++){
   const group=groups[i],d=distance-i*21;
   let level=group.level;
   while(level<boundaries.length&&d>boundaries[level])level++;
   while(level>0&&d<boundaries[level-1]-110)level--;
   if(level===group.level)continue;
   for(const change of group.changes)change(level);
   group.level=level;
  }
 };
}
