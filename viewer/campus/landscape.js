import {TOWN_X} from './region-layout.js';
import {createSkyline} from './skyline.js';
import {woodlandDetail} from './woodland.js';
import {inEnergyYard} from './energy-sites.js';
import {roadDefs} from './road-layout.js';
// @ts-nocheck
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {botanicalMaterial,barkMaterial,speciesTemplates,CROWN_RATIO} from './botanical.js';
import {Batch,materials,cylinder,ring,line,seeded,kineticRoadMaterial,setSurfaceOffset} from './geometry.js';
import {createWaterReflections} from './water-reflections.js';
import {addWaterfrontOverlook} from './waterfront.js';
import {createStreetscape} from './world-streetscape.js';
import {planGroundcover,createGroundcover} from './world-groundcover.js';
import {FACILITIES,SPIRES,LAKES,SITE} from './data.js';

// Landscape owns its own physically based materials (ground, asphalt, pavers,
// coping, water, spray, foliage) so shared building materials stay untouched.

// Roadway emission stays inside the narrow embedded guidance strip (DESIGN.md):
// the former additive halo ribbons that bled light onto the asphalt are gone.

// Shared GLSL value noise used by the ground, road and stone shaders.
const NOISE=`
float lsHash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float lsNoise(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*(3.0-2.0*f);
 return mix(mix(lsHash(i),lsHash(i+vec2(1.0,0.0)),u.x),mix(lsHash(i+vec2(0.0,1.0)),lsHash(i+vec2(1.0,1.0)),u.x),u.y);}
float lsFbm(vec2 p){float a=.5,s=0.0;for(int i=0;i<4;i++){s+=a*lsNoise(p);p=p*2.03+vec2(17.1,9.2);a*=.5;}return s;}
`;

// JS value noise for planting density (groves and clearings, not uniform scatter).
function valueNoise(seed){
 const h=(x,z)=>{let n=(x*374761393+z*668265263+seed*1442695041)|0;n=(n^(n>>>13))*1274126177|0;return((n^(n>>>16))>>>0)/4294967296;};
 return (x,z)=>{const xi=Math.floor(x),zi=Math.floor(z),fx=x-xi,fz=z-zi,u=fx*fx*(3-2*fx),v=fz*fz*(3-2*fz);
  return (h(xi,zi)*(1-u)+h(xi+1,zi)*u)*(1-v)+(h(xi,zi+1)*(1-u)+h(xi+1,zi+1)*u)*v;};
}

function dataTexture(size,fill,{srgb=false,repeat=true}={}){
 const data=new Uint8Array(size*size*4);fill(data,size);
 const tex=new T.DataTexture(data,size,size);
 if(repeat)tex.wrapS=tex.wrapT=T.RepeatWrapping;
 tex.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace;tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;tex.anisotropy=8;tex.needsUpdate=true;
 return tex;
}
// Tileable ripple normal map: integer-frequency wave sum encoded as slope.
function rippleTexture(){
 const random=seeded(5151),waves=[];
 for(let i=0;i<22;i++){const kx=Math.round((random()*2-1)*9),kz=Math.round((random()*2-1)*9);if(!kx&&!kz)continue;waves.push([kx,kz,random()*6.283,1/Math.hypot(kx,kz)]);}
 return dataTexture(128,(data,S)=>{
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){
   let dx=0,dz=0;
   for(const [kx,kz,ph,a] of waves){const c=Math.cos(6.2832*(kx*x+kz*y)/S+ph)*a;dx+=c*kx;dz+=c*kz;}
   const o=(y*S+x)*4;data[o]=128+Math.max(-127,Math.min(127,dx*9));data[o+1]=128+Math.max(-127,Math.min(127,dz*9));data[o+2]=255;data[o+3]=255;
  }
 });
}
// Close-range grass blades: short vertical strokes, mean value 0.5.
function grassDetailTexture(){
 const random=seeded(9031);
 return dataTexture(256,(data,S)=>{
  const v=new Float32Array(S*S).fill(.5);
  for(let i=0;i<5200;i++){
   const x0=random()*S,y0=random()*S,len=4+random()*9,lean=(random()-.5)*.6,val=random()<.5?.22+random()*.2:.68+random()*.3;
   for(let t=0;t<len;t++){const x=Math.floor(x0+lean*t+S)%S,y=Math.floor(y0+t)%S;v[y*S+x]=val*(.75+.25*t/len);}
  }
  for(let i=0;i<S*S;i++){const n=Math.max(0,Math.min(255,v[i]*255));data[i*4]=n;data[i*4+1]=n;data[i*4+2]=n;data[i*4+3]=255;}
 });
}

// The town's 1.3x regional terrain skirt ends on this joint. Keep the
// survey out of the initial campus bundle while matching all 656 edges.
const rimX=853*1.3,rimZ=777*1.3;
const rimDistance=(x,z)=>Math.max(Math.abs(x-TOWN_X)-rimX,Math.abs(z)-rimZ);
const eastJunction=(x,z)=>x>493&&z>161&&z<184;

// Ground: large-scale meadow variation, canopy shade/mulch, mowing stripes on
// the campus lawn and a grass-blade detail layer that appears at close range.
function groundMaterial(site,{stripes=0}={}){
 const m=new T.MeshStandardMaterial({color:0xffffff,roughness:.97,metalness:0,envMapIntensity:.55});
 m.name=stripes?'campus-lawn-ground':'meadow-ground';
 m.onBeforeCompile=s=>{
  Object.assign(s.uniforms,{uSite:{value:site.texture},uSiteMin:{value:site.min},uSiteSize:{value:site.size},uGrass:{value:site.grass},uStripes:{value:stripes}});
  s.vertexShader='varying vec3 vGroundWorld;\n'+s.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\n vGroundWorld=(modelMatrix*vec4(transformed,1.0)).xyz;');
  s.fragmentShader='uniform sampler2D uSite;uniform sampler2D uGrass;uniform vec2 uSiteMin;uniform vec2 uSiteSize;uniform float uStripes;\nvarying vec3 vGroundWorld;\n'+NOISE+s.fragmentShader.replace('#include <map_fragment>',`
  vec2 gp=vGroundWorld.xz;
  float gMacro=lsFbm(gp*.0031+vec2(3.7,1.9));
  float gMeso=lsFbm(gp*.021);
  float gMicro=lsNoise(gp*.6);
  vec4 gSite=texture2D(uSite,(gp-uSiteMin)/uSiteSize);
  vec3 gLush=vec3(.086,.158,.034),gDark=vec3(.044,.094,.022),gDry=vec3(.128,.126,.052);
  float gFar=smoothstep(350.0,1400.0,length(vViewPosition));
  vec3 gCol=mix(gDark,gLush,.35+.65*mix(smoothstep(.25,.75,gMeso),.6,gFar*.7));
  gCol=mix(gCol,gDry,smoothstep(.5,.82,gMacro)*(.4-.35*gSite.g)*(1.0-gFar*.5));
  gCol=mix(gCol,gLush*1.1,gSite.g*.5);
  // Wet hollows, brighter meadow patches and a gradual handoff to the
  // wooded apron. Break up large distant fields without more geometry.
  float meadow=smoothstep(660.,1040.,length(gp*vec2(.89,1.)));
  vec3 heath=mix(vec3(.028,.058,.022),vec3(.144,.138,.041),smoothstep(.26,.76,gMacro*.65+gMeso*.35));
  gCol=mix(gCol,heath,meadow*.87);
  gCol*=.88+.24*gMicro;
  // Leaf litter and shade beneath canopies ground the trees.
  gCol=mix(gCol,vec3(.061,.062,.023),gSite.r*.46);
  float gStripe=smoothstep(-.2,.2,sin((gp.x*.9+gp.y*.44)*.26));
  gCol*=1.0+uStripes*(gStripe-.5)*.09*(1.0-gSite.r);
  float gDist=length(vViewPosition);
  float gDetail=texture2D(uGrass,gp/1.7).r*.6+texture2D(uGrass,gp/.53+.37).r*.4;
  float gNear=1.0-smoothstep(18.0,110.0,gDist);
  // Patches of finer and coarser turf keep colour variation at grazing
  // angles where mipmapping removes the outlines of individual blades.
  float gPatch=lsNoise(gp*3.3)*.6+lsNoise(gp*11.0)*.4;
  gCol*=mix(1.0,.30+.95*gDetail+.45*gPatch,gNear);
  gCol+=vec3(.019,.021,.004)*smoothstep(.54,.75,gPatch)*gNear;
  // Join the survey skirt at the same linear meadow tint. The replacement
  // surface used during loading keeps the meadow variation inside the joint.
  vec2 edge=abs(gp-vec2(${TOWN_X.toFixed(2)},0.))-vec2(${rimX.toFixed(2)},${rimZ.toFixed(2)});
  float margin=abs(max(edge.x,edge.y));
  diffuseColor.rgb=mix(vec3(${new T.Color(0x577138).toArray().join(',')}),gCol,smoothstep(0.,68.,margin));`);
 };
 m.customProgramCacheKey=()=>'landscape-ground';
 return m;
}

// Asphalt with aggregate, repairs, tyre polish and worn painted markings.
function asphaltMaterial(halfWidth,index){
 const m=new T.MeshStandardMaterial({color:0xffffff,roughness:.9,metalness:0,envMapIntensity:.6});
 if(index>0)setSurfaceOffset(m,-index*.5,-index*2);
 m.name='asphalt';
 m.onBeforeCompile=s=>{
  s.uniforms.uHalfWidth={value:halfWidth};
  s.vertexShader='attribute float junction;varying float vJunction;varying vec2 vRoadUv;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vJunction=junction;vRoadUv=uv;');
  s.fragmentShader='uniform float uHalfWidth;varying float vJunction;varying vec2 vRoadUv;\n'+NOISE+s.fragmentShader.replace('#include <map_fragment>',`
  float along=vRoadUv.x,across=vRoadUv.y-uHalfWidth,aw=abs(across);
  float rDist=length(vViewPosition);
  float agg=lsNoise(vec2(along,across)*7.0)*.5+lsNoise(vec2(along,across)*1.6)*.5;
  vec3 asp=vec3(.030,.032,.034)*(.8+.4*mix(agg,.5,smoothstep(20.0,200.0,rDist)));
  float patchN=lsFbm(vec2(along*.06,across*.2)+7.3);
  asp*=mix(1.0,.7,smoothstep(.63,.66,patchN));
  float lane=fract(aw/(uHalfWidth*.5));
  // GLSL pow is undefined for negative bases, even for exponent 2.
  vec2 tyre=(vec2(lane)-vec2(.3,.7))*7.0;
  float polish=dot(exp(-tyre*tyre),vec2(1.0));
  asp*=1.0+.16*polish*(.6+.4*lsNoise(vec2(along*.2,across)));
  asp*=1.0-.25*smoothstep(.72,.8,lsNoise(vec2(along*.35,across*.9)+3.1))*(1.0-smoothstep(uHalfWidth-2.0,uHalfWidth-.6,aw));
  float fw=max(fwidth(across),.002);
  float edge=1.0-smoothstep(.08-fw,.08+fw,abs(aw-(uHalfWidth-.55)));
  float dash=step(fract(along/9.0),.38);
  float laneLine=(1.0-smoothstep(.06-fw,.06+fw,abs(aw-uHalfWidth*.5)))*dash;
  float mark=max(edge,laneLine)*(1.0-vJunction);
  float markWear=smoothstep(.2,.65,lsNoise(vec2(along*.8,across*4.0)));
  mark*=mix(.45,1.0,markWear);
  diffuseColor.rgb=mix(asp,vec3(.56,.56,.52),mark);`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
  roughnessFactor=mix(.9,.72,mark)-.08*polish;`);
 };
 m.customProgramCacheKey=()=>'landscape-asphalt';
 return m;
}

// Running-bond concrete pavers with joints that fade out with distance.
function paverMaterial(){
 const m=new T.MeshStandardMaterial({color:0xffffff,roughness:.86,metalness:0,envMapIntensity:.6});
 m.name='pavers';
 m.onBeforeCompile=s=>{
  s.vertexShader='varying vec2 vPaverUv;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vPaverUv=uv;');
  s.fragmentShader='varying vec2 vPaverUv;\n'+NOISE+s.fragmentShader.replace('#include <map_fragment>',`
  // Soldier course of darker granite setts along the kerb/coping edge, then
  // running-bond field pavers broken by expansion joints every 9 m.
  float soldier=1.0-step(.36,vPaverUv.y);
  vec2 pp=mix(vec2(vPaverUv.x/.6,vPaverUv.y/.3),vec2(vPaverUv.x/.2,vPaverUv.y/.36),soldier);float prow=floor(pp.y);pp.x+=mod(prow,2.0)*.5*(1.0-soldier);
  vec2 pf=fract(pp),pw=fwidth(pp)+.001;
  float joint=1.0-min(smoothstep(.0,.04+pw.x,min(pf.x,1.0-pf.x)),smoothstep(.0,.08+pw.y,min(pf.y,1.0-pf.y)));
  float pDist=length(vViewPosition);
  joint*=1.0-smoothstep(25.0,120.0,pDist);
  float ph=lsHash(floor(pp));
  vec3 tile=vec3(.30,.285,.25)*(.86+.22*ph)*(.92+.16*lsNoise(vPaverUv*3.0));
  tile*=1.0-.18*smoothstep(.6,.9,lsFbm(vPaverUv*.15));
  tile=mix(tile,vec3(.2,.198,.19)*(.85+.25*ph),soldier);
  float eJoint=(1.0-smoothstep(.02,.05,abs(fract(vPaverUv.x/9.0+.5)-.5)*9.0))*(1.0-smoothstep(40.0,160.0,pDist));
  joint=max(joint,eJoint);
  diffuseColor.rgb=mix(tile,vec3(.12,.115,.10),joint*.8);`);
 };
 m.customProgramCacheKey=()=>'landscape-pavers';
 return m;
}

// Granite coping, curbs and rocks: world-space mottling, no texture download.
function stoneMaterial(color,name){
 const m=new T.MeshStandardMaterial({color,roughness:.8,metalness:0,envMapIntensity:.7});
 m.name=name;
 m.onBeforeCompile=s=>{
  s.vertexShader='varying vec3 vStoneWorld;\n'+s.vertexShader.replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
  vec4 stoneLocal=vec4(transformed,1.0);
  #ifdef USE_INSTANCING
   stoneLocal=instanceMatrix*stoneLocal;
  #endif
  vStoneWorld=(modelMatrix*stoneLocal).xyz;`);
  s.fragmentShader='varying vec3 vStoneWorld;\n'+NOISE+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  float sn=lsNoise(vStoneWorld.xz*3.1+vStoneWorld.y*2.0)*.5+lsNoise(vStoneWorld.xz*.7+vStoneWorld.y)*.5;
  float sj=step(.94,fract((vStoneWorld.x+vStoneWorld.z)*.8));
  diffuseColor.rgb*=(.82+.3*sn)*(1.0-.25*sj*(1.0-smoothstep(20.0,80.0,length(vViewPosition))));`);
 };
 m.customProgramCacheKey=()=>'landscape-stone';
 return m;
}

// Water: fresnel sky reflection (works with or without scene.environment),
// animated tri-scale ripple normals, depth-tinted body colour, shallow stone
// caustics and directional sun-path glints.
function waterMaterial(uniforms){
 const m=new T.MeshStandardMaterial({color:0xffffff,roughness:.15,metalness:0,envMapIntensity:.26});
 m.name='water';
 m.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms);
  shader.vertexShader='uniform float uTime;\nattribute float waterDepth;\nvarying vec4 vWaterClip;\nvarying vec2 vBasinOffset;\nvarying vec3 waterWorld;\nvarying float vWaterDepth;\n'+shader.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\n waterWorld=(modelMatrix*vec4(transformed,1.0)).xyz;vWaterDepth=waterDepth;vBasinOffset=uv;vWaterClip=gl_Position;');
  shader.fragmentShader='uniform float uTime;\nuniform sampler2D uBanks;\nuniform float uBankMix;\nuniform float uPump;\nuniform float uRain;\nuniform sampler2D uRipple;\nuniform vec3 uShallow;\nuniform vec3 uDeep;\nuniform vec3 uHorizon;\nuniform vec3 uZenith;\nuniform vec3 uSunDir;\nuniform vec3 uSunColor;\nvarying vec4 vWaterClip;\nvarying vec2 vBasinOffset;\nvarying vec3 waterWorld;\nvarying float vWaterDepth;\n'+shader.fragmentShader
   .replace('#include <color_fragment>',`#include <color_fragment>
  diffuseColor.rgb=mix(uShallow,uDeep,smoothstep(.0,.65,vWaterDepth));`)
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
  roughnessFactor+=.13*uRain;`)
   .replace('#include <normal_fragment_begin>',`#include <normal_fragment_begin>
  vec2 wA=texture2D(uRipple,waterWorld.xz*.09+vec2(uTime*.017,uTime*.010)).xy*2.0-1.0;
  vec2 wB=texture2D(uRipple,waterWorld.xz*.27+vec2(-uTime*.022,uTime*.027)).xy*2.0-1.0;
  vec2 wC=texture2D(uRipple,waterWorld.xz*.023+vec2(uTime*.004,-uTime*.005)).xy*2.0-1.0;
  float wDist=length(cameraPosition-waterWorld);
  vec2 wSlope=(wA*.46+wB*.26+wC*.54)*mix(.16,.06,smoothstep(40.0,900.0,wDist));
  if(uRain>0.0){
    vec2 wRain=texture2D(uRipple,waterWorld.xz*1.2+vec2(uTime*.19,-uTime*.21)).xy*2.0-1.0;
    wSlope+=uRain*(wRain*.22+wB*.055);
  }
  // Pressure waves from each fountain break the reflected skyline. Fade
  // before the 1.4 m crest spacing becomes subpixel at aerial distances.
  float wRadius=length(vBasinOffset);
  float wEnvelope=smoothstep(.3,2.0,wRadius)*(1.0-smoothstep(2.5,14.0,wRadius));
  wEnvelope*=uPump*(1.0-smoothstep(.2,.7,fwidth(wRadius)));
  wSlope+=vBasinOffset/max(.3,wRadius)*(.042*wEnvelope*sin(4.5*wRadius-5.4*uTime+.45*wA.y));
  vec3 waterN=normalize(vec3(-wSlope.x,1.0,-wSlope.y));
  normal=normalize((viewMatrix*vec4(waterN,0.0)).xyz);`)
   .replace('#include <opaque_fragment>',`
  vec3 wV=normalize(cameraPosition-waterWorld);
  float wF=.02+.98*pow(1.0-clamp(dot(waterN,wV),0.0,1.0),5.0);
  vec3 wR=reflect(-wV,waterN);
  // Distort the projected tree line in screen space. The texture stores
  // linear daylight albedo. Transparent pixels reveal the current sky.
  vec3 wSky=mix(uHorizon*1.18,uZenith,smoothstep(.03,.65,wR.y));
  if(uBankMix>0.0){
    vec2 wScreen=vWaterClip.xy/vWaterClip.w*.5+.5;
    vec2 wDistort=(mat3(viewMatrix)*vec3(wSlope.x,0.,wSlope.y)).xz*vec2(.19,.52);
    vec4 wBanks=texture2D(uBanks,wScreen+wDistort);
    // The black transparent clear makes bilinear samples premultiplied.
    wSky=wSky*(1.-wBanks.a*uBankMix)+wBanks.rgb*uHorizon*uBankMix;
  }
  // A broken, elongated reflection of the active plume between eye and jet.
  vec2 wRay=wR.xz/max(.001,length(wR.xz));
  float wRun=-dot(vBasinOffset,wRay);
  float wMiss=length(vBasinOffset+wRay*wRun);
  float wHeight=wRun*wR.y/max(.01,length(wR.xz));
  float wJet=(1.-smoothstep(.1,.85,wMiss))*(1.-smoothstep(3.3,4.8,wHeight));
  wJet+=.38*(1.-smoothstep(.55,2.4,wMiss))*(1.-smoothstep(1.4,2.5,wHeight));
  wSky=mix(wSky,uHorizon*1.55,uPump*smoothstep(.2,1.,wRun)*min(.9,wJet));
  outgoingLight=mix(outgoingLight,wSky,clamp(wF,0.0,1.0)*.86);
  outgoingLight+=uHorizon*.05*(1.0-smoothstep(.0,.06,vWaterDepth));
  // Shoreline: a lapping band of broken, lit-by-the-sky froth against the
  // coping, plus subtle refracted caustics on shallow stone margins.
  float wShore=1.0-smoothstep(.0,.045,vWaterDepth);
  float wLap=texture2D(uRipple,waterWorld.xz*.21+vec2(uTime*.05,-uTime*.03)).x;
  float wBand=smoothstep(.5,.75,wLap+.35*sin(uTime*.8+waterWorld.x*.6+waterWorld.z*.45))*wShore;
  float wSkyLum=dot(uHorizon,vec3(.3,.55,.15));
  outgoingLight=mix(outgoingLight,vec3(.62,.66,.64)*wSkyLum*.55,wBand*.55*(1.0-smoothstep(60.0,500.0,wDist)));
  float wCaustic=smoothstep(.36,.82,wA.x*.5+wB.y*.5+.5)*(1.0-smoothstep(.02,.28,vWaterDepth));
  outgoingLight+=vec3(.26,.34,.32)*wSkyLum*wCaustic*.20*(1.0-smoothstep(35.0,220.0,wDist));
  // Physical sun-path specular glints across animated ripples; vanishes below horizon.
  vec3 wHalf=normalize(wV+normalize(uSunDir));
  float wSpec=pow(max(dot(waterN,wHalf),0.0),240.0)*smoothstep(.02,.18,uSunDir.y);
  outgoingLight+=uSunColor*wSpec*.78*(1.0-smoothstep(140.0,1200.0,wDist));
  #include <opaque_fragment>`);
 };
 m.customProgramCacheKey=()=>'landscape-water';
 return m;
}

function sprayMaterial(uniforms,kind){
 // Share the water's sky colour and sun. A fixed white spray glows at dusk.
 const light=`uniform float uTime;uniform vec3 uHorizon;uniform vec3 uSunDir;uniform vec3 uSunColor;
  varying vec2 vUv;
  vec3 scatteredLight(){
    return uHorizon*.88+uSunColor*(.58*max(uSunDir.y,0.0));
  }`;
 return new T.ShaderMaterial({
  name:kind==='jet'?'fountain-spray':'fountain-foam',transparent:true,depthWrite:false,side:T.DoubleSide,
  uniforms:{uTime:uniforms.uTime,uHorizon:uniforms.uHorizon,uSunDir:uniforms.uSunDir,uSunColor:uniforms.uSunColor},
  vertexShader:kind==='jet'?`
   attribute vec2 flight;
   varying vec2 vUv;
   varying vec2 vFlight;
   uniform float uTime;
   void main(){
    vUv=uv;
    vFlight=flight;
    vec3 p=position;
    // Small fluctuations travel with the jet. Zero displacement at either end.
    float pulse=sin(2.4*(uTime-uv.x*flight.x)+flight.y);
    p.y+=.04*p.y*(4.*uv.x*(1.-uv.x))*pulse;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
   }`:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
  fragmentShader:kind==='jet'?`${light}
   varying vec2 vFlight;
   void main(){
    float phase=(vUv.x*vFlight.x-uTime)*33.+vFlight.y;
    float streak=.5+.5*sin(phase+sin(vUv.y*18.85)*1.3);
    float breakup=smoothstep(.4,.98,vUv.x);
    float opacity=mix(.72,.23,breakup)*(.62+.55*streak);
    gl_FragColor=vec4(scatteredLight()*(1.04+.48*streak),opacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`:`${light}
   void main(){vec2 c=vUv-.5;float r=length(c)*2.0;float a=atan(c.y,c.x);
    float churn=.5+.5*sin(r*26.0-uTime*3.0+sin(a*7.0)*1.5);
    churn*=.8+.45*sin(a*12.0+r*9.0-uTime*3.4);
    float alpha=(1.0-smoothstep(.55,1.0,r))*(.18+.32*churn)*smoothstep(.0,.15,r+.1);
    gl_FragColor=vec4(scatteredLight(),alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`,
 });
}

// Sweep a cross-section along sampled centreline points. Each profile edge is
// {o0,y0,o1,y1,face} with o measured along the sample's side normal; faces are
// oriented 'up', 'out' (along +normal*side) or 'in'. `skip(i)` omits a span.
function sweep(samples,edges,{side=1,skip=null,junction=null}={}){
 const pos=[],uv=[],idx=[],jn=[];
 for(const e of edges){
  const across=Math.hypot(e.o1-e.o0,e.y1-e.y0);
  for(let i=0;i<samples.length-1;i++){
   if(skip&&(skip(i)||skip(i+1)))continue;
   const a=samples[i],b=samples[i+1],base=pos.length/3;
   for(const [p,o,y,v] of [[a,e.o0,e.y0,0],[a,e.o1,e.y1,across],[b,e.o0,e.y0,0],[b,e.o1,e.y1,across]]){
    pos.push(p.x+p.nx*o*side,y,p.z+p.nz*o*side);uv.push(p.along,v+(e.v0||0));if(junction)jn.push(junction[p===a?i:i+1]);
   }
   // Orient the quad toward its intended face.
   const ax=pos[base*3],ay=pos[base*3+1],az=pos[base*3+2];
   const ux=pos[base*3+3]-ax,uy=pos[base*3+4]-ay,uz=pos[base*3+5]-az,vx=pos[base*3+6]-ax,vy=pos[base*3+7]-ay,vz=pos[base*3+8]-az;
   const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
   const want=e.face==='up'?[0,1,0]:[(a.nx*side)*(e.face==='out'?1:-1),0,(a.nz*side)*(e.face==='out'?1:-1)];
   if(nx*want[0]+ny*want[1]+nz*want[2]>=0)idx.push(base,base+1,base+2,base+1,base+3,base+2);
   else idx.push(base,base+2,base+1,base+1,base+2,base+3);
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 if(junction)g.setAttribute('junction',new T.Float32BufferAttribute(jn,1));
 g.setIndex(idx);g.computeVertexNormals();return g;
}
function sampleCurve(curve,step){
 const length=curve.getLength(),n=Math.max(8,Math.ceil(length/step)),out=[];
 for(let i=0;i<=n;i++){const t=i/n,p=curve.getPointAt(t),d=curve.getTangentAt(t),l=Math.hypot(d.x,d.z)||1;out.push({x:p.x,z:p.z,nx:-d.z/l,nz:d.x/l,along:t*length});}
 return out;
}
function mergeOrEmpty(list){const g=list.length?mergeGeometries(list):new T.BufferGeometry();list.forEach(x=>x.dispose());return g;}

function ribbon(pts,width,closed,y=0.22){
 const curve=new T.CatmullRomCurve3(pts.map(([x,z])=>new T.Vector3(x,y,z)),closed,'catmullrom',.25);
 const p=[],uv=[],idx=[],n=240,length=curve.getLength();
 for(let i=0;i<=n;i++){
  const t=i/n,c=curve.getPoint(t),d=curve.getTangent(t);
  const nx=-d.z,nz=d.x,len=Math.hypot(nx,nz)||1;
  for(const s of [0,1]){
   p.push(c.x+(nx/len)*(width/2)*(s?1:-1),c.y,c.z+(nz/len)*(width/2)*(s?1:-1));
   uv.push(t*length/18,s);
  }
  if(i<n){const j=i*2;idx.push(j,j+1,j+2,j+1,j+3,j+2);}
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setIndex(idx);g.computeVertexNormals();
 return {curve,width,g};
}

// Foundations, ring road and turbine belt remain level. Rolling relief begins
// outside the developed campus, with a smooth zero-slope transition.
export function outerTerrainHeight(x,z){
 const radius=Math.hypot(x/(SITE.width*.52),z/(SITE.depth*.52));
 const u=T.MathUtils.clamp((radius-1.4)/.65,0,1),fade=u*u*(3-2*u);
 const joint=T.MathUtils.smoothstep(rimDistance(x,z),25,165);
 return fade*joint*(8+5*Math.sin(x*.006+z*.002)+3*Math.cos(z*.009-x*.002));
}

// Terrain spans the entire far field, with an exact opening for New Albany.
// A flat fan closes the opening until the survey is ready or if loading fails.
// The two surfaces meet along identical vertices, with no coplanar overlap.
function regionalGround(site){
 const group=new T.Group();group.name='Regional ground';
 const axis=(from,to,count)=>Array.from({length:count+1},(_,i)=>from+(to-from)*i/count);
 const west=TOWN_X-rimX,east=TOWN_X+rimX;
 const left=[...axis(-9000,-1400,12).slice(0,-1),...axis(-1400,west,96).slice(0,-1)];
 const right=[...axis(east,east+240,8).slice(1),...axis(east+240,9000,12).slice(1)];
 const north=[...axis(-9000,-1250,12).slice(0,-1),...axis(-1250,-rimZ,12).slice(0,-1)];
 const xs=[...left,...axis(west,east,172),...right];
 const zs=[...north,...axis(-rimZ,rimZ,156),...north.map(z=>-z).reverse()];
 const x0=left.length,x1=x0+172,z0=north.length,z1=z0+156;
 const pos=[],idx=[],fanPos=[TOWN_X,0,0],fanIdx=[];
 const geometry=(positions,indices)=>{
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setIndex(indices);g.computeVertexNormals();
  return g;
 };
 let previous=[];
 for(let j=0;j<zs.length;j++){
  const row=[],z=zs[j];
  for(let i=0;i<xs.length;i++){
   if(i>x0&&i<x1&&j>z0&&j<z1)continue;
   const x=xs[i],v=pos.length/3;
   row[i]=v;pos.push(x,outerTerrainHeight(x,z),z);
   if(!i||!j||(i>x0&&i<=x1&&j>z0&&j<=z1))continue;
   idx.push(previous[i-1],row[i-1],previous[i],previous[i],row[i-1],v);
  }
  previous=row;
 }
 for(let i=x0;i<x1;i++)fanPos.push(xs[i],0,-rimZ);
 for(let j=z0;j<z1;j++)fanPos.push(east,0,zs[j]);
 for(let i=x1;i>x0;i--)fanPos.push(xs[i],0,rimZ);
 for(let j=z1;j>z0;j--)fanPos.push(west,0,zs[j]);
 const count=fanPos.length/3-1;
 for(let i=1;i<=count;i++)fanIdx.push(0,i%count+1,i);
 const material=groundMaterial(site);
 const ground=new T.Mesh(geometry(pos,idx),material);
 const meadow=new T.Mesh(geometry(fanPos,fanIdx),material);
 ground.name='forest-floor';meadow.name='Town meadow';
 ground.receiveShadow=meadow.receiveShadow=true;
 group.add(ground,meadow);
 return {group,meadow};
}

// Individual landscape basins retain canonical siting and their clearance envelope.
// Different coves and shoulders replace scaled copies of one elliptical shoreline.
export function shoreRadius(index,angle){
 const phase=index*1.618,frequency=2+index%3;
 return .91+.065*Math.sin(angle*frequency+phase)+.035*Math.cos(angle*(5+index%2)-phase);
}
// World-space shoreline point for lake `index` at polar angle `a`.
export function shorePoint(index,a,extra=0){
 const [x,z,rx,rz]=LAKES[index],r=shoreRadius(index,a);
 return [x+Math.cos(a)*(rx*r+extra),z-Math.sin(a)*(rz*r+extra)];
}

// Species mix per planting zone; heights in metres (8–20 m trees, cherries lower).
export const TREE_SPECIES={
 oak:{height:[11,17]},lime:{height:[12,18]},cherry:{height:[8,10.5]},column:{height:[13,19]},conifer:{height:[12,20]},
};
const ZONE_MIX={
 campus:[['oak',.32],['lime',.2],['cherry',.24],['column',.1],['conifer',.14]],
 belt:[['oak',.28],['lime',.18],['cherry',.1],['conifer',.44]],
 forest:[['oak',.3],['lime',.16],['cherry',.04],['conifer',.5]],
};
const SPECIES_TINT={
 oak:[[1,1,1],[1.12,1.1,.82],[.84,.9,.82],[1.05,1,.9]],
 lime:[[1.08,1.12,.86],[1,1.04,.92],[.9,.96,.86]],
 cherry:[[1,1,1],[1.08,1.06,1.08],[.96,.9,.96],[1.04,.98,1]],
 column:[[.94,1,.9],[1.04,1.06,.9]],
 conifer:[[1,1,1],[.86,.92,.94],[1.04,1.02,.96]],
 shrub:[[1,1,1],[1.14,1.08,.8],[.8,.9,.84],[1.1,.8,.8],[.9,1,1.05]],
};
const BARK={oak:0x5e5248,lime:0x6c665e,cherry:0x5c4038,column:0x6e685f,conifer:0x5a4534};

export function createLandscape(){
 const root=new T.Group();root.name='landscape';const b=new Batch();const random=seeded(22035);
 const kineticMats=[];
 const treeInner=3000,treeBelt=500,treeOuter=3200,lampEvery=28;
 const wind={value:0};
 const waterUniforms={
  uTime:{value:0},uRipple:{value:rippleTexture()},uPump:{value:1},uRain:{value:0},
  uShallow:{value:new T.Color(0x30665f)},uDeep:{value:new T.Color(0x0e3546)},
  uHorizon:{value:new T.Color(0xb2ccdf)},uZenith:{value:new T.Color(0x5f8fc0)},
  uSunDir:{value:new T.Vector3(-.35,.67,-.65)},uSunColor:{value:new T.Color(0xfff1dc)},
 };

 // ---- Roads (topology from the reference plan) ----
 const roads=[],roadInfo=[],walkEdges=[];
 for(const [pts,width,closed=false,kind='cyan'] of roadDefs){
  const curve=new T.CatmullRomCurve3(pts.map(([x,z])=>new T.Vector3(x,.22,z)),closed,'catmullrom',.25);
  roads.push({curve,width,walkY:.28});roadInfo.push({pts,width,closed,kind,curve,hw:(width+1.4)/2,samples:sampleCurve(curve,2.5)});
 }
 // Spatial index of road centrelines for junction and clearance tests.
 const RC=20,roadGrid=new Map();
 roadInfo.forEach((r,ri)=>r.samples.forEach(p=>{const k=`${Math.floor(p.x/RC)},${Math.floor(p.z/RC)}`;if(!roadGrid.has(k))roadGrid.set(k,[]);roadGrid.get(k).push([p.x,p.z,ri]);}));
 // Distance beyond the asphalt edge of the nearest road other than `except`.
 const roadClearance=(x,z,except=-1)=>{
  let best=Infinity;const cx=Math.floor(x/RC),cz=Math.floor(z/RC);
  for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++)for(const [px,pz,ri] of roadGrid.get(`${cx+dx},${cz+dz}`)||[]){
   if(ri===except)continue;const d=Math.hypot(x-px,z-pz)-roadInfo[ri].hw;if(d<best)best=d;
  }
  return best;
 };
 const curbMat=stoneMaterial(0xb4b0a6,'granite-curb'),paverMat=paverMaterial();
 const curbGeos=[],walkGeos=[];
 roadInfo.forEach((r,ri)=>{
  const {samples,hw}=r;
  const junction=samples.map(p=>roadClearance(p.x,p.z,ri)<.8||eastJunction(p.x+hw,p.z)?1:0);
  const asphalt=new T.Mesh(sweep(samples,[{o0:-hw,y0:.16,o1:hw,y1:.16,face:'up'}],{junction}),asphaltMaterial(hw,ri));
  asphalt.name='asphalt';asphalt.receiveShadow=true;root.add(asphalt);
  for(const side of [-1,1]){
   // Kerbs and footways stop where they would cross another carriageway.
   const blocked=samples.map(p=>{
    const x=p.x+p.nx*(hw+1.5)*side,z=p.z+p.nz*(hw+1.5)*side;
    return eastJunction(x,z)||roadClearance(x,z,ri)<3.2;
   });
   walkEdges.push({samples,side,hw,blocked});
   const skip=i=>blocked[i];
   curbGeos.push(sweep(samples,[{o0:hw,y0:.12,o1:hw,y1:.3,face:'in'},{o0:hw,y0:.3,o1:hw+.3,y1:.3,face:'up'}],{side,skip}));
   walkGeos.push(sweep(samples,[{o0:hw+.3,y0:.28,o1:hw+2.6,y1:.28,face:'up'},{o0:hw+2.6,y0:.28,o1:hw+2.6,y1:.02,face:'out'}],{side,skip}));
  }
  const {g}=ribbon(r.pts,.32,r.closed,.24);
  // Follow the road's polygon offset, one step ahead of its surface but
  // behind painted crossings. Without this the strip vanishes in aerials.
  const mat=setSurfaceOffset(kineticRoadMaterial(r.kind),-ri*.5-.25,-ri*2-1);
  kineticMats.push(mat);
  const m=new T.Mesh(g,mat);m.receiveShadow=true;m.name=r.kind==='gold'?'gold-ring-road':'kinetic-road';root.add(m);
 });
 const curbs=new T.Mesh(mergeOrEmpty(curbGeos),curbMat);curbs.name='curbs';curbs.receiveShadow=true;curbs.castShadow=true;root.add(curbs);
 const sidewalk=new T.Mesh(mergeOrEmpty(walkGeos),paverMat);sidewalk.name='walk';sidewalk.receiveShadow=true;root.add(sidewalk);
 // Crossings, stop bars, tactile paving, gullies and access covers (5 draws).
 const streetscape=createStreetscape(roadInfo,roadClearance,(x,z)=>eastJunction(x,z)||FACILITIES.some(f=>Math.abs(x-f.x)<f.w/2+2&&Math.abs(z-f.z)<f.d/2+2));root.add(streetscape.root);

 // ---- Water: connected ponds, channels and fountains ----
 const waterMat=waterMaterial(waterUniforms);
 const copingMat=stoneMaterial(0xc2bcae,'pond-coping');
 const channelDefs=[[[-62,-200],[-37,-178],[-75,-160]],[[-90,-93],[-74,-62],[-32,-5],[-30,105],[-65,131]],[[-55,173],[-25,187],[13,205]],[[37,240],[50,264],[57,279]],[[52,322],[66,369],[-14,407]],
  // Join the western garden south of CF-11 and north of CF-18.
  [[-356,73],[-338,90],[-211,93],[-137,97],[-111,116],[-87,140]],
 ];
 const waterRoutes=[],channelSamples=[];
 for(const points of channelDefs){
  const curve=new T.CatmullRomCurve3(points.map(([x,z])=>new T.Vector3(x,.14,z)));waterRoutes.push({curve,width:7.2});
  channelSamples.push(sampleCurve(curve,2));
 }
 const insideLake=(x,z,margin=0)=>LAKES.some(([lx,lz,rx,rz],i)=>{const a=Math.atan2(-(z-lz)/rz,(x-lx)/rx),r=shoreRadius(i,a);return ((x-lx)/(rx*r+margin))**2+((z-lz)/(rz*r+margin))**2<1;});
 const channelClearance=(x,z)=>{let best=Infinity;for(const s of channelSamples)for(const p of s){const d=(x-p.x)**2+(z-p.z)**2;if(d<best)best=d;}return Math.sqrt(best)-3.6;};
 // Five ponds overlap carriageways in the supplied plan. Keep the roads
 // on their fleet datum (.16 m), with water above the .04 m lawn but below
 // the asphalt. Separate channel surfaces at the mouths to avoid z-fighting.
 const lakeY=.11,channelY=.08;
 // Rail only continuous footway spans over water. Exclude junction cutouts
 // and batch into the same steel and graphite draws as the viewing decks.
 for(const {samples,side,hw,blocked} of walkEdges){
  let previous=null,posted=false;
  for(const [i,p] of samples.entries()){
   const x=p.x+p.nx*(hw+2.45)*side,z=p.z+p.nz*(hw+2.45)*side;
   if(blocked[i]||(!insideLake(x,z,1)&&channelClearance(x,z)>1)){
    previous=null;posted=false;continue;
   }
   if(previous){
    const dx=x-previous.x,dz=z-previous.z,angle=Math.atan2(dx,dz);
    if(!posted)b.box('dark',previous.x,.81,previous.z,.09,1.06,.09,angle);
    b.box('dark',x,.81,z,.09,1.06,.09,angle);
    for(const height of [.63,.98,1.36]){
     b.box('steel',x-dx/2,height,z-dz/2,.075,.068,Math.hypot(dx,dz),angle);
    }
    posted=true;
   }
   previous={x,z};
  }
 }
 const lakeGeos=[],copingGeos=[],promenadeGeos=[],overlooks=[];
 for(const [i,[cx,cz]] of LAKES.entries()){
  const site=addWaterfrontOverlook(b,i,shorePoint,(x,z)=>
   roadClearance(x,z)>4 && channelClearance(x,z)>2 &&
   Math.hypot(x-cx,z-cz)>5 &&
   FACILITIES.every(f=>Math.abs(x-f.x)>f.w/2+5||Math.abs(z-f.z)>f.d/2+5)
  );
  overlooks.push(site);
 }
 const K=9,SEG=192;
 for(const [lakeIndex] of LAKES.entries()){
  // One shared centre vertex avoids degenerate triangles at the fountain.
  // UVs are metre offsets from the jet, interpolated across the merged basins.
  const [cx,cz]=LAKES[lakeIndex];
  const pos=[cx,lakeY,cz],depth=[1],uv=[0,0],idx=[];
  for(let k=1;k<=K;k++)for(let s=0;s<SEG;s++){
   const [ex,ez]=shorePoint(lakeIndex,s/SEG*Math.PI*2,.12),f=k/K;
   const dx=(ex-cx)*f,dz=(ez-cz)*f;
   // Carry the channel's depth through the inlet. Otherwise the shallows
   // and lapping band trace an artificial dam across every channel mouth.
   const channelDepth=k>=K-2 ? .55*T.MathUtils.clamp(-channelClearance(cx+dx,cz+dz)/3.6,0,1):0;
   pos.push(cx+dx,lakeY,cz+dz);
   depth.push(Math.max(1-Math.pow(f,1.6),channelDepth));
   uv.push(dx,dz);
   const a=1+(k-1)*SEG+s,next=1+(k-1)*SEG+(s+1)%SEG;
   if(k===1)idx.push(0,a,next);
   else idx.push(a-SEG,a,next-SEG,next-SEG,a,next);
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('waterDepth',new T.Float32BufferAttribute(depth,1));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
  lakeGeos.push(g);
  // Shoreline samples with outward normals for coping and promenade sweeps.
  const shore=[];let along=0;
  for(let s=0;s<=192;s++){
   const a=s/192*Math.PI*2,[x,z]=shorePoint(lakeIndex,a),[x2,z2]=shorePoint(lakeIndex,a+.001),[x0,z0]=shorePoint(lakeIndex,a-.001);
   let tx=x2-x0,tz=z2-z0;const l=Math.hypot(tx,tz)||1;tx/=l;tz/=l;
   let nx=-tz,nz=tx;if(nx*(x-LAKES[lakeIndex][0])+nz*(z-LAKES[lakeIndex][1])<0){nx=-nx;nz=-nz;}
   if(s)along+=Math.hypot(x-shore[s-1].x,z-shore[s-1].z);
   shore.push({x,z,nx,nz,along});
  }
  const inlet=shore.map(p=>channelClearance(p.x,p.z)<1.2||roadClearance(p.x,p.z)<4);
  const entry=overlooks[lakeIndex];
  const copingGap=i=>{
   if(inlet[i]||!entry)return inlet[i];
   const p=shore[i],q=shore[i===shore.length-1?1:i+1],dx=q.x-p.x,dz=q.z-p.z;
   const t=T.MathUtils.clamp(((entry.x-p.x)*dx+(entry.z-p.z)*dz)/(dx*dx+dz*dz),0,1);
   return Math.hypot(entry.x-p.x-dx*t,entry.z-p.z-dz*t)<1.2;
  };
  copingGeos.push(sweep(shore,[{o0:0,y0:.02,o1:0,y1:.32,face:'in'},{o0:0,y0:.32,o1:.9,y1:.32,face:'up'},{o0:.9,y0:.32,o1:.9,y1:.02,face:'out'}],{skip:copingGap}));
  const promenadeBlocked=shore.map(p=>roadClearance(p.x+p.nx*2,p.z+p.nz*2)<4||FACILITIES.some(f=>Math.abs(p.x+p.nx*2-f.x)<f.w/2+1&&Math.abs(p.z+p.nz*2-f.z)<f.d/2+1));
  promenadeGeos.push(sweep(shore,[{o0:.9,y0:.125,o1:3.4,y1:.125,face:'up'},{o0:3.4,y0:.125,o1:3.4,y1:.02,face:'out'}],{skip:i=>promenadeBlocked[i]||inlet[i]}));
 }
 const channelGeos=[];
 for(const samples of channelSamples){
  // A bank-to-bank quad has zero depth at every vertex. Split it at
  // the centre to interpolate a continuous depth ramp on each half.
  const depth=[],g=sweep(samples,[-3.6,0].map(o=>({
   o0:o,y0:channelY,o1:o+3.6,y1:channelY,v0:o+3.6,face:'up',
  })));
  const uv=g.attributes.uv;
  for(let i=0;i<uv.count;i++){
   depth.push(.55*Math.max(0,1-Math.abs(uv.getY(i)/3.6-1)));
   uv.setXY(i,0,0); // channels have no fountain
  }
  g.setAttribute('waterDepth',new T.Float32BufferAttribute(depth,1));channelGeos.push(g);
  for(const side of [-1,1]){
   const blocked=samples.map(p=>insideLake(p.x+p.nx*3.9*side,p.z+p.nz*3.9*side,1)||roadClearance(p.x+p.nx*3.9*side,p.z+p.nz*3.9*side)<3.4);
   copingGeos.push(sweep(samples,[{o0:3.6,y0:.02,o1:3.6,y1:.22,face:'in'},{o0:3.6,y0:.22,o1:4.2,y1:.22,face:'up'},{o0:4.2,y0:.22,o1:4.2,y1:.02,face:'out'}],{side,skip:i=>blocked[i]}));
  }
 }
 const lakes=new T.Mesh(mergeOrEmpty(lakeGeos),waterMat);lakes.name='lake';lakes.receiveShadow=true;
 const channels=new T.Mesh(mergeOrEmpty(channelGeos),waterMat);channels.name='water-channels';channels.receiveShadow=true;
 // Sky reflection follows the live fog/horizon colour across both lakes and channels.
 const zenithTint=new T.Color(.55,.7,.95);
 const syncWaterSky=(renderer,scene,camera)=>{
  reflectBanks(renderer,camera);
  const h=scene?.fog?.color||scene?.background;if(h?.isColor){waterUniforms.uHorizon.value.copy(h);waterUniforms.uZenith.value.copy(h).multiply(zenithTint);}
 };
 lakes.onBeforeRender=syncWaterSky;
 channels.onBeforeRender=syncWaterSky;
 root.add(lakes,channels);
 const coping=new T.Mesh(mergeOrEmpty(copingGeos),copingMat);coping.name='pond-coping';coping.castShadow=true;coping.receiveShadow=true;root.add(coping);
 const promenade=new T.Mesh(mergeOrEmpty(promenadeGeos),paverMat);promenade.name='pond-promenade';promenade.receiveShadow=true;root.add(promenade);

 // Fountains: basin ring, central jet, arcing jets and churned foam.
 const jetGeos=[],foamGeos=[];
 // Sample uniformly in flight time, so the glints rise, slow at the crown
 // and accelerate back into the pool. All jets share one geometry and clock.
 function jet(start,end,rise,radius,phase){
  const up=Math.sqrt(2*rise/9.81),down=Math.sqrt(2*(rise+start.y-end.y)/9.81);
  const duration=up+down;
  const path=new T.QuadraticBezierCurve3(start,start.clone().lerp(end,.5),end);
  path.v1.y=start.y+9.81*up*duration*.5;
  path.getPointAt=path.getPoint;
  path.getTangentAt=path.getTangent;
  const tube=new T.TubeGeometry(path,20,radius,5,false);
  const flight=[];
  for(let i=0;i<tube.attributes.position.count;i++)flight.push(duration,phase);
  tube.setAttribute('flight',new T.Float32BufferAttribute(flight,2));
  jetGeos.push(tube);
 }
 for(const [basin,[x,z]] of LAKES.entries()){
  ring(b,copingMat,x,lakeY+.03,z,2.5,.19);
  cylinder(b,'dark',x,lakeY+.08,z,.39,.28,.29,14);
  cylinder(b,'steel',x,lakeY+.23,z,.24,.12,.21,14);
  for(let j=0;j<12;j++){
   const a=j*Math.PI/6,dx=Math.cos(a),dz=Math.sin(a);
   const point=(r,h)=>new T.Vector3(x+dx*r,lakeY+h,z+dz*r);
   cylinder(b,'steel',x+dx*2.5,lakeY+.22,z+dz*2.5,.103,.19,.07,8);
   jet(point(2.5,.31),point(.78,0),j%2?1.35:1.92,.046,basin+a);
   if(j%2===0){
    // Six narrow streams originate at the central head and fan outward.
    jet(point(.1,.28),point(.59,0),3.78+.32*Math.cos(a+basin),.049,a+basin);
   }
  }
  const foam=new T.PlaneGeometry(5.4,5.4);foam.rotateX(-Math.PI/2);foam.translate(x,lakeY+.03,z);foamGeos.push(foam);
 }
 const spray=new T.Mesh(mergeOrEmpty(jetGeos),sprayMaterial(waterUniforms,'jet'));spray.name='fountain-spray';spray.renderOrder=2;
 const foam=new T.Mesh(mergeOrEmpty(foamGeos),sprayMaterial(waterUniforms,'foam'));foam.name='fountain-foam';foam.renderOrder=1;
 root.add(spray,foam);

 // ---- Planting ----
 // Spatial buckets accelerate exact segment checks; they do not mark whole
 // cells unavailable. Slim buildings and elliptical ponds retain usable gardens.
 const CELL=24,segments=new Map(),occupied=new Map();
 const key=(x,z)=>`${Math.floor(x/CELL)},${Math.floor(z/CELL)}`;
 for(const route of [...roads,...waterRoutes]){
  const count=Math.ceil(route.curve.getLength()/5);
  let a=route.curve.getPoint(0);
  for(let i=1;i<=count;i++){
   const c=route.curve.getPoint(i/count),r=route.width*.5+12;
   const seg={ax:a.x,az:a.z,bx:c.x,bz:c.z,width:route.width};
   for(let x=Math.floor((Math.min(a.x,c.x)-r)/CELL);x<=Math.floor((Math.max(a.x,c.x)+r)/CELL);x++)
    for(let z=Math.floor((Math.min(a.z,c.z)-r)/CELL);z<=Math.floor((Math.max(a.z,c.z)+r)/CELL);z++){
     const k=`${x},${z}`;if(!segments.has(k))segments.set(k,[]);segments.get(k).push(seg);
    }
   a=c;
  }
 }
 const ovalRx=SITE.width*.52,ovalRz=SITE.depth*.52;
 // Clearance for a crown of radius r: facades, pond promenades, kerbs/footways.
 const clear=(x,z,r)=>{
  if(inEnergyYard(x,z,r)||rimDistance(x,z)<r+2)return false;
  // Preserve the connector's shoulder and sightlines from the east gate.
  if(x>=485-r&&Math.abs(z-175+(x-485)*.244)<22+r)return false;
  for(const f of FACILITIES)if(Math.abs(x-f.x)<f.w*.5+2+r*.7&&Math.abs(z-f.z)<f.d*.5+2+r*.7)return false;
  for(const [lakeIndex,[lx,lz,rx,rz]] of LAKES.entries()){
   const a=Math.atan2((z-lz)/rz,(x-lx)/rx),s=shoreRadius(lakeIndex,-a),m=4.4+r*.45;
   if(((x-lx)/(rx*s+m))**2+((z-lz)/(rz*s+m))**2<1)return false;
  }
  for(const seg of segments.get(key(x,z))||[]){
   const dx=seg.bx-seg.ax,dz=seg.bz-seg.az,t=T.MathUtils.clamp(((x-seg.ax)*dx+(z-seg.az)*dz)/(dx*dx+dz*dz||1),0,1);
   if(Math.hypot(x-seg.ax-t*dx,z-seg.az-t*dz)<seg.width*.5+4.2+r*.3)return false;
  }
  return true;
 };
 const free=(x,z,r)=>{
  if(!clear(x,z,r))return false;
  const cx=Math.floor(x/CELL),cz=Math.floor(z/CELL);
  for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)for(const t of occupied.get(`${cx+dx},${cz+dz}`)||[])
   if(Math.hypot(x-t.x,z-t.z)<(r+t.r)*.72)return false;
  return true;
 };
 const pick=(mix)=>{let u=random();for(const [name,p] of mix){if((u-=p)<=0)return name;}return mix[0][0];};
 const trees=[];
 const plant=(x,z,zone)=>{
  const species=pick(ZONE_MIX[zone]),[h0,h1]=TREE_SPECIES[species].height,height=h0+random()*(h1-h0),width=.85+random()*.35;
  const r=height*CROWN_RATIO[species]*width;
  if(!free(x,z,r))return false;
  // The distant forest buffer uses the lighter templates of the same species.
  const template=zone==='forest'&&species!=='column'?species+'Lite':species;
  const t={x,z,r,species,template,height,width,pink:species==='cherry'};trees.push(t);
  const k=key(x,z);if(!occupied.has(k))occupied.set(k,[]);occupied.get(k).push(t);return true;
 };
 // Groves and open lawns: density follows low-frequency noise.
 const grove=valueNoise(71),groveAt=(x,z)=>grove(x/140,z/140)*.65+grove(x/47+11,z/47)*.35;
 for(let i=0;i<60000&&trees.length<treeInner;i++){
  const a=random()*Math.PI*2,rad=Math.sqrt(random())*.96;
  const x=Math.cos(a)*ovalRx*rad,z=Math.sin(a)*ovalRz*rad;
  if(random()>T.MathUtils.smoothstep(groveAt(x,z),.3,.62)*.95+.05)continue;
  plant(x,z,'campus');
 }
 const beltTarget=trees.length+treeBelt;
 for(let i=0;i<20000&&trees.length<beltTarget;i++){
  const a=random()*Math.PI*2,u=.92+random()*.20;
  plant(Math.cos(a)*ovalRx*u,Math.sin(a)*ovalRz*u,'belt');
 }
 for(let i=0;i<30000&&trees.length<beltTarget+treeOuter;i++){
  const a=random()*Math.PI*2,rad=565+random()*310,x=Math.cos(a)*rad*(SITE.width/SITE.depth),z=Math.sin(a)*rad;
  if(random()>T.MathUtils.smoothstep(groveAt(x,z),.25,.6))continue;
  plant(x,z,'forest');
 }

 // Understorey shrubs at crown edges, and planter shrubs beside facilities.
 const shrubs=[];
 for(let i=0;i<trees.length*2&&shrubs.length<1900;i++){
  const t=trees[Math.floor(random()*trees.length)];if(t.species==='column')continue;
  const a=random()*Math.PI*2,d=t.r*(.75+random()*.6),x=t.x+Math.cos(a)*d,z=t.z+Math.sin(a)*d;
  if(Math.hypot(x,z)>900||!clear(x,z,.2))continue;
  shrubs.push({x,z,y:outerTerrainHeight(x,z),s:.9+random()*1.1});
 }
 const soilMat=new T.MeshStandardMaterial({color:0x3a2e24,roughness:1,name:'planter-soil'});
 for(const f of FACILITIES){
  for(const side of [-1,1]){
   const px=f.x+side*(f.w/2+3.2);
   b.box('stone',px,.7,f.z,1.8,1.15,f.d*.5);
   b.box(soilMat,px,1.24,f.z,1.5,.1,f.d*.5-.3);
   const n=Math.max(3,Math.round(f.d*.5/2.2));
   for(let j=0;j<n;j++)shrubs.push({x:px+(random()-.5)*.3,z:f.z+((j+.5)/n-.5)*(f.d*.5-1.2),y:1.2,s:.7+random()*.45});
  }
 }

 // Irregular fingers of woodland bridge the old hard 875 m forest edge.
 // Keep this outer seed stream separate from the campus planting schedule.
 const edgeRandom=seeded(44941),edgeTarget=trees.length+3750;
 for(let i=0;i<600&&trees.length<edgeTarget;i++){
  const a=edgeRandom()*Math.PI*2,rad=627+edgeRandom()*532;
  const cx=Math.cos(a)*rad*SITE.width/SITE.depth,cz=Math.sin(a)*rad;
  const density=groveAt(cx,cz);
  if(density<.27)continue;
  for(let j=0;j<38*density&&trees.length<edgeTarget;j++){
   const angle=edgeRandom()*Math.PI*2,r=Math.sqrt(edgeRandom())*49;
   const x=cx+Math.cos(angle)*r,z=cz+Math.sin(angle)*r;
   plant(x,z,'forest');
  }
 }

 const reflectBanks=createWaterReflections(trees,overlooks,lakeY,waterUniforms,waterMat);

 // Site map: R = canopy shade/litter, G = moist margins near water.
 const siteSize=512,siteMin=new T.Vector2(-1400,-1250),siteExtent=new T.Vector2(2800,2500);
 const shadeField=new Float32Array(siteSize*siteSize),toPx=(x,z)=>[(x-siteMin.x)/siteExtent.x*siteSize,(z-siteMin.y)/siteExtent.y*siteSize];
 for(const t of trees){
  const [px,pz]=toPx(t.x,t.z),rp=t.r*1.15/siteExtent.x*siteSize,R=Math.ceil(rp*1.4);
  for(let y=Math.max(0,Math.floor(pz-R));y<=Math.min(siteSize-1,pz+R);y++)for(let x=Math.max(0,Math.floor(px-R));x<=Math.min(siteSize-1,px+R);x++){
   const d=Math.hypot(x-px,y-pz)/rp;if(d<1.4)shadeField[y*siteSize+x]+=Math.exp(-d*d*1.6);
  }
 }
 const siteTexture=dataTexture(siteSize,(data,S)=>{
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){
   const o=(y*S+x)*4;
   const edge=(x<2||y<2||x>S-3||y>S-3)?0:1;
   data[o]=Math.min(255,shadeField[y*S+x]*200)*edge;data[o+3]=255;
  }
  // Stamp moisture only in the bounding box of each basin.
  for(const [lx,lz,rx,rz] of LAKES){
   const [cx,cz]=toPx(lx,lz),w=(rx+30)*S/siteExtent.x,h=(rz+30)*S/siteExtent.y;
   for(let y=Math.floor(cz-h);y<cz+h;y++)for(let x=Math.floor(cx-w);x<cx+w;x++){
    const q=Math.hypot((x+.5-cx)/w,(y+.5-cz)/h),o=(y*S+x)*4+1;
    data[o]=Math.max(data[o],255*(1-T.MathUtils.smoothstep(q,.75,1)));
   }
  }
 },{repeat:false});
 siteTexture.wrapS=siteTexture.wrapT=T.ClampToEdgeWrapping;
 const site={texture:siteTexture,min:siteMin,size:siteExtent,grass:grassDetailTexture()};

 // ---- Ground ----
 const {group:groundGroup,meadow}=regionalGround(site);
 root.add(groundGroup);
 const oval=new T.Shape();oval.absellipse(0,0,SITE.width*.52,SITE.depth*.52,0,Math.PI*2,false,0);
 const ovalGeo=new T.ShapeGeometry(oval,64);ovalGeo.rotateX(-Math.PI/2);
 const campusPad=new T.Mesh(ovalGeo,groundMaterial(site,{stripes:1}));campusPad.position.y=.04;campusPad.receiveShadow=true;campusPad.name='campus-lawn';root.add(campusPad);

 // ---- Herbaceous layer: tussocks, ferns, pink perennials, pond sedges ----
 // One instanced mesh, compacted to the camera's 150 m neighbourhood.
 // Facade aprons and arrival forecourts (benches, totems, queues) stay paved.
 const forecourtClear=(x,z,r)=>clear(x,z,r)&&FACILITIES.every(f=>!(Math.abs(x-f.x)<f.w/2+6&&z>f.z-f.d/2-6&&z<f.z+f.d/2+14));
 const groundcoverPlan=planGroundcover({trees,clear:forecourtClear,lakes:LAKES,shore:shorePoint,inside:(x,z)=>Math.hypot(x/ovalRx,z/ovalRz)<.98});
 const groundcover=createGroundcover(groundcoverPlan,{wind});groundcover.attach(campusPad);root.add(groundcover.mesh);

 // ---- Instanced trees and shrubs ----
 const templates=speciesTemplates(),dummy=new T.Object3D(),tint=new T.Color();
 const speciesMeshes={};
 for(const template of [...Object.keys(TREE_SPECIES),...Object.keys(TREE_SPECIES).map(s=>s+'Lite')]){
  const list=trees.filter(t=>t.template===template);if(!list.length)continue;
  const tpl=templates[template],species=list[0].species;
  const wood=new T.InstancedMesh(tpl.wood,barkMaterial(BARK[species]),list.length);
  const leaves=new T.InstancedMesh(tpl.leaves,botanicalMaterial(species,wind),list.length);
  wood.name=`${template}-trunks`;leaves.name=`${template}-canopy`;
  for(const m of [wood,leaves]){m.castShadow=true;m.receiveShadow=true;}
  list.forEach((t,i)=>{
   dummy.position.set(t.x,outerTerrainHeight(t.x,t.z)-.05,t.z);
   dummy.rotation.set(0,((t.x*.7+t.z*.9)%6.283+6.283)%6.283,0);
   dummy.scale.set(t.height*t.width,t.height,t.height*t.width*(.9+random()*.2));dummy.updateMatrix();
   wood.setMatrixAt(i,dummy.matrix);leaves.setMatrixAt(i,dummy.matrix);
   const tints=SPECIES_TINT[species],c=tints[Math.floor(random()*tints.length)],v=(species==='cherry'?.92:.76)+random()*.2;
   leaves.setColorAt(i,tint.setRGB(c[0]*v,c[1]*v,c[2]*v));
  });
  wood.computeBoundingSphere();leaves.computeBoundingSphere();
  root.add(wood,leaves);speciesMeshes[template]={wood,leaves,count:list.length};
 }
 {
  const shrubMesh=new T.InstancedMesh(templates.shrub.leaves,botanicalMaterial('shrub',wind),shrubs.length);
  shrubMesh.name='shrubs';shrubMesh.castShadow=true;shrubMesh.receiveShadow=true;
  shrubs.forEach((s,i)=>{
   dummy.position.set(s.x,s.y,s.z);dummy.rotation.set(0,random()*6.283,0);dummy.scale.set(s.s*(1+random()*.5),s.s*(.8+random()*.4),s.s*(1+random()*.5));dummy.updateMatrix();
   shrubMesh.setMatrixAt(i,dummy.matrix);const tints=SPECIES_TINT.shrub,c=tints[Math.floor(random()*tints.length)];shrubMesh.setColorAt(i,tint.setRGB(...c));
  });
  shrubMesh.computeBoundingSphere();root.add(shrubMesh);
 }

 const updateWoodland=woodlandDetail(root,speciesMeshes,root.getObjectByName('shrubs'));

 // ---- Pond margins: rock clusters and emergent reeds in selected coves ----
 const rockGeo=new T.IcosahedronGeometry(1,1);{const p=rockGeo.attributes.position,rr=seeded(404);for(let i=0;i<p.count;i++){const k=.78+rr()*.4;p.setXYZ(i,p.getX(i)*k,p.getY(i)*k*.62,p.getZ(i)*k);}rockGeo.computeVertexNormals();}
 const reedGeo=(()=>{const rr=seeded(808),pos=[],col=[];
  for(let j=0;j<11;j++){const a=rr()*6.283,d=rr()*.35,h=.9+rr()*.9,lean=(rr()-.5)*.35,w=.035,bx=Math.cos(a)*d,bz=Math.sin(a)*d,dx=Math.cos(a+1.57)*w,dz=Math.sin(a+1.57)*w,tx=bx+Math.cos(a)*lean,tz=bz+Math.sin(a)*lean;
   pos.push(bx-dx,0,bz-dz,bx+dx,0,bz+dz,tx,h,tz);const g=.75+rr()*.35,dry=rr()<.25;col.push(.12*g,.16*g,.06*g,.12*g,.16*g,.06*g,(dry?.34:.22)*g,(dry?.31:.28)*g,(dry?.16:.1)*g);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.computeVertexNormals();return g;})();
 const rocks=[],reeds=[];
 for(const [lakeIndex] of LAKES.entries()){
  const arcs=2+Math.floor(random()*2);
  for(let k=0;k<arcs;k++){
   const start=random()*Math.PI*2,span=.25+random()*.45,isReed=k%2===0;
   for(let a=start;a<start+span;a+=isReed?.018:.03){
    const inset=isReed?1.2+random()*2.2:.3+random()*.7,[x,z]=shorePoint(lakeIndex,a,-inset);
    const site=overlooks[lakeIndex];
    if(site){
     const dx=x-site.x,dz=z-site.z;
     const side=dx*Math.cos(site.yaw)-dz*Math.sin(site.yaw),inward=dx*Math.sin(site.yaw)+dz*Math.cos(site.yaw);
     if(Math.abs(side)<site.width/2+.5&&inward>-3.5&&inward<5+site.depth)continue;
    }
    if(channelClearance(x,z)<3||roadClearance(x,z)<4)continue;
    (isReed?reeds:rocks).push({x,z,s:isReed?.8+random()*.5:.35+random()*.55,rot:random()*6.283});
   }
  }
 }
 const rockMesh=new T.InstancedMesh(rockGeo,stoneMaterial(0x8e8a80,'pond-rock'),rocks.length);rockMesh.name='pond-rocks';rockMesh.castShadow=true;rockMesh.receiveShadow=true;
 rocks.forEach((r,i)=>{dummy.position.set(r.x,lakeY-.04,r.z);dummy.rotation.set(0,r.rot,0);dummy.scale.set(r.s*1.3,r.s,r.s);dummy.updateMatrix();rockMesh.setMatrixAt(i,dummy.matrix);});
 const reedMat=new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.85,side:T.DoubleSide,name:'reeds'});
 const reedMesh=new T.InstancedMesh(reedGeo,reedMat,reeds.length);reedMesh.name='pond-reeds';reedMesh.castShadow=true;
 reeds.forEach((r,i)=>{dummy.position.set(r.x,lakeY-.02,r.z);dummy.rotation.set(0,r.rot,0);dummy.scale.set(r.s,r.s,r.s);dummy.updateMatrix();reedMesh.setMatrixAt(i,dummy.matrix);});
 rockMesh.computeBoundingSphere();reedMesh.computeBoundingSphere();root.add(rockMesh,reedMesh);

 // ---- Street lamps ----
 const lampPosts=[];
 for(const r of roads){
  const n=lampEvery;
  for(let i=0;i<n;i++){
   const p=r.curve.getPoint(i/n),v=r.curve.getTangent(i/n);
   for(const side of [-1,1]){const x=p.x-v.z*(r.width/2+4.2)*side,z=p.z+v.x*(r.width/2+4.2)*side;if(!eastJunction(x,z)&&!insideLake(x,z,4.5)&&channelClearance(x,z)>1)lampPosts.push({x,z,yaw:Math.atan2(v.z*side,-v.x*side)});}
  }
 }
 // A tapered shaft and swept outreach arm throw light over the carriageway.
 // Join the cast housing and foundation to the shared shaft before instancing.
 const postGeometry=mergeOrEmpty([
  new T.CylinderGeometry(.105,.16,4.88,10).translate(0,2.52,0),
  new T.CylinderGeometry(.22,.27,.17,10).translate(0,.085,0),
  new T.TubeGeometry(new T.CatmullRomCurve3([
   new T.Vector3(0,4.86,0),new T.Vector3(0,5.03,.16),new T.Vector3(0,5.12,.72),new T.Vector3(0,5.08,1.1)
  ]),8,.072,6,false),
  new T.CylinderGeometry(.28,.34,.13,12).scale(.8,1,1.9).translate(0,5.035,1.15),
 ]);
 const lensGeometry=new T.CylinderGeometry(.26,.22,.045,12).scale(.8,1,1.9).translate(0,4.95,1.15);
 const postMesh=new T.InstancedMesh(postGeometry,materials.dark,lampPosts.length);
 const headMesh=new T.InstancedMesh(lensGeometry,materials.warm,lampPosts.length);
 for(let i=0;i<lampPosts.length;i++){
  const l=lampPosts[i];
  dummy.position.set(l.x,0,l.z);dummy.rotation.set(0,l.yaw,0);dummy.scale.set(1,1,1);dummy.updateMatrix();
  postMesh.setMatrixAt(i,dummy.matrix);headMesh.setMatrixAt(i,dummy.matrix);
 }
 postMesh.name='lamps';headMesh.name='lamp-heads';root.add(postMesh,headMesh);

 root.add(createSkyline());

 root.add(b.finish('roads-gardens-street-furniture'));
 return {
  root,groundGroup,roads,kineticMats,overlooks,lakeY,channelY,
  setTownVisible(visible){meadow.visible=!visible;},
  get fountainsEnabled(){return spray.visible;},
  setFountains(enabled){
   spray.visible=foam.visible=Boolean(enabled);
   waterUniforms.uPump.value=enabled?1:0;
  },
  setRain(strength){
   waterUniforms.uRain.value=Number.isFinite(strength)?T.MathUtils.clamp(strength,0,1):0;
  },
  // An optional eye position drives groundcover compaction; otherwise the eye
  // of the last perspective render is used.
  update(t,eye){wind.value=t;waterUniforms.uTime.value=t;kineticMats.forEach(m=>m.uniforms.uTime.value=t);groundcover.update(eye);updateWoodland(eye);},
  setSolar(direction,color){
   if(direction)waterUniforms.uSunDir.value.copy(direction).normalize();
   if(color!==undefined)waterUniforms.uSunColor.value.set(color);
  },
  streetscape:streetscape.root.userData.counts,groundcover,
  treeCount:trees.length,shrubCount:shrubs.length,
  species:Object.fromEntries(Object.entries(speciesMeshes).map(([k,v])=>[k,v.count])),
  trees,
 };
}

export function createInfrastructure(){
 const root=new T.Group(),b=new Batch(),net=new Batch(),energy=new Batch();root.name='infrastructure';
 const nodes=[];
 for(const [x,z] of SPIRES){
  cylinder(b,'stone',x,1.1,z,8.5,2.2);
  ring(b,'cyan',x,2.4,z,7.4,.4);
  cylinder(b,'blueGlass',x,28,z,1.6,52,.7,8);
  for(let a=0;a<6.28;a+=Math.PI/2)line(b,'stone',[[x+Math.sin(a)*5.2,2.2,z+Math.cos(a)*5.2],[x+Math.sin(a)*1.15,42,z+Math.cos(a)*1.15],[x,68,z]],.42);
  ring(b,'violet',x,48,z,7.2,.7);
  ring(b,'violet',x,50,z,5.2,.42);
  cylinder(b,'violet',x,64,z,.26,36,.08);
  ring(b,'kinetic',x,42,z,6.2,.28);
  // A tapered mast collar carries each halo on four cantilevered brackets.
  // Radial seams and a recessed service door give the plinth a human scale.
  for(const elevation of [42,48,50]){
   const radius=elevation===48?7.2:elevation===50?5.2:6.2;
   cylinder(b,'steel',x,elevation-.45,z,1.55,.75,1.37,12);
   for(let k=0;k<4;k++){
    const phi=k*Math.PI/2+Math.PI/4, dx=Math.sin(phi),dz=Math.cos(phi);
    line(b,'dark',[[x+dx,elevation-2.15,z+dz],[x+dx*radius,elevation-.3,z+dz*radius]],.14);
   }
  }
  for(let k=0;k<16;k++){
   const phi=k*Math.PI/8,dx=Math.sin(phi),dz=Math.cos(phi);
   b.box('steel',x+dx*8.45,1.12,z+dz*8.45,.16,2.06,.17,phi);
  }
  b.box('dark',x,1.09,z+8.49,1.18,1.93,.12);
  b.box('steel',x+.36,1.05,z+8.59,.05,.29,.08);
  nodes.push(new T.Vector3(x,48,z));
  for(let a=0;a<6.28;a+=Math.PI/3){
   const nx=x+Math.sin(a)*11,nz=z+Math.cos(a)*11;
   cylinder(b,'dark',nx,1.5,nz,.7,3);
   ring(b,'cyan',nx,3.1,nz,.78,.12);
  }
 }
 const paths=[];
 for(let i=0;i<nodes.length;i++){
  const a=nodes[i],others=nodes.map((n,j)=>({j,d:a.distanceTo(n)})).filter(o=>o.j>i).sort((a,b)=>a.d-b.d).slice(0,2);
  for(const {j} of others){
   const z=nodes[j],mid=a.clone().lerp(z,.5);mid.y+=8;
   paths.push(line(net,'cyan',[a.toArray(),mid.toArray(),z.toArray()],.2));
  }
 }
 // E-101. District loop, individual taps and independent sources follow
 // proposed corridors. These are illustrative surface traces, not trenches.
 const energyPaths=[];
 function trace(material,coords,key='load',y=.72,r=.23){
  const path=new T.CurvePath();
  for(let i=1;i<coords.length;i++){
   const [ax,az]=coords[i-1],[bx,bz]=coords[i];
   const a=new T.Vector3(ax,y,az),b=new T.Vector3(bx,y,bz);
   if(a.distanceToSquared(b)<.001)continue;
   line(energy,material,[a.toArray(),b.toArray()],r);
   path.add(new T.LineCurve3(a,b));
  }
  if(path.curves.length){path.flowKey=key;energyPaths.push(path);}
 }
 const plant=[418,344], loop=[plant,[468,344],[468,-261],[348,-261],[348,-375],
  [-414,-375],[-451,-338],[-451,252],[-303,270],[-303,400],[280,400],[280,270],[378,270],[378,344],plant];
 trace('gold',loop,'load',.72,.36);
 for(const f of FACILITIES){
  if(f.id===21)continue;
  const z=f.z+f.d/2+1;
  let best=Infinity,tap;
  for(let i=1;i<loop.length;i++){
   const [ax,az]=loop[i-1],[bx,bz]=loop[i],dx=bx-ax,dz=bz-az;
   const t=T.MathUtils.clamp(((f.x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz),0,1);
   const x1=ax+t*dx,z1=az+t*dz,d=(x1-f.x)**2+(z1-z)**2;
   if(d<best){best=d;tap=[x1,z1];}
  }
  trace('gold',[tap,[f.x,z]]);
 }
 const turbines=[];
 for(let i=0;i<12;i++){
  const a=i/12*Math.PI*2;
  const x=Math.cos(a)*580*(SITE.width/SITE.depth);
  const z=Math.sin(a)*580;
  cylinder(b,'white',x,26,z,.8,52,.45);
  // Keep the hub in front of the nacelle so blades clear the tower.
  cylinder(b,'stone',x,.38,z,2.1,.76,1.95,16);
  b.box('white',x,52,z-.4,2.1,1.85,4.5);
  b.box('steel',x,52.98,z-1.4,1.4,.14,1.68);
  const rotor=new T.Group();rotor.position.set(x,52,z+2.25);
  const airfoil=new T.Shape();airfoil.moveTo(-.42,.65);
  airfoil.bezierCurveTo(-1.3,3.2,-1.65,7.5,-.75,13);
  airfoil.bezierCurveTo(-.24,18.4,.04,22,.13,24);
  airfoil.bezierCurveTo(.62,22.4,.84,13.4,1.05,7.2);
  airfoil.bezierCurveTo(1.15,3.4,.5,1.1,.42,.65);airfoil.closePath();
  const bladeGeometry=new T.ExtrudeGeometry(airfoil,{depth:.14,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.055,bevelThickness:.055,curveSegments:10});
  for(let j=0;j<3;j++){
   const blade=new T.Mesh(bladeGeometry,materials.white);
   blade.rotation.z=-j*Math.PI*2/3;blade.castShadow=true;rotor.add(blade);
  }
  const hub=new T.Mesh(new T.CapsuleGeometry(.9,1.3,4,10),materials.white);hub.rotation.x=Math.PI/2;rotor.add(hub);
  root.add(rotor);turbines.push(rotor);
 }
 // E-102. Show heat recovery, ground exchange and nonpotable reuse as
 // separate circuits. Kinetic strips serve local loads only.
 for(const x of [391,433])trace('gold',[[x,267],[x,299],[412,299],[412,320],plant],'grid',1.1,.43);
 trace('cyan',[[353,381],[376,381],[376,344],plant],'batteryMW');
 trace('gold',[[-350,374],[-303,374]],'solar');
 trace('gold',[[-432,193],[-451,193]],'solar');
 trace('gold',[[185,272],[280,272]],'solar');
 trace('gold',[[161,-364],[161,-375]],'backupMW');
 trace('gold',[[115,382],[115,400]],'bio');
 trace('gold',[[387,-123],[468,-123]]);
 trace('gold',[[0,580],[0,400]],'windMW');
 trace('warm',[[108,-310],[83,-359],[41,-359],[41,-272],[-260,-272],[-260,-201],[-218,-201],[-218,33],[-265,33]],'heat',1.14);
 trace('warm',[[83,-359],[118,-359]],'heat',1.14);
 trace('warm',[[432,334],[432,280],[213,280],[213,305]],'chp',1.14);
 trace('warm',[[213,305],[160,305],[160,120],[-218,120],[-218,33]],'geothermal',1.14);
 trace('cyan',[[412,362],[412,404],[115,404],[115,382],[116,360],[116,310]],'load',1.06);
 root.add(b.finish('mesh-spires-and-energy-sources'));
 const network=net.finish('wireless-mesh'),flows=energy.finish('energy-distribution');root.add(network,flows);
 const movers=[];
 for(const [curves,mat,count] of [[paths,materials.cyan,36],[energyPaths,materials.warm,56]]){
  const geo=new T.SphereGeometry(.95,8,6);const m=new T.InstancedMesh(geo,mat,count);root.add(m);
  m.name=mat===materials.cyan?'Network signals':'Energy route flow';
  // Moving instances span the site. A bounding sphere computed from the
  // first frame cannot account for sources enabled during later scenarios.
  m.frustumCulled=false;
  movers.push({m,curves,count});
 }
 const dummy=new T.Object3D();
 let lastWindTime=0,angle=0;
 return {
  root,network,flows,
  setNetwork(v){network.visible=v;movers[0].m.visible=v;},
  setEnergy(v){flows.visible=v;movers[1].m.visible=v;},
  update(t,state={}){
   for(const a of movers){
    if(!a.m.visible)continue;
    let shown=0;
    for(let i=0;i<a.count;i++){
     const curve=a.curves[i%a.curves.length];
     if(!curve)continue;
     const flow=curve.flowKey ? (state[curve.flowKey]??1) : 1;
     if(!flow)continue;
     const u=(t*.06+i*.071)%1;
     const p=curve.getPoint(flow<0?1-u:u);
     if(!p||!Number.isFinite(p.x))continue;
     dummy.position.copy(p);dummy.updateMatrix();a.m.setMatrixAt(shown++,dummy.matrix);
    }
    a.m.count=shown;a.m.instanceMatrix.needsUpdate=true;
   }
   angle+=Math.max(0,t-lastWindTime)*(state.wind??1);
   lastWindTime=t;
   turbines.forEach((r,i)=>r.rotation.z=angle*(.4+i*.03));
  },
 };
}
