import * as T from 'three';
import {Batch,seeded,cylinder,setSurfaceOffset} from './geometry.js';
import {TOWN_X,TOWN_WEST} from './region-layout.js';
import {streetFinish} from './village-streets.js';
import {homeLots} from './town-map-lots.js';

// A conceptual extension of the campus ring. Enter the western approach in
// the aerial image, then follow its centreline to the first modelled street.
function boulevard(group,rimHeight){
 const path=new T.SplineCurve([
  [497.02,171.8],[509,171.8],[525,170.8],[545,163],[567,157],[690,127],[795,102],[892,81],
  [TOWN_WEST,56.7],[TOWN_X-823.7,46.9],[TOWN_X-786.1,36.36],
  [TOWN_X-762.8,29.81],[TOWN_X-724.6,20.1],[TOWN_X-690,14],
  [TOWN_X-668,8.15],[TOWN_X-648.3,6.96],
 ].map(p=>new T.Vector2(...p)));
 const positions=[],colors=[],indices=[],lanes=[],lamps=new Batch();
 const length=path.getLength(),steps=Math.ceil(length/2);
 const color=new T.Color();
 let nextLamp=24;
 for(let i=0;i<=steps;i++){
  const u=i/steps,s=length*u,p=path.getPointAt(u),t=path.getTangentAt(u);
  const at=d=>{
   const x=p.x-d*t.y,z=p.y+d*t.x;
   return new T.Vector3(x,rimHeight(x-TOWN_X,z),z);
  };
  const flare=1-T.MathUtils.smoothstep(s,4,20);
  const city=T.MathUtils.smoothstep(p.x,TOWN_WEST-20,TOWN_X-700);
  const half=4.55+.55*city+3*flare;
  const sink=T.MathUtils.smoothstep(s,length-5,length);
  // Join the existing ring footways on either side of its 25.15 m opening.
  const apron=1-T.MathUtils.smoothstep(s,4,7);
  const edge=half+2.66+2.5*apron;
  const y=.15-.11*sink,kerb=y+.14-.045*apron;
  // The lane shader and kerb profile continue the Village Center paving.
  // Each row specifies near/far offsets and lifts, tint and finish type.
  const bands=[
   [0,half/3,y,y,0x505454,'lane'],
   [half/3,2*half/3,y,y,0x535656,'lane'],
   [2*half/3,half,y,y,0x5b5d5c,'lane'],
   [half,half,y,kerb,0x80786b],
   [half,half+.26,kerb,kerb,0xdfd9ca],
   [half+.26,half+.65,kerb,kerb,0x9a6550,'walk'],
   [half+.65,edge,kerb,kerb,0xcac1b2,'walk'],
   [edge,edge,kerb,-.3,0x998573],
  ];
  const stride=4*bands.length;
  for(const sign of [-1,1]){
   for(const [a,b,ha,hb,hex,finish] of bands){
    const v=at(a*sign),w=at(b*sign),j=positions.length/3;
    positions.push(v.x,v.y+ha,v.z,w.x,w.y+hb,w.z);
    color.setHex(hex);
    colors.push(color.r,color.g,color.b,color.r,color.g,color.b);
    const lane=finish==='lane',width=lane?half:finish==='walk'?1:0;
    // Positive width places the crossing at the campus ring only.
    lanes.push(a*sign,s,width,lane?-length:0,b*sign,s,width,lane?-length:0);
    if(i){
     const k=j-stride;
     if(sign>0)indices.push(k,k+1,j,j,k+1,j+1);
     else indices.push(k,j,k+1,j,j+1,k+1);
    }
   }
   if(s>=nextLamp&&p.x<TOWN_WEST-24){
    const {x,y,z}=at(sign*(half+.75)),yaw=-Math.atan2(t.y,t.x);
    cylinder(lamps,'dark',x,y+3.55,z,.117,7.1,.072,8);
    cylinder(lamps,'dark',x,y+.68,z,.21,.82,.17,8);
    const head=at(sign*(half+.04));
    lamps.box('dark',head.x,y+7.15,head.z,.33,.16,1.63,yaw);
    const lens=at(sign*(half-.34));
    lamps.box('warm',lens.x,y+7.02,lens.z,.28,.1,.79,yaw);
   }
  }
  if(s>=nextLamp)nextLamp+=40;
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 geometry.setAttribute('lane',new T.Float32BufferAttribute(lanes,4));
 geometry.setIndex(indices);
 geometry.computeVertexNormals();
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.92});
 material.onBeforeCompile=streetFinish;
 setSurfaceOffset(material,0,-1);
 const road=new T.Mesh(geometry,material);
 road.name='Campus to New Albany · proposed boulevard';
 road.receiveShadow=true;
 group.add(road,lamps.finish('Boulevard lights'));
}

function feederTrace(){
 // CF-21 transformer to the cabinet next to the westernmost home (feeder.js).
 const [x,z,yaw]=homeLots[0];
 const cabinet=new T.Vector3(5,1.57,11.6).applyAxisAngle(new T.Vector3(0,1,0),yaw)
  .add(new T.Vector3(TOWN_X+x-11,0,z-3));
 const path=new T.CatmullRomCurve3([
  new T.Vector3(433,9.6,292),new T.Vector3(540,65,183),
  new T.Vector3(785,105,104),new T.Vector3(1010,135,56),
  new T.Vector3(1200,148,90),new T.Vector3(1420,120,262),cabinet,
 ]);
 const vertices=[],axes=[],uv=[],indices=[];
 for(let i=0;i<=72;i++){
  const u=i/72,p=path.getPointAt(u),t=path.getTangentAt(u),j=i*2;
  for(const side of [-1,1]){
   vertices.push(p.x,p.y,p.z);axes.push(t.x,t.y,t.z);uv.push(u,side);
  }
  if(i)indices.push(j-2,j-1,j,j,j-1,j+1);
 }
 // A zero tangent marks the two terminal discs. They share the line's draw call.
 for(const p of [path.getPoint(0),path.getPoint(1)]){
  const j=vertices.length/3;
  for(const x of [-1,1])for(const y of [-1,1]){
   vertices.push(p.x,p.y,p.z);axes.push(0,0,0);uv.push(x,y);
  }
  indices.push(j,j+1,j+2,j+2,j+1,j+3);
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
 geometry.setAttribute('axis',new T.Float32BufferAttribute(axes,3));
 geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geometry.setIndex(indices);
 // Extrude in CSS pixels so the same fine, outlined trace remains legible
 // on portrait phones and desktop. Animate in the shader using the scene clock.
 const material=new T.ShaderMaterial({
  transparent:true,depthTest:false,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
  uniforms:{screenSize:{value:new T.Vector2()},tint:{value:new T.Color()},
   opacity:{value:0},clock:{value:0},direction:{value:0}},
  vertexShader:`
   attribute vec3 axis;
   uniform vec2 screenSize;
   varying vec2 vUv;
   varying float terminal;
   void main(){
    vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);
    vec4 q=projectionMatrix*modelViewMatrix*vec4(axis,0.);
    vec2 t=(q.xy*p.w-p.xy*q.w)*screenSize;
    vec2 n=vec2(-t.y,t.x)/max(.001,length(t));
    terminal=1.-step(.5,dot(axis,axis));
    p.xy+=mix(n*uv.y*6.,uv*10.,terminal)*p.w/screenSize;
    gl_Position=p;
    vUv=uv;
   }`,
  fragmentShader:`
   uniform float direction,clock,opacity;
   uniform vec3 tint;
   varying vec2 vUv;
   varying float terminal;
   void main(){
    float d=mix(abs(vUv.y),length(vUv),terminal);
    float phase=fract(vUv.x*4.-direction*clock*.55);
    float pulse=abs(direction)*(1.-smoothstep(.025,.19,abs(phase-.5)));
    pulse=mix(pulse,1.-smoothstep(.16,.38,d),terminal);
    vec3 ink=mix(tint,vec3(1.,.98,.83),pulse);
    ink=mix(ink,vec3(.004,.017,.032),smoothstep(.36,.69,d));
    gl_FragColor=vec4(ink,opacity*(1.-smoothstep(.65,1.,d)));
    #include <colorspace_fragment>
   }`,
 });
 const mesh=new T.Mesh(geometry,material);
 mesh.name='Proposed district energy exchange';
 mesh.onBeforeRender=renderer=>renderer.getSize(material.uniforms.screenSize.value);
 mesh.visible=false;
 mesh.renderOrder=10;
 return mesh;
}

// The modelled woodland stops at the survey. Scatter small stands on the
// unsurveyed apron, leaving the boulevard and measured footprints clear.
function borderWoodland(group,height){
 const random=seeded(7429),stands=[];
 for(let side=0;side<4;side++){
  for(let j=0;j<32;j++){
   const k=random()*2-1,r=1.13+random()*.145;
   const centerX=[-r,r,k,k][side]*853,centerZ=[k,k,-r,r][side]*777;
   for(let i=0;i<32;i++){
    const a=random()*Math.PI*2,radius=Math.sqrt(random());
    const x=centerX+Math.sin(a)*radius*(side<2?38:75);
    const z=centerZ+Math.cos(a)*radius*(side<2?75:38);
    const u=Math.max(Math.abs(x)/853,Math.abs(z)/777);
    if(u<1.105||u>1.297||(x<0&&Math.abs(z-(56.7-(x+853)*.25))<24))continue;
    stands.push([x+TOWN_X,height(x,z),z,3+random()*4]);
   }
  }
 }
 const tree=new T.InstancedMesh(new T.IcosahedronGeometry(1),new T.MeshLambertMaterial(),stands.length);
 const matrix=new T.Matrix4(),scale=new T.Vector3(),color=new T.Color();
 tree.name='Proposed woodland outside survey';
 stands.forEach(([x,y,z,r],i)=>{
  matrix.makeRotationY(i*2.4).scale(scale.set(r,r*1.36,r)).setPosition(x,y+r*1.14,z);
  tree.setMatrixAt(i,matrix);
  tree.setColorAt(i,color.setHex([0x335333,0x5d7838,0x486638,0x3e632e][i%4]));
 });
 group.add(tree);
}

export function createRegionLink(overview){
 const group=new T.Group();
 group.name='Campus and New Albany connections';
 boulevard(group,overview.rimHeight);
 borderWoodland(group,overview.rimHeight);
 const trace=feederTrace(),uniforms=trace.material.uniforms;
 group.add(trace);
 function update(seconds,state,distance,mix=1){
  const opacity=mix*T.MathUtils.smoothstep(distance,1350,2200);
  trace.visible=opacity>.001;
  if(!trace.visible)return;
  const kw=state.homes.feederKW;
  const direction=state.island||Math.abs(kw)<.001?0:Math.sign(kw);
  uniforms.direction.value=direction;
  uniforms.tint.value.setHex(direction>0?0xe8b85d:direction<0?0x22efc6:0x899ba7);
  uniforms.opacity.value=opacity;
  uniforms.clock.value=seconds;
 }
 return {group,update};
}
