import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const templates = new WeakMap();
const finish = new T.MeshStandardMaterial({
  name:'Airframe composite',vertexColors:true,metalness:.32,roughness:.31
});
const propFinish = new T.MeshStandardMaterial({
  name:'Twisted propeller',vertexColors:true,metalness:.18,roughness:.36
});
const strobeGeometry = new T.SphereGeometry(.006,10,6);
const blurGeometry = new T.CircleGeometry(1,32).rotateX(-Math.PI/2);

function weave(){
  const size=128, pixels=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++) for(let x=0;x<size;x++){
    const u=(x+y+size)/4, v=(x-y+size)/4;
    const warp=(Math.floor(u)+Math.floor(v))%4<2;
    const f=warp?u:v;
    const light=174+46*Math.sin(Math.PI*(f%1))+20*Math.sin(f*2*Math.PI);
    pixels.set([light,light,light,255],(y*size+x)*4);
  }
  const map=new T.DataTexture(pixels,size,size);
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  map.repeat.set(6,6);
  return map;
}

// The authored parts keep separate metal, glass, composite and light surfaces
// in Blender. Merge small solid surfaces at each pivot once per GLB, sharing
// the result across the entire set of rotor hubs and all 16 flights.
function bakePart(part,propeller,shared){
  const meshes=part.children.filter(c=>c.isMesh);
  const solids=meshes.filter(m=>!m.material.emissive?.getHex() &&
    !['3K weave','Optical coating'].includes(m.material.name));
  const cloth=meshes.find(m=>m.material.name==='3K weave');
  if(cloth && !cloth.material.map){
    cloth.material.map=weave();
    cloth.material.needsUpdate=true;
  }
  if(!solids.length)return;
  const key=solids.map(m=>m.geometry.uuid+'|'+m.material.uuid).join(',');
  let geometry=shared.get(key);
  if(!geometry){
    const source=solids.map(m=>{
      const g=m.geometry.clone();
      g.applyMatrix4(m.matrix);
      for(const a of Object.keys(g.attributes))if(!['position','normal'].includes(a))g.deleteAttribute(a);
      const colors=new T.BufferAttribute(new Float32Array(g.attributes.position.count*3),3);
      for(let i=0;i<colors.count;i++)m.material.color.toArray(colors.array,i*3);
      g.setAttribute('color',colors);
      return g;
    });
    geometry=mergeGeometries(source);
    for(const g of source)g.dispose();
    shared.set(key,geometry);
  }
  part.remove(...solids);
  const merged=new T.Mesh(geometry,propeller?propFinish:finish);
  merged.name=part.name+' surfaces';
  part.add(merged);
}

function template(scene,name){
  if(!templates.has(scene))templates.set(scene,new Map());
  const cache=templates.get(scene);
  if(cache.has(name))return cache.get(name);
  const model=scene.getObjectByName(name)?.clone();
  if(!model)return null;
  const batches=new Map();
  for(const part of model.children)bakePart(part,part.name.includes('Rotor'),batches);
  cache.set(name,model);
  return model;
}

export function blenderDrone(scene,flight,materials){
  if(!scene)return null;
  const cargo=flight%4===0;
  const type=cargo?'SkyVector':flight%4===2?'TerraAxis':'VectorHub';
  const body=template(scene,type)?.clone();
  if(!body)return null;
  const find=key=>body.getObjectByName(key);
  const blades=Array.from({length:4},(_,i)=>find(type+'Rotor'+i));
  const parcel=find('Payload'),rails=[find('RailFront'),find('RailAft')];
  const gimbal=find(type+'Gimbal');
  if(blades.some(b=>!b)||(cargo?(!parcel||rails.some(r=>!r)):!gimbal))return null;

  const root=new T.Group();
  root.rotation.order='YXZ';
  root.name=cargo?'cargo-drone':'survey-drone';
  root.userData.aircraft=type;
  body.position.set(0,0,0);
  body.scale.setScalar(1);
  root.add(body);
  if(cargo){
    // Preserve world-metre travel for the detachable module and cradle.
    root.updateMatrixWorld(true);
    for(const part of [parcel,...rails])root.attach(part);
    root.userData.parcel=parcel;
    root.userData.rails=rails;
    root.userData.packSurfaces=[];
    parcel.traverse(o=>{if(o.isMesh)root.userData.packSurfaces.push(o);});
  }else root.userData.gimbal=gimbal;
  root.userData.blurs=[];
  for(const blade of blades){
    const blur=new T.Mesh(blurGeometry,materials.rotorBlur);
    blur.name='rotor blur';
    blur.position.copy(blade.position);
    blur.scale.setScalar(cargo?.49-Math.abs(blade.position.x):.123);
    root.userData.blurs.push(blur);
    body.add(blur);
  }
  const strobe=new T.Mesh(strobeGeometry,materials.strobe);
  strobe.name='strobe';
  strobe.position.set(0,cargo?.045:.017,cargo?-.22:-.16);
  body.add(strobe);
  root.userData.strobe=strobe;
  root.rotorBlades=blades;
  return root;
}

// The white craft on CF-09's two exchange stands and four unused roof
// berths are static displays. They never increment operational flight counts.
export function parkedSurveyors(scene,materials,hub,add){
  if(!scene)return;
  const {x,y=0,z,w,d,h}=hub;
  function park(px,deck,pz,yaw){
    const aircraft=blenderDrone(scene,1,materials);
    if(!aircraft)return;
    aircraft.name='Vector Hub · charging';

    for(const blur of aircraft.userData.blurs)blur.userData.hidden=true;
    aircraft.userData.strobe.userData.hidden=true;
    aircraft.rotorBlades.forEach((blade,i)=>{blade.rotation.y=.28+i*.72;});
    add(aircraft,{kind:'moored',cull:180,standing:{
      x:x+px,y:y+deck+.1245,z:z+pz,yaw
    }});
  }
  for(const s of [-1,1])park(s*w*.137,h*.57+.32+.16,d*.214,s*.39);
  for(const i of [0,5,12,17]){
    const a=Math.PI/2+.78+(Math.PI*2-1.56)*i/19;
    park(w*.345*Math.cos(a),h*.78+.78,d*(.325*Math.sin(a)-.015),Math.PI/2-a);
  }
}
