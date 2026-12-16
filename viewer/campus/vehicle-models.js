import * as T from 'three';

// R-103 / R-104 / R-105 proposed envelopes, metres. CF-18 and CF-09
// supply the silhouettes. Reuse one buffer per material and moving part.
const classes={
 shuttle:['Nomad',2.1,6],
 freight:['Vector',2.5,10],
 rover:['Gaia',.8,1.2]
};
const cache=new WeakMap();
function templates(scene,materials){
 const result={};
 const lamp=materials.head.clone();
 lamp.name='Ice';
 lamp.color.setHex(0x129be4);lamp.emissive.setHex(0x007dff);
 const glazing=new T.MeshPhysicalMaterial({
  name:'Smoked panoramic glass',color:0x041320,metalness:.21,
  roughness:.085,clearcoat:1,clearcoatRoughness:.05,envMapIntensity:1.6,
  transparent:true,opacity:.81,depthWrite:false
 });
 for(const [key,[id,width,length]] of Object.entries(classes)){
  const prefab=scene.getObjectByName(id);
  if(!prefab?.userData.radius)continue;
  const body=prefab.clone();
  body.position.set(0,0,0);body.name=key;
  const axles=body.children.filter(mesh=>mesh.name.startsWith(id+'_Axle'));
  if(axles.length!==4)continue;
  for(const pivot of axles){
   pivot.name='rolling wheel';
   // glTF may decompose the left-side half turn into X and Z rotations.
   // Reserve local X exclusively for contact-distance roll.
   pivot.rotation.set(0,pivot.position.x<0?Math.PI:0,0);
  }
  body.traverse(mesh=>{
   if(!mesh.isMesh)return;
   mesh.name=mesh.parent===body?'coachwork':'wheel';
   const finish=mesh.material.name;
   if(finish==='Ice')mesh.material=lamp;
   if(finish==='Signal')mesh.material=materials.tail;
   if(finish==='Laminate'&&key==='shuttle')mesh.material=glazing;
   mesh.castShadow=!mesh.material.transparent;
   mesh.receiveShadow=true;
  });
  const shadow=new T.Mesh(new T.PlaneGeometry(width*1.46,length*1.23),materials.contact);
  shadow.name='contact';shadow.position.y=.029;shadow.rotation.x=-Math.PI/2;
  body.add(shadow);
  result[key]=body;
 }
 return result;
}

export function blenderVehicle(scene,key,materials){
 if(!scene)return null;
 if(!cache.has(scene))cache.set(scene,templates(scene,materials));
 const body=cache.get(scene)[key]?.clone();
 if(!body)return null;
 body.userData.wheelRadius=body.userData.radius;
 body.userData.wheels=body.children.filter(child=>child.name==='rolling wheel');
 body.userData.source='campus-vehicles.glb';
 return body;
}
