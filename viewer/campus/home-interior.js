// Terra Axis. Dimensions and visible furniture anchors follow shell(), living()
// and entry() in scripts/blender_smart_homes.py. The solid entry and unshown
// back rooms are design proposals. Plan coordinates measure depth from the
// street glazing towards the garden. Convert once at the camera boundary.
import {BufferGeometry, Group, Mesh, Vector3} from 'three';
import {interiorKit} from './home-interior-kit.js';
import {furnish} from './home-interior-rooms.js';

const EYE=1.55, SLAB=.334, RISE=3.38;
const designs=[
 [7.76,3.72,0x965036], [8.77,2.62,0x486661],
 [9.45,4.12,0xb77d44], [9.92,3.21,0x56705c]
];

// Keep the original planted terrace and loungers outside the glass. The
// Blender mesh is packed by material; share its attributes without mutating
// its indices or any of the five CF-17 instances.
function retainDeck(home,root,front){
 const hidden=[],cuts=[];
 for(const mesh of [...home.children]){
  if(!mesh.visible||mesh.userData.landscape!==false)continue;
  hidden.push(mesh);mesh.visible=false;
  const g=mesh.geometry,indices=[],v=new Vector3();
  mesh.updateMatrix();
  const deck=Array.from({length:g.attributes.position.count},(_,i)=>{
   v.fromBufferAttribute(g.attributes.position,i).applyMatrix4(mesh.matrix);
   return v.z>=front-.005&&v.x<1.56;
  });
  for(let i=0;i<g.index.count;i+=3){
   const a=g.index.getX(i),b=g.index.getX(i+1),c=g.index.getX(i+2);
   if(deck[a]&&deck[b]&&deck[c])indices.push(a,b,c);
  }
  if(!indices.length)continue;
  const cut=new BufferGeometry();
  for(const [key,attr] of Object.entries(g.attributes))cut.setAttribute(key,attr);
  cut.setIndex(indices);cuts.push(cut);
  const deckMesh=new Mesh(cut,mesh.material);
  deckMesh.applyMatrix4(mesh.matrix);root.add(deckMesh);
 }
 return ()=>{
  for(const mesh of hidden)mesh.visible=true;
  // The original GLB owns the attributes. Only release this view's index.
  for(const cut of cuts){cut.attributes={};cut.dispose();}
 };
}

export function createHomeInterior(index,home){
 const [width,front,accent]=designs[index];
 const glass=front-.84,entry=glass-2.61,upper=index>=2;
 const stair=entry+1.53,run=4.86,eye=SLAB+EYE;
 const stops=[],blocks=[[],[]],root=new Group();
 root.name=home.name+' · walkable rooms';
 const kit=interiorKit(root,glass,SLAB,RISE);
 for(let level=0;level<=Number(upper);level++){
  kit.setFloor(level);
  const left=1.81-width+(level?.14:0),right=1.43-level*.01;
  const cx=1.62-width/2+level*.065;
  const stop=(id,name,x,d,tx,td,h=1.1)=>stops.push({
   id,name,position:[x,eye+level*RISE,glass-d],target:[tx,SLAB+level*RISE+h,glass-td]
  });
  const block=(l,t,r,b)=>blocks[level].push([l-.18,t-.18,r+.18,b+.18]);
  const rect=(x,d,w,length)=>block(x-w/2,d-length/2,x+w/2,d+length/2);
  const back=level?8.2:8.27;
  const H=2.578;
  const {box,beam,light}=kit;
  const wall=0xeee5d7,oak=0xaa7851,trim=0x302b28;
  const panel=(x,d,w,length,h=H,c=wall)=>{
   rect(x,d,w,length);box(x,h/2,d,w,h,length,c);
   const alongX=w>length;
   box(x,.052,d,w+(alongX?0:.03),.104,length+(alongX?.03:0),0xc4b39d);
  };
  function opening(x,d,w,length){
   box(x,2.365,d,w,.45,length,wall);
   box(x,2.13,d,w+.03,.05,length+.03,oak,'wood');
   for(const side of [-1,1])box(x+(w>length?side*(w-.045)/2:0),1.055,d+(length>w?side*(length-.045)/2:0),
    w>length?.045:w+.03,2.11,length>w?.045:length+.03,oak,'wood');
  }
  function windowBand(x,d,span,side=false,bottom=0,top=H,n=4){
   const frame=(u,y,w,h,c=trim,t=.098)=>box(x+(side?0:u),y,d+(side?u:0),side?t:w,h,side?w:t,c);
   if(bottom>0){
    frame(0,bottom/2,span,bottom,wall,.17);
    frame(0,bottom,span+.075,.052,oak,.27);
   }
   if(top<H)frame(0,(top+H)/2,span,H-top,wall,.17);
   for(let j=0;j<=n;j++)frame(span*(j/n-.5),(bottom+top)/2,.055,top-bottom);
   for(const h of [bottom+.047,top-.047])frame(0,h,span,.092);
   box(x,(bottom+top)/2,d,side?.01:span,top-bottom,side?span:.01,0xc8e2ee,'glass');
   rect(x,d,side?.13:span,side?span:.13);
  }
  const span=right-left;
  box(cx,-.06,back/2,span+.2,.12,back+.12,0xceab87,'boards');
  box(cx,H+.06,back/2,span+.2,.12,back+.12,wall);
  // Recessed glazing sits 840 mm behind the face of the graphite portal.
  // Carry the floor and soffit right up to the retained Blender terrace.
  for(const y of [-.079,H+.075]){
   box(cx,y,-.413+level*.05,span+.197,.119,.87,y<0?oak:wall,'wood');
  }
  for(const x of [left-.089,right+.095]){
   box(x,1.289,-.43+level*.05,.169,H,.851,oak,'wood');
  }
  windowBand(cx,level*.05,span,false,0,H,Math.round(width/3)*2);
  windowBand(left-.075,1.49+level*.05,3.02,true,0,H,2);
  panel(left-.075,(3+back)/2,.15,back-3);
  for(const s of [-1,1]){
   const bay=cx+s*width/4;
   windowBand(bay,back+.075,width*.33,false,.73,2.38,2);
  }
  const gap=width*.17;
  panel(cx,back+.075,gap,.15);
  for(const s of [-1,1]){
   const end=(span/2-width*.415);
   panel(cx+s*(span-end)/2,back+.075,end,.15);
  }
  // Entry wing. Offset the opening with the glazed volume's setback.
  const door=Math.max(.27,entry+.21)+(level?1.7:0),end=entry+7.69;
  panel(right+.17,(door-.05)/2,.34,door+.05);
  opening(right+.17,door+.55,.34,1.10);
  for(const y of [-.056,H+.055]){
   box(right+.17,y,door+.55,.45,.105,1.1,y<0?oak:wall,'wood');
  }
  panel(right+.17,(back+door+1.1)/2,.34,back-door-1.1);
  if(end>back)panel(right+.17,(back+end)/2,.34,end-back);
  if(entry<0)panel(right+.17,entry/2-.025,.34,-entry-.05);
  panel(3.31,entry-.08,3.09,.16,H,level?0xcfc4b0:oak);
  panel(4.89,entry+.94,.16,1.88);
  windowBand(4.89,entry+2.74,1.72,true,level?0:1.4,H,2);
  panel(4.89,entry+5.645,.16,4.09);
  windowBand(3.30,end+.085,3.04,false,.58,2.25,3);
  const slab=(x,d,w,l,y)=>box(x,y,d,w,.12,l,y<0?0xc49a72:wall,y<0?'boards':'plain');
  const wing=(y)=>{
   slab(2.64,entry+3.845,1.84,7.69,y);
   slab(4.2,stair-.765,1.28,1.53,y);
   slab(4.2,stair+run+.65,1.28,1.3,y);
  };
  if(upper){
   wing(level?-.06:H+.06);
   slab(3.28,entry+3.845,3.12,7.69,level?H+.06:-.06);
   block(3.49,stair,3.57,stair+run);
   if(level){
    block(3.56,stair-.06,4.9,stair);
    box(4.19,.46,stair-.03,1.25,.92,.06,trim);
    box(3.53,.46,stair+run/2,.08,.92,run,trim);
    box(3.53,.94,stair+run/2,.116,.045,run,oak,'wood');
    stop('landing','Upper landing',2.88,end-.55,2.58,door+.5);
   }else{
    block(3.56,stair+run,4.9,stair+run+.08);
    // Enclose the shared stairwell across the inter-floor plenum.
    const h=(RISE+H)/2;
    box(4.89,h,stair+run/2,.16,RISE-H,run,wall);
    box(3.53,h,stair+run/2,.09,RISE-H-.009,run,oak,'wood');
    box(4.2,h,stair+.063,1.26,RISE-H-.012,.12,wall);
    box(4.2,h,stair+run-.063,1.26,RISE-H-.012,.12,wall);
    for(let i=0;i<18;i++){
     const d=stair+(i+.5)*run/18,y=(i+1)*RISE/18;
     box(4.18,y/2-.012,d,1.23,y-.024,run/18,trim);
     box(4.18,y-.018,d-.012,1.235,.036,run/18+.016,oak,'wood');
     box(3.53,(y+.84)/2,d,.04,y+.84,.04,trim);
     if(i%3===0)box(4.18,y-.056,d-.142,1.1,.016,.01,0xffcf89,'lit');
    }
    beam([3.53,.88,stair],[3.53,.88+RISE,stair+run],.033,oak);
    stop('stairs','Staircase',4.08,stair-.54,4.12,stair+3.7,3.11);
   }
  }else{
   for(const y of [-.06,H+.06])slab(3.28,entry+3.845,3.12,7.69,y);
  }
  for(const d of [entry+1,entry+4.2,entry+6.9])light(2.53,d);
  furnish({...kit,level,upper,cx,left,right,door,entry,end,back,accent,index,
   stop,rect,block,panel,opening});
 }
 stops.sort((a,b)=>Number(b.id==="living")-Number(a.id==="living"));
 kit.finish();
 const restore=retainDeck(home,root,front);
 home.add(root);
 const inside=(x,d,level)=>x>=1.81-width+.14*level&&x<=4.82&&
  (x<1.6?d>=0&&d<=8.27-.07*level:d>=entry&&d<=entry+7.69)&&
  !blocks[level].some(([l,t,r,b])=>x>l&&x<r&&d>t&&d<b);
 const onStairs=(x,d)=>upper&&x>3.57&&d>=stair&&d<=stair+run;
 // Resolve axes separately to slide along cabinets. Substeps keep a stalled
 // frame or high-speed key repeat from skipping a partition or stair rail.
 function move(x,z,nextX,nextZ,y=eye){
  let d=glass-z,level=Number(upper&&y>eye+RISE/2);
  const n=Math.max(1,Math.ceil(Math.hypot(nextX-x,nextZ-z)/.07));
  const dx=(nextX-x)/n,dd=(z-nextZ)/n;
  for(let j=0;j<n;j++){
   if(inside(x+dx,d,level))x+=dx;
   if(inside(x,d+dd,level))d+=dd;
   if(onStairs(x,d))level=Number(d>stair+run/2);
  }
  return [x,eye+(onStairs(x,d)?RISE*(d-stair)/run:RISE*level),glass-d];
 }
 return {group:home,stops,move,dispose(){home.remove(root);restore();kit.dispose();}};
}
