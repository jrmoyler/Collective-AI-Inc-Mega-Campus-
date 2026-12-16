// WGS84 centre 40.083 N, 82.810 W. Local axes +X east, +Y up, +Z south.
// Geometry provenance, regeneration and approximations: docs/new-albany.md.
import * as T from 'three';
import {groundFinish,waterfront,publicRealm,streamAxis} from './village-ground.js';
import {addStreets,roadRoutes,walkRoutes,plantingAxes} from './village-streets.js';
import {addLife,addParkedCars} from './village-life.js';
import survey from './new-albany.json' with {type:'json'};
import {speciesTemplates,barkMaterial,botanicalMaterial} from './botanical.js';
import {materials,setSurfaceOffset} from './geometry.js';
import {homeLots as homes} from './town-map-lots.js';

const W=1706,D=1554, rows=survey.terrain.length-1, cols=survey.terrain[0].length-1;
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
  groundFinish(mat);
  // Recede the terrain rather than pulling all foreground road detail
  // through wheels and low planting at long range.
  mesh(group,'USGS ground surface · USDA NAIP land cover',terrain,setSurfaceOffset(mat,0,2),false);
  // Extend the edge elevations beneath county outlines that cross the tile
  // boundary. The second NAIP tile shares the survey centre and covers
  // four times its width and depth. The outer ring is imagery only.
  const skirt=[],faces=[],regionalUV=[];
  for(const [a,b,n] of [
    [[-W/2,-D/2],[W/2,-D/2],cols],[[W/2,-D/2],[W/2,D/2],rows],
    [[W/2,D/2],[-W/2,D/2],cols],[[-W/2,D/2],[-W/2,-D/2],rows]
  ]){
    for(let i=0;i<=n;i++){
      const x=a[0]+(b[0]-a[0])*i/n,z=a[1]+(b[1]-a[1])*i/n,h=heightAt(x,z);
      const j=skirt.length/3;
      for(const scale of [1,1.08,1.3,4]){
        skirt.push(x*scale,scale<1.3?h:-23,z*scale);
        regionalUV.push(.5+x*scale/(4*W),.5-z*scale/(4*D));
      }
      if(i)for(const k of [j,j+1,j+2])faces.push(k-4,k,k-3,k,k+1,k-3);
    }
  }
  const rim=new T.BufferGeometry();
  rim.setAttribute('position',new T.Float32BufferAttribute(skirt,3));
  rim.setAttribute('uv',new T.Float32BufferAttribute(regionalUV,2));
  rim.setIndex(faces);rim.computeVertexNormals();
  const region=new T.MeshStandardMaterial({color:0x697b4b,roughness:1,side:T.DoubleSide});
  mesh(group,'Extrapolated terrain rim',rim,region,false);
  if(typeof document!=='undefined'){
    new T.TextureLoader().load('./new-albany/naip-region.jpg',map=>{
      map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
      region.map=map;region.color.set(0xf1f1e4);region.needsUpdate=true;invalidate();
    });
  }
  // Terrain apron is outside the mapped sector, not part of the city survey.
  mesh(group,'Landscape beyond survey',new T.PlaneGeometry(16000,16000).rotateX(-Math.PI/2),
    new T.MeshStandardMaterial({color:0x566e3c} ),false).position.y=-24;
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
        // The core has surveyed, fully modeled corridors. Retaining the
        // survey strokes there draws old car-park islands across live lanes.
        if(type!=='creek'&&a>-550&&a<20&&b>-140&&b<520)continue;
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

// Repeat the bay horizontally but keep the windows, lintels and plinths
// level across the entire footprint, independent of lidar roof tessellation.
const skins=[[162,87,66],[139,73,56],[221,198,166],[235,226,206]];
const courses=['window','door','store','blank'];
const tiles=skins.length*courses.length;
function facade(){
  if(typeof document==='undefined')return null;
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=256*tiles;
  const ctx=canvas.getContext('2d');
  function box(x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(x,y,w,h)}
  for(const [style,base] of skins.entries())for(const kind of courses){
    box(0,0,256,256,'#c4ac97');
    const clap=style===3;
    const w=clap?256:32,h=clap?14:9;
    for(let j=0;j*h<256;j++)for(let i=-1;i*w<256;i++){
      const t=((i*17+j*31+61)%23)-11;
      box(i*w+(clap?0:j%2*16),j*h,w-(clap?0:.65),h-.85,'rgb('+base.map(c=>c+t).join(',')+')');
    }
    if(kind!=='blank'){
      const shop=kind==='store',entry=kind==='door';
      const edge=shop?12:73,top=shop?42:50,bottom=entry?256:shop?225:196;
      // Stone reveals and a recessed sash. Each pane gets a graded sky reflection.
      box(edge-5,top-3,271-2*edge,bottom-top+13,'#49332d');
      box(edge-6,top-6,268-2*edge,bottom-top+12,'#fff7e9');
      const pane=ctx.createLinearGradient(0,top,0,bottom);
      pane.addColorStop(0,'#678395');pane.addColorStop(.44,'#3a5265');pane.addColorStop(1,'#1b2831');
      box(edge,top,256-2*edge,bottom-top,pane);
      for(const x of shop?[68,126,184]:[110,144])box(x,top,3,bottom-top,shop?'#181f26':'#ded7c5');
      for(const y of shop?[94]:[86,122,158])box(edge,y,256-2*edge,3,'#ded7c5');
      box(edge-11,top-16,278-2*edge,10,'#f1e1c9');
      if(entry){
        box(edge,110,110,146,'#202c30');
        for(const x of [79,131]){
          box(x,118,46,91,'#526868');box(x,216,46,28,'#394748');
          box(x===79?119:133,182,3,14,'#e6c99b');
        }
      }else box(edge-10,bottom+4,276-2*edge,9,'#f5ead7');
      if(clap&&!shop)for(const x of [34,191])box(x,top-4,31,bottom-top+8,'#33433f');
    }
    ctx.translate(0,256);
  }
  const texture=new T.CanvasTexture(canvas);
  texture.wrapS=T.RepeatWrapping;texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
  return texture;
}

// Rejoin straight runs previously split every 4–6 m for triangulation.
// A corner or a footprint setback starts a fresh sequence of whole bays.
function spans(coords,ring){
  const edges=ring.map((id,i)=>{
    const a=id*3,b=ring[(i+1)%ring.length]*3;
    const x=coords[a]/10,z=coords[a+1]/10,y=coords[a+2]/10;
    const xx=coords[b]/10,zz=coords[b+1]/10,yy=coords[b+2]/10;
    return {x,z,y,xx,zz,yy,len:Math.hypot(xx-x,zz-z),angle:Math.atan2(zz-z,xx-x)};
  }).filter(e=>e.len>0);
  const corner=edges.findIndex((e,i)=>Math.cos(e.angle-edges[(i+1)%edges.length].angle)<.99)+1;
  const runs=[];
  for(const edge of edges.slice(corner).concat(edges.slice(0,corner))){
    let run=runs.at(-1);
    if(!run||Math.cos(run.angle-edge.angle)<.99){
      run={angle:edge.angle,len:0,edges:[]};runs.push(run);
    }
    edge.start=run.len;
    run.edges.push(edge);run.len+=edge.len;
  }
  return runs;
}

// A repeatable 4 m field of staggered slate with overlap shadows. UVs follow
// the longest wall of each building instead of the arbitrary triangulation.
function slates(){
  const size=256,texels=new Uint8Array(size*size*4);
  let seed=731;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=(y*size+x)*4,row=y>>4,dx=(x+16*(row%2))%size,course=y%16;
    seed=(1664525*seed+1013904223)>>>0;
    const tint=((dx>>5)*11+row*5)%17;
    const seam=dx%32===0?39:course===0?56:course===1?25:0;
    const value=199+tint+(seed>>>28)+course-seam;
    texels.set([value,value,value,255],i);
  }
  const map=new T.DataTexture(texels,size,size);
  map.wrapS=map.wrapT=T.RepeatWrapping;map.colorSpace=T.SRGBColorSpace;
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
  map.anisotropy=4;map.generateMipmaps=true;map.needsUpdate=true;
  return map;
}

// Large windows have a separate, reflective insert behind the projecting
// surrounds. Keep occupied rooms on the same lighting cycle as campus windows.
function windowBatch(group){
  const panes=[[],[]],o=new T.Object3D();
  function add(x,y,z,width,height,yaw,lit,shade){
    o.position.set(x,y,z);o.scale.set(width,height,1);o.rotation.set(0,yaw,0);
    o.updateMatrix();panes[Number(lit)].push([o.matrix.clone(),shade]);
  }
  function draw(){
    const geometry=new T.PlaneGeometry();
    const paneColors=[];
    for(const y of [1,1,.54,.54])paneColors.push(y,y,y);
    geometry.setAttribute('color',new T.Float32BufferAttribute(paneColors,3));
    for(const [lit,items] of panes.entries()){
      const material=new T.MeshStandardMaterial({
        color:lit?0x8b785c:0x425c6e,metalness:.26,roughness:.19,
        emissive:lit?0xffbf6d:0,envMapIntensity:.55,vertexColors:true
      });
      const batch=new T.InstancedMesh(geometry,material,items.length);
      batch.name=lit?'Village · occupied rooms':'Village · sash glass';
      if(lit)batch.onBeforeRender=()=>{material.emissiveIntensity=materials.warmWin.emissiveIntensity*.52;};
      items.forEach(([matrix,shade],i)=>{
        batch.setMatrixAt(i,matrix);batch.setColorAt(i,new T.Color().setScalar(shade));
      });
      batch.receiveShadow=true;group.add(batch);
    }
  }
  return {add,draw};
}

// County exterior rings wind clockwise in X/Z. Local +Z of each bay points
// into the street. Resolve each centre along its survey edge so the trim
// follows the rounded decimetre coordinates rather than drifting off the wall.
function bayDetails(joinery,glassBatch,run,bays,base,pitch,floors,door,market,id,style){
  const width=run.len/bays;
  if(width<1.65||pitch<2.15)return;
  for(let i=0;i<bays;i++){
    const centre=(i+.5)*width;
    const e=run.edges.find(edge=>edge.start+edge.len>=centre);
    const dx=(e.xx-e.x)/e.len,dz=(e.zz-e.z)/e.len,yaw=-e.angle;
    const x=e.x+dx*(centre-e.start),z=e.z+dz*(centre-e.start);
    const count=Math.min(floors,Math.floor((Math.min(e.y,e.yy)+.00001)/pitch));
    const seed=Math.abs(Math.round(x*23+z*43)+id);
    function piece(u,y,out,w,h,d,color){
      joinery.add(x+dx*u-dz*out,base+y,z+dz*u+dx*out,w,h,d,color,yaw);
    }
    for(let floor=0;floor<count;floor++){
      const sill=floor*pitch;
      const entry=!floor&&door&&i===Math.floor(bays/2);
      const store=!floor&&market&&run.len>4&&!entry;
      const w=width*(store ? .90:.43);
      const lo=sill+pitch*(store ? .11:.225),hi=sill+pitch*(store ? .85:.816);
      const frame=store?0x263431:0xe4ddce;
      const end=entry?sill:lo;
      const mid=(end+hi)/2,h=hi-end;
      for(const sign of [-1,1])
        piece(sign*(w/2+.045),mid,.058,.095,h,.24,frame);
      piece(0,hi+.066,.085,w+.34,.143,.36,stone);
      if(entry){
        // Recessed double door with the atlas hardware visible between jambs.
        piece(0,hi+.24,.45,w+.61,.20,1.08,0x314343);
        piece(0,hi+.13,.95,w+.61,.047,.086,0xb59555);
        continue;
      }
      piece(0,lo-.055,.108,w+.29,.12,.39,stone);
      const lit=(seed+floor*5)%11<(store?7:3);
      glassBatch.add(x-dz*.071,base+mid,z+dx*.071,w,h,yaw,lit,.69+.10*((seed+floor)%5));
      piece(0,mid,.108,.046,h,.074,frame);
      piece(0,store?hi-h*.23:mid,.119,w,.054,.074,frame);
      if(store){
        // Project the shade out above the walk, leaving a clear entry gap.
        const fabric=[0x284c42,0x254152,0x783e33,0x293b37][(id+Math.floor(i/3))%4];
        piece(0,hi+.052,.66,width-.084,.129,1.37,fabric);
        piece(0,hi-.08,1.32,width-.084,.193,.09,fabric);
        piece(0,hi-.19,1.32,width-.084,.03,.094,0xead9b8);
        for(const sign of [-1,1])piece(sign*w*.26,mid,.104,.058,h,.085,frame);
      }else if(style===3){
        for(const sign of [-1,1])piece(sign*w*.75,mid,.05,w*.274,h+.07,.17,0x36483d);
      }
    }
  }
}

// Soft contact at wall bases keeps buildings grounded when the directional
// shadow map covers an entire district. The outer edge fades to zero alpha.
function footing(group){
  const p=[],c=[],indices=[];
  function edge({x,z,xx,zz,len}){
    const n=p.length/3;
    for(const [a,b] of [[x,z],[xx,zz]])for(const d of [-.035,.43,1.65]){
      const u=a-(zz-z)*d/len,v=b+(xx-x)*d/len;
      p.push(u,heightAt(u,v)+.212,v);
      c.push(.065,.056,.044,d<0 ? .51 : d<1 ? .23 : 0);
    }
    for(let i=n;i<n+2;i++)indices.push(i,i+1,i+3,i+3,i+1,i+4);
  }
  function draw(){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(c,4));
    geo.setIndex(indices);
    mesh(group,'Village · foundation contact',geo,
      new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false}),false);
  }
  return {edge,draw};
}

// Inferred service stacks sit on broad, nearly level roof facets. Position
// each stack at the incenter so its flashing fits within one measured face.
function serviceStacks(batch,coords,faces,base,axis){
  const used=[];
  const distance=(i,j)=>Math.hypot(coords[i]-coords[j],coords[i+1]-coords[j+1])*.1;
  for(let t=0;t<faces.length&&used.length<3;t+=3){
    const a=faces[t]*3,b=faces[t+1]*3,c=faces[t+2]*3;
    const high=Math.max(coords[a+2],coords[b+2],coords[c+2]);
    if(high-Math.min(coords[a+2],coords[b+2],coords[c+2])>4)continue;
    const u=distance(b,c),v=distance(c,a),w=distance(a,b),sum=u+v+w;
    const twiceArea=Math.abs((coords[b]-coords[a])*(coords[c+1]-coords[a+1])-
      (coords[c]-coords[a])*(coords[b+1]-coords[a+1]))*.01;
    if(!sum||twiceArea/sum<.92)continue;
    const weighted=k=>(u*coords[a+k]+v*coords[b+k]+w*coords[c+k])/(10*sum);
    const x=weighted(0),z=weighted(1),y=base+high*.1;
    if(used.some(([ox,oz])=>Math.hypot(x-ox,z-oz)<15))continue;
    used.push([x,z]);
    batch.add(x,y-.17,z,1.42,.49,1.1,0x393e3f,-axis);
    batch.add(x,y+.32,z,1.21,.72,.90,0x989185,-axis);
    batch.add(x,y+.71,z,1.31,.084,1,0x575954,-axis);
    for(let j=-2;j<=2;j++)batch.add(x-j*.16*Math.sin(axis),y+.764,z+j*.16*Math.cos(axis),1.16,.028,.066,0x999991,-axis);
  }
}

function buildings(group){
  const rp=[],ri=[],rc=[],wp=[],wi=[],wc=[],uv=[];
  const slate=[0x585a5b,0x4c5055,0x7c7972,0x616669,0x716d62];
  const trim=blocks(group),joinery=blocks(group),glassBatch=windowBatch(group),contact=footing(group);
  const roofUV=[];
  for(const [id,datum,,coords,triangles,rings,,tone] of survey.buildings){
    const base=datum/10,start=rp.length/3;
    const landmark=[459313,461448,461403].includes(id);
    const style=landmark?0:[0,1,0,3,2,1][id%6];
    const roof=new T.Color(slate[id%slate.length]);
    if(tone)roof.lerp(new T.Color().setRGB(...tone.map(c=>c/255),T.SRGBColorSpace),.68);
    if(id===461403)roof.set(0xede8d9);
    const outside=spans(coords,rings[0]);
    const axis=outside.reduce((a,b)=>a.len>b.len?a:b).angle;
    const co=Math.cos(axis),si=Math.sin(axis);
    for(let i=0;i<coords.length;i+=3){
      rp.push(coords[i]/10,base+coords[i+2]/10,coords[i+1]/10);
      rc.push(roof.r,roof.g,roof.b);
      roofUV.push((coords[i]*co+coords[i+1]*si)/40,(coords[i+1]*co-coords[i]*si)/40);
    }
    for(const t of triangles)ri.push(start+t);
    const eaves=rings[0].map(i=>coords[i*3+2]/10).sort((a,b)=>a-b);
    const eave=eaves[Math.floor(eaves.length*.25)];
    const floors=clamp(Math.round(eave/3.48),1,5),pitch=eave/floors;
    const market=[457521,457253,458172,457541,456576].includes(id);
    if(!landmark&&eave>6&&Math.hypot(coords[0]/10+321,coords[1]/10-170)<325)
      serviceStacks(trim,coords,triangles,base,axis);
    for(const [side,ring] of rings.entries()){
      const runs=side===0?outside:spans(coords,ring);
      const front=side===0&&!landmark?runs.reduce((best,r)=>!best||r.len>best.len?r:best,null):null;
      for(const run of runs){
        const bays=Math.max(1,Math.round(run.len/3.6));
        const door=run===front&&run.len>3&&eave>=2.4;
        const first=run.edges[0];
        const near=side===0&&(market||landmark||Math.hypot(first.x+321,first.z-170)<218);
        if(near)bayDetails(joinery,glassBatch,run,bays,base,pitch,floors,door,market,id,style);
        if(side===0)for(const edge of run.edges)contact.edge(edge);
        for(const {x,z,y,xx,zz,yy,len,start:s} of run.edges){
          const low=Math.min(-.4,heightAt(x,z)-base-.4,heightAt(xx,zz)-base-.4);
          const u=s*bays/run.len,v=(s+len)*bays/run.len;
          function panel(bottom,left,right,kind,first=u,last=v){
            if(left<=bottom&&right<=bottom)return;
            const n=wp.length/3,tile=style*courses.length+courses.indexOf(kind);
            const t=1-(tile+.982)/tiles,b=1-(tile+.018)/tiles;
            const a=(first-u)/(v-u),c=(last-u)/(v-u);
            const x1=x+a*(xx-x),z1=z+a*(zz-z),x2=x+c*(xx-x),z2=z+c*(zz-z);
            wp.push(x1,base+bottom,z1,x2,base+bottom,z2,x2,base+right,z2,x1,base+left,z1);
            wi.push(n,n+1,n+2,n,n+2,n+3);
            uv.push(first,t,last,t,last,b,first,b);
            const light=kind==='blank'&&bottom<0 ? .55 : 1;
            const top=kind==='blank' ? .94 : 1;
            const foot=bottom>0 ? .96 : bottom===0 ? .72 : .46;
            for(const k of [foot,foot,top,top])wc.push(light*k,light*k,light*k);
          }
          panel(low,0,0,'blank');
          const count=Math.min(floors,Math.floor((Math.min(y,yy)+.00001)/pitch));
          for(let floor=0;floor<count;floor++){
            const kind=run.len<1.65||pitch<2.15?'blank':!floor&&market&&run.len>4?'store':'window';
            const entry=Math.floor(bays/2);
            if(!floor&&door&&u<entry+1&&v>entry){
              // Only the centre bay contains a door, even on a long elevation.
              if(u<entry)panel(0,pitch,pitch,kind,u,entry);
              panel(0,pitch,pitch,'door',Math.max(u,entry),Math.min(v,entry+1));
              if(v>entry+1)panel(0,pitch,pitch,kind,entry+1,v);
            }else panel(floor*pitch,(floor+1)*pitch,(floor+1)*pitch,kind);
          }
          panel(count*pitch,y,yy,'blank');
          if(len>.1&&Math.hypot(x+280,z-150)<390){
            trim.beam(x,base+y,z,xx,base+yy,zz,.29,.22,stone);
            if((market||landmark)&&count>1)
              trim.beam(x,base+pitch,z,xx,base+pitch,zz,.26,.18,stone);
            if(near&&count){
              trim.beam(x,base+.26,z,xx,base+.26,zz,.31,.36,0x9a8b74);
              trim.beam(x,base+y-.19,z,xx,base+yy-.19,zz,.38,.148,0x6b655b);
            }
          }
        }
      }
    }
  }
  for(const [name,points,indices,colors,map] of [
    ['Village Center · surveyed roof relief',rp,ri,rc,slates()],
    ['Village Center · masonry and clapboard',wp,wi,wc,facade()]
  ]){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(points===wp?uv:roofUV,2));
    geo.setIndex(indices);geo.computeVertexNormals();
    mesh(group,name,geo,new T.MeshStandardMaterial({vertexColors:true,map,side:T.DoubleSide,roughness:.82}));
  }
  trim.draw('Limestone parapets and cornices');
  joinery.draw('Village · limestone reveals, storefronts and shades');
  glassBatch.draw();contact.draw();
}

function grove(group){
  const wind=group.userData.villageWind={value:0};
  const stations=[],close=[],mid=[],shade=[];
  // Index nearby pavement and stream samples once. Canopy maxima often
  // overhang a sidewalk or water. Move only their inferred stem locations.
  const occupied=new Map();
  const key=(x,z)=>Math.floor(x/20)*1000+Math.floor(z/20);
  function cover(x,z,r){
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const id=key(x,z)+i*1000+j;
      if(!occupied.has(id))occupied.set(id,[]);
      occupied.get(id).push([x,z,r*r]);
    }
  }
  for(const {points,radius} of plantingAxes)for(const [x,z] of points)cover(x,z,radius+.38);
  const channel=streamAxis;
  cover(-327.1,337.7,19.8);
  for(let d=0;d<17;d++)cover(-435.4-.68*d,131.5+.87*d,3.7);
  for(let i=1;i<channel.length;i++){
    const [x,z]=channel[i-1],[u,v]=channel[i],n=Math.ceil(Math.hypot(u-x,v-z));
    for(let j=0;j<=n;j++)cover(x+(u-x)*j/n,z+(v-z)*j/n,4.45);
  }
  function blocked(x,z){
    return occupied.get(key(x,z))?.some(([u,v,r2])=>(x-u)**2+(z-v)**2<r2);
  }
  // A vacant sidewalk edge can be the back wall of a store. Reject
  // candidate corrections inside (or touching) a surveyed footprint.
  const buildingsByCell=new Map();
  for(const [,,,coords,,rings] of survey.buildings){
    const ring=rings[0].map(i=>[coords[i*3]/10,coords[i*3+1]/10]);
    const xs=ring.map(v=>v[0]),zs=ring.map(v=>v[1]);
    const maxX=Math.max(...xs)+1,maxZ=Math.max(...zs)+1;
    for(let x=Math.min(...xs)-1;x<=maxX+20;x+=20){
      for(let z=Math.min(...zs)-1;z<=maxZ+20;z+=20){
        const k=key(x,z);
        if(!buildingsByCell.has(k))buildingsByCell.set(k,[]);
        buildingsByCell.get(k).push(ring);
      }
    }
  }
  function touchesBuilding(x,z){
    return buildingsByCell.get(key(x,z))?.some(ring=>{
      let inside=false;
      for(let j=0;j<ring.length;j++){
        const [u,v]=ring[j],[w,t]=ring[(j+1)%ring.length],dx=w-u,dz=t-v;
        if((v>z)!==(t>z)&&x<u+dx*(z-v)/dz)inside=!inside;
        const k=clamp(((x-u)*dx+(z-v)*dz)/(dx*dx+dz*dz||1),0,1);
        if((x-u-k*dx)**2+(z-v-k*dz)**2<.81)return true;
      }
      return inside;
    });
  }
  function verge(x,z){
    if(!blocked(x,z))return [x,z];
    for(let d=.65;d<=22;d+=.65)for(let j=0;j<16;j++){
      const a=j*2.4+x,u=x+Math.cos(a)*d,v=z+Math.sin(a)*d;
      if(v>=26&&v<=84&&Math.abs((u+222)*.908-(v-46)*.418)<4.2)continue;
      if(!blocked(u,v)&&!touchesBuilding(u,v))return [u,v];
    }
    return [x,z];
  }
  for(let i=0;i<survey.trees.length;i+=4){
    const x=survey.trees[i],z=survey.trees[i+1],h=survey.trees[i+3]/10;
    // A canopy peak may overhang the bridge. Keep the original survey
    // point, but anchor the inferred trunk clear of the walking surface.
    const offset=(x+222)*.908-(z-46)*.418;
    const shift=z>=26&&z<=84&&Math.abs(offset)<4.2?(offset<0?-4.2:4.2)-offset:0;
    const [ax,az]=verge(x+.908*shift,z-.418*shift);
    const place=[ax,heightAt(ax,az),az,h,survey.crownRadii[i/4]/10];
    if(Math.hypot(x+122,z-433)<84||Math.hypot(x+210,z-56)<40||Math.hypot(x+441,z-145)<40)
      close.push(place);
    else if((x>-490&&x<-170&&z>110&&z<350)||(x>-270&&x<-70&&z>-84&&z<130)||Math.hypot(x+122,z-433)<125)
      mid.push(place);
    else stations.push(place);
    if(x>-585&&x<80&&z>-180&&z<545)shade.push(place);
  }
  // Proposed roadside saplings fill the graded verge without obscuring entries.
  for(const [x,z] of [[-183,414],[-174,430],[-151,437],[-96,452],[-71,450],[-61,426],[-152,405],[-110,408],[-81,412]]){
    const h=5+Math.abs(x%5),place=[x,heightAt(x,z),z,h,.39*h];
    close.push(place);shade.push(place);
  }

  // Distant foliage uses two alternating tiers of inclined branch sprays,
  // with a cap for aerial views. Bent normals catch light around the crown.
  const leaves=new T.BufferGeometry(),pos=[],uvs=[],idx=[],light=[],normals=[];
  const normal=new T.Vector3();
  for(let i=0;i<7;i++){
    const angle=i*2.4,ca=Math.cos(angle),sa=Math.sin(angle),upper=i%2,cap=i===6;
    for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      const off=cap?.73*v:.36+v*(upper?-.26:.24);
      const x=u*ca*.77-sa*off,y=cap?.46+.11*v:.69*v+(upper?.29:-.24),z=u*sa*.77+ca*off;
      pos.push(x,y,z);
      normal.set(x,.68*y+.48,z).normalize();
      normals.push(normal.x,normal.y,normal.z);
      uvs.push(u*.242+.25,.25-v*.242);
      const t=.93+.31*y;
      light.push(t,t,t);
    }
    const j=i*4;idx.push(j,j+1,j+2,j,j+2,j+3);
  }
  leaves.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  leaves.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  leaves.setAttribute('color',new T.Float32BufferAttribute(light,3));
  leaves.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  leaves.setIndex(idx);
  const canopyMaterial=botanicalMaterial('oak',wind);
  canopyMaterial.alphaTest=.36;
  const woodMaterial=new T.MeshStandardMaterial({color:0x695039,roughness:.95});
  const trunk=new T.CylinderGeometry(.008,.018,.54,4,1,true);
  trunk.translate(0,.27,0);
  const batches=new Map();
  for(const s of stations){
    const key=Math.floor(s[0]/400)+','+Math.floor(s[2]/400);
    if(!batches.has(key))batches.set(key,[]);
    batches.get(key).push(s);
  }
  const o=new T.Object3D(),tint=new T.Color();
  // The campus leaf atlas is already deep green. Use linear tints so
  // individual crowns range from honey locust to cooler blue-green.
  const colors=[[1.76,1.39,.88],[1.38,1.44,1.36],[1.12,1.22,1.45],[1.94,1.55,.96],[1.04,1.06,1.02]];
  function leafTint(x,z){
    const k=Math.abs(Math.floor(x*27.1+z*11.17))%colors.length;
    return tint.fromArray(colors[k]).multiplyScalar(1+.16*Math.sin(x+z*3.7));
  }
  for(const batch of batches.values()){
    const m=new T.InstancedMesh(leaves,canopyMaterial,batch.length);
    const stems=new T.InstancedMesh(trunk,woodMaterial,batch.length);
    m.name='Canopy peaks · USGS 3DEP';stems.name='Village canopy trunks';
    batch.forEach(([x,y,z,h,r],i)=>{
      o.position.set(x,y-.3,z);o.scale.setScalar(h);o.updateMatrix();stems.setMatrixAt(i,o.matrix);
      o.rotation.y=x*1.37;
      o.position.set(x,y+h*.65,z);o.scale.set(1.24*r,.4*h,1.24*r);o.updateMatrix();m.setMatrixAt(i,o.matrix);
      m.setColorAt(i,leafTint(x,z));
    });
    m.castShadow=m.receiveShadow=true;group.add(m,stems);
  }
  const templates=speciesTemplates(),bark=barkMaterial();
  // The highest-detail stands are near entrances and under the bridge
  // camera. Beyond those, keep a branching trunk and a smaller crown mesh.
  const bySpecies=new Map();
  for(const list of [close,mid]){
    for(const item of list){
      const [x,,z,h,r]=item;
      const species=list===mid?'limeLite':r/h<.21?'conifer':r/h<.36?'lime':'oak';
      if(!bySpecies.has(species))bySpecies.set(species,[]);
      bySpecies.get(species).push(item);
    }
  }
  for(const [species,trees] of bySpecies){
    const {wood,leaves,crown}=templates[species];
    const stems=new T.InstancedMesh(wood,bark,trees.length);
    const foliage=new T.InstancedMesh(leaves,canopyMaterial,trees.length);
    trees.forEach(([x,y,z,h,r],i)=>{
      const spread=r/crown.radii.x;
      o.position.set(x,y-.05,z);o.scale.set(spread,h,spread);o.rotation.y=x*.828;o.updateMatrix();
      stems.setMatrixAt(i,o.matrix);foliage.setMatrixAt(i,o.matrix);foliage.setColorAt(i,leafTint(x,z));
    });
    for(const batch of [stems,foliage]){
      batch.name='Rose Run and Main Street planting';
      batch.castShadow=batch.receiveShadow=true;group.add(batch);
    }
  }
  // Soft contact darkening follows the slope independently of shadow-map
  // resolution. A short inner ring tucks the flare of each root into grade.
  const p=[],col=[],tri=[];
  for(const [x,,z,,r] of shade){
    const start=p.length/3;
    p.push(x,heightAt(x,z)+.024,z);col.push(.025,.04,.015,.49);
    for(let j=0;j<8;j++){
      const a=j*Math.PI/4,dx=Math.cos(a)*r,dz=Math.sin(a)*r;
      for(const s of [.27,1.12]){
        const xx=x+s*dx,zz=z+s*dz;
        p.push(xx,heightAt(xx,zz)+.024,zz);col.push(.025,.04,.015,s<1?.24:0);
      }
      const b=start+1+j*2,c=start+1+(j+1)%8*2;
      tri.push(start,c,b,b,c,b+1,b+1,c,c+1);
    }
  }
  const contact=new T.BufferGeometry();
  contact.setAttribute('position',new T.Float32BufferAttribute(p,3));
  contact.setAttribute('color',new T.Float32BufferAttribute(col,4));contact.setIndex(tri);
  const shadeMaterial=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false});
  mesh(group,'Village tree contact shade',contact,setSurfaceOffset(shadeMaterial,-.25,-1),false);
  roseRunBanks();
  // Planted banks along the walking approach. Low bent ribbons taper to
  // individual blades, with a taller shrub stratum in the sheltered pockets.
  function roseRunBanks(){
    const upright=new T.Vector3();
    let state=90213;
    const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
    const blades=[],bent=[],tones=[],faces=[];
    for(let j=0;j<13;j++){
      const a=j*2.4,dx=Math.cos(a),dz=Math.sin(a),s=random(),height=.55+random()*.5;
      const start=blades.length/3;
      for(const [y,w,r,t] of [[-.12,.043,.13,.25],[.58,.036,.25,.82],[1,0,.42,1.18]]){
        upright.set(dx*(1-y),.65+y,dz*(1-y)).normalize();
        for(const k of w?[-1,1]:[0]){
          blades.push(dx*r*s-dz*k*w,y*height,dz*r*s+dx*k*w);
          bent.push(upright.x,upright.y,upright.z);tones.push(t,t,t);
        }
      }
      for(const i of [0,1,2,1,3,2,2,3,4])faces.push(start+i);
    }
    const grass=new T.BufferGeometry();
    grass.setAttribute('position',new T.Float32BufferAttribute(blades,3));
    grass.setAttribute('normal',new T.Float32BufferAttribute(bent,3));
    grass.setAttribute('color',new T.Float32BufferAttribute(tones,3));grass.setIndex(faces);
    const edges=[];
    for(const [kind,line] of survey.lines){
      if(kind!=='trail')continue;
      for(let i=2;i<line.length;i+=2){
        const x=line[i-2]/10,z=line[i-1]/10,dx=line[i]/10-x,dz=line[i+1]/10-z;
        if(Math.abs(x+216)>92||Math.abs(z-55)>92)continue;
        edges.push([x,z,dx,dz,dx*dx+dz*dz||1]);
      }
    }
    const bushes=[],tufts=[];
    for(let i=0;i<155;i++){
      const z=31+random()*47,x=-222+(z-46)*.46+(i%2?-1:1)*(5.4+random()*11);
      const shrub=i%4===0;
      for(let j=0;j<(shrub?5:14);j++){
        const a=random()*6.28,d=random()*2.6;
        const u=x+Math.cos(a)*d,v=z+Math.sin(a)*d;
        if(Math.abs((u+222)*.908-(v-46)*.418)<4.1||blocked(u,v))continue;
        if(edges.some(([ex,ez,dx,dz,len])=>{
          const t=clamp(((u-ex)*dx+(v-ez)*dz)/len,0,1);
          return (u-ex-t*dx)**2+(v-ez-t*dz)**2<4.4;
        }))continue;
        (shrub?bushes:tufts).push([u,v,a,random()]);
      }
    }
    for(const items of [bushes,tufts]){
      const woody=items===bushes;
      const mat=botanicalMaterial(woody?'shrub':'sedge',wind);
      if(!woody)mat.map=null;
      const m=new T.InstancedMesh(woody?templates.shrub.leaves:grass,mat,items.length);
      items.forEach(([x,z,a,r],i)=>{
        const h=woody?.66+r*.82:.24+r*.48;
        o.position.set(x,heightAt(x,z)-.04,z);
        o.rotation.y=a;o.scale.setScalar(h);o.updateMatrix();m.setMatrixAt(i,o.matrix);
        if(woody)m.setColorAt(i,leafTint(x,z));
        else m.setColorAt(i,tint.setHSL(.19+r*.069,.29,.34+.11*Math.sin(x*3+z),'srgb'));
      });
      m.name=woody?'Rose Run · shrub layer':'Rose Run · tufted sedges';
      m.castShadow=woody;m.receiveShadow=true;group.add(m);
    }
  }
  for(const [x,,z] of [...close,...mid,...stations])cover(x,z,1.45);
  return (x,z)=>blocked(x,z)||touchesBuilding(x,z);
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
    const span=Math.hypot(1.26,1.26*.46);
    b.add(x,deckY-.04,z,5.8,.21,span,0x4c3a29,.431);
    for(let j=-2;j<=2;j++){
      b.add(x+j*.46*1.26/5,deckY+.1,z+j*1.26/5,5.8,.07,span/5-.012,
        [0xb69370,0xa88464,0xbd9d79,0xb08d6b][(i*5+j+2)%4],.431);
    }
    for(const sign of [-1,1]){
      const px=x+sign*2.5,pz=z-sign*1.15;
      b.add(px,deckY+1.13,pz,.11,.09,span,0x41464a,.431);
      b.add(px,deckY+1.2,pz,.15,.055,span,wood,.431);
      for(const dy of [.31,.52,.73,.94])b.add(px,deckY+dy,pz,.023,.023,span,0x647680,.431);
      b.add(px,deckY-.22,pz,.27,.32,span,0x45483e,.431);
      if(i%5===0){
        const ground=heightAt(px,pz)-.45;
        b.add(px,(ground+deckY)/2,pz,.47,deckY-ground,.47,0x66523e,.431);
      }
      b.add(x+sign*2.5,deckY+.6,z-sign*1.15,.085,1.18,.085,0x41464a,.431);
    }
  }
  // Return to grade on both banks, with a shallow timber ramp.
  for(const sign of [-1,1]){
    const z=sign<0?45.37:78.13,x=-222+(z-46)*.46;
    const end=z+sign*(sign<0?19:6),ex=-222+(end-46)*.46;
    b.beam(x,deckY,z,ex,heightAt(ex,end),end,5.8,.27,0xad896a);
  }
  b.draw('Market Square library · Hinson Amphitheater · Rose Run crossing');
}

export function createNewAlbany(invalidate=()=>{}){
  const group=new T.Group();group.name='New Albany, Ohio · Village Center';
  landscape(group,invalidate);buildings(group);landmarks(group);
  const occupied=grove(group);
  addStreets(group,heightAt,survey);
  const channel=waterfront(group,heightAt);
  const {parking,fixtures}=publicRealm(group,heightAt,blocks,occupied,plantingAxes);
  const parked=addParkedCars(group,parking);
  // Preserve the skyline at all ranges. Retire features smaller than
  // a pixel on approach to the overhead views.
  const smallParts=['Village · limestone reveals, storefronts and shades',
    'Village · sash glass','Village · occupied rooms','Rose Run · tufted sedges',
    'Rose Run · shrub layer'].map(name=>group.getObjectByName(name)).filter(Boolean);
  const trim=parked.children.filter(m=>m.name==='Rolling tyres'||m.name==='Trim and accessories');
  const move=addLife(group,heightAt,roadRoutes,walkRoutes);
  const local=new T.Vector3();
  let lastTime=-1,lastPhase,usedCamera=false;
  const previousRotation=new T.Quaternion(),projection=new T.Matrix4();
  const localClip=new T.Matrix4(),frustum=new T.Frustum();
  const previous=new T.Vector3(Infinity,0,0);
  function update(t,position,phase,camera){
    // A stationary reduced-motion view keeps its GPU buffers unchanged.
    if(t===lastTime&&phase===lastPhase&&position.equals(previous)&&usedCamera===!!camera&&
      (!camera||(camera.quaternion.equals(previousRotation)&&camera.projectionMatrix.equals(projection))))return;
    usedCamera=!!camera;
    if(camera){
      previousRotation.copy(camera.quaternion);
      projection.copy(camera.projectionMatrix);
      camera.updateMatrixWorld();
      group.updateMatrix();
      localClip.multiplyMatrices(projection,camera.matrixWorldInverse).multiply(group.matrix);
      frustum.setFromProjectionMatrix(localClip,camera.coordinateSystem,camera.reversedDepth);
    }
    lastTime=t;lastPhase=phase;previous.copy(position);
    local.copy(position).sub(group.position);
    for(const layer of smallParts)layer.visible=local.y<(layer.visible?192:178);
    const lotDistance=Math.hypot(local.x+328,local.z-165);
    for(const layer of trim)layer.visible=local.y<(layer.visible?120:110)||lotDistance<(layer.visible?240:220);
    move(t,local,camera?frustum:null);
    channel.value=t;
    fixtures.material.emissiveIntensity=phase==='dusk'?2.7:phase==='dawn'?.84:.03;
    if(group.userData.villageWind)group.userData.villageWind.value=t;
  }
  return {group,update,heightAt,lots:homes.map(([x,z,rotation])=>({x,z,rotation})),
    buildings:survey.buildings.length,canopy:survey.trees.length/4,datum:survey.datum};
}
