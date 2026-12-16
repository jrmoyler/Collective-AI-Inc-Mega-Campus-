// At street range retain each tree's branching timber and individual leaf
// clusters. At longer ranges the crowns occupy a few pixels and the mesh is a
// single opaque, vertex-shaded volume. Both representations use the same poses.
import * as T from 'three';
import {seeded} from './geometry.js';
import {CROWN_RATIO} from './botanical.js';

function crownGeometry(species){
 const random=seeded(6798+species.length);
 const positions=[],colors=[],indices=[];
 const vertex=(x,y,z,color,light)=>{
  positions.push(x,y,z);
  colors.push(color.r*light,color.g*light,color.b*light);
  return positions.length/3-1;
 };
 // Irregular staggered rings keep the silhouettes independent of viewing angle.
 function whorl(x,z,low,high,rings,n,color){
  let prev=[vertex(x,low,z,color,.42)];
  for(const [radius,y,shade] of rings){
   const ring=[];
   for(let i=0;i<n;i++){
    const a=(i+random()*.28)*Math.PI*2/n,r=radius*(.82+.28*random());
    ring.push(vertex(x+Math.cos(a)*r,y+.052*(random()-.5),z+Math.sin(a)*r,color,shade*(.76+.48*random())));
   }
   for(let i=0;i<n;i++){
    const j=(i+1)%n;
    if(prev.length===1)indices.push(prev[0],ring[i],ring[j]);
    else indices.push(prev[i],ring[i],ring[j],prev[i],ring[j],prev[j]);
   }
   prev=ring;
  }
  const peak=vertex(x+.016,high,z-.015,color,1.24);
  for(let i=0;i<n;i++)indices.push(prev[i],peak,prev[(i+1)%n]);
 }
 const trunk=species==='conifer'?.34:species==='column'?.29:.56;
 whorl(0,0,-.035,trunk,[[.026,.03,.64],[.014,trunk-.04,.78]],3,new T.Color(0x85684e));
 const color=new T.Color({oak:0x476830,lime:0x608139,cherry:0xe899b4,column:0x456535,conifer:0x335843}[species]);
 const r=CROWN_RATIO[species];
 if(species==='conifer'){
  for(let i=0;i<3;i++){
   const y=.1+i*.219;
   whorl(0,0,y,y+.46,[[r*(1-i*.232),y+.07,.71+i*.1]],6,color);
  }
 }else if(species==='column'){
  whorl(0,0,.145,.99,[[r*.87,.35,.58],[r*.82,.76,.95]],6,color);
 }else{
  const center=species==='lime'?.71:species==='cherry'?.63:.66;
  const height=species==='cherry'?.32:.27;
  for(let i=0;i<3;i++){
   const a=i*2*Math.PI/3,cy=center+.046*(i-1);
   whorl(Math.cos(a)*r*.37,Math.sin(a)*r*.37,cy-height,cy+height,
    [[r*.62,cy-.08,.66],[r*.49,cy+.1,1.02]],5,color);
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 g.setIndex(indices);g.computeVertexNormals();
 return g;
}

function makeBatch(root,{wood,leaves},name,geometry,material){
 const size=leaves.count;
 const far=new T.InstancedMesh(geometry,material,size);
 far.name=name+'-woodland';
 far.castShadow=far.receiveShadow=true;
 far.setColorAt(0,new T.Color());
 root.add(far);
 // Preserve the original arrays outside GPU-owned buffers. The range test
 // updates only batches whose membership actually changed.
 const matrices=leaves.instanceMatrix.array.slice(),colors=leaves.instanceColor.array.slice();
 const near=new Uint8Array(size).fill(1);
 const attributes=[leaves.instanceColor,leaves.instanceMatrix,wood.instanceMatrix,far.instanceMatrix,far.instanceColor];
 for(const attr of attributes)attr.setUsage(T.DynamicDrawUsage);
 // Compacted subsets cannot exceed the full stand's spatial bounds.
 far.boundingSphere=leaves.boundingSphere.clone();far.boundingSphere.radius+=24;
 far.count=0;far.visible=false;
 return eye=>{
  let changed=false;
  for(let i=0;i<size;i++){
   const k=i*16;
   const d2=(matrices[k+12]-eye.x)**2+(matrices[k+13]-eye.y)**2+(matrices[k+14]-eye.z)**2;
   // Taller trees keep their fine foliage farther out. A 24 m hysteresis
   // band prevents flicker while orbiting along the boundary.
   const threshold=105+matrices[k+5]*7+(near[i]?12:-12);
   const fine=d2<threshold*threshold?1:0;
   if(near[i]!==fine){near[i]=fine;changed=true;}
  }
  if(!changed)return;
  let closeCount=0,farCount=0;
  for(let i=0;i<size;i++){
   const target=near[i]?leaves:far,slot=near[i]?closeCount++:farCount++;
   for(let j=0;j<16;j++)target.instanceMatrix.array[slot*16+j]=matrices[i*16+j];
   for(let j=0;j<3;j++)target.instanceColor.array[slot*3+j]=colors[i*3+j];
  }
  wood.instanceMatrix.array.set(leaves.instanceMatrix.array.subarray(0,closeCount*16));
  for(const mesh of [wood,leaves,far]){
   mesh.count=mesh===far?farCount:closeCount;
   mesh.visible=mesh.count>0;
   if(!mesh.visible)continue;
   for(const attr of [mesh.instanceMatrix,mesh.instanceColor]){
    if(!attr)continue;
    attr.clearUpdateRanges();
    attr.addUpdateRange(0,mesh.count*attr.itemSize);
    attr.needsUpdate=true;
   }
  }
 };
}

export function woodlandDetail(root,stands,shrubs){
 const crowns=new Map();
 const material=new T.MeshLambertMaterial({vertexColors:true,name:'distant woodland'});
 const batches=Object.entries(stands).map(([name,stand])=>{
  const species=name.replace(/Lite$/,'');
  if(!crowns.has(species))crowns.set(species,crownGeometry(species));
  return makeBatch(root,stand,name,crowns.get(species),material);
 });
 const last=new T.Vector3(Infinity,0,0);
 const matrices=shrubs.instanceMatrix.array.slice(),colors=shrubs.instanceColor.array.slice();
 return eye=>{
  if(!eye||last.distanceToSquared(eye)<16)return;
  const aerial=eye.y>360;
  if(!aerial||last.y<=360){
   for(const refresh of batches)refresh(eye);
   let n=0;
   if(eye.y<200)for(let i=0;i<matrices.length;i+=16){
    if((matrices[i+12]-eye.x)**2+(matrices[i+13]-eye.y)**2+(matrices[i+14]-eye.z)**2>180**2)continue;
    for(let j=0;j<16;j++)shrubs.instanceMatrix.array[n*16+j]=matrices[i+j];
    const k=i/16*3;
    for(let j=0;j<3;j++)shrubs.instanceColor.array[n*3+j]=colors[k+j];
    n++;
   }
   shrubs.count=n;shrubs.visible=n>0;
   if(n){shrubs.instanceMatrix.needsUpdate=true;shrubs.instanceColor.needsUpdate=true;}
  }
  last.copy(eye);
 };
}
