// Centre traces in the local east/south metre frame. Paired curb lines in
// Franklin County's survey define the corridors. Lane use and paving are
// illustrative. Traffic and pedestrians consume these same alignments.
import * as T from 'three';
import {setSurfaceOffset} from './geometry.js';

export const circle=[-327.1,337.7];
const streets=[
  // North and east edges of Rose Run
  [5.1,[[-649,7],[-600,4],[-521,-2],[-471,-4],[-380,-5],[-325,-6],[-295,-5],[-274,-3],[-251,0],[-225,5.5],[-190,14],[-125,31],[-88,42],[-67,51],[-48,62],[-16,89]]],
  // Four approaches to Market Square
  [7,[[-658,32],[-646,59],[-632,82],[-617,100],[-594,122],[-565,146],[-520,179.8],[-464,221.4],[-414,259.4],[-381,284.2],[-352,308],[-338,328]]],
  [8,[[-317,327],[-302,310],[-272,278],[-225,233],[-192,203],[-166,184.5]]],
  [6.6,[[-166,184.5],[-99,143],[-55,117.5],[-16,89]]],
  [7,[[-337,348],[-358,374],[-400,418],[-423,438],[-465,480],[-505,521]]],
  [7.35,[[-315,347],[-288,372.8],[-263,393.4],[-240,411.3],[-214,427.5],[-207,431]]],
  // The retail arc, access to Rose Run, and the avenue east of the square
  [3.4,[[-414,259.4],[-393,231.8],[-388,227.7],[-383,226.4],[-377,227.4],[-365,233.8],[-350,245.3],[-340,250.1],[-330,251.7],[-318,249.8],[-307,244.5],[-292,230.2],[-270,206.2],[-263,195.4],[-259.7,183],[-258.8,171.7],[-261,150.1],[-259.6,138],[-255.7,126.2],[-247,114],[-231.4,96.7]]],
  [4.7,[[-319,65.4],[-306,58.5],[-294,56.3],[-283,57],[-274,60],[-254.3,73.3],[-231.4,96.7],[-212,115.5],[-203,129],[-190,154.8],[-166,184.5]]],
  [4.1,[[-166,184.5],[-125,236.3],[-91,274.5],[-70,293],[-47,307.4],[-20,319.3],[24,333]]],
  // Library frontage and pedestrian connections
  [3.2,[[-479,211],[-458,183],[-439,158],[-432,151],[-426,151],[-416,157],[-409,156],[-387,128],[-367,102]]],
  [3.9,[[-122,31],[-106,-20],[-86,-89],[-77,-121],[-76,-151]]],
  [3.7,[[-225,5.5],[-223,-92],[-222,-130],[-221,-144],[-220,-152],[-217,-158],[-211,-162],[-202,-163],[-190,-163],[-154,-162],[-84,-160]]],
];
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function trace(points,step=2){
  const path=new T.SplineCurve(points.map(([x,z])=>new T.Vector2(x,z)));
  return path.getSpacedPoints(Math.ceil(path.getLength()/step)).map(p=>p.toArray());
}
function offset(points,i,d){
  const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)];
  const k=d/distance(a,b);
  return [points[i][0]-(b[1]-a[1])*k,points[i][1]+(b[0]-a[0])*k];
}
const axes=streets.map(([,points])=>trace(points));
export const plantingAxes=axes.map((points,i)=>({points,radius:streets[i][0]+3}));
// Keep animated paths inside their approaches and clear of roundabout islands.
export const roadRoutes=axes.map((axis,i)=>axis.slice(i===6?7:9,-9));
// Intersections cut the raised footways. A ten-metre cell spans the
// widest half-road plus the corner setback, so only adjacent cells matter.
function cutWalks(){
  const cells=new Map(),walks=[];
  for(const [i,axis] of axes.entries())for(const [x,z] of axis){
    const key=Math.floor(x/10)+Math.floor(z/10)*1000;
    if(!cells.has(key))cells.set(key,[]);
    cells.get(key).push({i,x,z,r2:(streets[i][0]+1.8)**2});
  }
  function junction(i,[x,z]){
    const key=Math.floor(x/10)+Math.floor(z/10)*1000;
    for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++){
      const items=cells.get(key+u+v*1000);
      if(items)for(const p of items)if(i!==p.i&&(x-p.x)**2+(z-p.z)**2<p.r2)return true;
    }
    return false;
  }
  for(const [i,axis] of axes.entries()){
    const width=streets[i][0];
    for(const side of [-1,1]){
      if((i===9&&side===1)||i===11)continue;
      const points=axis.map((_,j)=>offset(axis,j,side*(width+1.44)));
      let piece=[];
      function flush(){if(piece.length>12)walks.push({points:piece,side});piece=[]}
      for(const point of points){
        if(distance(point,circle)<21.7||junction(i,point))flush();
        else piece.push(point);
      }
      flush();
    }
  }
  return walks;
}
const walks=cutWalks();
export const walkRoutes=walks.map(w=>w.points);

// Paint belongs to the asphalt. Previously each stripe re-sampled the DEM
// independently, only 8 mm above a differently triangulated carriageway.
// At bends the two surfaces intersected even with perfect depth precision.
// Evaluate the paint and pavement scores on the road itself, with coverage
// over a pixel footprint so narrow lines recede smoothly on approach.
export function streetFinish(shader){
  shader.vertexShader='attribute vec4 lane; varying vec4 vLane;\n'+
    shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nvLane=lane;');
  shader.fragmentShader=`
    varying vec4 vLane;
    float stripe(float d,float halfSize,float pixel){
      return clamp((halfSize-abs(d))/pixel+.5,0.,min(1.,2.*halfSize/pixel));
    }
  `+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    vec2 pixel=max(fwidth(vLane.xy),vec2(.0001));
    float s=vLane.y;
    if(vLane.w!=0.){
      float w=abs(vLane.z),remaining=abs(vLane.w)-s,across=abs(vLane.x);
      float line=0.,gold=0.;
      if(min(s,remaining)>8. && w>4.4){
        gold=stripe(across-.1425,.0675,pixel.x);
        line=stripe(across-w+.575,.075,pixel.x);
        if(w>6.6 && min(s,remaining)>11.)
          line=max(line,stripe(across-4.305,.065,pixel.x)*stripe(mod(s-.5,5.)-2.5,1.,pixel.y));
      }
      // Signs on the two constant lane parameters flag the marked throats.
      float start=vLane.z>0.?s:1e5;
      float end=vLane.w>0.?remaining:1e5;
      float edge=stripe(across,w-.45,pixel.x);
      float bars=stripe(mod(vLane.x+w-.28,1.06)-.53,.26,pixel.x);
      float stopLine=vLane.x<0.?start-8.09:end-7.91;
      line=max(line,edge*max(bars*stripe(min(start,end)-6.,1.,pixel.y),
        stripe(stopLine,.09,pixel.y)*smoothstep(.18,.3,across)));
      float gutter=smoothstep(3.,5.,min(s,remaining))*smoothstep(w-.41,w-.37,across);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.292,.262,.212),gutter);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.768,.456,.067),gold);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.906,.880,.687),line);
    }else if(vLane.z>0.){
      float seam=stripe(fract(s+.5)-.5,.0115,pixel.y);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.301,.235,.165),seam);
    }
  `);
}

// One indexed draw for asphalt, gutters, stonework and road paint.
export function addStreets(group,heightAt,survey){
  const positions=[],colors=[],uv=[],lanes=[],indices=[],tones=new Map();
  const asphalt=0x555857,yellow=0xe8b449,stone=0xcac1b2;
  function point([x,z],lift,color,cross=0,station=0,width=0,length=0){
    lanes.push(cross,station,width,length);
    if(!tones.has(color))tones.set(color,new T.Color(color));
    const {r,g,b}=tones.get(color);
    positions.push(x,heightAt(x,z)+lift,z);
    colors.push(r,g,b);uv.push(x*.35,z*.35);
    return positions.length/3-1;
  }
  function face(a,b,c,d){indices.push(a,b,c,c,b,d)}
  function strip(path,left,right,y,tint,lift=y,width=0,length=0,dropStart=0,dropEnd=0){
    let prev;
    for(let j=0;j<path.length;j++){
      const drop=dropStart*Math.max(0,1-j/6)+dropEnd*Math.max(0,1-(path.length-1-j)/6);
      const a=point(offset(path,j,left),y-drop,tint,left,j,width,length);
      point(offset(path,j,right),lift-drop,tint,right,j,width,length);
      if(j)face(prev,prev+1,a,a+1);
      prev=a;
    }
  }
  // Sink only the ends of joining branches under the through lane. The
  // four-way junction by the retail arc has three successive approach
  // levels. Finish the taper before any moving car reaches its first sample.
  const tieIns=[[0,0],[0,2],[2,0],[1,2],[2,0],[2,2],[2,2],[0,2],[3,0],[2,0],[2,0],[2,0]];
  for(const [i,path] of axes.entries()){
    const width=streets[i][0],n=path.length-1;
    const start=[2,3,4,5,6,7,8,9].includes(i);
    const end=[0,1,2,3,6,7,9].includes(i);
    const [dropStart,dropEnd]=tieIns[i];
    const steps=Math.ceil(width/2);
    for(let j=-steps;j<steps;j++){
      const tint=j===0||j===-1?asphalt:Math.abs(j+.5)<2?0x585a58:0x616261;
      strip(path,j*width/steps,(j+1)*width/steps,.077,tint,.077,start?width:-width,end?n:-n,
        .013*dropStart,.013*dropEnd);
    }
  }
  for(const {points:path,side} of walks){
    const s=d=>d*side;
    // Model the vertical kerb. Its old horizontal gutter sat almost
    // coplanar with the outer 40 cm of every lane.
    strip(path,s(-1.44),s(-1.44),.071,0x80786b,.193);
    strip(path,s(-1.44),s(-1.18),.193,0xdfd9ca);
    strip(path,s(-1.18),s(-.79),.19,0x9a6550,.19,1);
    strip(path,s(-.79),s(1.22),.19,stone,.19,1);
    strip(path,s(1.22),s(1.22),.19,0x998573,-.02);
  }
  // Roundabout apron. The county's closed median ring constrains the
  // diameter, and the inner lawn stays open to surrounding plantings.
  const ring=survey.lines.find(([type,c])=>type==='curb'&&c[0]===-3271&&c[1]===3473);
  const radius=ring?distance(circle,ring[1].slice(0,2).map(x=>x/10)):9.6;
  function annulus(inner,outer,h1,h2,color){
    let prev;
    for(let i=0;i<=88;i++){
      const a=Math.PI*2*i/88;
      const radial=r=>[circle[0]+r*Math.cos(a),circle[1]+r*Math.sin(a)];
      const p=point(radial(inner),h1,color);
      point(radial(outer),h2,color);
      if(i)face(prev,prev+1,p,p+1);
      prev=p;
    }
  }
  for(let i=1;i<5;i++)annulus(radius+i*2.2,radius+(i+1)*2.2,.084,.084,asphalt);
  annulus(radius-1,radius,.25,.25,0xd3c8ad);
  annulus(radius,radius,.25,.085,0xbab099);
  annulus(radius,radius+2,.085,.085,0x995e4c);
  annulus(radius+2,radius+2.2,.085,.084,yellow);
  annulus(radius-3,radius-1,.06,.25,0x638044);
  annulus(0,radius-3,.06,.06,0x64874d);
  // Subtle aggregate, mipmapped to avoid crawling noise in aerial views.
  const pixels=new Uint8Array(128*128*4);
  let seed=518;
  for(let i=0;i<pixels.length;i+=4){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    pixels[i]=pixels[i+1]=pixels[i+2]=198+(seed>>>27)*1.8;
    pixels[i+3]=255;
  }
  const map=new T.DataTexture(pixels,128,128);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.generateMipmaps=true;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;
  map.needsUpdate=true;
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setAttribute('lane',new T.Float32BufferAttribute(lanes,4));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const pavement=new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,map,roughness:.9}));
  pavement.material.onBeforeCompile=streetFinish;
  setSurfaceOffset(pavement.material,0,-2);
  pavement.name='Market Square · lane surfaces, walks and raised kerbs';
  pavement.receiveShadow=true;
  group.add(pavement);
  return pavement;
}
