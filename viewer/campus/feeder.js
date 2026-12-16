import * as T from 'three';
import {setDepthRank} from './geometry.js';

// Concept route on the four proposed lots. The metering cabinet represents the
// other end of the hypothetical tie, not an assertion of an existing utility run.
export function installFeeder(group,lots,homes){
 const routes=[],gold=0xe8b85d,teal=0x22efc6;
 const feeder=new T.Group();
 feeder.name='Proposed solar feeder • point of common coupling';
 const sphere=new T.SphereGeometry(.14,10,8);
 function connection(points,index){
  const curve=new T.CurvePath();
  for(let j=1;j<points.length;j++)curve.add(new T.LineCurve3(points[j-1],points[j]));
  const material=new T.MeshBasicMaterial({color:teal});
  const path=new T.Mesh(new T.TubeGeometry(curve,1,.051,8,false),material);
  const marker=new T.Mesh(sphere,new T.MeshBasicMaterial({color:0xfffbda}));
  feeder.add(path,marker);
  routes.push({curve,index,marker,material});
 }
 const instruments=[];
 const taps=lots.map(({x,z,rotation},i)=>{
  const home=homes[i];
  home.position.set(x,0,z);home.rotation.y=rotation;
  home.updateMatrix();group.add(home);
  const indicators=new T.Group();
  indicators.name=home.name+' · meter lights';
  home.add(indicators);
  const led=(w,h,d,x,y,z,rank)=>{
   const part=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshBasicMaterial({color:teal}));
   setDepthRank(part.material,rank);
   part.position.set(x,y,z);indicators.add(part);return part;
  };
  // Cover the baked full-charge strip and grow the readout from one end.
  // Otherwise the static green light bleeds through even at 0% charge.
  const backing=led(.046,.056,.485,5.555,1.37,2.81,-.5);
  backing.material.color.setHex(0x162939);
  const inverter=led(.012,.036,.46,5.584,1.37,2.81,-1);
  const charger=led(.169,.065,.036,5.24,1.37,4.173,-1);
  instruments.push({indicators,inverter,charger,shell:home.children.find(m=>m.userData.landscape===false)});

  const place=(a,y,b)=>new T.Vector3(a,y,b).applyMatrix4(home.matrix);
  const tap=place(5,.28,11.6);
  connection([place(5,.3,4),tap],i);
  return tap;
 });
 const start=taps[0].clone().add(new T.Vector3(-11,0,-3));
 let previous=start;
 taps.forEach((tap,i)=>{connection([tap,previous],i+lots.length);previous=tap;});
 const cabinet=new T.Group();
 cabinet.name='Neighborhood solar exchange meter';
 cabinet.position.copy(start);cabinet.position.y=0;
 const block=(w,h,d,x,y,z,color)=>{
  const part=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color,metalness:.37,roughness:.53}));
  part.position.set(x,y,z);part.castShadow=true;cabinet.add(part);
 };
 block(2,.18,1.1,0,.09,0,0xaaa99d);
 block(1.6,1.38,.76,0,.85,0,0x344351);
 block(1.72,.07,.86,0,1.57,0,0xd6d5d0);
 for(const x of [-.39,.39]){
  block(.74,1.29,.04,x,.85,.39,0x667578);
  for(let j=0;j<7;j++)block(.51,.026,.025,x,.31+j*.056,.42,0x1c2830);
  block(.29,.16,.04,x,1.22,.42,0x122026);
  block(.19,.04,.015,x,1.22,.45,teal);
 }
 group.add(cabinet,feeder);
 let previousState;
 return (t,state,visible)=>{
  feeder.visible=visible;
  // Indicators also stay current while free-roaming without the line overlay.
  for(const {indicators,shell} of instruments)indicators.visible=shell?.visible!==false;
  if(previousState!==state){
   previousState=state;
   const d=state.homes.dwellings;
   instruments.forEach(({inverter,charger},i)=>{
    const h=d[i];
    inverter.visible=h.soc>0;
    inverter.scale.z=h.soc;
    inverter.position.z=2.81+.23*(1-h.soc);
    inverter.material.color.setHex(h.batteryKW>0?gold:teal);
    charger.material.color.setHex(!state.ev?0x162939:h.unservedKW>0?0xee7748:teal);
   });
   let sum=0;
   for(let i=d.length-1;i>=0;i--){
    const kW=d[i].exchangeKW;
    sum+=kW;
    for(const [route,flow] of [[routes[i],kW],[routes[i+d.length],sum]]){
     route.marker.visible=Math.abs(flow)>=.001;
     route.inbound=flow>0;
     route.material.color.setHex(!route.marker.visible?0x636d79:route.inbound?gold:teal);
    }
   }
  }
  if(!visible)return;
  for(const {curve,index,marker,inbound} of routes){
   if(!marker.visible)continue;
   const u=T.MathUtils.euclideanModulo(t*.42+index*.31,1);
   // Let the pulse leave and enter at the terminals without jumping.
   marker.scale.setScalar(T.MathUtils.smoothstep(Math.min(u,1-u),0,.085));
   curve.getPoint(inbound?1-u:u,marker.position);
  }
 };
}
