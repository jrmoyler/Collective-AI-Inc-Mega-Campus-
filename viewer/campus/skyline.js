// Variant 29 places a small, offset downtown silhouette behind the woodland.
// These distant masses are scenic context only, outside the facility registry.
import * as T from 'three';
import {materials,seeded} from './geometry.js';

export function createSkyline(){
 const random=seeded(24927),blocks=[],windows=[];
 const palette=[0x536578,0x767584,0x818794,0x415466,0x6b5c59,0x857765];
 const block=(x,y,z,w,h,d,color)=>blocks.push([x,y,z,w,h,d,color]);
 function building(x,z,w,d,h,crown){
  const color=palette[Math.floor(random()*palette.length)];
  // Terrain ranges from 0 to 16 m and is sampled coarsely at this range.
  block(x,h/2-1,z,w,h+2,d,color);
  if(crown===1)block(x+w*.11,h+6,z,w*.56,14,d*.8,color);
  if(crown===2){
   block(x,h+8,z,w*.74,17,d*.74,color);
   block(x,h+21,z,w*.46,12,d*.46,color);
   block(x,h+35,z,2,18,2,color);
  }
  if(crown===3)block(x-w*.4,h+10,z,w*.19,22,d*.96,color);
  // Short irregular bands face the campus. Use the streetlight material
  // so downtown switches on with the rest of the scene at twilight.
  for(let y=17;y<h-2;y+=7){
   if(random()>.45)continue;
   windows.push([x+(random()-.5)*w*.34,y,z+d*.5+.35,w*(.16+.45*random()),1.8,1]);
  }
 }
 // Narrow high point, two secondary peaks and a lower shoulder on each side.
 for(const [x,w,h,crown] of [
  [-180,51,64,0],[-52,36,99,1],[15,40,76,0],[89,50,146,2],
  [154,36,90,3],[216,48,126,0],[283,51,103,1],[369,42,143,3],
  [444,34,89,0],[525,58,179,2],[591,34,116,1],[663,50,88,0],
  [741,35,121,3],[823,54,73,1],[978,48,85,0],[1195,50,93,1]
 ])building(x,-2150+random()*124,w,w*.9,h,crown);
 for(let row=0;row<8;row++){
  for(let i=0;i<59;i++){
   const x=-1900+i*72+random()*16,z=-1920+row*89+random()*24;
   const core=Math.max(0,1-Math.abs(x-365)/755)*Math.max(0,1-row/6);
   if(random()>.44+core*.56)continue;
   building(x,z,23+random()*30,23+random()*31,21+random()*(16+core*72),0);
  }
 }
 // A low, overlapping tree line embeds the outlying blocks in the forest.
 // The terrain's lowest point is 0 m. Extend the skirts below that level.
 const copses=[],groveShape=new T.IcosahedronGeometry(1);
 // Radial normals smooth the shared edges of the coarse crown.
 groveShape.setAttribute('normal',groveShape.getAttribute('position').clone());
 for(let i=0;i<2150;i++){
  const x=random()*4500-2250,z=-1130-random()*900;
  const height=17+random()*10+4*Math.sin(x*.02+z*.01);
  copses.push([x,6,z,14+random()*22,height,15+random()*18,random()<.5?0x354f35:0x445f3a]);
 }
 const root=new T.Group(),box=new T.BoxGeometry(),matrix=new T.Matrix4(),color=new T.Color();
 root.name='distant-skyline';
 function batch(name,list,material,geometry=box){
  const mesh=new T.InstancedMesh(geometry,material,list.length);
  mesh.name=name;
  list.forEach(([x,y,z,w,h,d,tint],i)=>{
   mesh.setMatrixAt(i,matrix.makeScale(w,h,d).setPosition(x,y,z));
   if(tint!==undefined)mesh.setColorAt(i,color.setHex(tint));
  });
  root.add(mesh);
 }
 batch('downtown-blocks',blocks,new T.MeshLambertMaterial());
 batch('downtown-windows',windows,materials.warmWin);
 batch('downtown-greenspace',copses,new T.MeshLambertMaterial(),groveShape);
 return root;
}
