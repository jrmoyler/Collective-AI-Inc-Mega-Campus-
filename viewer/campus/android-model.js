import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// The Blender export is a rigid joint hierarchy. Pack its many material
// primitives into one indexed mesh per joint, preserving the authored PBR
// values in a palette so that the full population costs only 17 batches plus a stationary carrier.
const cache=new WeakMap();
const joints=['Carrier','Pelvis','Torso','Neck','Head','Parcel',
 ...['Shoulder','Elbow','Wrist','Hip','Knee','Ankle'].flatMap(name=>[name+'L',name+'R'])];

function palette(width,write){
 const bytes=new Uint8Array(width*4);
 for(let i=0;i<width;i++){
  const rgb=write(i);
  for(let j=0;j<3;j++)bytes[4*i+j]=Math.round(255*T.MathUtils.clamp(rgb[j],0,1));
  bytes[4*i+3]=255;
 }
 const texture=new T.DataTexture(bytes,width,1);
 texture.needsUpdate=true;
 return texture;
}

function prepare(scene){
 const template=scene.clone();
 const nodes=joints.map(name=>template.getObjectByName(name));
 if(nodes.some(node=>!node?.children.some(o=>o.isMesh)))return null;
 const materials=[...new Set(nodes.flatMap(node=>node.children.filter(c=>c.isMesh).map(c=>c.material)))];
 const width=materials.length;
 const orm=palette(width,i=>[1,materials[i].roughness,materials[i].metalness]);
 const gain=Math.max(1,...materials.map(m=>m.emissiveIntensity));
 const material=new T.MeshStandardMaterial({
  name:'Animus Prime · M1',vertexColors:true,metalness:1,roughness:1,
  metalnessMap:orm,roughnessMap:orm,emissive:0xffffff,emissiveIntensity:gain,
  emissiveMap:palette(width,i=>materials[i].emissive.toArray().map(v=>v*materials[i].emissiveIntensity/gain))
 });
 for(const node of nodes){
  const meshes=node.children.filter(c=>c.isMesh);
  const parts=meshes.map(mesh=>{
   const part=mesh.geometry.clone(),count=part.attributes.position.count;
   const uv=new T.BufferAttribute(new Float32Array(count*2),2);
   const color=new T.BufferAttribute(new Float32Array(count*3),3);
   const u=(materials.indexOf(mesh.material)+.5)/width,{r,g,b}=mesh.material.color;
   for(let i=0;i<count;i++){
    uv.setXY(i,u,.5);color.setXYZ(i,r,g,b);
   }
   return part.setAttribute('uv',uv).setAttribute('color',color);
  });
  const geometry=mergeGeometries(parts);
  parts.forEach(g=>g.dispose());
  const surface=new T.Mesh(geometry,material);
  surface.name='M1 · '+node.name;
  surface.castShadow=surface.receiveShadow=true;
  node.remove(...meshes);
  node.add(surface);
 }
 const carrier=template.getObjectByName('Carrier');
 carrier.removeFromParent();
 return {android:template,carrier};
}

export function serviceAndroid(scene,carrying=false){
 if(!scene)return null;
 if(!cache.has(scene))cache.set(scene,prepare(scene));
 const root=cache.get(scene)?.android.clone();
 if(!root)return null;
 root.name='android';root.userData.source='animus-prime.glb';
 const get=name=>root.getObjectByName(name);
 const rig={body:get('Pelvis'),torso:get('Torso'),headPivot:get('Neck'),head:get('Head'),
  arms:[],legs:[],carrying};
 if(!carrying)get('Parcel').removeFromParent();
 for(const side of [-1,1]){
  const suffix=side<0?'L':'R';
  const arm=get('Shoulder'+suffix),elbow=get('Elbow'+suffix),wrist=get('Wrist'+suffix);
  arm.rotation.set(-.13,0,.15*side);elbow.rotation.x=-.31;
  rig.arms.push({side,arm,elbow,wrist});
  rig.legs.push({side,thigh:get('Hip'+suffix),shin:get('Knee'+suffix),foot:get('Ankle'+suffix)});
 }
 root.userData.rig=rig;
 return {root,rig};
}

// Fixed staging on the CF-09 apron. These units must never be counted
// by the walkway's foot sensors or enter the vehicle routing graph.
export function serviceDocks(scene){
 const resting=serviceAndroid(scene);
 if(!resting)return [];
 resting.root.name='M1 · docked';
 const {root,rig}=serviceAndroid(scene);
 root.name='M1 · maintenance';
 // Hold the knee hinge at the pad and fold the 440 mm thigh back under
 // the body. The forearm reaches the lower service rail of the carrier.
 const flex=.94;
 rig.body.position.set(0,.082185+.44*Math.cos(flex),-.335-.44*Math.sin(flex));
 rig.torso.rotation.x=.94;
 rig.headPivot.rotation.x=.17;
 for(const {arm,elbow} of rig.arms){
  arm.rotation.set(-1.10027,0,0);elbow.rotation.x=-.82973;
 }
 for(const {thigh,shin,foot} of rig.legs){
  thigh.rotation.x=-flex;shin.rotation.x=1.8363+flex;foot.rotation.x=-.5363;
 }
 const carrier=cache.get(scene).carrier.clone();
 carrier.position.set(0,0,.43);
 root.add(carrier);
 return [[resting.root,379,0],[root,384,.94]];
}
