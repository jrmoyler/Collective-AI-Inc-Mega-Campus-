// Village activity is an illustration, not measured traffic. Units are metres.
// Model axes are +X forward, +Z right. Each lane uses its own arc-length table,
// so the outside of a bend never pulls ahead of the speedometer or wheel roll.
import * as T from 'three';
import {setSurfaceOffset} from './geometry.js';

const TAU=2*Math.PI;
const mod=(n,d)=>((n%d)+d)%d;
const random=n=>mod(Math.sin(n*327.41+43.12)*18297.1,1);
const paint=[0xdedfd9,0x284764,0x7f302b,0xc5c9cb,0x222931,0x276161,0x8b8b7c,0xdbc29c];
const tops=[0x68506f,0x147576,0xb6532b,0x976155,0x295485,0xf5dfbd,0xc79b34,0x2d333e,0x7793a2];
const skins=[0x814729,0xc19270,0xe3af85,0x643d2c,0xb57952];
const hair=[0x302521,0x533823,0xb78757,0x241f20,0xaaa399];
const pants=[0x304461,0x423e3a,0x2a3037,0x6f786a,0x937f63];
const pick=(a,n)=>a[Math.floor(random(n)*a.length)];
const rubber=0x202127,chrome=0xbdc3c2,glass=0x304755;

function lane(points,side,offset,getY){
 const spline=new T.SplineCurve((side>0?points:points.slice().reverse()).map(([x,z])=>new T.Vector2(x,z)));
 const n=Math.ceil(spline.getLength()*1.5);
 const curve=[];
 for(let i=0;i<=n;i++){
  const t=i/n,p=spline.getPointAt(t),dir=spline.getTangentAt(t);
  const x=p.x-offset*dir.y,z=p.y+offset*dir.x;
  curve.push(new T.Vector3(x,getY(x,z),z));
 }
 const road=new T.CatmullRomCurve3(curve);
 road.arcLengthDivisions=n*2;
 return road;
}

// Integrate a speed limit along each car lane. Sample one metre either
// side of the vehicle to estimate the turn, then allow distance to brake
// and recover speed. The time lookup remains deterministic on seek.
function travel(road,length,cruise){
 const n=Math.ceil(length),step=length/n;
 const v=new Float64Array(n+1).fill(cruise),times=new Float64Array(n+1);
 let last=road.getTangentAt(0);
 for(let i=1;i<=n;i++){
  const next=road.getTangentAt(i/n);
  const turn=Math.hypot(last.x-next.x,last.z-next.z);
  v[i]=Math.max(2.2,Math.min(cruise,Math.sqrt(2.6*step/turn)));
  last=next;
 }
 for(let i=n-1;i>=0;i--)v[i]=Math.min(v[i],Math.sqrt(v[i+1]**2+4*step));
 for(let i=1;i<=n;i++){
  v[i]=Math.min(v[i],Math.sqrt(v[i-1]**2+3*step));
  times[i]=times[i-1]+2*step/(v[i-1]+v[i]);
 }
 return (seconds,phase)=>{
  const t=mod(seconds+times[n]*phase,times[n]);
  let lo=0,hi=n;
  while(hi-lo>1){
   const mid=(lo+hi)>>1;
   if(times[mid]<t)lo=mid;
   else hi=mid;
  }
  return step*(lo+(t-times[lo])/(times[hi]-times[lo]));
 };
}

// Coachwork sections: x, shoulder width, beltline, roof width, roof height.
// Chamfered lower sills and upper shoulders catch the sun as cars turn.
function coachwork(wagon,cabin){
 const sections=[
  [-2.17,.80,.85,.69,.88],[-1.94,.92,.96,.75,wagon?1.46:1],
  [-1.45,.93,1,.76,wagon?1.62:1.27],[-.85,.93,.99,.755,wagon?1.65:1.45],
  [.37,.93,.92,.745,wagon?1.62:1.44],[1.19,.925,.9,.83,.935],
  [1.96,.9,.82,.8,.84],[2.2,.79,.74,.74,.76]
 ];
 const v=[],f=[];
 for(const [x,w,b,r,h] of sections){
  const ring=cabin?
   [[-w+.02,b-.025],[-r,h-.055],[-r+.08,h],[r-.08,h],[r,h-.055],[w-.02,b-.025]]:
   [[-w+.11,.24],[-w,.37],[-w,b-.08],[-w+.04,b],[w-.04,b],[w,b-.08],[w,.37],[w-.11,.24]];
  const k=ring.length,i=v.length/3;
  for(const [z,y] of ring)v.push(x,y,z);
  for(let j=0;j<k;j++){
   const a=i+j,b=i+(j+1)%k;
   if(i)f.push(a-k,b-k,a,b-k,b,a);
  }
  for(let j=1;j<k-1;j++){
   if(!i)f.push(0,j+1,j);
   if(x===2.2)f.push(i,i+j,i+j+1);
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(v,3));
 g.setIndex(f);g.computeVertexNormals();
 return g;
}

// Mixed, independent streams maintain their headway even after a long pause.
// People on the crossing use its ramp elevations, not the streambed below.
function routes(heightAt,roads,walks){
 const streams=[];
 function add(path,kind,offset,grade,spacing,directions=[1,-1],orbit=false){
  for(const side of directions){
   const road=orbit?new T.CatmullRomCurve3(path,true):lane(path,side,offset,grade);
   const length=road.getLength(),id=streams.length;
   const count=Math.max(1,Math.floor(length/spacing));
   const speed=orbit?4.9:(kind==='car'?7.6:kind==='cycle'?3.85:1.33)*(.86+.28*random(id));
   const actors=[];
   for(let i=0;i<count;i++){
    const seed=id*491+i*13;
    actors.push({
     start:mod((i+random(id+4)+.32*(random(seed+8)-.5))/count,1)*length,
     wagon:random(seed+2)>.6,body:pick(paint,seed+7),shirt:pick(tops,seed+3),
     skin:pick(skins,seed+4),hair:pick(hair,seed+1),legs:pick(pants,seed+6),
     coat:random(seed+9)<.31,bag:random(seed+5)<.22,
     scale:.9+.17*random(seed+11),style:random(seed+12)
    });
   }
   const distance=orbit?(t,f)=>mod(t*speed+f*length,length):kind==='car'?travel(road,length,speed):null;
   streams.push({road,length,speed,actors,kind,distance,orbit});
  }
 }
 const grade=h=>(x,z)=>heightAt(x,z)+h;
 for(const path of roads)add(path,'car',1.67,grade(.065),53);
 walks.forEach((path,i)=>{
  add(path,'walk',.48,grade(.19),34,[1]);
  add(path,i%4===1?'cycle':'walk',.48,grade(.19),i%4===1?85:42,[-1]);
 });
 const edge=[[-207,421],[-195,431],[-177,439.5],[-159,444],[-145,447.7],[-132,451.3],[-120,454],[-107,456],[-95,457.5],[-65,460.1]];
 const gradeHome=grade(.064);
 // The proposed Main St centre line is 7.56 m south of its frontage.
 const curb=new T.SplineCurve(edge.map(([x,z])=>new T.Vector2(x,z)));
 const centre=curb.getSpacedPoints(80).map((p,i)=>{
  const d=curb.getTangentAt(i/80);
  return [p.x-7.56*d.y,p.y+7.56*d.x];
 });
 add(centre,'car',2.12,gradeHome,47);
 add(edge,'walk',-2,gradeHome,24,[1]);
 add(edge,'cycle',3.7,gradeHome,73,[-1]);
 const deck=Math.max(heightAt(-218,47),heightAt(-206,80))+.535;
 const bridgeX=z=>-222+(z-46)*.46;
 const crossing=(x,z)=>{
  // Project the traveller back to the deck centre line along the plank.
  const u=z+.46*(x-bridgeX(z))/(1+.46**2);
  const end=u<45.37?26.37:84.13;
  const t=Math.max(0,u<45.37?(45.37-u)/19:(u-78.13)/6);
  return deck+(heightAt(bridgeX(end),end)+.135-deck)*t;
 };
 add([26.37,84.13].map(z=>[bridgeX(z),z]),'walk',.92,crossing,19);
 // Counterclockwise flow viewed from above. Keep the wheelbase and
 // orientation continuous across the last-to-first segment.
 const circle=Array.from({length:96},(_,i)=>{
  const theta=-TAU*i/96,x=-327.1+14.8*Math.cos(theta),z=337.7+14.8*Math.sin(theta);
  return new T.Vector3(x,heightAt(x,z)+.084,z);
 });
 add(circle,'car',0,null,22,[1],true);
 return streams.sort((a,b)=>Number(b.kind==='car')-Number(a.kind==='car'));
}

// Batch by shape instead of by character. All parts use one shared transform
// scratchpad. A shadow disc keeps shoes and tyres grounded on low shadow tiers.
export function addLife(group,heightAt,roadRoutes,walkRoutes){
 return populate(group,routes(heightAt,roadRoutes,walkRoutes));
}

// Tuples [x, y, z, yaw, incline?, camber?] use THREE rotation order YZX.
// The parking inventory is built once and never enters the animation loop.
export function addParkedCars(group,parking){
 if(!parking.length)return;
 return populate(group,[],parking);
}

// Open traces wrap at their ends. Fade every part of an actor together
// across those seams and at distance cutoffs. The ordered mask is anchored
// to pixels (no time noise) and leaves depth testing and occlusion intact.
function routeFade(shader){
 shader.vertexShader='attribute float coverage; varying float routeCoverage;\n'+
  shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nrouteCoverage=coverage;');
 shader.fragmentShader='varying float routeCoverage;\n'+
  shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
   #include <clipping_planes_fragment>
   if(routeCoverage<1.){
    const mat4 threshold=mat4(0.,12.,3.,15.,8.,4.,11.,7.,2.,14.,1.,13.,10.,6.,9.,5.);
    ivec2 cell=ivec2(mod(floor(gl_FragCoord.xy),4.));
    if(routeCoverage*16.<=threshold[cell.x][cell.y]+.5)discard;
   }
  `);
}

function populate(group,streams,parking=null){
 const root=new T.Group();
 root.name=parking?'Village Center · parked cars':'Village Center · moving traffic, walkers and bicycles';
 group.add(root);
 const count=kind=>streams.reduce((n,s)=>n+(s.kind===kind?s.actors.length:0),0);
 const cars=parking?.length??count('car'),bikes=count('cycle'),people=count('walk')+bikes;
 root.userData={cars,bikes,walkers:people-bikes};
 const batches=[];
 let coverage=1;
 const depth=parking?null:new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
 if(depth)depth.onBeforeCompile=routeFade;
 const fabric=new T.MeshStandardMaterial({roughness:.78});
 const enamel=new T.MeshStandardMaterial({roughness:.32,metalness:.23});
 const tint=new T.MeshStandardMaterial({roughness:.13,metalness:.46});
 const color=new T.Color(),world=new T.Matrix4(),part=new T.Object3D();
 function batch(name,geometry,size,material=fabric){
  const mesh=new T.InstancedMesh(geometry,material,Math.max(1,size));
  mesh.name=name;
  mesh.frustumCulled=!!parking;
  mesh.receiveShadow=mesh.castShadow=!material.transparent;
  if(!parking){
   const channel=new T.InstancedBufferAttribute(new Uint8Array(mesh.instanceMatrix.count),1,true);
   geometry.setAttribute('coverage',channel.setUsage(T.DynamicDrawUsage));
   mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
   material.onBeforeCompile=routeFade;
   mesh.customDepthMaterial=depth;
   if(!batches.length)mesh.addEventListener('dispose',()=>depth.dispose());
  }
  mesh.setColorAt(0,color);
  if(!parking)mesh.instanceColor.setUsage(T.DynamicDrawUsage);
  root.add(mesh);
  batches.push(mesh);
  if(!size)root.remove(mesh);
  return (x,y,z,w,h,d,c,angle=0)=>{
   part.position.set(x,y,z);
   part.rotation.set(0,0,angle);
   part.scale.set(w,h,d);
   part.updateMatrix();
   mesh.setMatrixAt(mesh.count,part.matrix.premultiply(world));
   if(!parking)geometry.attributes.coverage.setX(mesh.count,coverage);
   mesh.setColorAt(mesh.count++,color.setHex(c));
  };
 }
 const box=batch('Trim and accessories',new T.BoxGeometry(),cars*(parking?16:30)+people*6+bikes*16,enamel);
 const ball=batch('People · heads, hands and outerwear',new T.SphereGeometry(.5,8,6),people*21);
 const limb=batch('People · articulated limbs',new T.CylinderGeometry(.43,.5,1,7),people*10);
 const tyre=batch('Rolling tyres',new T.CylinderGeometry(.5,.5,1,parking?9:16).rotateX(Math.PI/2),cars*8,enamel);
 const wheel=batch('Bicycle rims',new T.TorusGeometry(.322,.021,5,20),bikes*2);
 const contact=batch('Contact shadows',new T.CircleGeometry(.5,16).rotateX(-Math.PI/2),cars+people,
  setSurfaceOffset(new T.MeshBasicMaterial({transparent:true,opacity:.36,depthWrite:false}),0,-3));
 const bodies=[false,true].map(suv=>[
  batch(suv?'Wagons':'Saloons',coachwork(suv,false),cars,enamel),
  batch(suv?'Wagon windows':'Saloon windows',coachwork(suv,true),cars,tint)
 ]);
 function car(a,s){
  const roof=a.wagon?1.645:1.44;
  const [shell,windows]=bodies[+a.wagon];
  shell(0,0,0,1,1,1,a.body);
  windows(0,0,0,1,1,1,glass);
  contact(0,.027,0,5.15,1,2.37,0x070911);
  box(a.wagon?-.56:-.24,roof,0,a.wagon?1.79:1.19,.054,1.41,a.body);
  box(1.56,.898,0,1.27,.055,1.64,a.body,-.125);
  if(!a.wagon)box(-1.91,.952,0,.5,.063,1.57,a.body,.22);
  box(2.2,.495,0,.032,.27,1.14,rubber);
  box(2.23,.47,0,.02,.12,.36,chrome);
  box(-2.18,.585,0,.04,.14,.34,0xe8e3d5);
  for(const side of [-1,1]){
   box(2.18,.682,.63*side,.084,.121,.333,0xe6f8ff);
   box(-2.17,.734,.63*side,.067,.158,.383,0xd41319);
   box(.83,1.01,.969*side,.19,.104,.19,a.body);
   box(-.19,(roof+.95)/2,.806*side,.098,roof-.94,.143,rubber);
   for(const dx of [-1.36,1.355]){
    tyre(dx,.337,.855*side,.68,.68,.237,rubber);
    tyre(dx,.337,.979*side,.455,.455,.019,chrome);
    if(!parking)for(let j=0;j<3;j++)box(dx,.337,.993*side,.39,.058,.016,0x495159,j*Math.PI/3-s/.34);
   }
  }
 }
 function bar(x,y,X,Y,z,width,c){
  box((x+X)/2,(y+Y)/2,z,Math.hypot(X-x,Y-y),width,width,c,Math.atan2(Y-y,X-x));
 }
 function bicycle(a,s){
  for(const x of [-.54,.54]){
   wheel(x,.343,0,1,1,1,rubber);
   for(let i=0;i<4;i++)box(x,.343,0,.637,.009,.009,chrome,i*Math.PI/4-s/.343);
  }
  bar(-.54,.34,-.14,.84,0,.038,a.body);
  bar(-.54,.34,.02,.32,0,.04,a.body);
  bar(.02,.32,-.14,.84,0,.045,a.body);
  bar(.02,.32,.35,.76,0,.047,a.body);
  bar(-.14,.79,.35,.76,0,.037,a.body);
  bar(.54,.34,.29,1,0,.045,rubber);
  box(.3,1,0,.048,.04,.51,chrome);
  box(-.155,.89,0,.23,.057,.153,rubber);
 }
 function link(x,y,X,Y,z,w,c){
  limb((x+X)/2,(y+Y)/2,z,w,Math.hypot(X-x,Y-y)+w*.44,w,c,Math.atan2(x-X,Y-y));
 }
 function person(a,s,ride){
  const step=ride?s*TAU/4.8:s*TAU/1.4;
  const hip=ride?-.15:0;
  const waist=ride?.994:.891-.034*Math.cos(2*step);
  const chest=ride?.064:.017,head=ride?.19:.032;
  const shoulder=waist+(ride?.403:.51),face=shoulder+.211;
  const swing=Math.sin(step)*.019;
  if(ride)bicycle(a,s);
  contact(0,.023,0,ride?1.6:.82,1,.48,0x171310);
  ball(chest,shoulder-.173,swing,.307,.543,.433,a.shirt,ride?-.51:-.08);
  ball(hip,waist+.057,0,.298,.313,.365,a.legs);
  if(a.coat)ball(hip,waist+.13,0,.341,.479,.411,a.shirt);
  if(a.bag)ball(chest-.179,shoulder-.15,swing,.23,.43,.321,0x6a4835,ride?-.51:-.08);
  ball(head-.024,shoulder+.084,swing,.134,.215,.13,a.skin);
  ball(head,face,swing,.216,.269,.192,a.skin);
  ball(head-.026,face+.058,swing,.227,.202,.214,a.hair);
  ball(head+.093,face-.008,swing,.067,.063,.049,a.skin);
  if(!ride){
   if(a.style<.35){
    ball(head-.123,face-.003,swing,.147,.252,.174,a.hair);
    ball(head-.149,face+.102,swing,.129,.144,.127,a.hair);
   }else if(a.style<.59){
    ball(head-.017,face+.096,swing,.243,.172,.22,a.legs);
    ball(head+.092,face+.06,swing,.191,.026,.19,a.legs);
   }
   if(a.style>.7)box(head+.082,face+.019,swing,.062,.043,.187,rubber);
   else for(const side of [-1,1])ball(head+.099,face+.019,swing+.04*side,.019,.015,.026,rubber);
  }
  if(ride){
   ball(head,face+.109,swing,.309,.172,.242,0xf3e9d3);
   box(head+.081,face+.005,swing,.067,.047,.195,rubber);
  }
  for(const sign of [-1,1]){
   // Stance covers half of each stride. The ankle retreats at ground speed
   // until push-off. Solve the knee from a pair of .443 m leg segments.
   const t=mod(step/TAU+(sign>0?.5:0),1);
   const lift=t>.5?Math.sin((t-.5)*TAU):0;
   const x=ride?.02+.164*Math.cos(step)*sign:.35-1.4*Math.min(t,1-t);
   const y=ride?.419+.164*Math.sin(step)*sign:.094+.148*lift;
   const dx=x-hip,dy=waist-y;
   const bend=Math.sqrt(Math.max(0,.443**2/(dx*dx+dy*dy)-.25));
   const knee=(x+hip)/2+dy*bend,k=(y+waist)/2+dx*bend;
   const z=sign*(ride?.137:.089);
   link(hip,waist,knee,k,z,.166,a.legs);
   link(knee,k,x,y,z,.125,a.legs);
   ball(x+.051,y-.031,z,.262,.124,.125,a.style>.48?0x292627:0x786656,-.25*lift);
   box(x+.051,y-.077,z,.222,.029,.109,0xc8c5bc,-.25*lift);
   const elbow=ride?.11:chest-.122*Math.cos(t*TAU);
   const hand=ride?.3:chest+.067-.204*Math.cos(t*TAU);
   const wrist=ride?1:shoulder-.537+.052*Math.cos(t*TAU)**2;
   ball(chest,shoulder-.034,sign*.167+swing,.148,.162,.165,a.shirt);
   link(chest,shoulder-.045,elbow,shoulder-.282,sign*.198,.119,a.shirt);
   link(elbow,shoulder-.282,hand,wrist,sign*.214,.094,a.coat?a.shirt:a.skin);
   ball(hand,wrist-.04,sign*.214,.097,.15,.094,a.skin);
  }
 }
 const p=new T.Vector3(),d=new T.Vector3(),unit=new T.Vector3(),back=new T.Vector3();
 const q=new T.Quaternion(),e=new T.Euler();
 // Reserve a wide border for moving shadows and camera gestures. Test the
 // actor once, before generating any matrices for its parts or wheel roll.
 const envelope=new T.Sphere(p,72);
 function update(seconds=0,camera,frustum){
  for(const mesh of batches)mesh.count=0;
  if(parking)parking.forEach(([x,y,z,yaw,slope=0,bank=0],i)=>{
   e.set(bank,yaw,slope,'YZX');
   world.compose(p.set(x,y,z),q.setFromEuler(e),unit.setScalar(1));
   car({wagon:random(i+2)>.58,body:pick(paint,i+73)},0);
  });
  for(const {actors,road,length,speed,kind,distance,orbit} of streams){
   const motor=kind==='car';
   for(const actor of actors){
    const s=motor?distance(seconds,actor.start/length):actor.start+speed*seconds;
    const u=mod(s,length)/length;
    road.getPointAt(u,p);
    const dist=camera?p.distanceToSquared(camera):0;
    const limit=motor?1050:214;
    if(dist>limit*limit||(frustum&&!frustum.intersectsSphere(envelope)))continue;
    const range=1-T.MathUtils.smoothstep(dist,(.87*limit)**2,limit*limit);
    coverage=orbit?range:range*T.MathUtils.smoothstep(Math.min(u,1-u)*length,0,speed*.85);
    if(motor){
     // Align the axles to the grade, even where the terrain changes slope.
     road.getPointAt(orbit?mod(u-1.36/length,1):Math.max(0,u-1.36/length),back);
     road.getPointAt(orbit?mod(u+1.36/length,1):Math.min(1,u+1.36/length),d);
     if(orbit||(s>1.36&&s<length-1.36))p.y=(d.y+back.y)*.5;
     d.sub(back).normalize();
    }else{
     // Use a short wheelbase for bicycles and smooth out foot heading
     // around tight corners without temporary vectors on every frame.
     const span=(kind==='cycle'?.54:.16)/length;
     road.getPointAt(Math.max(0,u-span),back);
     road.getPointAt(Math.min(1,u+span),d);
     d.sub(back).normalize();
    }
    const scale=motor?1:actor.scale;
    e.set(0,-Math.atan2(d.z,d.x),motor||kind==='cycle'?Math.asin(d.y):0,'YXZ');
    world.compose(p,q.setFromEuler(e),unit.setScalar(scale));
    if(motor&&dist>340**2){
     bodies[+actor.wagon][0](0,-.125,0,1,1.15,1,actor.body);
     bodies[+actor.wagon][1](0,0,0,1,1,1,glass);
     contact(0,.032,0,5.15,1,2.37,0x070911);
    }else if(motor)car(actor,s);
    else person(actor,s/scale,kind==='cycle');
   }
  }
  for(const mesh of batches){
   if(mesh.count&&!parking){
    for(const attr of [mesh.instanceMatrix,mesh.instanceColor,mesh.geometry.attributes.coverage]){
     attr.clearUpdateRanges();
     attr.addUpdateRange(0,mesh.count*attr.itemSize);
     attr.needsUpdate=true;
    }
   }
   mesh.visible=mesh.count!==0;
  }
 }
 update(0);
 return parking?root:update;
}
