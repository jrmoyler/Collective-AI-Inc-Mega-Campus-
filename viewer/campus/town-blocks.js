import {Box3,BufferGeometry,InstancedMesh,Mesh,Sphere,Vector3} from 'three';

// In an overview a single building batch is inexpensive. At street level its
// district-wide bounds force every roof and facade through both render passes.
// Give the renderer independent bounds for blocks of static architecture.
// All blocks share the original vertices, normals, UVs and materials.
const surfaces=new Set(['Village Center · surveyed roof relief','Village Center · masonry and clapboard',
 'Village · foundation contact','USGS ground surface · USDA NAIP land cover']);
const details=new Set(['Village · limestone reveals, storefronts and shades',
 'Limestone parapets and cornices','Village · sash glass','Village · occupied rooms',
 'Rose Run and Main Street planting','Village tree contact shade']);
const cell=(x,z)=>Math.floor((x+100)/290)+32*Math.floor((z+100)/290);

function surfaceTiles(source){
 const tiles=new Map(),geo=source.geometry,p=geo.attributes.position,index=geo.index;
 const v=new Vector3();
 const count=index?.count??p.count;
 for(let i=0;i<count;i+=3){
  const a=index?index.getX(i):i,b=index?index.getX(i+1):i+1,c=index?index.getX(i+2):i+2;
  const key=cell(p.getX(a),p.getZ(a));
  let tile=tiles.get(key);
  if(!tile){tile={bounds:new Box3(),indices:[]};tiles.set(key,tile);}
  tile.indices.push(a,b,c);
  tile.bounds.expandByPoint(v.fromBufferAttribute(p,a));
  tile.bounds.expandByPoint(v.fromBufferAttribute(p,b));
  tile.bounds.expandByPoint(v.fromBufferAttribute(p,c));
 }
 if(tiles.size<2)return [];
 return Array.from(tiles.values(),({indices,bounds})=>{
  const g=new BufferGeometry();
  for(const [key,attr] of Object.entries(geo.attributes))g.setAttribute(key,attr);
  g.setIndex(indices);
  g.boundingBox=bounds;g.boundingSphere=bounds.getBoundingSphere(new Sphere());
  return new Mesh(g,source.material);
 });
}

function detailTiles(source){
 const tiles=new Map(),matrices=source.instanceMatrix.array;
 for(let i=0;i<source.count;i++){
  const k=cell(matrices[i*16+12],matrices[i*16+14]);
  if(!tiles.has(k))tiles.set(k,[]);
  tiles.get(k).push(i);
 }
 if(tiles.size<2)return [];
 return Array.from(tiles.values(),ids=>{
  const m=new InstancedMesh(source.geometry,source.material,ids.length);
  if(source.instanceColor)m.instanceColor=new source.instanceColor.constructor(new Float32Array(ids.length*3),3);
  for(const [j,i] of ids.entries()){
   m.instanceMatrix.copyAt(j,source.instanceMatrix,i);
   if(m.instanceColor)m.instanceColor.copyAt(j,source.instanceColor,i);
  }
  m.computeBoundingSphere();
  return m;
 });
}

export function partitionTown(group){
 for(const source of group.children){
  if(!source.isMesh||source.children.length||source.userData.keepWhole)continue;
  const tiles=source.isInstancedMesh?
    (details.has(source.name)?detailTiles(source):[]):
    (surfaces.has(source.name)?surfaceTiles(source):[]);
  if(!tiles.length)continue;
  // Preserve the original visibility parent for height-based detail and
  // day/night changes. A parent's layers do not mask those of its children.
  source.layers.disableAll();
  for(const tile of tiles){
   tile.name=source.name+' · block';
   tile.castShadow=source.castShadow;tile.receiveShadow=source.receiveShadow;
   tile.onBeforeRender=source.onBeforeRender;
   source.add(tile);
  }
 }
}
