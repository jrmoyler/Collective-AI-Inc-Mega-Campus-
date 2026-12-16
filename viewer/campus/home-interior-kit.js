// Bake local bounce, contact shade and pools of lamplight into vertex colours.
// The district sun is sized for city blocks. Keeping its shadow map out of
// these small rooms avoids both stair-step shadows and relighting the city.
import {BoxGeometry, BufferGeometry, Color, CylinderGeometry, DataTexture,
 DoubleSide, Float32BufferAttribute, LinearFilter, LinearMipmapLinearFilter,
 Mesh, MeshBasicMaterial, Quaternion, RepeatWrapping, SphereGeometry, Vector3} from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

function grain(finish){
 const n=256,data=new Uint8Array(n*n*4);
 let seed=17;
 const random=()=>((seed=16807*seed%2147483647)/2147483647)-.5;
 const streak=Array.from({length:n},random);
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const u=i/n,v=j/n;
  const ring=2*Math.PI*(u*37+.2*Math.cos(2*Math.PI*v)+.95*Math.sin(u*16*Math.PI+.27*Math.sin(6.28*v)));
  let shade=.95+.066*random();
  if(finish==='boards'||finish==='wood'){
   shade=.89+.09*streak[i]+.07*random()+.046*Math.sin(ring);
   if(finish==='boards'){
    const row=i>>5;
    shade+=streak[row]*.12;
    if(i%32===0||(j+row*71)%256===0)shade*=.6;
   }
  }else if(finish==='fabric')shade=.88+random()*.11+((i+j)%2)*.09;
  else if(finish==='stone'){
   const vein=3*u+2*v+.08*Math.sin(25*u+12.6*v)+.025*Math.cos(119*u-44*v);
   shade-=.23*Math.exp(-100*Math.abs(vein-Math.round(vein)));
  }
  const k=4*(j*n+i);
  data[k]=data[k+1]=data[k+2]=Math.min(255,255*shade);data[k+3]=255;
 }
 const map=new DataTexture(data,n,n);
 map.wrapS=map.wrapT=RepeatWrapping;map.anisotropy=4;map.generateMipmaps=true;
 map.minFilter=LinearMipmapLinearFilter;map.magFilter=LinearFilter;map.needsUpdate=true;
 return map;
}

export function interiorKit(root,glass,slab,rise){
 // A half-metre spatial hash bounds the contact-lighting bake. Sources are
 // grouped in house space, so a large translation cannot perturb the result.
 const bins=new Map(),cell=(x,y,d)=>Math.floor(x*2)*4096+Math.floor(y*2)*64+Math.floor(d*2);
 function occluder(x,y,d,w,h,l){
  const r=Math.min(.34,.12+Math.min(w+h,h+l,w+l)*.22);
  const obj={x,y:y+level*rise,d,w:w/2,h:h/2,l:l/2,r};
  for(let a=Math.floor((x-w/2-r)*2);a<=Math.floor((x+w/2+r)*2);a++)
   for(let b=Math.floor((obj.y-h/2-r)*2);b<=Math.floor((obj.y+h/2+r)*2);b++)
    for(let c=Math.floor((d-l/2-r)*2);c<=Math.floor((d+l/2+r)*2);c++){
     const key=a*4096+b*64+c;
     if(!bins.has(key))bins.set(key,[]);
     bins.get(key).push(obj);
    }
  return obj;
 }
 const batches=new Map(),cache=new Map(),lamps=[[],[]],shades=[[],[]];
 let level=0;
 function setFloor(i){level=i;}
 function shadow(x,d,w,l){shades[level].push({x,d,w:w/2,l:l/2});}
 function emit(geometry,x,y,d,color,finish='plain',rotation,owner){
  if(!batches.has(finish))batches.set(finish,{position:[],owner:[],color:[],uv:[],index:[]});
  const b=batches.get(finish),base=b.position.length/3;
  const p=new Vector3(),a=new Vector3(),tint=new Color(color);
  const {position,normal}=geometry.attributes;
  for(let i=0;i<position.count;i++){
   p.fromBufferAttribute(position,i);a.fromBufferAttribute(normal,i);
   if(rotation){p.applyQuaternion(rotation);a.applyQuaternion(rotation);}
   const X=x+p.x,Y=y+p.y,D=d-p.z;
   b.owner.push(owner);
   b.position.push(X,slab+rise*level+Y,glass-D);
   const vertical=Math.abs(a.y)>.7,lat=Math.abs(a.x)>.7;
   const u=vertical||!lat?X:D,v=vertical?D:Y;
   const size=finish==='boards'?1.8:finish==='fabric'?.59:1.27;
   b.uv.push(u/size,v/(finish==='boards'?2.3:size));
   const facing=.59+.27*a.y+.21*a.z-.145*a.x;
   const low=.71+.29*Math.min(1,Math.max(0,Y)*3.2);
   const window=1+.24*Math.max(0,1-D*.48)+.18*Math.max(0,D-7);
   const scale=finish==='lit'?1.95:finish==='glass'?1:facing*low*window;
   b.color.push(tint.r*scale,tint.g*scale*.97,tint.b*scale*.93);
  }
  if(geometry.index)for(const k of geometry.index.array)b.index.push(k+base);
  else for(let i=0;i<position.count;i++)b.index.push(base+i);
 }
 function box(x,y,d,w,h,l,color,finish='plain',radius=0){
  const key=[w,h,l,radius].join();
  if(!cache.has(key)){
   const steps=n=>Math.max(1,Math.ceil(n/.27));
   cache.set(key,radius?new RoundedBoxGeometry(w,h,l,1,radius):
    new BoxGeometry(w,h,l,steps(w),steps(h),steps(l)));
  }
  const owner=finish!=='glass'&&finish!=='lit'&&Math.max(w,h,l)>.2?
   occluder(x,y,d,w,h,l):null;
  emit(cache.get(key),x,y,d,color,finish,null,owner);
 }
 function beam(a,b,r,color,finish='plain',top=r){
  const v=new Vector3(b[0]-a[0],b[1]-a[1],a[2]-b[2]),length=v.length();
  const q=new Quaternion().setFromUnitVectors(new Vector3(0,1,0),v.normalize());
  emit(new CylinderGeometry(top,r,length,r>.12?32:12),...(a.map((x,i)=>(x+b[i])/2)),color,finish,q);
 }
 function orb(x,y,d,w,h,l,color,finish='plain'){
  emit(new SphereGeometry(.5,16,10).scale(w,h,l),x,y,d,color,finish);
 }
 function light(x,d){
  lamps[level].push([x,d]);
  beam([x,2.556,d],[x,2.578,d],.103,0x78634c);
  beam([x,2.549,d],[x,2.556,d],.077,0xffe2b1,'lit');
 }
 const meshes=[];
 function finish(){
  for(const [material,b] of batches){
   if(material!=='lit'&&material!=='glass'){
    for(let k=0;k<b.position.length;k+=3){
     const x=b.position[k],y=b.position[k+1]-slab,d=glass-b.position[k+2];
     const floor=y>rise-.4?1:0,h=y-floor*rise;
     let shade=1,glow=0;
     const nearby=bins.get(cell(x,y,d));
     if(nearby)for(const o of nearby){
      if(o===b.owner[k/3])continue;
      const dx=Math.max(0,Math.abs(x-o.x)-o.w),dy=Math.max(0,Math.abs(y-o.y)-o.h),dz=Math.max(0,Math.abs(d-o.d)-o.l);
      const q=(dx*dx+dy*dy+dz*dz)/(o.r*o.r);
      if(q<1)shade=Math.min(shade,.56+.44*Math.sqrt(q));
     }
     if(h<.16){
      for(const o of shades[floor]){
       const dx=Math.max(0,Math.abs(x-o.x)-o.w),dz=Math.max(0,Math.abs(d-o.d)-o.l);
       shade=Math.min(shade,.49+Math.min(.51,(dx*dx+dz*dz)*4+h*2.6));
      }
     }
     for(const [u,v] of lamps[floor]){
      const distance=(x-u)**2+(d-v)**2;
      glow+=.55/(.19+distance+Math.abs(2.58-h)*1.18);
     }
     b.color[k]*=shade*(1+glow);
     b.color[k+1]*=shade*(1+.68*glow);
     b.color[k+2]*=shade*(1+.43*glow);
    }
   }
   const g=new BufferGeometry();
   for(const key of ['position','color','uv'])g.setAttribute(key,new Float32BufferAttribute(b[key],key==='uv'?2:3));
   g.setIndex(b.index);
   const glazing=material==='glass';
   const mat=new MeshBasicMaterial({vertexColors:true,map:glazing||material==='lit'?null:grain(material),
    transparent:glazing,opacity:glazing?.115:1,depthWrite:!glazing,side:glazing?DoubleSide:0});
   const mesh=new Mesh(g,mat);mesh.name='Terra Axis · '+material;
   root.add(mesh);meshes.push(mesh);
  }
  cache.clear();batches.clear();bins.clear();
 }
 function dispose(){
  for(const mesh of meshes){
   mesh.geometry.dispose();mesh.material.map?.dispose();mesh.material.dispose();
  }
 }
 return {box,beam,orb,setFloor,light,shadow,finish,dispose};
}
