import * as T from 'three';
import {Batch,cylinder,ring,line,materials} from './geometry.js';

import {roofTree,occupiedBays} from './facade-craft.js';
import {architecturalGlass,occupancyVariance} from './arch-materials.js';

// Individual CF infographics govern these twelve compositions. The dusk
// cutaways read as graphite frames, protruding floor bands with lit gold
// edges, recessed clear glass and warmly lit rooms; every part below is real
// geometry (no reference art on meshes) and stays inside its canonical site.

// Neutral low-opacity architectural glass keeps occupied slabs and furnishings
// legible in both Three.js and glTF/Blender instead of stacking dark tinted walls.
const referenceGlazing=materials.glazing.clone();
referenceGlazing.name='reference-clear-architectural-glazing';
referenceGlazing.color.set(0xb7cbd3);referenceGlazing.opacity=.22;
referenceGlazing.metalness=.06;referenceGlazing.roughness=.06;referenceGlazing.envMapIntensity=1.1;
// Room back walls and ceilings washed by interior luminaires. Its emission
// follows the shared dusk switch (see syncInteriorLight) instead of glowing
// at full strength in daylight.
const litInterior=new T.MeshStandardMaterial({name:'reference-lit-interior-wash',color:0xc3b8a6,roughness:.82,metalness:0,emissive:0xffd2a6,emissiveIntensity:.22,side:T.DoubleSide});
const floorFinish=new T.MeshStandardMaterial({name:'reference-warm-oak-floor',color:0x9b7852,roughness:.58,metalness:0});
const sprintTrack=new T.MeshStandardMaterial({name:'reference-blue-sprint-track',color:0x2c63ae,roughness:.86});
const turf=new T.MeshStandardMaterial({name:'reference-performance-turf',color:0x3f8b37,roughness:.95});
const serviceDeck=new T.MeshStandardMaterial({name:'reference-teal-battery-deck',color:0x1f6d6e,roughness:.58,metalness:.12});
architecturalGlass(referenceGlazing);occupancyVariance(litInterior);
function syncInteriorLight(){const k=Math.max(0,Math.min(1,(materials.warm.emissiveIntensity-.12)/1.38));litInterior.emissiveIntensity=.07+.27*k;}

function outline(w,d,r){
 const pts=[];r=Math.min(r,w*.4,d*.4);
 for(const [x,z,a] of [[w/2-r,d/2-r,0],[-w/2+r,d/2-r,Math.PI/2],[-w/2+r,-d/2+r,Math.PI],[w/2-r,-d/2+r,Math.PI*1.5]])
  for(let i=0;i<=6;i++)pts.push([x+Math.cos(a+i*Math.PI/12)*r,z+Math.sin(a+i*Math.PI/12)*r]);
 return pts;
}
const cornerRadius=(w,d,r)=>Math.min(r,w*.4,d*.4);
function slab(b,mat,x,y,z,w,d,depth=.35,r=2){
 const pts=outline(w,d,r),shape=new T.Shape();pts.forEach(([px,pz],i)=>i?shape.lineTo(px,pz):shape.moveTo(px,pz));shape.closePath();
 const g=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:1});g.rotateX(-Math.PI/2);b.add(g,mat,x,y,z);g.dispose();
}
// Visit each perimeter segment of a convex local outline with its outward normal.
function edges(points,x,z,fn){
 for(let j=0;j<points.length;j++){
  const a=points[j],c=points[(j+1)%points.length],dx=c[0]-a[0],dz=c[1]-a[1],len=Math.hypot(dx,dz);
  if(len<.02)continue;
  const mx=x+(a[0]+c[0])/2,mz=z+(a[1]+c[1])/2;let nx=dz/len,nz=-dx/len;
  if(nx*(mx-x)+nz*(mz-z)<0){nx=-nx;nz=-nz;}
  fn({ax:x+a[0],az:z+a[1],mx,mz,nx,nz,len,tx:dx/len,tz:dz/len,rot:-Math.atan2(dz,dx)});
 }
}
// Annular sector (curved fascia, sign or canopy edge) extruded vertically.
function sector(b,mat,cx,cz,r0,r1,a0,a1,y,h,steps=16){
 const shape=new T.Shape();
 for(let i=0;i<=steps;i++){const a=a0+(a1-a0)*i/steps;const p=[Math.cos(a)*r1,-Math.sin(a)*r1];i?shape.lineTo(...p):shape.moveTo(...p);}
 for(let i=steps;i>=0;i--){const a=a0+(a1-a0)*i/steps;shape.lineTo(Math.cos(a)*r0,-Math.sin(a)*r0);}
 shape.closePath();
 const g=new T.ExtrudeGeometry(shape,{depth:h,bevelEnabled:false,curveSegments:1});g.rotateX(-Math.PI/2);b.add(g,mat,cx,y,cz);g.dispose();
}

// Occupied wing: floor plates, recessed clear glass between protruding
// graphite floor bands, graphite mullions (optionally bronze fins), lit gold
// band edges, ceiling light lines and a warm-lit interior room liner.
function wing(b,x,z,w,d,h,levels=2,{base=0,r=2,skin='dark',deck='dark',roof=true,fins=false,facade=true,trim='warm',mullion=1.55,liner:hasLiner=true,core=true,piers=0,band=.8,planters=true}={}){
 const p=outline(w,d,r),fh=h/levels,er=cornerRadius(w,d,r);
 (b.occupiedWings ||= []).push({x,z,w,d,h,levels,base,r});
 // Occupied central support core, embedded into the floor and roof decks.
 if(core)b.box(skin,x,base+.15+h*.5,z-d*.16,w*.18,h-.2,d*.35);
 const inset=Math.min(6.5,Math.max(1.1,Math.min(w,d)*.28));
 const liner=hasLiner&&w-2*inset>1.5&&d-2*inset>1.5?outline(w-2*inset,d-2*inset,Math.max(.3,er-inset)):null;
 for(let floor=0;floor<levels;floor++){
  const y=base+floor*fh,raised=floor===0&&base>0;
  slab(b,floorFinish,x,y+(raised?.12:0),z,w-.2,d-.2,raised?.5:.3,Math.max(.3,er-.1));
  const bandLo=floor===0?y+(raised?.05:0):y-band*.44,bandHi=y+(raised?Math.max(.7,band*.56):band*.56),glassHi=y+fh-.35,glassMid=(bandHi+glassHi)/2,glassH=glassHi-bandHi;
  if(facade)edges(p,x,z,e=>{
   b.box(skin,e.mx+e.nx*.1,(bandLo+bandHi)/2,e.mz+e.nz*.1,e.len+.04,bandHi-bandLo,.5,e.rot);
   if(floor>0)b.box(trim,e.mx+e.nx*.345,bandLo+.09,e.mz+e.nz*.345,e.len+.04,.06,.06,e.rot);
   b.pane(referenceGlazing,e.mx-e.nx*.25,glassMid,e.mz-e.nz*.25,e.len+.02,glassH,e.rot);
   const m=e.len<1.2?1:Math.max(1,Math.round(e.len/mullion));
   for(let k=0;k<m;k++){
    const px=e.ax+e.tx*e.len*k/m,pz=e.az+e.tz*e.len*k/m;
    b.box('dark',px-e.nx*.1,glassMid,pz-e.nz*.1,.09,glassH,.34,e.rot);
    if(fins&&k%2===0)b.box('dark',px+e.nx*.34,glassMid,pz+e.nz*.34,.1,glassH,.5,e.rot);
   }
  });
  // Linear ceiling luminaires parallel to the glass.
  // Open-roofed halls have no ceiling on their top storey, so no luminaires there.
  if(roof||floor<levels-1)edges(p,x,z,e=>{if(e.len>3&&inset>2.4)for(const o of inset>4.5?[1.3,3.5]:[1.3])b.box('warm',e.mx-e.nx*o,y+fh-.1,e.mz-e.nz*o,e.len*.84,.04,.16,e.rot);});
  // Recessed rooms alternate with graphite-lined reveals, allowing glimpses of
  // the service core beyond the occupied perimeter. Keep corner bays intact.
  if(liner)edges(liner,x,z,e=>{
   const n=Math.max(1,Math.floor(e.len/6.3)),bay=e.len/n;
   for(let k=0;k<n;k++){
    const px=e.ax+e.tx*bay*(k+.5),pz=e.az+e.tz*bay*(k+.5);
    const open=n>1&&(k+floor)%3===1;
    if(open){
     for(const side of [-1,1]){
      const at=side*(bay/2-.09);
      b.box('dark',px+at*e.tx,y+fh*.5,pz+at*e.tz,.17,fh-.58,.70,e.rot);
     }
     b.box('warm',px,y+fh-.72,pz,bay-.3,.095,.25,e.rot);
    }else b.pane(litInterior,px,y+.3+(fh-.34)/2,pz,bay,fh-.34,e.rot);
   }
  });
 }
 if(piers)edges(p,x,z,e=>{
  if(e.len<piers*1.5)return;
  const n=Math.round(e.len/piers);
  for(let k=1;k<n;k++){const px=e.ax+e.tx*e.len*k/n,pz=e.az+e.tz*e.len*k/n;b.box(skin,px+e.nx*.25,base+h/2+.3,pz+e.nz*.25,.8,h+.6,.9,e.rot);}
 });
 if(roof){
  const top=base+h;
  slab(b,deck,x,top,z,w-.1,d-.1,.4,er);
  slab(b,'night',x,top+.42,z,w-1.3,d-1.3,.06,Math.max(.3,er-.65));
  edges(p,x,z,e=>{
   // Roof fascia and parapet with a steel coping and lit soffit edge.
   b.box(skin,e.mx+e.nx*.1,top+.375,e.mz+e.nz*.1,e.len+.04,1.45,.5,e.rot);
   b.box('steel',e.mx+e.nx*.12,top+1.14,e.mz+e.nz*.12,e.len+.06,.08,.62,e.rot);
   b.box(trim,e.mx+e.nx*.345,top-.26,e.mz+e.nz*.345,e.len+.04,.06,.06,e.rot);
  });
  // Occupied roofs carry stone-edged planters, never a green slab.
  if(planters&&w>14&&d>12)for(const side of [-1,1])planter(b,x+side*w*.24,top+.5,z-d*.32,w*.20,1.25);
 }
 return {x,z,w,d,h,base,top:base+h+.48};
}
const roofTop=(base,h)=>base+h+.48;

// Glazed entrance: stone apron, cantilevered canopy with lit soffit, doors.
function entry(b,x,z,w=7){
 slab(b,'stone',x,.03,z,w+2,3,.18,.7);
 b.box('dark',x,3.45,z-.1,w,.32,2.9);b.box('steel',x,3.63,z-.1,w+.1,.06,2.98);
 b.box('warm',x,3.26,z+.2,w*.84,.04,.12);b.box('gold',x,3.45,z+1.37,w,.06,.06);
 for(const side of [-1,1]){b.box(referenceGlazing,x+side*w*.23,1.6,z-1.2,w*.44,3.1,.04);b.box('dark',x+side*w*.46,1.6,z-1.2,.12,3.2,.16);b.box('steel',x+side*.13,1.35,z-1.1,.04,.7,.05);}
}
function solar(b,x,y,z,w,d){
 for(let a=-w*.5;a<w*.5-2.9;a+=3.2)for(let c=-d*.5;c<d*.5-1.9;c+=2.2){b.box('solar',x+a+1.45,y,z+c+.95,2.9,.13,1.9);b.box('steel',x+a+1.45,y+.075,z+c+.95,.035,.03,1.9);}
 // Low steel racking rails carry the modules above the membrane.
 for(let a=-w*.5;a<w*.5-2.9;a+=6.4)b.box('steel',x+a+1.45,y-.2,z,.08,.36,d*.96);
}
function pergola(b,x,y,z,w,d){
 for(const side of [-1,1])for(const end of [-1,1])cylinder(b,'steel',x+side*w*.45,y+1.5,z+end*d*.45,.1,3,.1,8);
 for(let q=-w*.5;q<=w*.5;q+=.9)b.box('copper',x+q,y+3,z,.13,.22,d);
}
function planter(b,x,y,z,w,d){slab(b,'dark',x,y,z,w,d,.65,.6);slab(b,'leaf',x,y+.66,z,w-.3,d-.3,.2,.4);for(let xx=-w*.3;xx<=w*.3;xx+=2.4)roofTree(b,x+xx,y+.86,z,Math.min(.85,d*.5));}
function screen(b,x,y,z,w,h){b.box('dark',x,y,z,w,h,.2);b.box('blueGlass',x,y,z+.115,w-.2,h-.2,.025);for(let q=-w*.4;q<w*.4;q+=w*.12)b.box('cyan',x+q,y-h*.1,z+.16,.07,h*.45,.01);}
function auditorium(b,x,y,z,w,d,includeScreen=true){
 for(let row=0;row<6;row++){
  // Stepped risers carry the seat rows; seats never float above the floor.
  b.box('dark',x,y+row*.35+.175,z+row*d/7,w*.9,row*.35+.35,d/7);
  for(let seat=0;seat<9;seat++){
   const px=x+(seat-4)*w/10,pz=z+row*d/7;
   b.box('civic',px,y+row*.35+.48,pz,w/12,.18,.7);b.box('copper',px,y+row*.35+.92,pz+.36,w/12,.86,.10);
  }
 }
 if(includeScreen)screen(b,x,y+3,z-1,w*.8,4);
}
function terrace(b,x,y,z,w,d){
 slab(b,'stone',x,y,z,w,d,.32,2);
 for(const side of [-1,1]){
  b.box(referenceGlazing,x,y+.95,z+side*d*.5,w,1.25,.05);
  b.box('copper',x,y+1.61,z+side*d*.5,w,.07,.075);
  b.box(referenceGlazing,x+side*w*.5,y+.95,z,.05,1.25,d);
  b.box('copper',x+side*w*.5,y+1.61,z,.075,.07,d);
  for(let q=-w*.45;q<w*.46;q+=3)b.box('steel',x+q,y+.97,z+side*d*.5,.055,1.3,.07);
 }
 for(let q=-w*.35;q<=w*.35;q+=6)planter(b,x+q,y+.33,z+d*.28,3,1.4);
}
// Graphite identity panel with steel reveals, a gold emblem ring and an
// anchored nameplate (the lettering is added by buildings.js).
function signPanel(b,root,{x,y,z,w,h,depth=.7,yaw=0,text,emblem=true,mat='dark'}){
 b.box(mat,x,y,z,w,h,depth,yaw);
 const nx=Math.sin(yaw),nz=Math.cos(yaw),tx=Math.cos(yaw),tz=-Math.sin(yaw),f=depth/2;
 for(const s of [-1,1])b.box('steel',x+tx*s*w/2,y,z+tz*s*w/2,.14,h+.12,depth+.12,yaw);
 b.box('gold',x+nx*(f+.04),y-h/2+.3,z+nz*(f+.04),w*.86,.07,.07,yaw);
 if(emblem){const r=Math.min(w,h)*.13,g=new T.TorusGeometry(r,Math.max(.06,r*.08),8,48);b.add(g,'gold',x+nx*(f+.05),y+h*.22,z+nz*(f+.05),1,1,1,yaw);g.dispose();}
 if(text&&root)root.userData.signAnchor={text,width:w*.84,height:Math.min(h*.14,w*.15),position:[x+nx*(f+.07),y-h*.12,z+nz*(f+.07)],yaw};
}
// Curved identity panel on a rounded building corner.
function curvedSign(b,root,{cx,cz,radius,a0,a1,y,h,text}){
 sector(b,'dark',cx,cz,radius,radius+.55,a0,a1,y,h,18);
 sector(b,'gold',cx,cz,radius+.5,radius+.62,a0,a1,y+.25,.07,18);
 sector(b,'steel',cx,cz,radius-.02,radius+.64,a0,a1,y+h,.1,18);
 const a=(a0+a1)/2,px=cx+Math.cos(a)*(radius+.62),pz=cz+Math.sin(a)*(radius+.62),yaw=Math.atan2(Math.cos(a),Math.sin(a));
 const r=Math.min(h*.14,1.6),g=new T.TorusGeometry(r,r*.08,8,48);b.add(g,'gold',px,y+h*.72,pz,1,1,1,yaw);g.dispose();
 if(text)root.userData.signAnchor={text,width:radius*(a1-a0)*.72,height:Math.min(h*.16,2.2),position:[px+Math.cos(a)*.08,y+h*.38,pz+Math.sin(a)*.08],yaw};
}
// A folded fascia in elevation, also used to model the three-dimensional
// emblems. The vertices are in the local XY plane of the front of the wall.
function relief(b,mat,x,y,z,points,depth=.16){
 const shape=new T.Shape(points.map(([u,v])=>new T.Vector2(u,v)));
 const g=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false});
 b.add(g,mat,x,y,z);g.dispose();
}

function tallPole(b,x,z,h){cylinder(b,'steel',x,h/2,z,.12,h,.09,8);b.box('dark',x,h+.1,z,.9,.22,.45);b.box('warm',x,h-.02,z,.7,.03,.3);}

// Fine equipment is generated from each actual wing footprint/floor elevation,
// never scattered on a campus-wide grid or beyond a building's own room envelope.
function taskChair(b,x,y,z){
 slab(b,'dark',x,y+.44,z,.60,.58,.13,.16);
 b.box('dark',x,y+.82,z+.24,.61,.63,.09);
 cylinder(b,'steel',x,y+.23,z,.045,.44,.045,8);
 for(let i=0;i<5;i++){const a=i*Math.PI*2/5,dx=Math.cos(a)*.28,dz=Math.sin(a)*.28;line(b,'steel',[[x,y+.10,z],[x+dx,y+.06,z+dz]],.025);cylinder(b,'dark',x+dx,y+.04,z+dz,.055,.055,.055,6);}
 for(const dx of [-.33,.33])b.box('steel',x+dx,y+.67,z,.035,.035,.34);
}
function desk(b,x,y,z,width=2){
 slab(b,'stone',x,y+.76,z,width,.94,.075,.10);
 for(const dx of [-width*.4,width*.4]){b.box('steel',x+dx,y+.38,z,.06,.75,.65);}
 taskChair(b,x,y,z+.95);
}
function monitor(b,x,y,z,width=.75){
 b.box('dark',x,y+.12,z,.34,.035,.22);b.box('steel',x,y+.29,z,.035,.30,.035);
 screen(b,x,y+.52,z,width,.45);
 b.box('dark',x,y+.05,z+.40,width*.85,.025,.20);
}
function cabinet(b,x,y,z,w=1.2,h=1.6){
 b.box('steel',x,y+h*.5,z,w,h,.6);
 for(let j=0;j<4;j++){b.box('white',x,y+.17+j*(h-.2)/4,z+.315,w-.07,(h-.2)/4-.04,.045);b.box('dark',x,y+.17+j*(h-.2)/4,z+.35,w*.32,.025,.025);}
 for(const dx of [-w*.35,w*.35])cylinder(b,'dark',x+dx,y+.07,z,.065,.13,.065,6);
}
function clinicalBed(b,x,y,z){
 slab(b,'white',x,y+.65,z,1.0,2.2,.18,.20);slab(b,'civic',x,y+.84,z,1.0,2.0,.12,.17);
 slab(b,'white',x,y+.97,z-.65,.75,.46,.10,.13);
 for(const dx of [-.4,.4])for(const dz of [-.78,.78]){b.box('steel',x+dx,y+.33,z+dz,.06,.65,.06);cylinder(b,'dark',x+dx,y+.07,z+dz,.085,.12,.085,8);}
}
function occupiedDetails(b,wing,id,floor,index){
 const {x,z,w,d,base,h,levels}=wing,y=base+floor*h/levels+(floor===0&&base>0?.62:.32);
 occupiedBays(b,outline(w,d,wing.r).map(([px,pz])=>[x+px,z+pz]),y,h/levels-.32);
 // Small rooftop booths deliberately receive one compact work setting only.
 if(w<8||d<10){if(w>3.5&&d>3.5){const zz=z+d*.26;desk(b,x,y,zz,.95);monitor(b,x,y+.8,zz-.2,.50);}return;}
 if(id===13&&w>20&&d>18&&base>0){ // dense analysis benches in the upper research pavilion
  for(let xx=x-w*.34;xx<=x+w*.35;xx+=5.2)for(let zz=z-d*.27;zz<=z+d*.16;zz+=5.4){
   desk(b,xx,y,zz,2.6);monitor(b,xx+.65,y+.8,zz-.2);
   b.box('white',xx-.65,y+1.1,zz,.64,.54,.60);screen(b,xx-.65,y+1.13,zz+.31,.42,.30);
   for(let vial=0;vial<4;vial++)cylinder(b,'blueGlass',xx-.25+vial*.15,y+.91,zz+.32,.04,.22,.04,8);
  }
 }
 const n=Math.min(4,Math.max(1,Math.floor((w-8)/8)));
 for(let k=0;k<n;k++){
  const px=x+(k-(n-1)/2)*Math.min(7.4,(w-8)/n),pz=z+d*.5-4.0;
  // Front glazing is the clearest source cutaway correspondence. These items
  // stay a full four metres behind it, inside rounded facade corner transitions.
  const mode=(floor+k+index)%3;
  if(id===13){
   if(mode===0){clinicalBed(b,px,y,pz);cabinet(b,px+1.6,y,pz,1.1,1.1);monitor(b,px+1.6,y+1.12,pz-.15);}
   else {desk(b,px,y,pz,2.5);b.box('white',px-.6,y+1.12,pz-.10,.75,.55,.65);screen(b,px-.6,y+1.16,pz+.24,.44,.28);for(let i=0;i<4;i++)cylinder(b,'blueGlass',px+.2+i*.18,y+.94,pz,.045,.26,.045,8);monitor(b,px+.65,y+.8,pz-.18);}
  }else if(id===14){
   slab(b,'copper',px,y+.7,pz,1.6,.85,.09,.28);taskChair(b,px-.95,y,pz);taskChair(b,px+.95,y,pz);
   b.box('dark',px,y+.92,pz,.13,.18,.12);cylinder(b,'steel',px,y+.82,pz,.025,.2,.025,8);
   b.box('civic',px-1.65,y+1.10,pz-.5,.10,2.1,2.2);b.box('civic',px,y+1.1,pz-1.6,3.4,2.1,.10);
   screen(b,px,y+1.4,pz-1.43,1.0,.6);
  }else if(id===15){
   if(mode===1)clinicalBed(b,px,y,pz);
   else {b.box('dark',px,y+.24,pz,1.05,.20,2.0);for(const dx of [-.45,.45])line(b,'steel',[[px+dx,y+.3,pz-.7],[px+dx,y+1.25,pz-.7],[px+dx,y+1.15,pz+.15]],.04);screen(b,px,y+1.25,pz-.67,.68,.4);}
   cabinet(b,px+1.45,y,pz-.65,.8,1.3);
  }else if(id===16||id===17){
   desk(b,px,y,pz,2.6);
   b.box('dark',px-.65,y+1.13,pz,.8,.66,.65);b.box(referenceGlazing,px-.65,y+1.14,pz+.355,.65,.50,.035);
   b.box('steel',px-.65,y+1.49,pz,.62,.07,.52);cylinder(b,'copper',px-.65,y+1.12,pz,.13,.25,.13,10);
   monitor(b,px+.66,y+.8,pz-.2);cabinet(b,px+1.85,y,pz,1,1.1);
   if(id===17)for(let i=0;i<3;i++)b.box(i%2?'copper':'stone',px+.35+i*.23,y+.86,pz+.25,.18,.09,.20);
  }else if(id===18){
   desk(b,px,y,pz,2.2);monitor(b,px,y+.8,pz-.2);
   for(let row=0;row<2;row++)for(let col=0;col<2;col++){const xx=px+1.45+col*.65,yy=y+.26+row*.53;b.box('dark',xx,yy,pz,.60,.49,.74);b.box('steel',xx,yy,pz+.39,.23,.04,.025);for(const dx of [-.25,.25])b.box('steel',xx+dx,yy,pz+.39,.04,.42,.035);}
  }else if(id===19){
   desk(b,px,y,pz,2.4);monitor(b,px-.55,y+.8,pz-.2);cabinet(b,px+1.8,y,pz,1.1,2.1);
   for(let i=0;i<5;i++)b.box(i%2?'copper':'dark',px+.12+i*.15,y+1.0,pz-.15,.11,.40,.27);
   b.box('stone',px+.55,y+.87,pz+.25,.57,.025,.38);
  }else if(id===20||id===24){
   desk(b,px,y,pz,2.65);for(const dx of [-.8,0,.8])monitor(b,px+dx,y+.8,pz-.2,.68);
   cabinet(b,px+1.9,y,pz-.84,.72,2.0);for(let j=0;j<5;j++)b.box('cyan',px+1.9,y+.35+j*.31,pz-.50,.04,.04,.01);
  }else if(id===21){
   cabinet(b,px,y,pz,1.1,2.0);screen(b,px,y+1.45,pz+.35,.72,.5);
   for(let i=0;i<3;i++)cylinder(b,'steel',px+1.2+i*.42,y+.65,pz,.13,1.3,.13,12);
   line(b,'copper',[[px+1.2,y+1.3,pz],[px+1.2,y+1.7,pz],[px+2.05,y+1.7,pz],[px+2.05,y+1.3,pz]],.065);
   ring(b,'gold',px+1.65,y+1.72,pz,.16,.025,0);
  }else if(id===22){
   desk(b,px,y,pz,2.6);monitor(b,px-.6,y+.8,pz-.2);monitor(b,px+.3,y+.8,pz-.2);
   b.box('dark',px+1,y+.94,pz,.18,.22,.20);b.box('white',px+.65,y+.87,pz+.25,.28,.025,.42);
   taskChair(b,px,y,pz-1.3);
  }else if(id===23){
   if(mode===0){slab(b,'copper',px,y+.73,pz,2.1,1.1,.08,.22);for(const dx of [-.65,.65])for(const dz of [-.85,.85])taskChair(b,px+dx,y,pz+dz);}
   else {slab(b,'civic',px,y+.38,pz,2.0,.90,.24,.20);b.box('civic',px,y+.79,pz-.4,2, .75,.20);for(const dx of [-1,1])b.box('civic',px+dx,y+.62,pz,.17,.49,.90);slab(b,'copper',px,y+.45,pz+1.3,1.2,.7,.09,.20);}
  }
  // Suspended task lighting is connected to the ceiling by two real stems.
  const cy=base+(floor+1)*h/levels-.78;
  b.box('warm',px,cy,pz,2.2,.04,.14);
  for(const dx of [-.8,.8])cylinder(b,'steel',px+dx,cy+.34,pz,.012,.64,.012,6);
 }
}

function nearDetailFactory(id,wingRecords){
 return function createNearDetail(){
  const near=new Batch();
  for(const [i,room] of wingRecords.entries())for(let floor=0;floor<room.levels;floor++)occupiedDetails(near,room,id,floor,i);
  const detail=near.finish(`CF-${id}-program-equipment`);
  detail.userData.nearDetail=true;
  return detail;
 };
}

// Shared massing constants so the approach-distance fidelity pass
// (reference-fidelity.js) lands on the same roofs and forecourts.
function massing(f){
 const {id,w,d,h}=f;
 switch(id){
  case 14:return {lowH:h*.64};
  case 15:return {podiumH:17,upperH:8.5};
  case 16:return {mainH:h*.78};
  case 17:return {researchH:Math.max(h,26)};
  case 20:return {podH:h*.13};
  case 22:return {mainH:h*.74};
  default:return {};
 }
}

export function createFacility13to24(f,{deferDetails=false}={}){
 if(f.id<13||f.id>24)return null;
 const {w,d,h,id}=f,b=new Batch(),root=new T.Group(),M=massing(f);root.name=`CF-${id}-individual-reference-architecture`;
 if(id===13){ // Eon: connected perimeter sections, not independent roof ribbons.
  const deck=h*.56,low=h*.32;
  // The front garden shoulder drops at the right; the occupied upper pavilion
  // sits behind it. Closed soffit/roof strips share the facade's exact section.
  const p=outline(w*.97,d*.78,d*.12).map(([x,z])=>[x,z-d*.015]);
  const shoulder=x=>deck-(deck-low)*T.MathUtils.smoothstep(x,-w*.02,w*.32);
  const top=(x,z)=>T.MathUtils.lerp(shoulder(x),deck,T.MathUtils.smoothstep(-z,-d*.04,d*.24));
  slab(b,'dark',0,0,-d*.015,w*.97,d*.78,.1,d*.12);
  // A continuous weather roof and glass envelope with a real changing section.
  // Each strip is attached to its perimeter, never lofted across occupied rooms.
  for(let j=0;j<p.length;j++){
   const a=p[j],c=p[(j+1)%p.length],len=Math.hypot(c[0]-a[0],c[1]-a[1]),n=Math.max(1,Math.ceil(len/1.9));
   for(let q=0;q<n;q++){
    const ax=T.MathUtils.lerp(a[0],c[0],q/n),az=T.MathUtils.lerp(a[1],c[1],q/n),cx=T.MathUtils.lerp(a[0],c[0],(q+1)/n),cz=T.MathUtils.lerp(a[1],c[1],(q+1)/n);
    const ay=top(ax,az),cy=top(cx,cz),dx=cx-ax,dz=cz-az,L=Math.hypot(dx,dz),nx=-dz/L,nz=dx/L;
    const vertices=[ax,.32,az,cx,.32,cz,cx,cy-.35,cz,ax,ay-.35,az];
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.setIndex([0,1,2,0,2,3]);g.computeVertexNormals();b.add(g,referenceGlazing);g.dispose();
    line(b,'dark',[[ax-nx*.12,.32,az-nz*.12],[ax-nx*.12,ay-.3,az-nz*.12]],.07);
    // Closed quadrilateral annulus section: exterior fascia, soffit and coping.
    const strip=new T.BufferGeometry(),v=[];
    for(const [x,y,z] of [[ax,ay-.55,az],[cx,cy-.55,cz],[cx+nx*1.15,cy-.55,cz+nz*1.15],[ax+nx*1.15,ay-.55,az+nz*1.15],[ax,ay+.55,az],[cx,cy+.55,cz],[cx+nx*1.15,cy+.55,cz+nz*1.15],[ax+nx*1.15,ay+.55,az+nz*1.15]])v.push(x,y,z);
    strip.setAttribute('position',new T.Float32BufferAttribute(v,3));strip.setIndex([0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7]);const flat=strip.toNonIndexed();flat.computeVertexNormals();b.add(flat,'dark');flat.dispose();strip.dispose();
    // Lit gold soffit edge under the sweeping graphite fascia.
    line(b,'gold',[[ax-nx*.05,ay-.6,az-nz*.05],[cx-nx*.05,cy-.6,cz-nz*.05]],.05);
   }
  }
  // Front shoulder roof is a shallow continuous surface closing the lower
  // occupied lobby, following the same section as the outer facade.
  const roof=new T.BufferGeometry(),v=[0,top(0,-d*.015)-.10,-d*.015],ix=[];
  // Concentric rings close the entire convex footprint; no open rear strip.
  // Sample the long straight sides too. The section drops several metres
  // along these edges, so the four rounded corners alone leave a wedge open.
  const rim=p.flatMap(([x,z],i)=>{
   const [u,v]=p[(i+1)%p.length],count=Math.ceil(Math.hypot(u-x,v-z)/1.9);
   return Array.from({length:count},(_,j)=>[T.MathUtils.lerp(x,u,j/count),T.MathUtils.lerp(z,v,j/count)]);
  });
  const roofRings=8;
  for(let ring=1;ring<=roofRings;ring++)for(const [px,pz] of rim){
   const t=ring/roofRings,x=px*t,z=-d*.015+(pz+d*.015)*t;v.push(x,top(x,z)-.10,z);
  }
  for(let j=0;j<rim.length;j++)ix.push(0,1+(j+1)%rim.length,1+j);
  for(let ring=1;ring<roofRings;ring++)for(let j=0;j<rim.length;j++){
   const a=1+(ring-1)*rim.length+j,c=1+(ring-1)*rim.length+(j+1)%rim.length,b=a+rim.length,e=c+rim.length;ix.push(a,c,b,c,e,b);
  }
  roof.setAttribute('position',new T.Float32BufferAttribute(v,3));roof.setIndex(ix);roof.computeVertexNormals();b.add(roof,'dark');roof.dispose();
  // Planted shoulder follows the descending fascia as individual level beds.
  for(let x=-w*.39;x<=w*.40;x+=3.0){
   const z=d*.295,y=top(x,z)+.04;
   planter(b,x,y,z,2.9,3.3);roofTree(b,x,y+.86,z,1.85);
  }
  // Upper laboratories and clinical review occupy one inset pavilion, with
  // a full roof and a lower right room, not three colliding glazed boxes.
  wing(b,-w*.15,-d*.14,w*.63,d*.45,h-deck,1,{base:deck,r:d*.04,skin:'dark',fins:false,planters:false});
  wing(b,w*.315,-d*.12,w*.28,d*.42,deck-low,1,{base:low,r:d*.025,skin:'dark'});
  wing(b,-w*.2375,-d*.03,w*.435,d*.62,deck-.35,2,{r:1,roof:false,facade:false});
  wing(b,w*.28,-d*.03,w*.32,d*.60,low-.35,1,{r:1,roof:false,facade:false});
  // Folded edges return from the upper research pavilion to clinical review.
  for(const [x,z,y,span,rise] of [[w*.16,d*.082,h,w*.13,h-deck],[w*.448,d*.086,deck,w*.037,deck-low]]){
   relief(b,'dark',x,y,z,[[-3,1],[0,1],[span,1-rise],[span-1.3,-rise],[-.8,-.7],[-3,-.7]],1);
   line(b,'steel',[[x,y+1,z+1],[x+span,y+1-rise,z+1]],.15);
   line(b,'warm',[[x-.8,y-.65,z+1],[x+span-1.3,y-rise,z+1]],.07);
  }
  // Two usable front laboratory terraces; their horizontal slabs terminate
  // before the sloping shoulder and never slice through the perimeter fascia.
  terrace(b,-w*.2225,deck,d*.16,w*.405,d*.12);
  terrace(b,w*.315,low,d*.16,w*.27,d*.12);
  solar(b,-w*.15,roofTop(deck,h-deck)+.35,-d*.16,w*.48,d*.30);
  for(const [gx,gz,gw,gd,gy] of [[-w*.15,-d*.34,w*.48,2.3,roofTop(deck,h-deck)+.02],[-w*.2225,d*.205,w*.38,2.0,deck+.33],[w*.32,d*.20,w*.23,2.0,low+.33]]){
   planter(b,gx,gy,gz,gw,gd);for(let tx=-gw*.4;tx<=gw*.4;tx+=3.4)roofTree(b,gx+tx,gy+.86,gz,1.45);
  }
  // Front-left graphite sign pier and dense bronze louvres are source identity.
  signPanel(b,root,{x:-w*.27,y:deck*.48,z:d*.379,w:w*.18,h:deck*.96,depth:.65,text:'EON CORE'});
  line(b,'gold',[[-w*.289,deck*.61,d*.379+.43],[-w*.251,deck*.77,d*.379+.43]],.10);
  for(let x=-w*.15;x<w*.08;x+=.72){const y=shoulder(x);b.box('copper',x,y*.55,d*.382,.12,y*.76,.55);}
  // Water flows along the right elevation into a contained reflecting basin.
  const wx=w*.486,wz=-d*.055,waterLength=d*.53;
  b.box('dark',wx,low*.48,wz,.75,low*.96,waterLength);
  b.box('water',wx+.42,low*.46,wz,.05,low*.84,waterLength-.8);
  for(let z=wz-waterLength*.47;z<wz+waterLength*.48;z+=.28)line(b,'blueGlass',[[wx+.47,low*.89,z],[wx+.62,.64,z]],.028);
  for(const side of [-1,1]){
   const z=wz+side*waterLength*.32;
   b.box('steel',wx+.69,low*.9,z,1.2,.24,5.8);
   for(let j=-7;j<=7;j++)line(b,j%3?'blueGlass':'white',[[wx+1.2,low*.89,z+j*.35],[wx+1.5,.36,z+j*.35]],.08);
  }
  planter(b,wx+1.5,.36,wz,1.9,waterLength*.32);
  b.box('stone',wx+1.45,.15,wz,2.8,.30,waterLength+1.4);
  b.box('water',wx+1.45,.33,wz,2.2,.055,waterLength+.6);
  for(const z of [wz-waterLength/2-.5,wz+waterLength/2+.5])b.box('stone',wx+1.45,.44,z,2.8,.6,.35);
  b.box('stone',wx+2.68,.44,wz,.35,.6,waterLength+1.4);
  entry(b,w*.18,d*.38,w*.17);
 }else if(id===14){ // Cognara: capsule-plan research institute, inset top floor, curved corner sign.
  const lowH=M.lowH,capR=d*.36,cz=d*.03,er=cornerRadius(w*.98,d*.80,capR);
  wing(b,0,cz,w*.98,d*.80,lowH,2,{r:capR});
  const upper=wing(b,-w*.03,-d*.15,w*.86,d*.40,h-lowH,1,{base:lowH,r:d*.19,planters:false});
  // Glazed research booths step out from the planning suite. Each has
  // its own privacy wall, planted roof and a deferred interview station.
  for(let i=0;i<4;i++){
   const x=w*(-.27+i*.11),z=d*(.108+.018*Math.cos(i*1.7));
   const booth=wing(b,x,z,w*.102,d*.126,h-lowH-.4,1,{base:lowH,r:.65,core:false,liner:false});
   b.box('copper',x-w*.049,lowH+booth.h/2,z,.16,booth.h,d*.12);
   planter(b,x,booth.top+.02,z,w*.08,2);
  }
  // Curved head and sill wrap the upper interview loggia at the front.
  const loggiaY=roofTop(0,lowH);
  slab(b,'dark',-w*.11,loggiaY,d*.181,w*.482,d*.092,.38,1.6);
  for(const side of [-1,1])b.box('copper',-w*.11+side*w*.23,loggiaY+1.02,d*.182,.16,1.38,d*.079);
  b.box('glazing',-w*.11,loggiaY+1.07,d*.227,w*.447,1.37,.035);
  b.box('steel',-w*.11,loggiaY+1.78,d*.227,w*.452,.12,.14);
  // Planted roof garden ring in front of the inset research floor.
  for(let x=-w*.275;x<=w*.1;x+=w*.11)planter(b,x,roofTop(0,lowH)+.02,d*.30,w*.08,2.2);
  terrace(b,w*.24,roofTop(0,lowH)+.02,d*.20,w*.26,d*.16);
  solar(b,w*.12,upper.top+.35,-d*.15,w*.40,d*.26);
  for(let x=-w*.36;x<=-w*.1;x+=w*.065)planter(b,x,upper.top+.02,-d*.15,w*.05,2.4);
  for(let i=0;i<3;i++){
   const x=w*(.16+.08*i),z=d*.19;
   cylinder(b,'steel',x,lowH+1.21,z,.13,.8);
   cylinder(b,'stone',x,lowH+1.65,z,1.15,.1);
  }
  // Curved graphite identity panel wraps the front-right capsule corner.
  const ccx=w*.49-er,ccz=cz+d*.40-er;
  curvedSign(b,root,{cx:ccx,cz:ccz,radius:er+.45,a0:.18,a1:1.12,y:lowH*.18,h:lowH*.62,text:'COGNARA MIND'});
  // Faceted network within the gold medallion.
  const angle=.65,point=(u,v)=>[ccx+Math.cos(angle)*(er+1.19)+Math.sin(angle)*u,lowH*(.18+.62*.72)+v,ccz+Math.sin(angle)*(er+1.19)-Math.cos(angle)*u];
  for(let i=0;i<7;i++){
   const a=i*2*Math.PI/7,r=lowH*.62*.14;
   line(b,'gold',[point(r*Math.cos(a),r*Math.sin(a)),point(r*Math.cos(a+4*Math.PI/7),r*Math.sin(a+4*Math.PI/7))],.045);
  }
  entry(b,-w*.12,cz+d*.40+1.3,w*.18);
 }else if(id===15){ // Kinetic Edge: occupied podium around an open sprint/turf court, angled sign cheeks.
  const {podiumH,upperH}=M;
  root.userData.envelopeHeight=podiumH+upperH+2.3;
  wing(b,0,0,w*.98,d*.96,podiumH,2,{r:3});
  // Occupied rim: rear coaching bar and a taller glazed motion-capture cage.
  wing(b,-w*.03,-d*.37,w*.90,d*.20,upperH,1,{base:podiumH,r:1});
  wing(b,w*.33,d*.04,w*.28,d*.50,upperH+1,1,{base:podiumH,r:1,fins:true});
  const y=roofTop(0,podiumH)+.02;
  // Blue sprint lanes wrap the front and left edge of the open court (an
  // L-shaped indoor track in the source); green turf fills the centre.
  const radius=d*.17,bendX=-w*.45+radius,bendZ=d*.425-radius,end=w*.15;
  const run=end-bendX,straight=bendZ+d*.25;
  b.box(sprintTrack,(end+bendX)/2,y+.04,d*.34,run,.08,radius);
  b.box(sprintTrack,bendX-radius/2,y+.04,bendZ-straight/2,radius,.08,straight);
  sector(b,sprintTrack,bendX,bendZ,.02,radius,Math.PI/2,Math.PI,y,.08,28);
  for(let i=1;i<6;i++){
   const r=i*radius/6;
   b.box('white',(end+bendX)/2,y+.095,bendZ+r,run,.03,.16);
   b.box('white',bendX-r,y+.095,bendZ-straight/2,.16,.03,straight);
   sector(b,'white',bendX,bendZ,r-.08,r+.08,Math.PI/2,Math.PI,y+.081,.025,28);
  }
  for(let lane=0;lane<6;lane++){
   const start=bendX+1+lane*1.8,z=bendZ+radius*(lane+.5)/6;
   b.box('white',start,y+.1,z,.24,.04,radius/6);
   for(let k=1;k<4;k++)b.box('white',start+k*.56,y+.1,z,.13,.04,.38);
  }
  b.box('white',end-2,y+.112,d*.34,.24,.04,d*.169);
  solar(b,w*.22,roofTop(podiumH,upperH)+.35,-d*.36,w*.32,d*.15);
  const tx=-w*.09,tw=w*.48;
  slab(b,turf,tx,y,-d*.02,tw,d*.40,.10,1);
  for(const [x,z,ww,dd] of [[tx,-d*.02,tw*.93,.12],[tx,-d*.02+d*.19,tw*.93,.12],[tx,-d*.02-d*.19,tw*.93,.12],[tx-tw*.465,-d*.02,.12,d*.38],[tx+tw*.465,-d*.02,.12,d*.38],[tx,-d*.02,.12,d*.38]])b.box('white',x,y+.11,z,ww,.04,dd);
  // Goal frames sit at the two ends of the infield, clear of the sprint lanes.
  for(const end of [-1,1]){
   const x=tx+end*tw*.465;
   for(const side of [-1,1])b.box('white',x,y+1.23,-d*.02+side*3.65,.16,2.22,.16);
   b.box('white',x,y+2.34,-d*.02,.16,.16,7.46);
   for(let i=-5;i<=5;i++)line(b,'steel',[[x,y+2.31,-d*.02+i*.66],[x+end*1.3,y+.17,-d*.02+i*.66]],.022);
  }
  // Timing gantry and floodlight masts at the court corners.
  for(const side of [-1,1])cylinder(b,'steel',w*.1,y+2.4,d*.34+side*d*.09,.12,4.8,.12,10);
  b.box('dark',w*.1,y+4.9,d*.34,.5,.5,d*.2);b.box('warm',w*.1,y+4.62,d*.34,.3,.04,d*.18);
  for(const [x,z] of [[-w*.46,-d*.24],[-w*.46,d*.44],[w*.16,d*.44]])tallPole(b,x,z,y+9);
  // Angled graphite cheeks frame the front-left corner and carry the sign.
  const zf=d*.48+.45,cheekTop=podiumH+4.2;
  {const s=new T.Shape([new T.Vector2(-w*.49,.8),new T.Vector2(-w*.22,.8),new T.Vector2(-w*.25,cheekTop),new T.Vector2(-w*.50,cheekTop)]);
   const g=new T.ExtrudeGeometry(s,{depth:.9,bevelEnabled:false});g.translate(0,0,zf);b.add(g,'dark');g.dispose();
   b.box('gold',-w*.36,cheekTop-.05,zf+.95,w*.27,.07,.07);}
  {const s=new T.Shape([new T.Vector2(d*.49,.8),new T.Vector2(d*.10,.8),new T.Vector2(d*.14,cheekTop),new T.Vector2(d*.495,cheekTop)]);
   const g=new T.ExtrudeGeometry(s,{depth:.9,bevelEnabled:false});g.rotateY(-Math.PI/2);g.translate(-w*.49-.45,0,0);b.add(g,'dark');g.dispose();}
  // Runner in relief on the angled cheek.
  const rx=-w*.365,ry=podiumH*.81,rz=zf+1.02;
  const head=new T.SphereGeometry(.65,12,8);b.add(head,'white',rx+1.55,ry+2.6,rz,1,1,.28);head.dispose();
  for(const stroke of [[[-3.6,-2.55],[-1.7,-2],[-.8,-.3],[.9,1.55]],[[-.8,-.3],[1.2,-.8],[.18,-2.85]],[[-2,.6],[-.9,1.8],[.9,1.55],[1.95,.25],[3,1.35]]]){
   for(let i=1;i<stroke.length;i++)line(b,'white',stroke.slice(i-1,i+1).map(([u,v])=>[rx+u,ry+v,rz]),.27);
  }
  for(const x of [-w*.485,-w*.25])line(b,'warm',[[x,cheekTop,zf+1],[x+w*.025,.9,zf+1]],.1);
  for(let i=0;i<4;i++){
   const x=w*(.19+i*.07);
   line(b,'steel',[[x,y,d*.296],[x+w*.07,y+upperH,d*.296]],.18);
  }
  root.userData.signAnchor={text:'KINETIC EDGE',width:w*.2,height:2.4,position:[-w*.365,podiumH*.5,zf+.97],yaw:0};
  // Actual treadmills in the glazed recovery gym, visible from the approach.
  for(let i=0;i<6;i++){
   const x=-w*.12+i*w*.07,z=d*.385;
   b.box('dark',x,.52,z,1.35,.22,2.4);b.box('steel',x,.36,z,.18,.12,1.8);
   for(const side of [-1,1])line(b,'steel',[[x+side*.55,.63,z-.8],[x+side*.55,1.5,z-.85],[x+side*.55,1.5,z+.3]],.055);
   screen(b,x,1.55,z-.9,1,.62);
  }
  entry(b,w*.05,d*.48+1.4,w*.18);
 }else if(id===16){ // Civic: public block, curved bronze lobby, sweeping blue-glass canopy.
  const mainH=M.mainH;
  wing(b,0,-d*.14,w*.96,d*.62,mainH,2,{r:1.5});
  auditorium(b,0,mainH/2+.32,-d*.30,w*.30,d*.22);
  // Raised auditorium clerestory above the rear hall.
  const hall=wing(b,w*.02,-d*.22,w*.36,d*.34,h-mainH-1.6,1,{base:mainH,r:1,planters:false});
  solar(b,w*.02,hall.top+.35,-d*.22,w*.30,d*.26);
  for(const side of [-1,1])planter(b,side*w*.33,roofTop(0,mainH)+.02,-d*.05,w*.22,2.4);
  // Curved glazed lobby with bronze floor bands carries the public name.
  const lobby=wing(b,-w*.18,d*.28,w*.52,d*.25,mainH*.62,1,{r:d*.12,skin:'copper',trim:'warm',band:.92});
  // The name board is built into a bronze fascia which continues around
  // the curved return. A low garden and benches enclose the arrival plaza.
  const fascia=lobby.top-1.7;
  edges(outline(lobby.w,lobby.d,d*.12),lobby.x,lobby.z,e=>{
   if(e.nz<-.01)return;
   b.box('dark',e.mx+e.nx*.42,fascia,e.mz+e.nz*.42,e.len+.20,3.7,.58,e.rot);
   for(const y of [fascia-1.83,fascia+1.83])
    b.box('gold',e.mx+e.nx*.74,y,e.mz+e.nz*.74,e.len+.24,.12,.1,e.rot);
  });
  const signZ=d*.405+.92;
  signPanel(b,root,{x:-w*.136,y:fascia,z:signZ,w:w*.27,h:3.5,depth:.5,text:'CIVIC CORE PUBLIC HUB',emblem:false});
  for(const q of [.78,1.18]){
   const x=-w*.31,z=signZ+.08,y=fascia-q;
   for(const sign of [-1,1])line(b,'gold',[[x+sign*q,y,z],[x,y+2*q,z]],.1);
   b.box('gold',x,y,z,2*q,.18,.18);
  }
  slab(b,'path',0,0,d*.33,w*.96,d*.36,.09,3);
  for(const x of [-w*.36,w*.09,w*.28]){
   planter(b,x,.10,d*.429,w*.112,2.7);
   roofTree(b,x,.96,d*.429,2.5);
  }
  for(let i=0;i<5;i++){
   const x=w*(.05+i*.083);
   b.box('steel',x,.105,d*.34,.07,.025,d*.30);
  }
  // Sweeping solar-glass canopy: blue glass bays between steel ribs on
  // branching columns, following a real circular sweep in plan.
  const C=[w*.22,-d*.16],R=d*.54,half=7.6,a0=Math.PI*.32,a1=Math.PI*.74,steps=18,canopyY=a=>lobby.top+.9-(a1-a)/(a1-a0)*1.6+Math.sin((a-a0)/(a1-a0)*Math.PI)*1.4;
  const inner=[],outer=[];
  for(let i=0;i<=steps;i++){const a=a0+(a1-a0)*i/steps,y=canopyY(a);inner.push([C[0]+Math.cos(a)*(R-half),y,C[1]+Math.sin(a)*(R-half)]);outer.push([C[0]+Math.cos(a)*(R+half),y+.4,C[1]+Math.sin(a)*(R+half)]);}
  line(b,'steel',inner,.16);line(b,'steel',outer,.2);
  const chord=outer.map(([x,y,z])=>[x,y-.95,z]);
  line(b,'steel',chord,.15);
  line(b,'warm',chord.map(([x,y,z])=>[x,y-.16,z]),.055);
  for(let i=0;i<steps;i++){
   line(b,'steel',[outer[i],chord[i]],.08);
   line(b,'steel',[outer[i],chord[i+1]],.075);
  }
  line(b,'steel',[outer[steps],chord[steps]],.08);
  for(let i=0;i<steps;i++){
   // Each bay uses the same corner elevations as the steel frame, so
   // adjacent panels have a shared seam along the full pitched sweep.
   const panel=new T.BufferGeometry();
   panel.setAttribute('position',new T.Float32BufferAttribute([inner[i],outer[i],outer[i+1],inner[i+1]].flat(),3));
   panel.setIndex([0,2,1,0,3,2]);panel.computeVertexNormals();
   // Separate underside vertices avoid cancelling the surface normals.
   const underside=panel.clone();underside.setIndex([0,1,2,0,2,3]);underside.computeVertexNormals();
   b.add(underside,'blueGlass');underside.dispose();
   b.add(panel,'blueGlass');panel.dispose();
   line(b,'steel',i%2?[inner[i],outer[i+1]]:[outer[i],inner[i+1]],.08);
   line(b,'steel',[inner[i],outer[i]],.08);
  }
  for(const t of [.33,.66]){
   const points=inner.map((p,i)=>p.map((c,j)=>T.MathUtils.lerp(c,outer[i][j],t)));
   for(let i=0;i<steps;i++)line(b,'steel',[points[i],points[i+1]],.09);
  }
  line(b,'steel',[inner[steps],outer[steps]],.08);
  for(const t of [.12,.36,.58]){
   const a=a0+(a1-a0)*t,x=C[0]+Math.cos(a)*R,z=C[1]+Math.sin(a)*R,y=canopyY(a);
   cylinder(b,'steel',x,y*.35,z,.24,y*.7,.2,12);
   for(const s of [-1,1])line(b,'steel',[[x,y*.68,z],[x+Math.cos(a)*s*3.2,y+.05,z+Math.sin(a)*s*3.2]],.1);
   line(b,'steel',[[x,y*.68,z],[x,y+.20,z]],.1);
   line(b,'steel',[[x,y*.55,z],[x+Math.cos(a)*half,y-.55,z+Math.sin(a)*half]],.14);
  }
  // Bronze blades follow the rounded return of the civic lobby.
  for(let i=0;i<=19;i++){
   const a=Math.PI/2+i*Math.PI/38,r=d*.10+.43;
   b.box('copper',-w*.44+d*.10+Math.cos(a)*r,(fascia-1.83)/2,d*.305+Math.sin(a)*r,.58,fascia-1.83,.12,-a);
  }
  // Ground the thin canopy branches in a stone seat wall and plaza footings.
  for(const t of [.12,.36,.58]){
   const a=a0+(a1-a0)*t;
   cylinder(b,'stone',C[0]+Math.cos(a)*R,.39,C[1]+Math.sin(a)*R,1.02,.61,1.22,16);
  }
  sector(b,'stone',C[0],C[1],R+half-1.8,R+half+.22,a0,a0+.48,.13,.58);
  sector(b,'leaf',C[0],C[1],R+half-1.55,R+half-.02,a0+.01,a0+.47,.71,.34);
  // Freestanding identity totem at the plaza edge.
  signPanel(b,null,{x:w*.43,y:3.6,z:d*.46,w:2.4,h:7.2,depth:.7,emblem:true});
  entry(b,-w*.12,d*.405+1.5,w*.2);
 }else if(id===17){ // Terra Axis: research block, raised solar canopy yard, inspection pad, prototype homes.
  const researchH=M.researchH;root.userData.envelopeHeight=researchH+2;
  wing(b,-w*.06,-d*.12,w*.44,d*.64,researchH,3,{r:1,fins:true});
  for(let x=-w*.2;x<=w*.08;x+=w*.07)planter(b,x,roofTop(0,researchH)+.02,d*.1,w*.05,2);
  const pad=wing(b,w*.31,-d*.12,w*.26,d*.56,researchH*.66,2,{r:1});
  // Solar canopy yard: low materials hall under a raised photovoltaic roof.
  const yard=wing(b,-w*.39,-d*.20,w*.19,d*.52,4.6,1,{r:.8});
  for(const sx of [-1,1])for(const sz of [-1,0,1])cylinder(b,'steel',-w*.39+sx*w*.1,(yard.top+10.2)/2,-d*.20+sz*d*.27,.16,10.2-yard.top+.1,.16,10);
  b.box('dark',-w*.39,10.25,-d*.20,w*.21,.28,d*.58);
  solar(b,-w*.39,10.62,-d*.20,w*.21,d*.57);
  // The high photovoltaic canopy shelters the planted research roof.
  // Offset from the smaller west canopy to retain the split silhouette.
  const sunY=researchH+6.8;
  root.userData.envelopeHeight=sunY+.6;
  for(const x of [-w*.24,-w*.10,w*.04]){
   for(const z of [-d*.30,d*.04])cylinder(b,'steel',x,(researchH+sunY)/2,z,.28,sunY-researchH,.25,12);
   b.box('steel',x,sunY-.2,-d*.13,.4,.5,d*.41);
  }
  b.box('dark',-w*.10,sunY,-d*.13,w*.33,.22,d*.42);
  solar(b,-w*.10,sunY+.42,-d*.13,w*.33,d*.42);
  for(let i=0;i<5;i++){
   const x=w*(-.22+i*.06);
   planter(b,x,researchH+.5,d*.0,4.8,2.6);
   roofTree(b,x,researchH+1.36,0,2);
  }
  // Round drone inspection pad on the lower lab wing.
  cylinder(b,'concrete',w*.31,pad.top+.1,-d*.12,d*.17,.2,d*.17,48);ring(b,'white',w*.31,pad.top+.24,-d*.12,d*.13,.08);
  b.box('white',w*.31,pad.top+.23,-d*.12,d*.11,.06,.5);for(const a of [-1,1])b.box('white',w*.31+a*d*.052,pad.top+.23,-d*.12,.5,.06,d*.1);
  for(let i=0;i<8;i++){const a=i*Math.PI/4;b.box('cyan',w*.31+Math.cos(a)*d*.155,pad.top+.23,-d*.12+Math.sin(a)*d*.155,.4,.06,.4);}
  // Keep the distant village batched separately so the five detailed
  // exhibits can take over as a unit, without duplicate glass or roofs.
  const batch=new Batch();
  for(let i=0;i<5;i++){
   const x=-w*.44+i*w*.105;
   const home=wing(batch,x,d*.34,w*.075,d*.19,4.2,1,{r:.6,skin:'dark'});
   solar(batch,x,home.top+.35,d*.34,w*.06,d*.13);
   batch.box('copper',x-w*.027,2.25,d*.436,w*.017,4.5,.64);
   batch.box('dark',x,4.07,d*.448,w*.08,.35,2.8);
   batch.box('warm',x,3.86,d*.46,w*.06,.06,.08);
   batch.box('stone',x,.13,d*.445,w*.055,.26,1.6);
  }
  root.add(batch.finish('CF-17-court-placeholder'));
  for(let i=0;i<3;i++){
   const x=w*(.205+i*.07);
   for(const side of [-1,1]){
    const px=x+side*w*.024;
    b.box('steel',px,1.7,d*.25,.48,3.4,.48);
    b.box('gold',px,1.5,d*.25+.26,.5,.3,.09);
   }
   b.box('steel',x,3.5,d*.25,w*.052,.28,.5);
   b.box('concrete',x,.09,d*.30,w*.057,.18,d*.15);
  }
  // Maintenance demonstration lane with marked service bays.
  for(let i=0;i<4;i++){const x=w*.17+i*w*.07;b.box('gold',x,.04,d*.34,.12,.04,d*.22);}
  b.box('gold',w*.275,.04,d*.23,w*.22,.04,.12);
  signPanel(b,root,{x:-w*.235,y:researchH*.47,z:-d*.12+d*.32+.9,w:w*.07,h:researchH*.8,depth:.8,text:'TERRA AXIS'});
  entry(b,w*.06,-d*.12+d*.32+1.5,w*.1);
 }else if(id===18){ // Nomad Nexus: long deployment bar, field-kit bay, projecting sign volume.
  wing(b,w*.1425,-d*.16,w*.685,d*.62,h,2,{r:1.2,fins:true,planters:false});
  // Left end: full ground floor with a set-back upper planning room whose
  // global mobility map wall faces an open roof terrace.
  const lower=wing(b,-w*.3425,-d*.16,w*.285+.6,d*.62,h/2,1,{r:1.2,planters:false});
  const map=wing(b,-w*.3425,-d*.29,w*.285,d*.36,h/2,1,{base:h/2,r:1});
  // Dimensional map wall, with cyan land masses and illuminated hub markers.
  const mx=map.x,my=h*.75,mz=map.z+map.d/2+.8,mw=map.w*.83,mh=h*.34;
  b.box('dark',mx,my,mz,mw+.72,mh+.72,.48);
  b.box('blueGlass',mx,my,mz+.26,mw,mh,.08);
  const lands=[
   [[-168,64],[-142,70],[-123,62],[-104,76],[-58,68],[-74,48],[-55,48],[-85,29],[-86,14],[-77,9],[-95,15],[-121,37],[-134,57]],
   [[-80,9],[-61,11],[-35,-6],[-52,-31],[-70,-56],[-74,-29],[-82,-10]],
   [[-72,78],[-18,83],[-27,67],[-50,60]],
   [[-16,19],[-7,35],[12,36],[32,30],[43,13],[52,11],[33,-18],[27,-34],[14,-32],[9,2],[-14,5]],
   [[-9,38],[-6,53],[9,54],[20,69],[38,60],[71,71],[119,74],[171,63],[141,50],[119,26],[104,6],[90,24],[79,7],[68,26],[51,29],[44,16],[32,38],[12,45]],
   [[112,-23],[132,-11],[151,-18],[153,-35],[138,-38],[132,-30],[114,-35]]
  ];
  const xy=([lon,lat])=>[lon*mw/360,(lat-12)*mh/154];
  for(const outline of lands)relief(b,'cyan',mx,my,mz+.32,outline.map(xy),.045);
  for(const hub of [[-122,38],[-83,40],[-43,-23],[0,51],[37,-1],[103,1],[139,36],[151,-33]]){
   const [u,v]=xy(hub);
   b.box('warm',mx+u,my+v,mz+.41,.34,.34,.1);
  }
  b.box('dark',mx,h+.25,mz+1.4,mw+2,.56,3.6);
  b.box('warm',mx,h-.06,mz+2.7,mw,.055,.12);
  for(let x=-w*.44;x<=-w*.25;x+=w*.065)planter(b,x,lower.top+.02,-d*.16+d*.31-2.2,w*.045,1.8);
  const bay=wing(b,-w*.30,d*.30,w*.34,d*.28,h*.5,1,{r:1});
  const front=-d*.16+d*.31;
  // A recessed logistics gallery sits below the long dispatch-room windows.
  b.box('dark',w*.155,h*.5,front+1.48,w*.62,.76,3.35);
  for(let j=0;j<6;j++){
   const x=w*(-.142+j*.117);
   b.box('steel',x,h*.25,front+2.8,.45,h*.5,.56);
   b.box('gold',x,h*.25,front+3.13,.12,h*.49,.12);
  }
  // Projecting graphite identity volume over the recessed arrival.
  const sx=w*.12,sw=w*.3,sy=h*.66,sh=h*.3,sd=6.2,sz=front+sd/2-.1;
  b.box('dark',sx,sy,sz,sw,sh,sd);
  b.box('warm',sx,sy-sh/2-.03,sz+.4,sw*.9,.04,sd*.7);
  b.box('gold',sx,sy-sh/2+.05,front+sd-.05,sw,.08,.08);b.box('steel',sx,sy+sh/2+.05,sz,sw+.1,.1,sd+.1);
  for(const s of [-1,1])cylinder(b,'steel',sx+s*sw*.45,(sy-sh/2)/2,front+sd-.7,.2,sy-sh/2,.2,12);
  {const g=new T.TorusGeometry(sh*.22,.14,8,48);b.add(g,'gold',sx-sw*.36,sy,front+sd);g.dispose();}
  for(const side of [-1,0,1]){
   const r=sh*.22,latitude=side*r*.45;
   b.box('gold',sx-sw*.36,sy+latitude,front+sd+.12,2*Math.sqrt(r*r-latitude*latitude),.11,.11);
   if(side===-1)continue;
   const meridian=new T.TorusGeometry(r,.084,6,28);
   b.add(meridian,'gold',sx-sw*.36,sy,front+sd+.13,side===1?.48:.06,1,1);meridian.dispose();
  }
  planter(b,sx,sy+sh/2+.12,sz,sw*.88,2);
  root.userData.signAnchor={text:'NOMAD NEXUS',width:sw*.62,height:sh*.3,position:[sx+sw*.06,sy,front+sd],yaw:0};
  // Global mobility map wall inside the upper floor, then stacked kit cases.
  for(let j=0;j<3;j++)for(let i=0;i<3;i++){b.box('dark',-w*.40+i*2.2,.9+j*1.15,d*.30,1.9,.95,1.3);b.box('steel',-w*.40+i*2.2,.9+j*1.15,d*.30+.67,1.4,.05,.06);}
  solar(b,w*.25,roofTop(0,h)+.35,-d*.24,w*.36,d*.30);
  for(let x=-w*.40;x<=-w*.20;x+=w*.1)planter(b,x,bay.top+.02,d*.30,w*.07,2);
  entry(b,sx,front+1.5,w*.14);
 }else if(id===19){ // Juris Guard: framed regulatory block, set-back crown and a projecting judicial spine.
  const mainH=h*.72,body=wing(b,w*.03,-d*.02,w*.90,d*.90,mainH,3,{r:.6,piers:6.5});
  const crown=wing(b,w*.08,-d*.12,w*.66,d*.58,h*.18,1,{base:mainH,r:.5,piers:6,planters:false});
  // Heavy graphite portal columns at the block corners.
  for(const sx of [-1,1])for(const sz of [-1,1])b.box('dark',body.x+sx*(body.w/2+.3),mainH/2+.35,body.z+sz*(body.d/2+.3),1.3,mainH+.7,1.3);
  const spineZ=d*.06,spineD=d*.80,spineX=-w*.40,spineW=w*.2;
  b.box('dark',spineX,h*.47,spineZ,spineW,h*.94,spineD);
  const face=spineZ+spineD/2;
  b.box('steel',spineX,h*.94+.06,spineZ,spineW+.1,.12,spineD+.1);
  for(const s of [-1,1])b.box('gold',spineX+s*spineW*.46,h*.47,face+.03,.07,h*.9,.07);
  // Architectural scales: balanced pans and an actual central column.
  const sxs=spineX,sy=h*.64;
  cylinder(b,'gold',sxs,sy,face+.25,.14,h*.2,.14,10);b.box('gold',sxs,sy+h*.1,face+.25,w*.15,.14,.14);cylinder(b,'gold',sxs,sy-h*.1,face+.25,1.1,.25,1.3,16);
  for(const side of [-1,1]){for(const k of [-1,1])line(b,'gold',[[sxs+side*w*.07,sy+h*.1,face+.25],[sxs+side*w*.07+k*.9,sy+h*.02,face+.25]],.04);const g=new T.CylinderGeometry(1.0,.55,.35,20,1,true);b.add(g,'gold',sxs+side*w*.07,sy+h*.02,face+.25);g.dispose();}
  root.userData.signAnchor={text:'JURIS GUARD',width:spineW*.84,height:1.7,position:[spineX,h*.40,face+.07],yaw:0};
  // Recessed evidence gallery and deep frame around the projecting ledger.
  const zf=body.z+body.d/2,ledgerX=w*.27,ledgerY=mainH*.5;
  b.box('dark',ledgerX,ledgerY,zf+1.4,w*.33,mainH*.36,3.1);
  screen(b,ledgerX,ledgerY,zf+3.02,w*.295,mainH*.29);
  b.box('warm',ledgerX,mainH*.32-.03,zf+2,w*.3,.06,.14);
  for(const y of [mainH/3,2*mainH/3]){
   b.box('dark',-w*.09,y,zf+1.3,w*.38,.74,3.1);
   b.box('steel',-w*.09,y+.4,zf+2.85,w*.38,.1,.19);
   planter(b,-w*.09,y+.39,zf+1.92,w*.35,1.38);
  }
  for(const x of [-w*.28,w*.1])b.box('dark',x,mainH/2,zf+2.42,.82,mainH/3,.85);
  for(const x of [-w*.20,w*.05,w*.30])roofTree(b,x,roofTop(0,mainH)+.88,d*.36,1.72);
  for(let x=-w*.2;x<=w*.3;x+=w*.25)planter(b,x,roofTop(0,mainH)+.02,d*.36,w*.16,2);
  solar(b,crown.x,crown.top+.35,crown.z,crown.w*.8,crown.d*.7);
  entry(b,w*.12,body.z+body.d/2+1.5,w*.18);
 }else if(id===20){ // Aether Link: tapered communications spire in an A-frame, glazed pods, halo crown.
  const podH=M.podH,tx=0,tz=-d*.08,t0=podH,t1=h*.86,aB=w*.13,aT=w*.05;
  wing(b,0,0,w*.96,d*.92,podH,2,{r:3});
  const halfAt=y=>aB+(aT-aB)*(y-t0)/(t1-t0);
  // Square tapered graphite spire, rotated so its faces align with the site.
  const g=new T.CylinderGeometry(aT*Math.SQRT2,aB*Math.SQRT2,t1-t0,4,1);g.rotateY(Math.PI/4);b.add(g,'dark',tx,(t0+t1)/2,tz);g.dispose();
  // Glazed signal command gallery and translation booth hung on the spire.
  const pods=[
   wing(b,w*.115,tz+d*.14,w*.54,d*.44,h*.13,1,{base:h*.245,r:1,planters:false}),
   wing(b,w*.10,tz+d*.12,w*.49,d*.40,h*.135,1,{base:h*.393,r:1,planters:false})
  ];
  // Deep steel lintels and piers connect the two suspended galleries.
  for(const side of [-1,1]){
   line(b,'dark',[[w*.115+side*w*.27,h*.235,tz+d*.36],[w*.10+side*w*.245,h*.536,tz+d*.32]],.56);
   line(b,'steel',[[w*.115+side*w*.27,h*.235,tz-d*.08],[w*.10+side*w*.245,h*.536,tz-d*.08]],.44);
  }
  b.box('dark',w*.11,h*.385,tz+d*.13,w*.53,h*.02,d*.42);
  for(let i=0;i<3;i++)planter(b,w*(.02+.125*i),pods[1].top+.02,tz+d*.24,w*.09,1.7);
  for(const pod of pods)for(const s of [-1,1])line(b,'steel',[[pod.x+s*pod.w*.42,pod.base-.2,pod.z+pod.d*.4],[tx+s*halfAt(pod.base-6)*.9,pod.base-6,tz+halfAt(pod.base-6)*.9]],.16);
  // Blue emblem light line on the front face and cyan corner light edges.
  line(b,'blueGlass',[[tx,h*.56,tz+halfAt(h*.56)+.25],[tx,h*.78,tz+halfAt(h*.78)+.25]],.34);
  line(b,'blueGlass',[[tx,t0+2,tz+halfAt(t0+2)+.25],[tx,h*.28,tz+halfAt(h*.28)+.25]],.34);
  for(const s of [-1,1])line(b,'cyan',[[tx+s*(aB+.05),t0+.5,tz+aB+.05],[tx+s*(aT+.05),t1-.5,tz+aT+.05]],.1);
  // A-frame structural legs rise from the podium corners to the crown deck.
  const cy=h*.80,R=Math.min(w,d)*.30;
  for(const s of [-1,1]){
   line(b,'dark',[[s*w*.40,podH+.4,d*.30],[tx+s*R*.82,cy-.6,tz+R*.25]],.75);
   line(b,'steel',[[s*w*.40,podH+.4,-d*.36],[tx+s*R*.82,cy-.6,tz-R*.25]],.45);
   line(b,'cyan',[[s*w*.40,podH+1.2,d*.30+.7],[tx+s*R*.82,cy-.2,tz+R*.25+.7]],.06);
   for(const t of [.33,.66])line(b,'steel',[[s*T.MathUtils.lerp(w*.40,R*.82,t),T.MathUtils.lerp(podH,cy,t),T.MathUtils.lerp(d*.30,tz+R*.25,t)],[s*halfAt(T.MathUtils.lerp(podH,cy,t)),T.MathUtils.lerp(podH,cy,t),tz]],.2);
  }
  // The upper mast cluster is asymmetric in the drawing. Use telescoping
  // white radomes on two outriggers and leave the central aerial dominant.
  for(const [x,z,rise] of [[-5,-2,13],[5,1,9.5],[1,-6,7]]){
   cylinder(b,'dark',x,cy+1,tz+z,.82,1.62,.93,12);
   cylinder(b,'steel',x,cy+rise/2+1.6,tz+z,.32,rise,.22,12);
   cylinder(b,'white',x,cy+rise*.67,tz+z,.57,rise*.65,.48,12);
   cylinder(b,'cyan',x,cy+rise+1.67,tz+z,.16,.19,.16,10);
  }
  // Crown deck, luminous halo and antenna array.
  cylinder(b,'steel',tx,cy,tz,R,.6,R*.92,48);cylinder(b,'dark',tx,cy-.55,tz,R*.9,.5,R*.7,48);
  ring(b,'cyan',tx,cy+.12,tz,R*1.04,.16);ring(b,'steel',tx,cy+2.4,tz,R*.72,.1);
  for(let i=0;i<8;i++){const a=i*Math.PI/4,x=tx+Math.cos(a)*R*.78,z=tz+Math.sin(a)*R*.78;cylinder(b,'steel',x,cy+2.6,z,.14,4.6,.09,8);b.box('white',x,cy+3.4,z,.9,2.2,.35,a);line(b,'steel',[[x,cy+2.4,z],[tx+Math.cos(a)*R*.72,cy+2.4,tz+Math.sin(a)*R*.72]],.05);}
  cylinder(b,'steel',tx,(t1+h)/2+2,tz,.38,h-t1+4,.07,12);
  ring(b,'cyan',tx,h*.95,tz,1.1,.08);
  // Front-left identity pier steps in above the operations podium and
  // returns to the crown. The lettering clears both gallery envelopes.
  const px=-w*.192,pz=d*.304;
  relief(b,'dark',0,0,pz-4,[
   [-w*.34,podH],[-w*.34,h*.25],[px-w*.115,h*.32],[px-w*.115,h*.72],
   [px+w*.115,h*.72],[px+w*.115,h*.30],[-w*.21,h*.22],[-w*.21,podH]
  ],4);
  for(const s of [-1,1]){
   const x=px+s*w*.11;
   line(b,'cyan',[[x,h*.32,pz+.09],[x,h*.72,pz+.09]],.09);
   line(b,'steel',[[x,h*.71,pz-1],[x*.73,cy-.35,tz+R*.6]],.46);
  }
  relief(b,'cyan',px,h*.63,pz+.12,[[-3,-2.8],[0,3.4],[3,-2.8],[0,-.9],[-1,-1.6],[0,.24],[1.12,-.68],[0,1.5]],.12);
  root.userData.signAnchor={text:'AETHER LINK',width:w*.202,height:1.45,position:[px,h*.565,pz+.18],yaw:0};
  entry(b,w*.1,d*.46+1.2,w*.24);
 }else if(id===21){ // Central utility: battery deck, turbine hall, stacks, vessels, fans and command room.
  const batt=wing(b,-w*.24,-d*.16,w*.45,d*.52,h*.36,1,{r:.7,mullion:3,planters:false});
  const ctrl=wing(b,w*.30,d*.24,w*.35,d*.39,h*.36,1,{r:.7});
  wing(b,-w*.17,d*.31,w*.56,d*.27,h*.36,1,{r:.7,roof:false,liner:false,core:false,mullion:3});
  // Perimeter girder caps the open reclamation bay without obscuring
  // the process vessels. Pipes branch from the rear supply gallery.
  const processH=h*.36;
  for(const side of [-1,1]){
   b.box('dark',-w*.17,processH,d*(.31+side*.135),w*.57,.8,.62);
   b.box('steel',w*(-.17+side*.28),processH,d*.31,.62,.8,d*.27);
   b.box('steel',-w*.17,processH+.42,d*(.31+side*.135),w*.57,.12,.74);
  }
  for(const i of [0,2,4]){
   const x=w*(-.38+i*.1);
   b.box('steel',x,processH-.25,d*.31,.38,.42,d*.27);
   b.box('warm',x,processH-.49,d*.31,.16,.06,d*.21);
   line(b,'steel',[[x,6,d*.31],[x,6,d*.20],[x,7.8,d*.175],[x,7.8,d*.1]],.25);
  }
  for(let j=0;j<3;j++){
   const x=w*(-.3+.13*j);
   cylinder(b,'steel',x,4.12,d*.224,1.64,7.6,1.64,20);
   cylinder(b,'steel',x,8.18,d*.224,1.63,.54,.67,20);
   for(const y of [1.46,7.23])ring(b,'dark',x,y,d*.224,1.66,.09);
  }
  // Open steel portal frames over the turbine bay.
  for(const x of [0,w*.35])b.box('steel',x,h*.40,-d*.205,.45,.48,d*.34);
  for(let k=0;k<4;k++){const z=-d*.37+k*d*.11;for(const x of [w*.0,w*.35])cylinder(b,'steel',x,h*.2,z,.18,h*.4,.18,8);line(b,'steel',[[w*.0,h*.4,z],[w*.175,h*.46,z],[w*.35,h*.4,z]],.16);}
  // Teal battery deck with rows of containerised storage racks.
  slab(b,serviceDeck,-w*.24,batt.top+.02,-d*.16,w*.40,d*.44,.06,.4);
  for(let row=0;row<4;row++)for(let j=0;j<6;j++){const x=-w*.42+j*w*.065,z=-d*.34+row*d*.10;b.box('white',x,batt.top+.08+1.7,z,2,3.4,2);b.box('dark',x,batt.top+.08+1.7,z+1.02,1.45,2.7,.035);b.box('cyan',x,batt.top+3.2,z+1.05,1.3,.05,.03);}
  // Raised solar bank above the rear storage row. Steel collectors link
  // the battery aisles to the turbine hall.
  const solarY=batt.top+5.5;
  for(const x of [-w*.443,-w*.241,-w*.034]){
   for(const z of [-d*.382,-d*.168])cylinder(b,'steel',x,batt.top+2.75,z,.18,5.5,.18,10);
   b.box('steel',x,solarY-.25,-d*.275,.3,.46,d*.26);
  }
  b.box('dark',-w*.24,solarY,-d*.275,w*.43,.22,d*.25);
  solar(b,-w*.24,solarY+.4,-d*.275,w*.43,d*.25);
  for(let j=0;j<4;j++){
   const z=-d*.3+j*d*.10;
   b.box('steel',-w*.24,batt.top+.64,z,w*.43,.42,.52);
   b.box('cyan',-w*.24,batt.top+.86,z,w*.43,.045,.14);
  }
  // Horizontal cogeneration turbines on plinths, banded casings.
  for(let k=0;k<3;k++){const x=w*.05+k*w*.135;b.box('concrete',x,.45,-d*.18,3.8,.9,d*.36);const g=new T.CylinderGeometry(2.1,2.1,d*.38,24);g.rotateX(Math.PI/2);b.add(g,'steel',x,3.1,-d*.18);g.dispose();for(let j=0;j<4;j++)ring(b,'dark',x,3.1,-d*.34+j*d*.09,2.17,.12,0);}
  for(let i=0;i<2;i++){cylinder(b,'steel',w*.39+i*w*.07,h*.49,-d*.38,1,h*.98,.65,16);ring(b,'dark',w*.39+i*w*.07,h*.9,-d*.38,.72,.1);}
  // Common exhaust header with a branch from each generator to the stacks.
  b.box('concrete',w*.23,.12,-d*.2,w*.48,.24,d*.48);
  line(b,'steel',[[w*.05,7.2,-d*.38],[w*.46,7.2,-d*.38]],.68);
  for(let k=0;k<3;k++){
   const x=w*(.05+k*.135);
   line(b,'steel',[[x,3.1,-d*.315],[x,6.5,-d*.315],[x,7.2,-d*.38]],.52);
   for(const z of [-d*.315,-d*.11])ring(b,'copper',x,3.1,z,2.19,.18,0);
   for(const side of [-1,1])line(b,'copper',[[x+side*2,2.3,-d*.35],[x+side*2,2.3,d*.02]],.25);
  }
  for(let i=0;i<2;i++){
   const x=w*(.39+i*.07);
   for(const level of [.28,.6,.88])ring(b,'dark',x,h*level,-d*.38,1-.35*level,.12);
   cylinder(b,'night',x,h*.98+.02,-d*.38,.5,.05,.5,18);
  }
  line(b,'steel',[[-w*.38,6,d*.31],[w*.02,6,d*.31]],.35);
  for(let j=0;j<5;j++){
   const x=-w*.38+j*w*.1;
   cylinder(b,'steel',x,5.2,d*.31,.27,1.65,.27,10);
   ring(b,'copper',x,3.45,d*.31,1.52,.1);
  }
  for(let j=0;j<5;j++){cylinder(b,'steel',-w*.38+j*w*.10,2.1,d*.31,1.5,4.2,1.5,20);cylinder(b,'dark',-w*.38+j*w*.10,4.3,d*.31,1.2,.2,1.5,20);}
  for(let j=0;j<3;j++){cylinder(b,'dark',w*.23+j*w*.095,ctrl.top+.4,d*.24,2,.8,2,24);ring(b,'steel',w*.23+j*w*.095,ctrl.top+.85,d*.24,1.9,.12);cylinder(b,'steel',w*.23+j*w*.095,ctrl.top+.7,d*.24,.3,.3,.3,12);}
  screen(b,w*.3,h*.22,d*.24+d*.195-1.3,w*.25,h*.19);
  signPanel(b,root,{x:-w*.455,y:h*.25,z:d*.455,w:w*.07,h:h*.5,depth:.8,text:'CF-21 UTILITY'});
  entry(b,w*.3,d*.24+d*.195+1.4,w*.17);
 }else if(id===22){ // Visitor center: long command block, bulging glazed arrival hall, corner sign.
  const mainH=M.mainH;
  wing(b,0,-d*.14,w*.96,d*.60,mainH,2,{r:1.5,fins:true});
  const front=-d*.14+d*.30;
  const hall=wing(b,-w*.085,d*.26,w*.73,d*.26,mainH*.55,1,{r:d*.12,planters:false});
  const theatre=wing(b,w*.22,-d*.20,w*.34,d*.40,h-mainH-1.2,1,{base:mainH,r:1});
  const command=wing(b,-w*.26,-d*.22,w*.30,d*.36,h-mainH-1.2,1,{base:mainH,r:1,planters:false});
  // Bridge the gap in the operations floor beneath a continuous PV roof.
  const bridge=wing(b,-w*.03,-d*.225,w*.16,d*.31,h-mainH-1.2,1,{base:mainH,r:.45,planters:false,core:false});
  solar(b,bridge.x,bridge.top+.35,bridge.z,w*.14,d*.27);
  solar(b,theatre.x,theatre.top+.35,-d*.165,w*.29,d*.21);
  auditorium(b,w*.22,mainH+.62,-d*.30,w*.22,d*.22);
  screen(b,-w*.26,mainH+3.4,-d*.22+d*.18-1.4,w*.22,2.6);
  solar(b,command.x,command.top+.35,command.z,command.w*.8,command.d*.7);
  terrace(b,-w*.2,hall.top+.02,d*.26,w*.30,d*.12);
  for(let x=w*.0;x<=w*.2;x+=w*.1)planter(b,x,hall.top+.02,d*.30,w*.07,2);
  // Layer the visitor canopy in front of the reception drum.
  const canopyTop=hall.h*.74;
  slab(b,'dark',-w*.06,canopyTop,d*.417,w*.36,5.3,.42,1.8);
  for(let i=0;i<13;i++)b.box('copper',w*(-.21+i*.025),canopyTop-.15,d*.418,.15,.34,5.04);
  for(const x of [-w*.211,w*.091])cylinder(b,'steel',x,canopyTop/2,d*.448,.27,canopyTop,.20,10);
  // Copper return blades flank the curved reception hall.
  for(const side of [-1,1]){
   for(let i=0;i<10;i++){
    const x=w*(side<0?-.436:.207)+i*.56;
    b.box('copper',x,mainH*.5,front+.7,.16,mainH,1.2);
   }
  }
  const receptionX=w*.12;
  b.box('dark',receptionX,4.2,d*.365,w*.14,7.8,.32);
  b.box('copper',receptionX,1.02,d*.382,w*.13,1.46,.89);
  b.box('stone',receptionX,1.8,d*.382,w*.14,.14,1.12);
  b.box('warm',receptionX,.56,d*.391,w*.13,.09,.09);
  // Tall graphite identity panel at the right arrival corner.
  signPanel(b,root,{x:w*.43,y:(mainH+4)/2,z:front+1.0,w:w*.11,h:mainH+4,depth:.9,text:'VISITOR CENTER'});
  // Drop-off canopy with lit soffit on slender columns.
  b.box('dark',w*.39,4.7,d*.227,w*.18,.36,d*.126);
  for(const side of [-1,1])b.box('warm',w*.39+side*w*.065,4.49,d*.227,.12,.06,d*.126);
  b.box('dark',w*.39,4.7,d*.38,w*.18,.36,d*.18);b.box('warm',w*.39,4.5,d*.38,w*.15,.04,d*.12);b.box('gold',w*.39,4.7,d*.38+d*.09+.03,w*.18,.07,.07);
  for(const sx of [-1,1])cylinder(b,'steel',w*.39+sx*w*.075,2.26,d*.44,.14,4.52,.14,10);
  entry(b,-w*.085,d*.39+1.4,w*.26);
  for(const side of [-1,1]){cylinder(b,'steel',side*w*.16,1.05,d*.47,.13,2.1,.13,8);b.box(referenceGlazing,side*w*.12,1.05,d*.47,w*.075,1.35,.04);}
 }else if(id===23){ // Commons: three inhabited wings around a genuine central forum/courtyard.
  wing(b,-w*.34,0,w*.30,d*.93,h,3,{r:1,fins:true});
  wing(b,w*.34,0,w*.30,d*.93,h,3,{r:1,fins:true,planters:false});
  wing(b,0,-d*.33,w*.40,d*.27,h,3,{r:1});
  // A connecting gallery spans the back of the all-hands forum.
  b.box('dark',0,h*.71,-d*.171,w*.396,.65,d*.078);
  b.box('glazing',0,h*.71+1.08,-d*.132,w*.395,1.5,.04);
  b.box('steel',0,h*.71+1.87,-d*.132,w*.396,.11,.12);
  for(let j=-3;j<=3;j++)b.box('steel',j*w*.052,h*.71+1.1,-d*.132,.15,1.56,.17);
  // Recessed forum beneath a full-width lighting truss. The open front
  // retains a view from the court to the raised stage and seat rows.
  const stageZ=-d*.17;
  b.box('dark',0,1,stageZ,w*.35,1.4,d*.065);
  b.box('copper',0,h*.27,stageZ,w*.32,h*.50,.7);
  screen(b,0,h*.295,stageZ+.5,w*.245,h*.35);
  for(const side of [-1,1]){
   b.box('copper',side*w*.166,h*.29,-d*.11,.8,h*.58,d*.17);
   b.box('warm',side*w*.166,h*.29,-d*.023,.12,h*.54,.09);
  }
  b.box('dark',0,h*.59,-d*.108,w*.355,.52,d*.183);
  for(const z of [-d*.10,-d*.035]){
   b.box('steel',0,h*.558,z,w*.33,.24,.24);
   for(let i=-5;i<=5;i++){
    const x=i*w*.029;
    cylinder(b,'dark',x,h*.54,z,.28,.63,.25,10);
    cylinder(b,'warm',x,h*.54-.33,z,.2,.06,.2,10);
   }
  }
  auditorium(b,0,.35,-d*.10,w*.30,d*.25,false);
  b.box('stone',0,.17,-d*.02,w*.38,.34,d*.40);
  const kitchen=wing(b,w*.04,d*.33,w*.20,d*.26,h*.33,1,{r:.8});
  terrace(b,kitchen.x,kitchen.top+.02,kitchen.z,kitchen.w*.86,kitchen.d*.8);
  pergola(b,kitchen.x,kitchen.top+.34,kitchen.z,kitchen.w*.8,kitchen.d*.74);
  for(let j=-1;j<=1;j++){
   const x=kitchen.x+j*3.4,z=kitchen.z-1;
   cylinder(b,'steel',x,kitchen.top+.76,z,.12,.84,.12,8);
   cylinder(b,'stone',x,kitchen.top+1.21,z,.96,.10,.96,16);
   for(const side of [-1,1])b.box('copper',x+side*1.14,kitchen.top+.59,z,.52,.5,1.55);
  }
  for(const side of [-1,1]){
   planter(b,side*w*.34,h+.5,d*.36,w*.25,3.4);
   for(let i=-2;i<=2;i++)roofTree(b,side*w*.34+i*3.5,h+1.36,d*.36,1.8);
  }
  pergola(b,-w*.34,roofTop(0,h)+.02,-d*.12,w*.20,d*.42);solar(b,w*.34,roofTop(0,h)+.35,-d*.13,w*.20,d*.41);
  signPanel(b,root,{x:-w*.34,y:h*.45,z:d*.465+.95,w:w*.14,h:h*.72,depth:.8,text:'EMPLOYEE COMMONS'});
  entry(b,-w*.34+w*.1,d*.465+1.5,w*.06);
  entry(b,kitchen.x,d*.46+1.5,w*.12);
 }else if(id===24){ // KEOC: rounded silver-banded control pavilion with curved corner sign.
  root.userData.areaCaveat='CF-24 area and siting are unresolved in the source. The building footprint is an estimate.';
  const baseR=d*.27,cz=-d*.02,er=cornerRadius(w,d*.86,baseR);
  wing(b,0,cz,w,d*.86,h*.67,2,{r:baseR,skin:'steel',trim:'warm',band:1.5,mullion:2.6});
  const upper=wing(b,-w*.08,-d*.08,w*.80,d*.64,h*.33,1,{base:h*.67,r:d*.26,skin:'steel',trim:'warm',band:1.5,mullion:2.6,planters:false});
  terrace(b,w*.393,roofTop(0,h*.67)+.02,d*.12,w*.12,d*.22);
  // The end shell follows both rounded corners AND the straight tangent.
  // A single circular segment here would cut through the glazed return.
  edges(outline(w,d*.86,er),0,cz,e=>{
   if(e.mx>-w*.37)return;
   const x=e.mx+e.nx*.58,z=e.mz+e.nz*.58;
   b.box('steel',x,h*.34,z,e.len+.28,h*.67,.6,e.rot);
   for(const level of [.1,.2,.3,.4,.5,.6]){
    b.box('dark',x+e.nx*.32,h*level,z+e.nz*.32,e.len+.27,.12,.08,e.rot);
   }
   for(const level of [.335,.67])b.box('warm',x+e.nx*.32,h*level,z+e.nz*.32,e.len+.27,.08,.08,e.rot);
  });
  // Stepped metal ribbon around the operations deck and planted roof.
  edges(outline(upper.w,upper.d,d*.26),upper.x,upper.z,e=>{
   b.box('steel',e.mx+e.nx*.48,upper.base+.6,e.mz+e.nz*.48,e.len+.25,1.4,.6,e.rot);
   b.box('warm',e.mx+e.nx*.8,upper.base+.1,e.mz+e.nz*.8,e.len+.24,.08,.08,e.rot);
  });
  for(const side of [-1,1])planter(b,upper.x+side*upper.w*.20,upper.top+.02,d*.163,upper.w*.34,2);
  // Two independent PV banks flank the planted central access strip.
  for(const side of [-1,1])
   solar(b,upper.x+side*upper.w*.21,upper.top+.35,upper.z,upper.w*.32,upper.d*.6);
  planter(b,upper.x,upper.top+.02,upper.z,upper.w*.065,upper.d*.53);

  // The operations gallery projects over the lower front parapet. Its
  // metallic jambs return into the setback to meet the upper wing.
  const gx=-w*.065,gw=w*.46,front=cz+d*.43,gy=h*.67,gh=h-gy;
  const rear=upper.z+upper.d/2,depth=front-rear+1;
  const gz=rear+depth/2;
  slab(b,'steel',gx,gy+.45,gz,gw,depth,1.36,2);
  slab(b,'steel',gx,h-.26,gz,gw,depth,1.42,2);
  for(const side of [-1,1])
   solar(b,gx+side*gw*.23,h+1.52,gz,gw*.38,depth*.76);
  for(const side of [-1,1]){
   const x=gx+side*(gw/2-1.35);
   slab(b,'steel',x,gy+.72,gz,2.9,depth,gh+.40,1.18);
   b.box('warm',x,gy+gh/2+.78,front+1.05,.12,gh+.18,.12);
  }
  const paneWidth=gw-5.6,glazingH=gh-2.07;
  for(let i=0;i<12;i++){
   const x=gx+paneWidth*((i+.5)/12-.5);
   b.pane(referenceGlazing,x,gy+1.81+glazingH/2,front+.49,paneWidth/12,glazingH);
   b.box('dark',x-paneWidth/24,gy+1.81+glazingH/2,front+.7,.14,glazingH,.46);
  }
  for(let k=-1;k<=1;k++)screen(b,gx+k*gw*.252,gy+gh*.59,front-4,gw*.235,gh*.44);
  for(const y of [gy+1.55,h-.13])b.box('warm',gx,y,front+1.04,gw-4,.08,.12);
  // Metal panel joints follow the rounded ends on the upper floor.
  edges(outline(upper.w,upper.d,d*.26),upper.x,upper.z,e=>{
   if(Math.abs(e.nx)<.55)return;
   for(const y of [h-1.7,h-1.0]){
    b.box('steel',e.mx+e.nx*.48,y,e.mz+e.nz*.48,e.len+.23,.64,.5,e.rot);
   }
  });
  for(let k=0;k<3;k++)screen(b,-w*.1+k*w*.12,h*.49,cz+d*.43-1.3,w*.10,h*.14);
  curvedSign(b,root,{cx:w/2-er,cz:cz+d*.43-er,radius:er+.45,a0:.12,a1:1.02,y:h*.12,h:h*.5,text:'KEOC'});
  // Layered silver cladding meets the recessed identity panel, wrapping
  // back to the control room windows on the right elevation.
  const rightX=w/2-er,rightZ=cz+d*.43-er;
  for(const [a0,a1] of [[0,.125],[1.015,Math.PI/2]]){
   sector(b,'steel',rightX,rightZ,er+.22,er+.79,a0,a1,.48,h*.64,12);
   for(let i=1;i<=6;i++)sector(b,'dark',rightX,rightZ,er+.77,er+.84,a0,a1,h*i*.1,.085,12);
  }
  const returnW=w*.115;
  b.box('steel',rightX-returnW/2,h*.34,cz+d*.43+.48,returnW,h*.64,.62);
  for(let i=1;i<=6;i++)b.box('dark',rightX-returnW/2,h*i*.1,cz+d*.43+.81,returnW,.095,.07);
  // Curved entrance canopy at the front-left arrival.
  const entryX=-w*.14,entryZ=front-22;
  sector(b,'steel',entryX,entryZ,21.5,27.1,.33*Math.PI,.67*Math.PI,6.4,1.2,32);
  for(const y of [6.56,7.37])sector(b,'warm',entryX,entryZ,27.1,27.2,.33*Math.PI,.67*Math.PI,y,.09,32);
  for(const side of [-1,1]){
   const a0=side<0?.54:.34;
   sector(b,referenceGlazing,entryX,entryZ,25.8,25.86,a0*Math.PI,(a0+.12)*Math.PI,.21,6.19,16);
   for(let j=0;j<=6;j++){
    const a=Math.PI*(a0+.02*j);
    cylinder(b,'steel',entryX+Math.cos(a)*26,3.2,entryZ+Math.sin(a)*26,.17,6.4,.17,10);
   }
  }
  slab(b,'stone',entryX,.02,front+2,27,7,.15,3);
  entry(b,-w*.14,cz+d*.43+1.3,w*.14);
 }
 // Copy only numeric wing records into the deferred factory. The factory is
 // created outside this scope so it cannot retain the envelope Batch or root.
 const createNearDetail=nearDetailFactory(id,(b.occupiedWings||[]).map(room=>({...room})));
 const envelope=b.finish(`CF-${id}-reference-envelope`);
 envelope.traverse(o=>{if(o.isMesh&&o.material===litInterior)o.onBeforeRender=syncInteriorLight;});
 root.add(envelope);
 if(deferDetails)root.userData.createNearDetail=createNearDetail;
 else root.add(createNearDetail());
 root.userData.referenceFacility=id;
 return root;
}

// Approach-distance reference details for CF-13..24, placed on the same
// roofs and forecourts as the envelopes above (called by reference-fidelity.js).
function plantUnit(b,x,y,z,w=2.6,d=1.8){
 b.box('steel',x,y+.8,z,w,1.5,d);b.box('dark',x,y+.05,z,w+.2,.1,d+.2);
 cylinder(b,'dark',x,y+1.58,z,Math.min(w,d)*.36,.16,Math.min(w,d)*.36,20);ring(b,'steel',x,y+1.68,z,Math.min(w,d)*.3,.04);
 for(let i=-2;i<=2;i++)b.box('dark',x+i*w*.18,y+.75,z+d/2+.03,.05,1.2,.05);
}
function bollards(b,x,z,span,n=5){for(let i=0;i<n;i++){const xx=x-span/2+i*span/(n-1);cylinder(b,'dark',xx,.5,z,.13,1,.13,10);b.box('warm',xx,.86,z,.2,.05,.2);}}
function bench(b,x,z,len=3){b.box('stone',x,.46,z,len,.08,.5);for(const s of [-1,1])b.box('dark',x+s*len*.4,.23,z,.1,.46,.45);}
export function referenceDetail13to24(b,f,tags){
 const {id,w,d,h}=f,M=massing(f);
 switch(id){
  case 13:{
   const deck=h*.56,top=roofTop(deck,h-deck);
   for(const x of [-w*.425,-w*.36])plantUnit(b,x,top,d*.035);
   bollards(b,w*.18,d*.40+3.2,w*.17);bench(b,-w*.06,d*.47);bench(b,w*.04,d*.47);
   tags.push('pavilion roof plant','lobby forecourt bollards','waterfall basin seating');break;}
  case 14:{
   const top=roofTop(M.lowH,h-M.lowH);
   plantUnit(b,-w*.14,top,-d*.25);plantUnit(b,-w*.2,top,-d*.25,2.2,1.6);
   bollards(b,-w*.12,d*.43+4,w*.2,6);bench(b,w*.1,d*.47,4);
   tags.push('research roof plant','capsule forecourt','curved corner identity');break;}
  case 15:{
   const top=roofTop(M.podiumH,M.upperH);
   for(let i=0;i<4;i++)plantUnit(b,-w*.36+i*w*.1,top,-d*.37,3,2.2);
   bollards(b,w*.05,d*.48+4.2,w*.2,7);
   tags.push('sprint court rim plant','angled identity cheeks','recovery gym frontage');break;}
  case 16:{
   const top=roofTop(0,M.mainH);
   plantUnit(b,-w*.36,top,-d*.30);plantUnit(b,w*.36,top,-d*.30);
   for(let i=0;i<4;i++)bench(b,w*.08+i*w*.1,d*.47,3.2);
   tags.push('sweeping canopy plaza seating','civic roof plant','bronze lobby frontage');break;}
  case 17:{
   const top=roofTop(0,M.researchH);
   plantUnit(b,w*.05,top,-d*.36,3,2);plantUnit(b,w*.1,top,-d*.36,3,2);
   for(let i=0;i<5;i++)bench(b,-w*.44+i*w*.105,d*.47,2.4);
   tags.push('prototype village porches','inspection pad lighting','solar yard canopy');break;}
  case 18:{
   const top=roofTop(0,h);
   for(let i=0;i<3;i++)plantUnit(b,-w*.1+i*w*.07,top,-d*.40);
   bollards(b,w*.12,-d*.16+d*.31+7,w*.26,8);
   tags.push('deployment roof plant','sign volume arrival','field kit bay frontage');break;}
  case 19:{
   const top=h*.94+.12;
   plantUnit(b,-w*.4,top,-d*.26,2.2,1.6);
   bollards(b,w*.12,d*.40+4,w*.3,6);bench(b,-w*.2,d*.48,3);
   tags.push('regulatory spine forecourt','crown roof plant','secure bollard line');break;}
  case 20:{
   for(let i=0;i<3;i++)plantUnit(b,-w*.34+i*w*.12,roofTop(0,M.podH),d*.32,2.4,1.8);
   bollards(b,w*.1,d*.46+4,w*.26,6);
   tags.push('podium roof plant','spire arrival bollards','antenna crown hardware');break;}
  case 21:{
   for(let i=0;i<3;i++)plantUnit(b,w*.2+i*w*.08,roofTop(0,h*.36),d*.38,2.4,1.6);
   bollards(b,w*.3,d*.44+4,w*.2,5);
   tags.push('command room roof plant','process yard bollards','battery deck services');break;}
  case 22:{
   const top=roofTop(M.mainH,h-M.mainH-1.2);
   plantUnit(b,w*.14,top,-d*.34);plantUnit(b,w*.3,top,-d*.34);
   bollards(b,-w*.06,d*.39+4.4,w*.3,8);
   tags.push('theatre roof plant','screened arrival bollards','drop-off canopy');break;}
  case 23:{
   const top=roofTop(0,h);
   plantUnit(b,0,top,-d*.36,3.2,2.2);plantUnit(b,w*.1,top,-d*.36,3.2,2.2);
   for(let i=0;i<3;i++)bench(b,-w*.1+i*w*.08,d*.08,2.6);
   tags.push('forum courtyard benches','wing roof plant','commons identity pier');break;}
  case 24:{
   const top=roofTop(h*.67,h*.33);
   plantUnit(b,-w*.36,top,-d*.30,2.4,1.8);plantUnit(b,-w*.3,top,-d*.30,2.4,1.8);
   bollards(b,-w*.14,d*.41+6,w*.2,6);
   tags.push('control pavilion roof plant','curved canopy arrival','silver floor bands');break;}
  default:throw new Error('referenceDetail13to24 only handles CF-13..24');
 }
}
