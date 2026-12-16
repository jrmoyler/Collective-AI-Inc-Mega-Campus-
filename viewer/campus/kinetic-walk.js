import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {FACILITIES, SPIRES} from './data.js';

// Design simulation, not live meter data. The master development dossier's
// illustrative 3 J/strike is net recovery here (800 N × 7.5 mm × 50%).
const STROKE=.0075, RECOVERED=800*STROKE*.5, BUFFER=30, LIGHT_W=5, WINDOW=5;
const PITCH=.6, R=.48, TURN=Math.PI*R;
const compression=age=>age>=0&&age<.48 ? STROKE*Math.sin(Math.PI*Math.sqrt(age/.48)) : 0;

// Fit straight, two-lane cassettes inside the actual swept footway. Sample
// the same sections as landscape.js. Reject bends instead of letting a row
// of rectangular plates cut across a verge or carriageway.
function planStrips(roads){
 const grid=new Map(),cell=32,key=(x,z)=>x*65536+z;
 const paths=roads.map(({curve,width,walkY},road)=>{
  const n=Math.max(8,Math.ceil(curve.getLength()/2.5)),points=[];
  for(let i=0;i<=n;i++){
   const p=curve.getPointAt(i/n),d=curve.getTangentAt(i/n);
   const k=key(Math.floor(p.x/cell),Math.floor(p.z/cell));
   if(!grid.has(k))grid.set(k,[]);
   grid.get(k).push({road,x:p.x,z:p.z,clear2:(width/2+12)**2});
   const offset=width/2+2.15; // asphalt half width + .30 m kerb + half the 2.30 m walk
   points.push(new T.Vector3(p.x+d.z*offset,(walkY??p.y-.1)+.02,p.z-d.x*offset));
  }
  return points;
 });
 function clear({x,z},road){
  // Setbacks include entrance courts, benches, lamps and spire bases.
  if(FACILITIES.some(f=>Math.abs(x-f.x)<f.w/2+10&&Math.abs(z-f.z)<f.d/2+14) ||
     SPIRES.some(([sx,sz])=>(x-sx)**2+(z-sz)**2<16**2))return false;
  const gx=Math.floor(x/cell),gz=Math.floor(z/cell);
  for(let a=gx-1;a<=gx+1;a++)for(let b=gz-1;b<=gz+1;b++){
   for(const other of grid.get(key(a,b))||[]){
    if(other.road!==road&&(x-other.x)**2+(z-other.z)**2<other.clear2)return false;
   }
  }
  return true;
 }
 const choices=[];
 paths.forEach((points,road)=>{
  const free=points.map(p=>clear(p,road));
  for(const rows of [70,37]){
   const span=rows*PITCH;
   for(let i=1;i<points.length-1;i++){
    if(!free[i])continue;
    const start=points[i];
    let j=i+1;
    while(j<points.length-1&&free[j]&&points[j].distanceTo(start)<span+1)j++;
    if(!free[j]||j>=points.length-1)continue;
    const end=points[j],dir=end.clone().sub(start).normalize();
    let fits=true;
    for(let k=i+1;k<j;k++){
     const p=points[k];
     if(Math.abs((p.x-start.x)*dir.z-(p.z-start.z)*dir.x)>.10){fits=false;break;}
    }
    if(fits)choices.push({road,dir,mid:start.clone().lerp(end,.5),rows,span});
   }
  }
 });
 // Prefer central walks for close inspection. Distribute subsequent loops
 // across the roads, keeping the two turnarounds clear of adjacent circuits.
 const strips=[];
 const rank=p=>Math.hypot(p.mid.x+82,p.mid.z+40);
 choices.sort((a,b)=>b.rows-a.rows||rank(a)-rank(b));
 while(strips.length<24){
  const used=new Set();
  for(const p of choices){
   if(used.has(p.road)||strips.some(q=>q.mid.distanceTo(p.mid)<(p.span+q.span)/2+5))continue;
   strips.push(p);used.add(p.road);
   if(strips.length===24)break;
  }
  if(!used.size)break;
 }
 return strips;
}

function circuit({mid,dir,span,rows},offset,pressed){
 const length=span-4*PITCH,total=2*(length+TURN);
 const across=new T.Vector3(dir.z,0,-dir.x);
 function sample(s,pos,facing){
  s=T.MathUtils.euclideanModulo(s,total);
  const side=s<length+TURN?1:-1;
  if(side<0)s-=length+TURN;
  const angle=Math.max(0,s-length)/R,sin=Math.sin(angle),cos=Math.cos(angle);
  pos.copy(mid).addScaledVector(dir,side*(Math.min(s,length)-length/2+R*sin))
     .addScaledVector(across,-side*R*cos);
  facing.copy(dir).multiplyScalar(side*cos).addScaledVector(across,side*sin);
 }
 const p=new T.Vector3(),d=new T.Vector3();
 function tileAt(s,side=0){
  sample(s,p,d);
  // Offset from ankle to centre of the contacting sole in the foot's frame.
  p.addScaledVector(d,.05).sub(mid);
  p.x+=side*.1*d.z;p.z-=side*.1*d.x;
  const row=Math.floor((p.dot(dir)+span/2)/PITCH);
  if(row<0||row>=rows||Math.abs(p.dot(across))>2*R)return -1;
  return offset+row*2+(p.dot(across)>0?1:0);
 }
 return {length,total,sample,tileAt,offset,rows,mid,dir,across,
  sink:(s,t,side)=>compression(t-pressed[tileAt(s,side)])};
}

// The aluminium carrier, moving tread, inset charge indicators and edge
// luminaires each use a single batch across all nearby installations.
function buildTiles(root,routes,count,pressed){
 const color=new T.Color(),matrix=new T.Matrix4(),position=new T.Vector3();
 function batch(name,geometry,lit=false){
  const material=lit?new T.MeshBasicMaterial():new T.MeshStandardMaterial({
   vertexColors:true,roughness:.55,metalness:.32});
  const mesh=new T.InstancedMesh(geometry,material,count);
  mesh.name=name;mesh.receiveShadow=!lit;mesh.frustumCulled=false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.count=0;root.add(mesh);
  return mesh;
 }
 // Thin tread inlays need only the upper face, not a dozen triangles each.
 const piece=(w,h,l,x,y,z,c,angle=0)=>{
  const g=h?new T.BoxGeometry(w,h,l):new T.PlaneGeometry(w,l).rotateX(-Math.PI/2);
  g.rotateY(angle).translate(x,y,z);
  if(c!==undefined){
   const colors=new T.BufferAttribute(new Float32Array(g.attributes.position.count*3),3);
   color.setHex(c);
   for(let i=0;i<colors.count;i++)colors.setXYZ(i,color.r,color.g,color.b);
   g.setAttribute('color',colors);
  }
  return g;
 };
 const carrier=batch('kinetic · recessed tray',mergeGeometries([
  piece(.958,.01,.6,0,-.016,0,0x162228),
  piece(.043,.018,.6,.495,-.011,0,0x966930),
 ]));
 // Grippy graphite plate with transverse traction grooves and corner studs.
 const plate=[piece(.935,.011,.577,0,-.006,0,0x526975)];
 for(const s of [-1,1]){
  for(let i=-1;i<=1;i++)plate.push(piece(.135,0,.012,s*.315,.001,i*.049,0x243539));
  for(const j of [-1,1])plate.push(piece(.021,0,.021,s*.41,.001,j*.21,0xbfae87,Math.PI/4));
 }
 const tread=batch('kinetic · compression plates',mergeGeometries(plate));
 const optic=batch('kinetic · charge trace',mergeGeometries([-1,1].flatMap(s=>[
  piece(.68,0,.022,0,.0015,s*.244),piece(.021,0,.38,s*.431,.0015,0),
  piece(.17,0,.029,s*.075,.0015,0,undefined,-s*.51)
 ])),true);
 const light=batch('kinetic · buffered edge lights',piece(.032,.008,.32,.495,-.001,0),true);
 const active=[],near=new T.Vector3(Infinity,Infinity,Infinity);
 const base=new T.Color(0x19575c),pulse=new T.Color(.06,3.6,2.35);
 function flush(mesh){
  for(const attr of [mesh.instanceMatrix,mesh.instanceColor]){
   if(!attr)continue;
   attr.clearUpdateRanges();
   if(mesh.count)attr.addUpdateRange(0,mesh.count*attr.itemSize);
   attr.needsUpdate=true;
  }
 }
 function layout(eye){
  active.length=0;
  for(const route of routes){
   if(eye&&route.mid.distanceToSquared(eye)>180**2)continue;
   const yaw=Math.atan2(route.dir.x,route.dir.z);
   for(let row=0;row<route.rows;row++)for(let lane=0;lane<2;lane++){
    const side=lane?1:-1;
    position.copy(route.mid).addScaledVector(route.dir,(row+.5-route.rows/2)*PITCH)
     .addScaledVector(route.across,R*side);
    matrix.makeRotationY(yaw+(lane?0:Math.PI)).setPosition(position);
    const i=active.length;
    carrier.setMatrixAt(i,matrix);light.setMatrixAt(i,matrix);
    active.push({route,id:route.offset+2*row+lane,row});
   }
  }
  for(const m of root.children)m.count=active.length;
  flush(carrier);flush(light);
 }
 let initialized=false,all=false;
 return (t,eye)=>{
  if(!initialized||all!==(!eye)||(eye&&near.distanceToSquared(eye)>25)){
   initialized=true;all=!eye;
   if(eye)near.copy(eye);
   layout(eye);
  }
  for(let i=0;i<active.length;i++){
   const {route,id,row}=active[i],age=t-pressed[id];
   carrier.getMatrixAt(i,matrix);
   matrix.elements[13]-=compression(age);
   tread.setMatrixAt(i,matrix);optic.setMatrixAt(i,matrix);
   const glow=Math.max(0,1-age/.86);
   tread.setColorAt(i,color.setRGB(1-glow*.65,1+glow*3,1+glow*1.5));
   // A short pulse travels out along the inlays. Only the struck plate
   // compresses, and the optical echo never enters the energy meter.
   let trace=glow;
   for(const k of [-2,-1,1,2]){
    if(row+k<0||row+k>=route.rows)continue;
    const dt=t-pressed[id+2*k]-.105*Math.abs(k);
    if(dt>=0&&dt<.32)trace=Math.max(trace,(1-dt/.32)*.42);
   }
   optic.setColorAt(i,color.copy(base).lerp(pulse,trace));
   const level=Math.min(route.charge/.36,1)+route.flash*Math.max(0,1-(t-route.at)/.32);
   light.setColorAt(i,color.setRGB(.10+level*2.8,.065+level*1.6,.038+level*.47));
  }
  if(active.length){
   flush(tread);flush(optic);
   light.instanceColor.clearUpdateRanges();light.instanceColor.addUpdateRange(0,active.length*3);
   light.instanceColor.needsUpdate=true;
  }
 };
}

export function createKineticWalk(roads){
 const root=new T.Group();root.name='Android Energy Streets';
 const strips=planStrips(roads),tiles=strips.reduce((n,p)=>n+2*p.rows,0);
 const pressed=new Float64Array(tiles);
 let offset=0;
 const routes=strips.map(p=>{
  const route=circuit(p,offset,pressed);offset+=2*p.rows;return route;
 });
 const draw=tiles?buildTiles(root,routes,tiles,pressed):()=>{};
 let previous=0,steps,heroSteps,lastStep;
 const recent=[];
 function reset(){
  previous=steps=heroSteps=0;lastStep=null;recent.length=0;pressed.fill(-Infinity);
  for(const r of routes)r.at=r.stored=r.charge=r.flash=0;
 }
 reset();
 // Each strip has its own 30 J buffer. Feed the 5 W marker lights from
 // storage, routing surplus directly to the lamps as a brighter pulse.
 const remaining=(r,t)=>Math.max(0,r.stored-LIGHT_W*Math.max(0,t-r.at));
 function update(t,androids,eye,offsite=false){
  if(!Number.isFinite(t)||t<0)return;
  if(t<previous)reset();
  const hits=[];
  androids.forEach(({route,s0,speed,stride},android)=>{
   if(!routes.includes(route)||!(speed>0&&stride>0)||!Number.isFinite(speed/stride))return;
   // Same distance and phase as the rig. Enumerate every heel strike in
   // (previous,t] even if an entire stride was skipped or the rig is culled.
   const step=stride/2;
   const indexAt=time=>Math.floor((s0+speed*time)/step+1e-9);
   const end=indexAt(t);
   for(let n=indexAt(previous)+1;n<=end;n++){
    const side=n%2?-1:1,tile=route.tileAt(n*step+stride/4,side);
    if(tile>=0)hits.push({time:(n*step-s0)/speed,android,tile,side});
   }
  });
  hits.sort((a,b)=>a.time-b.time);
  for(const hit of hits){
   const r=androids[hit.android].route;
   const available=remaining(r,hit.time)+RECOVERED;
   r.flash=Math.max(0,available-BUFFER)/RECOVERED;
   r.stored=Math.min(BUFFER,available);r.at=hit.time;
   pressed[hit.tile]=hit.time;
   steps++;if(hit.android===0)heroSteps++;
   if(hit.time>t-WINDOW+1e-9)recent.push(hit);
   lastStep=hit;
  }
  while(recent.length&&recent[0].time<=t-WINDOW+1e-9)recent.shift();
  for(const r of routes)r.charge=remaining(r,t);
  previous=t;
  if(!offsite)draw(t,eye);
 }
 function telemetry(){
  const joules=steps*RECOVERED,bufferJoules=routes.reduce((n,r)=>n+r.charge,0);
  return {steps,heroSteps,joules,bufferJoules,loadJoules:joules-bufferJoules,
   joulesPerStep:RECOVERED,watts:recent.length*RECOVERED/WINDOW,tiles,lastStep};
 }
 return {root,routes,update,telemetry};
}
