import * as T from 'three';
import {seeded} from './geometry.js';

// Camera-local rain. The same time and intensity drive the pond shader, the
// streaks, the corresponding point impacts and the rainfall integrator.
export function gardenRain(root){
 const random=seeded(871),count=820,contacts=90;
 const seeds=Array.from({length:count},()=>[random(),random(),random(),6+random()*3]);
 const positions=new T.BufferAttribute(new Float32Array(count*6),3).setUsage(T.DynamicDrawUsage);
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',positions);
 const drops=new T.LineSegments(geometry,new T.LineBasicMaterial({color:0xcde6ff,transparent:true,opacity:.38,depthWrite:false}));
 const rings=new T.InstancedMesh(new T.RingGeometry(.92,1,14).rotateX(-Math.PI/2),
   new T.MeshBasicMaterial({color:0xcfe4f2,transparent:true,opacity:.43,depthWrite:false}),contacts);
 for(const obj of [drops,rings]){
  obj.name=obj===drops?'Garden rainfall':'Garden impact rings';
  obj.visible=false;obj.frustumCulled=false;obj.renderOrder=4;root.add(obj);
 }
 const m=new T.Matrix4();
 return (time,intensity,garden)=>{
  drops.visible=rings.visible=intensity>0;
  if(!intensity)return;
  const [x,,z]=garden.position,[tx,,tz]=garden.target;
  const distance=Math.hypot(tx-x,tz-z),fx=(tx-x)/distance,fz=(tz-z)/distance;
  const n=Math.floor(count*intensity);
  geometry.setDrawRange(0,n*2);
  let used=0;
  for(let i=0;i<n;i++){
   const [u,v,offset,speed]=seeds[i],along=2+u*(distance+5),side=(v-.5)*Math.min(27,along*1.9);
   const px=x+along*fx-side*fz,pz=z+along*fz+side*fx;
   const phase=(offset+time*speed/11)%1,y=.12+11*(1-phase);
   positions.setXYZ(2*i,px-.09*(y-.12),y,pz);
   positions.setXYZ(2*i+1,px-.09*(y+.11),y+.23,pz);
   if(used<contacts&&phase<.22&&along>5&&Math.hypot(px-tx,pz-tz)<14){
    const radius=.02+phase*.89;
    rings.setMatrixAt(used++,m.makeScale(radius,1,radius).setPosition(px,.132,pz));
   }
  }
  rings.count=used;rings.instanceMatrix.needsUpdate=true;positions.needsUpdate=true;
 };
}
