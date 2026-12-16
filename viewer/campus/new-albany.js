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

function buildings(group){
  const rp=[],ri=[],rc=[],wp=[],wi=[],wc=[],uv=[];
  const slate=[0x585a5b,0x4c5055,0x7c7972,0x616669,0x716d62];
  const trim=blocks(group);
  for(const [id,datum,,coords,triangles,rings,,tone] of survey.buildings){
    const base=datum/10,start=rp.length/3;
    const landmark=[459313,461448,461403].includes(id);
    const style=landmark?0:[0,1,0,3,2,1][id%6];
    const roof=new T.Color(slate[id%slate.length]);
    if(tone)roof.lerp(new T.Color().setRGB(...tone.map(c=>c/255),T.SRGBColorSpace),.68);
    if(id===461403)roof.set(0xdcd8c8);
    for(let i=0;i<coords.length;i+=3){
      rp.push(coords[i]/10,base+coords[i+2]/10,coords[i+1]/10);
      rc.push(roof.r,roof.g,roof.b);
    }
    for(const t of triangles)ri.push(start+t);
    const eaves=rings[0].map(i=>coords[i*3+2]/10).sort((a,b)=>a-b);
    const eave=eaves[Math.floor(eaves.length*.25)];
    const floors=clamp(Math.round(eave/3.48),1,5),pitch=eave/floors;
    const market=[457521,457253,458172,457541,456576].includes(id);
    for(const [side,ring] of rings.entries()){
      const runs=spans(coords,ring);
      const front=side===0&&!landmark?runs.reduce((best,r)=>!best||r.len>best.len?r:best,null):null;
      for(const run of runs){
        const bays=Math.max(1,Math.round(run.len/3.6));
        const door=run===front&&run.len>3&&eave>=2.4;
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
            for(let j=0;j<4;j++)wc.push(light,light,light);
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
            if(market&&run.len>4&&count){
              trim.beam(x,base+pitch*.78,z,xx,base+pitch*.78,zz,1.65,.16,0x264440);
              trim.beam(x,base+pitch*.72,z,xx,base+pitch*.72,zz,1.69,.18,0x1f3939);
            }
          }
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
    if(points===wp)geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geo.setIndex(indices);geo.computeVertexNormals();
    mesh(group,name,geo,new T.MeshStandardMaterial({vertexColors:true,map,side:T.DoubleSide,roughness:.82}));
  }
  trim.draw('Limestone parapets and cornices');
}

function grove(group){
  const stations=[],close=[];
  for(let i=0;i<survey.trees.length;i+=4){
    const x=survey.trees[i],z=survey.trees[i+1],h=survey.trees[i+3]/10;
    // A canopy peak may overhang the bridge. Keep the original survey
    // point, but anchor the inferred trunk clear of the walking surface.
    const offset=(x+222)*.908-(z-46)*.418;
    const shift=z>=45&&z<=79&&Math.abs(offset)<4.2?(offset<0?-4.2:4.2)-offset:0;
    const ax=x+.908*shift,az=z-.418*shift;
    const place=[ax,heightAt(ax,az),az,h,survey.crownRadii[i/4]/10];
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
    batch.forEach(([x,y,z,h,r],i)=>{
      o.position.set(x,y-.3,z);o.scale.setScalar(h);o.updateMatrix();stems.setMatrixAt(i,o.matrix);
      o.rotation.y=x*1.37;
      o.position.set(x,y+h*.65,z);o.scale.set(1.55*r,.44*h,1.55*r);o.updateMatrix();m.setMatrixAt(i,o.matrix);
      m.setColorAt(i,tint.setHSL(.17+.13*Math.sin(x),.25,.83+.08*Math.sin(z),'srgb'));
    });
    m.castShadow=m.receiveShadow=true;group.add(m,stems);
  }
  const {wood:twigs,leaves:crown}=speciesTemplates().oakLite;
  for(const [geo,mat] of [[twigs,barkMaterial()],[crown,botanicalMaterial('oak')]]){
    const m=new T.InstancedMesh(geo,mat,close.length);m.name='Rose Run and Main Street planting';
    close.forEach(([x,y,z,h,r=.4*h],i)=>{
      o.position.set(x,y-.16,z);o.scale.set(r/.4,h,r/.4);o.rotation.y=x*.828;o.updateMatrix();m.setMatrixAt(i,o.matrix);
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
  landscape(group,invalidate);buildings(group);grove(group);landmarks(group);
  return {group,heightAt,lots:homes.map(([x,z,rotation])=>({x,z,rotation})),
    buildings:survey.buildings.length,canopy:survey.trees.length/4,datum:survey.datum};
}
