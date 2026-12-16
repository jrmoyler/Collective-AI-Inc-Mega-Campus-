// Centre traces in the local east/south metre frame. Paired curb lines in
// Franklin County's survey define the corridors. Lane use and paving are
// illustrative. Traffic and pedestrians consume these same alignments.
import * as T from 'three';

const circle=[-327.1,337.7];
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

// One indexed draw for asphalt, gutters, stonework, rumble strips and
// road paint. Sample the terrain across each lane as well as along it.
export function addStreets(group,heightAt,survey){
  const positions=[],colors=[],uv=[],indices=[],tones=new Map();
  const asphalt=0x555857,paint=0xf4f1d8,yellow=0xe8b449,stone=0xcac1b2;
  function point([x,z],lift,color){
    if(!tones.has(color))tones.set(color,new T.Color(color));
    const {r,g,b}=tones.get(color);
    positions.push(x,heightAt(x,z)+lift,z);
    colors.push(r,g,b);uv.push(x*.35,z*.35);
    return positions.length/3-1;
  }
  function face(a,b,c,d){indices.push(a,b,c,c,b,d)}
  function band(path,start,end,left,right,y,tint,lift=y){
    let prev;
    for(let j=start;j<=end;j++){
      const a=point(offset(path,j,left),y,tint);
      point(offset(path,j,right),lift,tint);
      if(j>start)face(prev,prev+1,a,a+1);
      prev=a;
    }
  }
  function strip(path,...args){band(path,0,path.length-1,...args)}
  for(const [i,path] of axes.entries()){
    const width=streets[i][0],n=path.length-1;
    const steps=Math.ceil(width/2);
    for(let j=-steps;j<steps;j++){
      const tint=j===0||j===-1?asphalt:Math.abs(j+.5)<2?0x585a58:0x616261;
      band(path,0,n,j*width/steps,(j+1)*width/steps,.077+i*.0002,tint);
    }
    // Terminate paint at junctions, keeping the turn pockets open.
    for(const side of [-1,1]){
      if(width>4.4){
        band(path,8,n-8,side*.075,side*.21,.087,yellow);
        band(path,8,n-8,side*(width-.65),side*(width-.50),.088,paint);
      }
      if(width>6.6)for(let j=12;j<n-11;j+=5)
        band(path,j,j+2,side*4.24,side*4.37,.088,paint);
    }
    // Crossings at the four roundabout throats and main connectors.
    for(const end of [false,true]){
      if(!(end?[0,1,2,3,6,7,9]:[2,3,4,5,6,7,8,9]).includes(i))continue;
      const j=end?n-7:5;
      for(let d=-width+.55;d<width-.52;d+=1.06)
        band(path,j,j+2,d,d+.52,.098,paint);
      const side=end?1:-1;
      const k=end?j-1:j+3;
      const a=offset(path,k,.25*side),b=offset(path,k,side*(width-.55));
      const v=offset(path,k+1,.25*side);
      const delta=[(v[0]-a[0])*.18,(v[1]-a[1])*.18];
      const shift=p=>p.map((q,m)=>q+delta[m]);
      face(point(a,.094,paint),point(b,.094,paint),point(shift(a),.094,paint),point(shift(b),.094,paint));
    }
  }
  for(const {points:path,side} of walks){
    const s=d=>d*side;
    strip(path,s(-1.84),s(-1.44),.08,0x958c7f);
    strip(path,s(-1.44),s(-1.44),.079,0x80786b,.193);
    strip(path,s(-1.44),s(-1.18),.193,0xdfd9ca);
    strip(path,s(-1.18),s(-.79),.19,0x9a6550);
    strip(path,s(-.79),s(1.22),.19,stone);
    strip(path,s(1.22),s(1.22),.19,0x998573,-.02);
    // Scored expansion joints and staggered brick edging.
    for(let i=1;i<path.length;i++){
      const a=offset(path,i-1,s(-1.18)),b=offset(path,i-1,s(1.22));
      const end=path[i],start=path[i-1];
      const shift=p=>p.map((q,m)=>q+(end[m]-start[m])*.023);
      face(point(a,.197,0x958571),point(b,.197,0x958571),point(shift(a),.197,0x958571),point(shift(b),.197,0x958571));
    }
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
  for(let i=0;i<5;i++)annulus(radius+i*2.2,radius+(i+1)*2.2,.084,.084,asphalt);
  annulus(radius-1,radius,.25,.25,0xd3c8ad);
  annulus(radius,radius,.25,.085,0xbab099);
  annulus(radius,radius+2,.085,.085,0x995e4c);
  annulus(radius+2,radius+2.2,.09,.09,yellow);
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
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const pavement=new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,map,roughness:.9}));
  pavement.name='Market Square · lane surfaces, walks and raised kerbs';
  pavement.receiveShadow=true;
  group.add(pavement);
  return pavement;
}
