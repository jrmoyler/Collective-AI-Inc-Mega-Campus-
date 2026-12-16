import * as T from 'three';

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
  const path=new T.Mesh(new T.TubeGeometry(curve,80,.051,5,false),material);
  const marker=new T.Mesh(sphere,new T.MeshBasicMaterial({color:0xfffbda}));
  feeder.add(path,marker);
  routes.push({curve,index,marker,material});
 }
 const instruments=[];
 const taps=lots.map(({x,z,rotation},i)=>{
  const home=homes[i];
  home.position.set(x,0,z);home.rotation.y=rotation;
  home.updateMatrix();group.add(home);
  const led=(w,h,d,x,y,z)=>{
   const part=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshBasicMaterial({color:teal}));
   part.position.set(x,y,z);home.add(part);return part;
  };
  // Align indicator surfaces with the Blender inverter and charge socket.
  const inverter=led(.038,.036,.46,5.556,1.37,2.81);
  const charger=led(.16,.058,.02,5.24,1.37,4.17);
  instruments.push({inverter,charger});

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
 return (t,state,visible)=>{
  feeder.visible=visible;
  if(!visible)return;
  const d=state.homes.dwellings;
  instruments.forEach(({inverter,charger},i)=>{
   const h=d[i];
   inverter.scale.z=Math.max(.01,h.soc);
   inverter.material.color.setHex(h.batteryKW>0?gold:teal);
   charger.material.color.setHex(!state.ev?0x162939:h.unservedKW>0?0xee7748:teal);
  });
  for(const {curve,index,marker,material} of routes){
   const kW=index<d.length?d[index].exchangeKW:
    d.slice(index-d.length).reduce((sum,h)=>sum+h.exchangeKW,0);
   material.color.setHex(Math.abs(kW)<.001?0x636d79:kW>0?gold:teal);
   marker.visible=Math.abs(kW)>=.001;
   const u=(t*.42+index*.31)%1;
   if(marker.visible)curve.getPoint(kW>0?1-u:u,marker.position);
  }
 };
}
