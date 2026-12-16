// Public seating and workroom fittings are assembled in metres and batched
// with the same materials as the rest of each floor. Front faces along +Z.
import * as T from 'three';
import parts from './bentwood.json' with {type:'json'};

const banquette=parts.map(({name,finish,position,normal,index})=>{
 const g=new T.BufferGeometry();
 const uv=[];
 for(let i=0;i<position.length;i+=3){
  const [x,y,z]=position.slice(i,i+3);
  // Steam-bent timber grain follows the turn from seat into back.
  uv.push(Math.abs(normal[i])>.8?z:x,y-z);
 }
 g.setAttribute('position',new T.Float32BufferAttribute(position,3));
 g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setIndex(index);
 return {name,finish,g};
});

const up=new T.Vector3(0,1,0);
function place(k,point,build){
 const first=k.parts.length;
 build();
 for(let n=first;n<k.parts.length;n++){
  const m=k.parts[n];
  m.position.applyAxisAngle(up,point.angle);
  m.rotateOnWorldAxis(up,point.angle);
  m.position.x+=point.x;
  m.position.z+=point.z;
 }
}

export function seating(k,point,fabric,timber='oak'){
 place(k,point,()=>{
  for(const {g,finish,name} of banquette){
   if(finish==='fabric'){
    for(const x of [0,.784])k.add(name,g,fabric,x,.053,0);
   }else k.add(name,g,timber,0,.053,0);
  }
  for(const x of [-.625,.625]){
   k.box('Bench sled foot','graphite',x,.075,0,.072,.044,.54,.006);
   for(const side of [-1,1]){
    k.bar('Raked bench support','graphite',[x,.09,side*.229],[x,.37,side*.14],.027);
   }
   k.box('Bench stretcher','brass',x,.374,0,.087,.024,.45,.004);
  }
  k.box('Underseat shadow rail','graphite',0,.321,0,1.26,.068,.08,0);
  k.box('Timber edge inlay','brass',0,.402,.316,1.54,.008,.002,0);
 });
}

// Only furnish full-height returns between passage junctions, or the parts
// of a glazed frontage outside its doorway, sign, pilasters and reader.
export function corridorBays(layout){
 const bays=[];
 for(const passage of layout.circulation){
  const horizontal=passage.axis==='H';
  const along=horizontal?'x':'z',across=horizontal?'z':'x';
  const span=horizontal?'w':'d',depth=horizontal?'d':'w';
  const half=passage[span]/2;
  for(const room of layout.rooms){
   const delta=room[across]-passage[across],side=Math.sign(delta);
   if(Math.abs(Math.abs(delta)-(room[depth]+passage[depth])/2)>.01)continue;
   const start=Math.max(passage[along]-half,room[along]-room[span]/2)+.37;
   const end=Math.min(passage[along]+half,room[along]+room[span]/2)-.37;
   const door=horizontal?room.doorX:room.doorZ;
   const keep=room.doorWidth/2+.72;
   const intervals=room.parent===passage.id?[[start,door-keep],[door+keep,end]]:[[start,end]];
   const offset=passage[across]+side*(passage[depth]/2-.514);
   const angle=horizontal?(side===1?Math.PI:0):-side*Math.PI/2;
   for(const [a,b] of intervals){
    if(b-a<1.68)continue;
    const count=Math.min(3,Math.ceil((b-a)/9));
    for(let i=0;i<count;i++){
     const length=(b-a)/count;
     const center=a+Math.min(1.9,length/2)+i*length;
     bays.push({[along]:center,[across]:offset,angle,length,passage:passage.id,wall:room.parent!==passage.id});
    }
   }
  }
 }
 // Prioritise the main arrival, then spread the rest across branches.
 const chosen=[];
 bays.sort((a,b)=>a.passage-b.passage||a.x-b.x||a.z-b.z);
 for(const bay of bays){
  if(chosen.length>=8)break;
  if(chosen.some(b=>Math.hypot(b.x-bay.x,b.z-bay.z)<3.55))continue;
  chosen.push(bay);
 }
 return chosen;
}

function vase(k,size=1){
 k.cylinder('Fluted stoneware pot','terrazzo',0,.323,0,.165,.54,.206);
 k.cylinder('Inset soil','soil',0,.594,0,.181,.016);
 for(let n=0;n<13;n++){
  const a=2.39996*n,rad=.085+.026*(n%3),x=Math.sin(a)*rad,z=Math.cos(a)*rad;
  const h=.69+.085*(n%6)*size;
  k.bar('Fresh stems','leaf',[0,.588,0],[x,h,z],.005);
  k.leaf('Broad frond',x,h,z,(.19+.029*(n%4))*size,a);
 }
}

function periodicals(k){
 k.cylinder('Table shoe','graphite',0,.075,0,.203,.04);
 k.cylinder('Reading table stem','brass',0,.343,0,.038,.502);
 k.cylinder('Stone side table','terrazzo',0,.6,0,.282,.034);
 for(let i=0;i<3;i++){
  const a=i*.22-.36;
  k.box('Journal cover',['clay','sage','fabric'][i],0,.623+i*.023,0,.213,.012,.298,0,a);
  k.box('Journal pages','linen',0,.634+i*.023,0,.205,.01,.29,0,a);
 }
}

export function furnishCirculation(k,layout,schedule,facility,level){
 const bays=corridorBays(layout);
 bays.forEach((bay,index)=>{
  const seed=facility+level+index;
  const timber=['oak','walnut'].includes(schedule.body)?schedule.body:facility%2?'walnut':'oak';
  seating(k,bay,['fabric','sage','leather','clay'][seed%4],timber);
  if(bay.length>=3.7)place(k,bay,()=>{
   const start=k.parts.length;
   if(seed%2)vase(k,.8);else periodicals(k);
   for(let i=start;i<k.parts.length;i++)k.parts[i].position.x+=1.25;
  });
  if(bay.wall)place(k,bay,()=>{
   // An acoustic textile relief in a shallow metal reveal, clear of the seat.
   k.box('Textile mounting cleat','graphite',0,1.83,-.412,1.35,.17,.032,0);
   k.box('Framed textile art',schedule.trim,0,1.83,-.38,1.41,.81,.039,.005);
   k.box('Woven ground','linen',0,1.83,-.356,1.37,.77,.014,0);
   for(let n=0;n<13;n++){
    const h=.22+(.5+.5*Math.sin(n*.6+seed))*.38;
    k.box('Woven relief',['slate','sage','clay'][Math.floor(n/5)],(n-6)*.094,1.83+.07*Math.cos(seed+n*.6),-.338,.084,h,.024,0);
   }
  });
 });
 return bays.length;
}

// Slim casework against free wall segments. The backs sit ahead of any
// trunking, with a clear approach in front of every cabinet.
function sideboard(k,identity,mode){
 const body=['field','cart'].includes(mode)?'graphite':'walnut';
 k.box('Inset base',body,0,.126,0,1.07,.138,.34,0);
 k.box('Storage carcass',body,0,.513,0,1.18,.636,.435,.006);
 for(const side of [-1,1]){
  k.box('Cabinet face',mode==='cart'?'porcelain':identity.accent,side*.291,.513,.223,.572,.618,.015,0);
  k.box('Recessed door pull',identity.metal,side*.065,.652,.242,.014,.153,.023,0);
 }
 k.box('Counter edge',identity.metal,0,.842,0,1.21,.022,.462,0);
 k.box('Work surface','terrazzo',0,.874,0,1.22,.042,.475,.004);
 if(mode==='service'){
  k.box('Espresso machine','graphite',-.294,1.103,0,.417,.416,.372,.017);
  k.box('Coffee tray','steel',-.294,.925,.2,.396,.026,.161,0);
  k.box('Espresso brew head','steel',-.294,1.237,.226,.413,.114,.105,.005);
  k.box('Espresso indicator','blue',-.294,1.242,.281,.11,.013,.003,0);
  for(const x of [-.395,-.194]){
   k.cylinder('Brew spout','steel',x,1.153,.235,.022,.057);
   k.cylinder('Espresso cup','porcelain',x,.975,.232,.03,.074,.042);
   k.cylinder('Coffee','soil',x,1.013,.232,.036,.002);
  }
  k.box('Serving tray','oak',.303,.911,0,.468,.032,.33,.006);
  for(const x of [.168,.3,.432])for(const z of [-.073,.073]){
   k.cylinder('Ceramic tumbler','porcelain',x,.986,z,.045,.118,.053);
  }
 }else if(mode==='field'){
  for(const x of [-.29,.29]){
   k.box('Equipment transit case','slate',x,1.034,0,.515,.278,.382,.015);
   k.box('Impact seal','rubber',x,1.09,0,.521,.016,.39,0);
   for(const s of [-1,1])k.box('Case clasp','steel',x+s*.18,1.09,.201,.04,.082,.017,0);
   k.box('Equipment tag','porcelain',x,1.027,.195,.121,.04,.01,0);
  }
  for(const dx of [-.29,.29])k.box('Instrument tray post','steel',dx,1.37,-.213,.028,.949,.024,0);
  k.box('Charging shelf','graphite',0,1.712,-.072,1.04,.038,.294,.003);
  for(const x of [-.385,-.245,-.105,.035,.175,.315]){
   k.box('Battery cradle','rubber',x,1.766,-.067,.113,.07,.156,0);
   k.box('Removable module','slate',x,1.877,-.067,.092,.152,.127,.009);
   k.box('Charge status','blue',x,1.774,.013,.032,.009,.005,0);
  }
 }else if(mode==='cart'){
  k.box('Sealed instrument case','porcelain',-.291,1.124,0,.49,.458,.37,.016);
  k.box('Instrument control','instrumentDisplay',-.291,1.12,.187,.385,.204,.006,0);
  for(let n=0;n<3;n++){
   k.box('Stacking specimen tray','steel',.272,.933+n*.076,0,.497,.075,.38,.004);
   k.box('Tray inset','graphite',.272,.933+n*.076,.192,.15,.021,.005,0);
  }
 }else{
  k.box('Periodical rack','oak',0,1.24,-.176,1.109,.69,.037,0);
  for(const y of [.914,1.26]){
   k.box('File shelf',body,0,y,0,1.102,.038,.39,.003);
   for(let n=0;n<11;n++){
    const x=(n-5)*.089,half=.113+.013*((identity.seed+n)%3);
    k.box('Portfolio binder',['clay','slate','linen','fabric'][(n+identity.seed)%4],x,y+.019+half,0,.078,half*2,.264,0);
    k.box('Spine label','porcelain',x,y+.19,.134,.049,.063,.004,0);
   }
  }
 }
}

function roomMode(r,identity,kind){
 if(['stage','performance','accessible-home','studio','observatory','test-track'].includes(kind))return null;
 if(['lab','research','clinical','grow'].includes(kind)||['living-systems','care'].includes(identity.kind))return 'cart';
 if(r.fitout.technical||['industrial','servers'].includes(kind)||['media','making','mobility','operations'].includes(identity.kind))return 'field';
 if(['lounge','dining','meeting'].includes(kind)||identity.kind==='hospitality')return 'service';
 return 'records';
}

export function furnishWallBays(k,r,identity,kind){
 const mode=roomMode(r,identity,kind);
 if(!mode)return [];
 const bounds=[],box=new T.Box3();
 for(const m of k.parts){
  if(!m.geometry.boundingBox)m.geometry.computeBoundingBox();
  m.updateMatrix();
  box.copy(m.geometry.boundingBox).applyMatrix4(m.matrix);
  if(box.min.y>2.16||box.max.y<.078)continue;
  bounds.push([box.min.x,box.max.x,box.min.z,box.max.z]);
 }
 const fits=(a,b,c,d)=>!bounds.some(([x0,x1,z0,z1])=>a<x1&&b>x0&&c<z1&&d>z0);
 const placed=[];
 const technical=mode==='cart'||mode==='field';
 const max=1+Math.min(3,Math.floor(r.w*r.d/65));
 for(const fraction of [.37,.69,.21,.86,.5]){
  for(const side of [identity.left?1:-1,identity.left?-1:1]){
   const bench=!technical&&(placed.length===1||placed.length===3);
   const halfSpan=bench?.89:.751;
   const z=r.d*fraction;
   if(z-halfSpan<.53||z+halfSpan>r.d-.34)continue;
   const x=side*(r.w/2-(bench?.56:.466));
   const lateral=bench?.377:.308;
   if(Math.abs(x)-lateral<.88)continue;
   const left=x-(side===1?lateral+.65:lateral),right=x+(side===1?lateral:lateral+.65);
   if(!fits(left,right,z-halfSpan,z+halfSpan))continue;
   const point={x,z,angle:-side*Math.PI/2};
   const furnishing=bench?'bench':placed.length===0?mode:technical?'field':'records';
   if(bench)seating(k,point,identity.seed%2?'sage':'fabric','walnut');
   else place(k,point,()=>sideboard(k,identity,furnishing));
   bounds.push([left,right,z-halfSpan-.21,z+halfSpan+.21]);
   placed.push({...point,mode:furnishing});
   if(placed.length===max)return placed;
  }
 }
 return placed;
}

// Dress both the authored and repeated tables from their actual top surface.
// Keep the conference speaker and the power hatch at the centre accessible.
export function dressTables(k,identity){
 let index=identity.seed;
 for(const top of k.parts){
  if(!['coffee table','coffee table top','home coffee table','dining table','dining table top','conference table','meeting table top'].includes(top.name))continue;
  const {x,z}=top.position;
  if(!top.geometry.boundingBox)top.geometry.computeBoundingBox();
  const y=top.position.y+top.geometry.boundingBox.max.y;
  const side=++index%2?1:-1;
  if(top.name.startsWith('dining')){
   for(const s of [-1,1]){
    const a=top.name==='dining table'?0:Math.PI/4;
    const dx=Math.sin(a)*s,dz=Math.cos(a)*s;
    const px=x+dx*.369,pz=z+dz*.369;
    k.cylinder('Stoneware plate','porcelain',px,y+.011,pz,.109,.022,.138);
    k.cylinder('Plate well','terrazzo',px,y+.023,pz,.103,.002);
    k.box('Folded linen napkin','sage',px+dz*.19,y+.006,pz-dx*.19,.08,.012,.204,0,a);
    k.box('Dessert spoon','steel',px+dz*.19,y+.014,pz-dx*.19,.014,.004,.154,0,a);
    k.cylinder('Water tumbler','porcelain',px-dz*.21,y+.062,pz+dx*.21,.035,.124,.042);
   }
  }else{
   const meeting=top.name==='conference table'||top.name==='meeting table top';
   const distance=meeting?Math.min(.86,top.geometry.boundingBox.max.x-.21):.165;
   if(meeting&&distance<.45)continue;
   const px=x+side*distance,pz=z+(meeting?.276:0);
   k.box('Sketchbook cover',identity.accent,px,y+.004,pz,.219,.008,.291,0,-.16);
   k.box('Sketchbook pages','porcelain',px,y+.017,pz,.211,.018,.284,0,-.16);
   k.bar('Drawing pencil','graphite',[px-.068,y+.031,pz-.086],[px+.054,y+.031,pz+.066],.005);
   const cx=x-side*distance;
   k.cylinder('Cork coaster','book',cx,y+.003,z,.073,.006);
   k.cylinder('Tea bowl','clay',cx,y+.047,z,.033,.082,.056);
   k.cylinder('Tea surface','soil',cx,y+.089,z,.051,.002);
  }
 }
}
