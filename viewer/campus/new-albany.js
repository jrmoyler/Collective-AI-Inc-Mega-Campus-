// WGS84 centre 40.083 N, 82.810 W. Local axes +X east, +Y up, +Z south.
// Geometry provenance, regeneration and approximations: docs/new-albany.md.
import * as T from 'three';
import survey from './new-albany.json' with {type:'json'};
import {speciesTemplates,barkMaterial,botanicalMaterial,foliageAtlas} from './botanical.js';

const W=1706,D=1554, rows=survey.terrain.length-1, cols=survey.terrain[0].length-1;
const homes=[[-160,424,-.35],[-135,432,-.23],[-110,437,-.15],[-85,440,-.09]];
const stone=0xf0e7d5, wood=0x905632, glass=0x234055;
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
function heightAt(x,z){
  // Match PlaneGeometry's triangle diagonal, even over steep stream banks.
  const col=clamp((x/W+.5)*cols,0,cols),row=clamp((z/D+.5)*rows,0,rows);
  const i=Math.min(cols-1,Math.floor(col)),j=Math.min(rows-1,Math.floor(row));
  const u=col-i,v=row-j,a=survey.terrain[j],b=survey.terrain[j+1];
  return (u+v<1?a[i]*(1-u-v)+a[i+1]*u+b[i]*v:b[i+1]*(u+v-1)+a[i+1]*(1-v)+b[i]*(1-u))*.1;
}

function mesh(group,name,geo,material,casts=true){
  const m=new T.Mesh(geo,material);
  m.name=name;m.castShadow=casts;m.receiveShadow=true;group.add(m);
  return m;
}

function landscape(group,invalidate){
  const terrain=new T.PlaneGeometry(W,D,cols,rows).rotateX(-Math.PI/2);
  for(let i=0;i<terrain.attributes.position.count;i++){
    terrain.attributes.position.setY(i,survey.terrain[Math.floor(i/(cols+1))][i%(cols+1)]*.1);
  }
  terrain.computeVertexNormals();
  const mat=new T.MeshStandardMaterial({color:0x67864a,roughness:1});
  if(typeof document!=='undefined'){
    new T.TextureLoader().load('./new-albany/naip.jpg',map=>{
      map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
      mat.map=map;mat.color.set(0xf1f1e4);mat.needsUpdate=true;invalidate();
    });
  }
  mesh(group,'USGS ground surface · USDA NAIP land cover',terrain,mat,false);
  // Terrain apron is outside the mapped sector, not part of the city survey.
  mesh(group,'Landscape beyond survey',new T.PlaneGeometry(16000,16000).rotateX(-Math.PI/2),
    new T.MeshStandardMaterial({color:0x566e3c} ),false).position.y=-23;
  const geometry=blocks(group);
  // Edges follow county polylines. County pavement is a line survey of BOTH
  // curbs, not a road-centre trace. Never extrude each line into a whole road.
  const styles={trail:[.15,.04,0xb7b29b],curb:[.23,.105,0xb0afa4],creek:[3.7,.04,0x426966]};
  for(const [type,coords] of survey.lines){
    const [width,y,color]=styles[type];
    for(let i=2;i<coords.length;i+=2){
      const x=coords[i-2]/10,z=coords[i-1]/10,dx=coords[i]/10-x,dz=coords[i+1]/10-z;
      const steps=Math.ceil(Math.hypot(dx,dz)/5);
      for(let k=0;k<steps;k++){
        const a=x+dx*k/steps,b=z+dz*k/steps,c=x+dx*(k+1)/steps,d=z+dz*(k+1)/steps;
        // No stream ribbon on the bridge deck.
        if(type==='creek'&&a>-225&&a<-202&&b>34&&b<80)continue;
        geometry.beam(a,heightAt(a,b)+y,b,c,heightAt(c,d)+y,d,width,y*1.25,color);
      }
    }
  }
  // Proposed frontage. The parcel apron and footpath grade into Main Street.
  const edge=[[-207,421],[-195,431],[-177,439.5],[-159,444],[-145,447.7],[-132,451.3],[-120,454],[-107,456],[-95,457.5],[-65,460.1]];
  // Follow the camber across the full width, not just the centreline.
  // Share vertices between consecutive samples to prevent cracks at bends.
  const path=new T.SplineCurve(edge.map(([x,z])=>new T.Vector2(x,z)));
  const bands=[-5.8,-3,0,.5,3,6,7.47,7.65,9,12,15.2];
  const vertices=[],indices=[],colors=[];
  for(let i=0;i<=90;i++){
    const pt=path.getPointAt(i/90),dir=path.getTangentAt(i/90);
    for(let j=1;j<bands.length;j++){
      const start=vertices.length/3,paint=j===7;
      const tone=new T.Color(j<=2?0xbeb8a6:paint?0xe6b261:0x525557);
      for(const offset of [bands[j-1],bands[j]]){
        const x=pt.x-offset*dir.y,z=pt.y+offset*dir.x;
        vertices.push(x,heightAt(x,z)+.064,z);
        colors.push(tone.r,tone.g,tone.b);
      }
      const a=start-2*(bands.length-1);
      if(i)indices.push(a,a+1,start,start,a+1,start+1);
    }
  }
  const lane=new T.BufferGeometry();
  lane.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  lane.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  lane.setIndex(indices);lane.computeVertexNormals();
  mesh(group,'Proposed Main Street frontage',lane,new T.MeshStandardMaterial({vertexColors:true,roughness:.93}),false);
  geometry.draw('Village streets · trails · Rose Run',true);
}

// A single draw per detail family, with the orientation stored on each instance.
function blocks(group){
  const items=[],o=new T.Object3D();
  function add(x,y,z,w,h,d,c,yaw=0,roll=0){
    o.position.set(x,y,z);o.scale.set(w,h,d);o.rotation.set(0,yaw,roll,'YXZ');
    o.updateMatrix();items.push([o.matrix.clone(),c]);
  }
  function beam(x,y,z,xx,yy,zz,width,depth,color,length){
    const dist=Math.hypot(xx-x,zz-z);
    if(dist<.01)return;
    add((x+xx)/2,(y+yy)/2,(z+zz)/2,length??Math.hypot(dist,yy-y),depth,width,color,
      -Math.atan2(zz-z,xx-x),Math.atan2(yy-y,dist));
  }
  function draw(name,flat=false){
    const batch=new T.InstancedMesh(flat?new T.PlaneGeometry(1,1).rotateX(-Math.PI/2):new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.78}),items.length);
    items.forEach(([m,c],i)=>{batch.setMatrixAt(i,m);batch.setColorAt(i,new T.Color(c))});
    batch.name=name;batch.castShadow=!flat;batch.receiveShadow=true;group.add(batch);
  }
  return {add,beam,draw};
}

// One Georgian window bay. Mipmapped material avoids thousands of mullion
// meshes on distant elevations. Landmark trim is modeled separately below.
function facade(){
  if(typeof document==='undefined')return null;
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d');
  function box(x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(x,y,w,h)}
  box(0,0,256,256,'#e7c8b5');
  for(let j=0;j<32;j++)for(let i=-1;i<10;i++){
    const t=195+((i*17+j*31+61)%35);
    box(i*26+(j%2)*13,j*8,25.4,7.3,'rgb('+t+','+(t-25)+','+(t-39)+')');
  }
  box(0,0,256,7,'#fff7e8');box(0,7,256,4,'#927566');
  box(69,46,122,163,'#775e58');box(72,43,112,158,'#fff9ef');
  box(78,50,100,145,'#28405a');box(80,62,96,50,'#455e75');
  box(80,128,96,65,'#2b4558');box(77,119,102,4,'#efe4ce');
  for(const x of [111,144])box(x,50,2,146,'#cabad0');
  for(const y of [84,158])box(77,y,102,2,'#cec6bb');
  box(63,198,130,8,'#f9ebce');box(65,34,126,10,'#fbf0dc');
  const texture=new T.CanvasTexture(canvas);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
  return texture;
}

function buildings(group){
  const rp=[],ri=[],rc=[],wp=[],wi=[],wc=[],uv=[];
  const brick=[0xb6735f,0xac6252,0x995747,0xf2e8d5,0xdec8ab,0x9a5745];
  const slate=[0x585a5b,0x4c5055,0x7c7972,0x616669,0x716d62];
  const trim=blocks(group);
  for(const [id,datum,,coords,triangles,rings] of survey.buildings){
    const base=datum/10,start=rp.length/3;
    const wall=new T.Color([459313,461448,461403].includes(id)?0xb26b52:brick[id%brick.length]);
    const roof=new T.Color(id===461403?0xdcd8c8:slate[id%slate.length]);
    for(let i=0;i<coords.length;i+=3){
      rp.push(coords[i]/10,base+coords[i+2]/10,coords[i+1]/10);
      rc.push(roof.r,roof.g,roof.b);
    }
    for(const t of triangles)ri.push(start+t);
    for(const ring of rings){
      for(let k=0;k<ring.length;k++){
        const a=ring[k]*3,b=ring[(k+1)%ring.length]*3;
        const x=coords[a]/10,z=coords[a+1]/10,y=coords[a+2]/10;
        const xx=coords[b]/10,zz=coords[b+1]/10,yy=coords[b+2]/10;
        const n=wp.length/3,len=Math.hypot(xx-x,zz-z);
        const floors=clamp(Math.round((y+yy)/7.8),1,5),width=len<1.55?.1:Math.max(1,Math.round(len/3.5));
        const low=Math.min(base-.4,heightAt(x,z)-.4,heightAt(xx,zz)-.4);
        const floorHeight=(y+yy)/(floors*2);
        wp.push(x,low,z,xx,low,zz,xx,base+yy,zz,x,base+y,z);
        wi.push(n,n+1,n+2,n,n+2,n+3);
        uv.push(0,(low-base)/floorHeight,width,(low-base)/floorHeight,width,yy/floorHeight,0,y/floorHeight);
        for(let j=0;j<4;j++)wc.push(wall.r,wall.g,wall.b);
        if(len>.1 && Math.hypot(x+280,z-150)<390){
          trim.beam(x,base+y,z,xx,base+yy,zz,.29,.22,stone);
        }
      }
    }
  }
  for(const [name,points,indices,colors,map] of [
    ['Village Center · surveyed roof relief',rp,ri,rc,null],
    ['Village Center · masonry and clapboard',wp,wi,wc,facade()]
  ]){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    if(map)geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geo.setIndex(indices);geo.computeVertexNormals();
    mesh(group,name,geo,new T.MeshStandardMaterial({vertexColors:true,map,side:T.DoubleSide,roughness:.82}));
  }
  trim.draw('Limestone parapets and cornices');
}

function grove(group){
  const stations=[],close=[];
  for(let i=0;i<survey.trees.length;i+=4){
    const x=survey.trees[i],z=survey.trees[i+1],h=survey.trees[i+3]/10;
    const place=[x,heightAt(x,z),z,h];
    if(Math.hypot(x+122,z-433)<125||Math.hypot(x+207,z-49)<70)close.push(place);
    else stations.push(place);
  }
  // Proposed roadside saplings fill the graded verge without obscuring entries.
  for(const [x,z] of [[-183,414],[-174,430],[-151,437],[-96,452],[-71,450],[-61,426],[-152,405],[-110,408],[-81,412]]){
    close.push([x,heightAt(x,z),z,5+Math.abs(x%5)]);
  }
  // Thin radial canopies use the campus foliage atlas in a distant LOD.
  const leaves=new T.BufferGeometry(),pos=[],uvs=[],idx=[],light=[];
  for(let i=0;i<7;i++){
    const a=i*Math.PI/3.5,ca=Math.cos(a),sa=Math.sin(a),r=i%2?.67:.49;
    for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      const off=i===6?0:(i%2?-.27:.29);
      pos.push(u*ca*r-sa*off,v*(.83+.08*Math.cos(i*4))+.16*ca,u*sa*r+ca*off);
      uvs.push(u*.242+.25,v*.242+.25);
      const t=.75+.42*v;
      light.push(t,t,t);
    }
    const j=i*4;idx.push(j,j+1,j+2,j,j+2,j+3);
  }
  leaves.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  leaves.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  leaves.setAttribute('color',new T.Float32BufferAttribute(light,3));
  leaves.setIndex(idx);leaves.computeVertexNormals();
  const canopyMaterial=new T.MeshStandardMaterial({roughness:.95,vertexColors:true,
    side:T.DoubleSide,map:foliageAtlas(),alphaTest:.34});
  const woodMaterial=new T.MeshStandardMaterial({color:0x695039,roughness:.95});
  const trunk=new T.CylinderGeometry(.008,.018,.5,4,1,true);
  trunk.translate(0,.25,0);
  const batches=new Map();
  for(const s of stations){
    const key=Math.floor(s[0]/400)+','+Math.floor(s[2]/400);
    if(!batches.has(key))batches.set(key,[]);
    batches.get(key).push(s);
  }
  const o=new T.Object3D(),tint=new T.Color();
  for(const batch of batches.values()){
    const m=new T.InstancedMesh(leaves,canopyMaterial,batch.length);
    const stems=new T.InstancedMesh(trunk,woodMaterial,batch.length);
    m.name='Canopy peaks · USGS 3DEP';stems.name='Village canopy trunks';
    batch.forEach(([x,y,z,h],i)=>{
      o.position.set(x,y-.3,z);o.scale.setScalar(h);o.updateMatrix();stems.setMatrixAt(i,o.matrix);
      o.rotation.y=x*1.37;
      o.position.set(x,y+h*.65,z);o.scale.set(.50*h,.44*h,.50*h);o.updateMatrix();m.setMatrixAt(i,o.matrix);
      m.setColorAt(i,tint.setHSL(.17+.13*Math.sin(x),.25,.83+.08*Math.sin(z),'srgb'));
    });
    m.castShadow=m.receiveShadow=true;group.add(m,stems);
  }
  const {wood:twigs,leaves:crown}=speciesTemplates().oakLite;
  for(const [geo,mat] of [[twigs,barkMaterial()],[crown,botanicalMaterial('oak')]]){
    const m=new T.InstancedMesh(geo,mat,close.length);m.name='Rose Run and Main Street planting';
    close.forEach(([x,y,z,h],i)=>{
      o.position.set(x,y-.16,z);o.scale.setScalar(h);o.rotation.y=x*.828;o.updateMatrix();m.setMatrixAt(i,o.matrix);
    });
    m.castShadow=m.receiveShadow=true;group.add(m);
  }
}

function landmarks(group){
  const b=blocks(group);
  // New Albany branch library. The primary entry faces SW into Market Square.
  const yaw=-.644,origin=[-435.4,heightAt(-435.4,131.5),131.5];
  function library(x,y,z,w,h,d,color,roll=0){
    b.add(origin[0]+x*Math.cos(yaw)+z*Math.sin(yaw),origin[1]+y,origin[2]-x*Math.sin(yaw)+z*Math.cos(yaw),w,h,d,color,yaw,roll);
  }
  library(0,3.6,.18,10.8,7.2,.56,0x9e4938);
  library(0,2.5,.51,4.6,5,.12,glass);
  for(const x of [-4.8,-2.6,2.6,4.8])library(x,3.6,.81,.44,7.2,.49,stone);
  for(const x of [-1.6,-.8,0,.8,1.6])library(x,2.5,.61,.07,5,.1,stone);
  for(const sign of [-1,1])library(sign*2.83,8.68,.38,6.57,.46,1.22,stone,-sign*.43);
  library(0,7.34,.42,11.9,.44,1.18,stone);
  // Hinson. Curved glulam ribs, pale canopy and concentric seating terraces.
  const cx=-168,cz=-48,cy=heightAt(cx,cz);
  b.add(cx,cy+4,cz-.2,25,8,1.4,0x382a23);
  b.add(cx,cy+.47,cz+1.2,27,.94,5,wood);
  for(let i=-12;i<12;i++){
    const a=i*Math.PI/24,aa=(i+1)*Math.PI/24;
    const x=cx+14*Math.sin(a),y=cy+3+10*Math.cos(a),xx=cx+14*Math.sin(aa),yy=cy+3+10*Math.cos(aa);
    b.beam(x,y,cz-3,xx,yy,cz-3,11,.23,0xe7dfcb);
    b.beam(x,y,cz+2.7,xx,yy,cz+2.7,.55,.73,wood);
  }
  for(let i=0;i<54;i++){
    const a=(i-27)*.05,aa=a+.05;
    for(const r of [15,21,27,31]){
      const x=cx+r*Math.sin(a),z=cz+r*Math.cos(a),xx=cx+r*Math.sin(aa),zz=cz+r*Math.cos(aa);
      const y=heightAt(x,z),yy=heightAt(xx,zz);
      if(r===31){
        b.beam(x,y+3.3,z,xx,yy+3.3,zz,2.3,.15,wood);
        if(i%3===0)b.add(x,y+1.65,z,.31,3.4,.31,stone);
      }else if(i%9!==0)b.beam(x,y+.25,z,xx,yy+.25,zz,1,.48,stone);
    }
  }
  // Rose Run crossing. The deck stays level above the sampled stream channel.
  const deckY=Math.max(heightAt(-218,47),heightAt(-206,80))+.4;
  for(let i=0;i<26;i++){
    const z=46+i*1.26,x=-222+(z-46)*.46;
    b.add(x,deckY,z,5.8,.27,1.39,0xb09272,.431);
    for(const sign of [-1,1]){
      b.add(x+sign*2.5,deckY+1.13,z-sign*1.15,.11,.09,1.42,0x41464a,.431);
      b.add(x+sign*2.5,deckY+.6,z-sign*1.15,.085,1.18,.085,0x41464a,.431);
    }
  }
  b.draw('Market Square library · Hinson Amphitheater · Rose Run crossing');
}

export function createNewAlbany(invalidate=()=>{}){
  const group=new T.Group();group.name='New Albany, Ohio · Village Center';
  landscape(group,invalidate);buildings(group);grove(group);landmarks(group);
  return {group,heightAt,lots:homes.map(([x,z,rotation])=>({x,z,rotation})),
    buildings:survey.buildings.length,canopy:survey.trees.length/4,datum:survey.datum};
}
