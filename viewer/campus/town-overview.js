// Wide view of the same New Albany survey. All coordinates are metres
// relative to the district origin. The explorer supplies the translation.
import * as T from 'three';
import survey from './new-albany.json' with {type:'json'};
import {homeLots} from './town-map-lots.js';
import {createTownGround,mesh,heightAt,rimHeight,frontage} from './town-ground.js';
import {plantingAxes,walkRoutes,circle} from './village-streets.js';
import {setSurfaceOffset} from './geometry.js';

// One draw keeps all surveyed peaks, ridges and courtyards. At an oblique
// regional distance a wall needs just one quad per edge instead of individual
// courses, joinery and window panes. Wall and roof vertices stay separate.
function architecture(group){
  // Size the GPU buffers in one pass. Ordinary number arrays would first
  // expand to several times this size, then be copied on the main thread.
  let vertices=0,indices=0;
  for(const [,,,coords,triangles,rings] of survey.buildings){
    vertices+=coords.length/3;
    indices+=triangles.length;
    for(const ring of rings){
      vertices+=4*ring.length;
      indices+=6*ring.length;
    }
  }
  const pos=new T.Float32BufferAttribute(vertices*3,3);
  const colors=new T.Float32BufferAttribute(vertices*3,3);
  const faces=new T.Uint32BufferAttribute(indices,1);
  const roof=new T.Color(),wall=new T.Color();
  const slate=[0x585a5b,0x4c5055,0x7c7972,0x616669,0x716d62];
  const walls=[0xaf6e53,0x995d4b,0xad614e,0xe0dac4,0xcab498,0x9e5841];
  let vertex=0,index=0;
  for(const [id,datum,,coords,triangles,rings,,tone] of survey.buildings){
    const start=vertex;
    roof.setHex(slate[id%slate.length]);
    if(tone)roof.lerp(wall.setRGB(tone[0]/255,tone[1]/255,tone[2]/255,T.SRGBColorSpace),.68);
    if(id===461403)roof.setHex(0xede8d9);
    roof.multiplyScalar(.68);
    wall.setHex(walls[id%6]).multiplyScalar(.74);
    for(let i=0;i<coords.length;i+=3){
      pos.setXYZ(vertex,coords[i]/10,(datum+coords[i+2])/10,coords[i+1]/10);
      colors.setXYZ(vertex++,roof.r,roof.g,roof.b);
    }
    for(const i of triangles)faces.setX(index++,start+i);
    for(const ring of rings){
      for(let i=0;i<ring.length;i++){
        const base=vertex;
        for(const j of [3*ring[i],3*ring[(i+1)%ring.length]]){
          const x=coords[j]/10,z=coords[j+1]/10;
          pos.setXYZ(vertex,x,Math.min(heightAt(x,z),datum/10)-.4,z);
          colors.setXYZ(vertex++,.34*wall.r,.34*wall.g,.34*wall.b);
          pos.setXYZ(vertex,x,(datum+coords[j+2])/10,z);
          colors.setXYZ(vertex++,wall.r,wall.g,wall.b);
        }
        faces.setXYZ(index,base,base+2,base+3);
        faces.setXYZ(index+3,base,base+3,base+1);
        index+=6;
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',pos);
  g.setAttribute('color',colors);
  g.setIndex(faces);g.computeVertexNormals();
  mesh(group,'New Albany · aerial roofs and walls',g,
    new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),false);
}

// Retain every measured canopy peak as a small shaded solid. No cutouts or
// alpha-tested foliage are needed when a crown covers only a few pixels.
function canopy(group){
  const count=survey.crownRadii.length;
  const g=new T.OctahedronGeometry(1);
  const p=g.attributes.position;
  const colors=[];
  for(let i=0;i<p.count;i++){
    const l=p.getY(i)>0?1.28:p.getY(i)<0?.27:.94;
    colors.push(l,l,l);
    g.attributes.normal.setXYZ(i,p.getX(i),p.getY(i),p.getZ(i));
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const crowns=new T.InstancedMesh(g,new T.MeshLambertMaterial({vertexColors:true}),count);
  crowns.name='New Albany · aerial canopy';
  const palette=[0x5f7739,0x526839,0x486639,0x688040,0x395735];
  const matrix=new T.Matrix4(),scale=new T.Vector3(),c=new T.Color();
  for(let i=0;i<count;i++){
    const x=survey.trees[i*4],z=survey.trees[i*4+1],h=survey.trees[i*4+3]/10,r=survey.crownRadii[i]/10;
    matrix.makeRotationY(x*1.37).scale(scale.set(1.15*r,h*.43,1.15*r));
    matrix.setPosition(x,heightAt(x,z)+.6*h,z);
    crowns.setMatrixAt(i,matrix);crowns.setColorAt(i,c.setHex(palette[i%palette.length]));
  }
  group.add(crowns);
}

// Keep the street network legible as the ground tile drops through mip levels.
function avenues(group){
  const pos=[],indices=[],colors=[];
  const asphalt=new T.Color(0x53565a),walk=new T.Color(0xbfb7a9);
  function ribbon(points,left,right,color=asphalt){
    for(let i=0;i<points.length;i++){
      const [x,z]=points[i],a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)];
      const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
      const n=pos.length/3;
      for(const d of [left,right]){
        const u=x-d*dz/length,v=z+d*dx/length;
        pos.push(u,heightAt(u,v)+(color===walk?.18:.09),v);
        colors.push(color.r,color.g,color.b);
      }
      if(i)indices.push(n-2,n-1,n+1,n-2,n+1,n);
    }
  }
  for(const {points,radius} of plantingAxes)ribbon(points,3-radius,radius-3);
  for(const path of walkRoutes)ribbon(path,-1.34,1.34,walk);
  const row=frontage.getSpacedPoints(45).map(p=>p.toArray());
  ribbon(row,0,15.2);
  ribbon(row,-5.8,0,walk);
  const loop=Array.from({length:33},(_,i)=>{
    const a=i*Math.PI/16;
    return [circle[0]+15*Math.cos(a),circle[1]+15*Math.sin(a)];
  });
  ribbon(loop,-5.6,5.4);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(indices);g.computeVertexNormals();
  mesh(group,'New Albany · aerial avenues',g,setSurfaceOffset(
    new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),-.2,-1),false);
}

function solarHomes(group){
  const parts=[],local=new T.Matrix4(),pose=new T.Matrix4();
  for(const [i,[x,z,yaw]] of homeLots.entries()){
    const w=[7.76,8.77,9.45,9.92][i],front=[3.72,2.62,4.12,3.21][i];
    const top=i<2?3.6:6.98;
    pose.makeRotationY(yaw).setPosition(x,0,z);
    function box(u,y,v,width,height,depth,color){
      local.makeScale(width,height,depth).setPosition(u,y,v);
      parts.push([local.clone().premultiply(pose),color]);
    }
    box(1.62-w/2,top/2,front-4.65,w,top,9.3,0x746552);
    box(3.31,top/2,-1.33,3.38,top,7.88,0x443d38);
    box(1.62-w/2,top+.16,front-4.65,w-.75,.32,8.2,0x215176);
    box(7.5,.036,6.5,4.1,.072,12.9,0xbdbaa9);
  }
  const homes=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),parts.length);
  homes.name='New Albany · aerial Terra Axis homes';
  const tint=new T.Color();
  parts.forEach(([matrix,color],i)=>{homes.setMatrixAt(i,matrix);homes.setColorAt(i,tint.setHex(color));});
  group.add(homes);
}

export function createTownOverview(invalidate=()=>{}){
  const group=new T.Group();group.name='New Albany, Ohio · Village Center';
  createTownGround(group,invalidate,true);
  const aerial=new T.Group();aerial.name='New Albany · aerial';
  architecture(aerial);canopy(aerial);avenues(aerial);solarHomes(aerial);group.add(aerial);
  return {group,aerial,heightAt,rimHeight,update(){},
    lots:homeLots.map(([x,z,rotation])=>({x,z,rotation})),
    buildings:survey.buildings.length,canopy:survey.crownRadii.length,datum:survey.datum};
}
