// Furnishings are anchored to the glazed bays and the media partition, not
// scaled copies. Keep their collision envelopes in the same plan coordinates.
const ash=0xa9724e,ivory=0xf6efe1,linen=0xe3d9c6,walnut=0x654334,black=0x212326,
 brass=0xb7814c,opal=0xffe1b5,stone=0xe7dfd1,slate=0x505254;

export function furnish(plan){
 const {level,upper,cx:x,left:L,right:R,door,entry,end,back,accent,index,
  stop,rect,panel,opening,box,orb,light,beam,shadow}=plan;
 function solid(x,d,w,l){rect(x,d,w,l);shadow(x,d,w,l);}
 const post=(x,d,y,h,r,c,t=r,f)=>beam([x,y,d],[x,h,d],r,c,f,t);
 function plant(x,y,d,s=1){
  post(x,d,y,y+.35*s,.14*s,stone,.2*s,'stone');
  post(x,d,y+.35*s,y+.37*s,.172*s,walnut);
  for(let i=0;i<11;i++){
   const a=i*2.4,r=s*(.07+i*.021),u=x+r*Math.sin(a),v=d+r*Math.cos(a),h=y+s*(1.26-.062*i);
   beam([x,y+.35*s,d],[u,h,v],.009*s,0x475a2b);
   orb(u,h,v,.155*s,.33*s,.119*s,[0x536d38,0x768a42,0x344d32][i%3]);
  }
 }
 function books(x,y,d,n){
  for(let i=0;i<n;i++){
   const h=.2+.07*Math.sin(i*5);
   box(x+i*.048,y+h/2,d,.045,h,.165,[walnut,accent,linen,slate,brass][i%5]);
   box(x+i*.048,y+h*.7,d-.084,.04,.008,.006,ivory);
  }
 }
 function lamp(x,y,d){
  post(x,d,y,y+.03,.135,brass);
  post(x,d,y+.03,y+.37,.022,black);
  post(x,d,y+.27,y+.54,.178,opal,.146,'lit');
 }
 // Diptychs with relief-cut disks, inlaid ribs and a narrow ash frame.
 function relief(x,d,side){
  for(const s of [-1,1]){
   const a=d+s*.378;
   box(x,1.53,a,.052,1.02,.672,walnut,'wood');
   box(x+side*.029,1.53,a,.018,.972,.626,linen,'fabric');
   beam([x+side*.037,1.54+s*.164,a],[x+side*.055,1.54+s*.164,a],.236,s===1?brass:accent);
   for(let j=0;j<10;j++){
    const h=.12+.18*(1+Math.sin(j*.35+s));
    box(x+side*.068,1.164+h*.5,a+(j-4.5)*.048,.019,h,.024,s===1?accent:walnut,'wood');
   }
  }
 }
 function rug(x,d,w,l){
  box(x,.012,d,w,.024,l,0xc1ab8a,'fabric');
  for(const s of [-1,1]){
   box(x,.026,d+s*(l/2-.092),w-.084,.008,.046,accent,'fabric');
   box(x+s*(w/2-.058),.026,d,.038,.008,l-.198,walnut,'fabric');
  }
 }
 function bed(x,d){
  solid(x,d,2.34,2.18);
  box(x,.16,d,2.17,.23,2.08,walnut,'wood',.04);
  box(x,.39,d,2.27,.31,2.08,linen,'fabric',.1);
  box(x,.564,d-.11,2.33,.225,1.93,ivory,'fabric',.095);
  box(x,.54,d-.744,2.39,.38,.72,accent,'fabric',.076);
  for(const s of [-1,1]){
   for(let i=0;i<3;i++){
    box(x,.7345,d-.74+s*(.206+i*.032),2.24,.014,.014,i===1?linen:walnut,'fabric');
   }
   box(x+s*.53,.728,d+.64,.975,.224,.53,linen,'fabric',.106);
   box(x+s*.48,.776,d+.38,.72,.22,.4,ivory,'fabric',.096);
   box(x+s*.49,.826,d+.13,.594,.256,.297,accent,'fabric',.126);
   const a=x+s*1.53;
   solid(a,d+.89,.61,.55);
   box(a,.26,d+.89,.61,.52,.55,walnut,'wood',.035);
   for(let i=0;i<2;i++)box(a,.18+i*.215,d+.61,.57,.2,.029,ash,'wood');
   lamp(a,.52,d+.88);
  }
 }
 function drapes(y,n){
  for(const sign of [-1,1]){
   for(let i=0;i<n;i++){
    const x=(sign===1?R:L)-sign*(.12+i*.088);
    post(x,y+.024*(i%2),.035,2.56,.064,i%2?ivory:linen,.048,'fabric');
   }
  }
 }
 function wardrobe(x,d,n){
  solid(x,d,n*.54,.57);
  box(x,1.2,d,n*.54,2.4,.55,walnut,'wood');
  for(let i=0;i<n;i++){
   const a=x+(i-(n-1)/2)*.54;
   if(level&&(i===2||i===3||i===6)){
    for(let j=0;j<5;j++){
     const y=.177+j*.435;
     box(a,y,d-.408,.532,.041,.306,ash,'wood');
     if(j===3&&i===2)plant(a,y+.025,d-.435,.292);
     else if(j===1&&i===6)books(a-.18,y+.025,d-.416,8);
     else for(let k=0;k<2+(j+i)%2;k++)box(a,y+.077+k*.103,d-.423,.397,.102,.251,
      [ivory,accent,slate,linen][(i+j+k)%4],'fabric',.042);
    }
    box(a-.251,1.17,d-.421,.026,2.18,.303,ash,'wood');
    box(a+.251,1.17,d-.421,.026,2.18,.303,ash,'wood');
    box(a,2.273,d-.421,.541,.04,.301,ash,'wood');
    continue;
   }
   box(a,1.22,d-.287,.532,2.31,.047,ash,'wood');
   box(a+(i%2?-.21:.21),1.07,d-.332,.019,.45,.042,brass);
  }
 }
 // Glazed foyer and an inset home energy display beside the ash door.
 if(!level){
  box(3.11,1.22,entry+.025,1.24,2.47,.066,[0x815039,0x40372d,0x65361f,0x724327][index],'wood');
  box(3.56,1.14,entry+.113,.039,.97,.071,brass);
  box(4,1.22,entry+.024,.41,2.44,.078,slate);
  box(2.16,1.35,entry+.04,.36,.55,.09,black,'plain',.03);
  for(let i=0;i<7;i++)box(2.16,1.42-i*.026,entry+.09,.21-.02*i,.012,.008,0x36cbb0,'lit');
  stop('entry','Entry hall',2.65,entry+2.91,3.26,entry+.15);
  rug(2.87,entry+1.94,1.04,3.56);
  for(let i=0;i<6;i++)box(3.5-i*.167,1.22,entry+.068,.011,2.426,.021,walnut,'wood');
  for(let i=0;i<3;i++)box(4,1.02+i*.56,entry+.072,.414,.031,.039,black);
  plant(4.515,0,entry+.415,1.12);solid(4.515,entry+.415,.49,.49);
  if(!upper){
   wardrobe(3.22,end-.32,5);
   solid(4.45,entry+4.53,.67,1.91);
   box(4.45,.23,entry+4.53,.66,.44,1.9,ash,'wood');
   box(4.45,.49,entry+4.53,.67,.12,1.91,accent,'fabric',.06);
   plant(4.45,0,entry+5.93);
  }
 }
 if(level){
  // An inset gallery at the blind end of the landing. The upper facade
  // has vertical screening, not another entrance to the house.
  const gallery=3.28;
  solid(gallery,entry+.265,2.346,.493);
  box(gallery,.57,entry+.255,2.346,.395,.483,walnut,'wood');
  box(gallery,.78,entry+.255,2.381,.041,.516,stone,'stone');
  for(let j=-1;j<=1;j++){
   box(gallery+j*.771,.578,entry+.5,.756,.343,.031,ash,'wood');
   box(gallery+j*.771,.614,entry+.53,.224,.015,.036,brass);
  }
  for(let j=-7;j<=7;j++){
   const h=.722+.28*Math.cos(j*.65+index)+.214*Math.sin(j*.765);
   const u=gallery+j*.111;
   box(u,1.615,entry+.081,.09,h,.138,[brass,accent,walnut,ash][(j+7)%4],'wood');
  }
  plant(gallery-.91,.802,entry+.25,.564);
  orb(gallery+.87,1.013,entry+.239,.337,.417,.329,accent,'stone');
  post(gallery+.87,entry+.239,1.17,1.293,.082,accent,.062);
  light(gallery,entry+.553);
  panel((L-.14)/2,3.5,-.14-L,.15);
  opening(.47,3.5,1.22,.15);panel((R+1.08)/2,3.5,R-1.08,.15);
  box(x,.69,3.32,2.46,1.38,.185,ash,'wood');
  for(let i=-18;i<=18;i++)box(x+i*.11,1.286,3.38,.077,2.58,.074,i%2?walnut:ash,'wood');
  for(const s of [-1,1]){
   box(x+s*1.96,1.432,3.325,.041,1.93,.028,opal,'lit');
   box(x+s*.648,1.758,3.312,1.253,.812,.037,linen,'fabric');
   beam([x+s*.648,1.798,3.28],[x+s*.648,1.798,3.251],.284,s===1?accent:brass);
  }
  relief(L+.045,5.75,1);
  relief(1.812,entry+4.57,1);
  rug(x,1.85,4.1,2.98);
  bed(x,2.06);drapes(.34,12);
  light(x-1.96,1.36);light(x+1.96,1.36);
  stop('bedroom','Upper suite',.5,.73,x,2.31,.91);
  wardrobe(x-1.2,back-.31,8);
  plant(L+.48,0,4.14,1.33);
  light(x-1,5.61);
  rug(x-1.3,5.62,3.9,2.13);
  const seat=x-1.86;
  solid(seat,5.78,1.55,.68);
  box(seat,.165,5.78,1.31,.293,.47,walnut,'wood',.033);
  box(seat,.389,5.78,1.55,.221,.68,accent,'fabric',.095);
  box(seat+.37,.524,5.78,.318,.052,.225,ivory);
  box(seat+.39,.569,5.78,.29,.042,.201,black);
  for(let j=0;j<3;j++)box(seat-.52,.5,5.78+j*.044,.422,.007,.01,brass);
  stop('dressing','Dressing room',-1.6,4.38,x-1.4,7.81);
 }else{
  // Sliding doorways either side of the timber media wall.
  const a=L+.17,b=R-.19;
  panel(L+.085,5.4,.17,.13);opening(a+.52,5.4,1.04,.13);
  panel((a+b)/2,5.4,b-a-2.08,.13,2.578,walnut);
  opening(b-.52,5.4,1.04,.13);panel(R-.095,5.4,.19,.13);
  const media=x-.68;
  box((a+b)/2,1.288,5.312,b-a-2.08,2.576,.058,ash,'wood');
  relief(L+.036,4.09,1);
  for(const s of [-1,1])for(let i=0;i<6;i++){
   const u=media+s*(1.18+.073*i);
   if(u>a+1.1&&u<b-1.1)box(u,1.285,5.262,.047,2.57,.062,walnut,'wood');
  }
  box(media,1.48,5.225,2.1,1.15,.125,black,'plain',.03);
  box(media,1.48,5.159,2.035,1.091,.011,0x17232b);
  box(media,.39,5.1,3.5,.44,.44,linen,'plain',.021);
  solid(media,5.1,3.5,.44);
  for(let i=0;i<4;i++)box(media+(i-1.5)*.857,.39,4.872,.847,.407,.025,ivory);
  plant(media-1.435,.612,5.07,.61);books(media+1.075,.62,5.09,9);
  box(media,.668,5.08,1.35,.11,.13,black,'fabric',.025);
  box(media,.158,5.06,3.36,.024,.39,opal,'lit');
  // Upholstered sofa, timber plinth, woven rug and stone coffee table.
  box(x-.7,.015,2.38,3.28,.032,2.95,0xbaa793,'fabric');
  for(const s of [-1,1])for(const t of [0,.044])
   box(x-.7+s*(1.55-t),.033,2.38,.018,.004,2.84,walnut,'fabric');
  const sofa=x-.77;
  solid(sofa,2.75,2.83,.98);
  box(sofa,.216,2.75,2.8,.3,.94,0x938576,'fabric',.05);
  box(sofa,.58,3.13,2.8,.62,.23,linen,'fabric',.082);
  for(let i=-1;i<=1;i++){
   box(sofa+i*.89,.41,2.62,.885,.166,.698,ivory,'fabric',.068);
   box(sofa+i*.89,.685,2.918,.878,.24,.454,[accent,0x6d7e78,0xcfbba5][i+1],'fabric',.09);
  }
  for(const s of [-1,1]){
   box(sofa+s*1.35,.45,2.73,.164,.53,.89,linen,'fabric',.06);
   box(sofa+s*1.1,.644,2.68,.426,.403,.223,s<0?ivory:accent,'fabric',.094);
  }
  solid(media,1.56,1.07,1.07);
  post(media,1.56,.035,.34,.31,black);post(media,1.56,.34,.4,.58,stone,.58,'stone');
  box(media-.156,.425,1.53,.32,.05,.232,accent);box(media-.15,.46,1.53,.285,.023,.18,linen);
  plant(media+.247,.4,1.61,.31);
  drapes(.197,6);
  // The island shifts only as much as necessary to clear the foyer door.
  const k=.57,d=Math.max(3,door+2.37);
  solid(k-.13,d,1.16,2.96);
  box(k,.49,d,.84,.98,2.84,slate);
  box(k-.13,1,d,1.16,.071,2.96,ivory,'stone',.017);
  for(let i=-1;i<=1;i++){
   const u=d+i*.97;
   solid(k-.97,u,.475,.475);
   post(k-.97,u,0,.039,.214,black);
   post(k-.97,u,.03,.68,.046,black);post(k-.97,u,.68,.74,.24,ash,.24,'wood');
   post(k-.97,u,.74,.79,.228,accent,.228,'fabric');
   post(k,u,1.98,2.578,.013,black);post(k,u,1.88,2.08,.18,brass,.132);
   post(k,u,1.861,1.89,.164,opal,.164,'lit');
   for(let j=0;j<3;j++)box(.143,.218+j*.298,u,.031,.286,.932,ash,'wood');
  }
  // Appliance wall with a lit stone backsplash and integrated extractor.
  box(1.395,1.43,d,.059,.978,2.78,0x81746a,'stone');
  for(let i=0;i<5;i++){
   box(1.251,2.082,d+(i-2)*.552,.325,.793,.544,index%2?ash:slate,'wood');
   box(1.073,1.771,d+(i-2)*.552,.039,.018,.39,brass);
  }
  box(1.19,1.669,d,.211,.023,2.715,opal,'lit');
  box(1.21,.497,d,.403,1,2.828,slate);
  box(1.203,1.013,d,.4,.046,2.882,stone,'stone');
  box(.555,.494,d-1.433,.746,.676,.031,black);
  box(.555,.422,d-1.453,.67,.468,.02,0x393d44);
  box(.555,.68,d-1.495,.645,.038,.07,brass);
  for(const u of [.29,.814])beam([u,.76,d-1.455],[u,.76,d-1.493],.035,slate);
  plant(1.173,1.04,d+1.13,.482);
  for(let j=0;j<3;j++){
   const u=d-.55-.192*j;
   post(1.18,u,1.04,1.269+j*.048,.081,j===1?ivory:walnut);
   post(1.18,u,1.269+j*.048,1.301+j*.048,.084,ash);
  }
  box(.5,1.04,d-.65,.62,.022,.69,black,'plain',.011);
  for(const s of [-1,1])post(.5,d-.65+s*.16,1.052,1.055,.128,slate);
  box(.49,1.043,d+.695,.53,.017,.578,slate);
  box(.49,1.055,d+.695,.447,.009,.52,black);
  post(.81,d+.7,1.04,1.366,.022,brass);
  beam([.81,1.36,d+.7],[.55,1.36,d+.7],.021,brass);
  post(.55,d+.7,1.29,1.36,.021,brass);
  light(x-.45,1.6);light(x-.7,4.12);light(-.57,1);
  stop('living','Living room',-.92,.53,sofa,2.99,.942);
  stop('kitchen','Kitchen',-1.1,.81,.38,d,1.22);
  if(!upper){
   const bx=(L-1.2)/2;
   box(bx,.63,back-.095,2.32,1.26,.14,ash,'wood');
   relief(-1.346,6.767,-1);
   for(let j=0;j<4;j++){
    box(L+1.24+j*.091,1.596,back-.115,.097,1.944,.143,j%2?linen:ivory,'fabric');
    box(bx+1.45+j*.083,1.553,back-.122,.094,1.967,.132,j%2?linen:ivory,'fabric');
   }
   bed(bx,back-1.29);
   stop('bedroom','Garden bedroom',L+.49,5.79,bx,7.37,.886);
  }else{
   const u=x-1.3;
   solid(u,back-.39,2.29,.74);
   box(u,.78,back-.39,2.29,.085,.74,ash,'wood',.024);
   for(const s of [-1,1])box(u+s*.994,.386,back-.39,.109,.773,.65,black);
   box(u,1.23,back-.378,.986,.553,.1,black,'plain',.036);
   post(u,back-.378,.81,1.1,.044,black);
   lamp(u+.86,.81,back-.46);
   books(u-.97,.823,back-.31,8);
   box(u,.84,back-.624,.57,.033,.184,black);
   for(let i=0;i<5;i++)box(u,.861,back-.56-i*.032,.522,.009,.016,slate);
   orb(u+.477,.853,back-.617,.087,.072,.14,black);
   // A shallow reference shelf built against the study return.
   for(let i=0;i<3;i++){
    const h=.89+i*.46;
    box(L+.174,h,6.558,.35,.052,1.71,ash,'wood');
    for(let j=0;j<6+i*2;j++){
     const v=.257+.08*Math.sin(j*37+i);
     box(L+.192,h+v/2+.029,6.143+j*.061,.206,v,.058,[slate,linen,brass,accent][j%4]);
    }
    box(L+.273,h-.038,6.563,.033,.017,1.522,opal,'lit');
   }
   post(u,back-1.28,0,.48,.091,black);
   box(u,.49,back-1.28,.619,.133,.56,accent,'fabric',.057);
   box(u,.79,back-1.55,.615,.67,.117,accent,'fabric',.054);
   solid(u,back-1.28,.62,.61);plant(L+.43,0,back-.55);
   stop('study','Garden study',-2.07,5.93,u,7.91);
  }
  light(x-1.04,6.44);
 }
 // Porcelain wet room with a walk-in rain shower, floating basin and WC.
 const divider=level?4.83:5.4;
 panel(-1.232,(divider+back)/2,.135,back-divider);
 if(level){
  panel(-.963,divider,.416,.13);opening(-.11,divider,1.294,.13);
  panel((R+.537)/2,divider,R-.537,.13);
 }
 const length=back-divider;
 box(.107,.016,(divider+back)/2,2.58,.032,length,stone,'stone');
 for(let i=0;i<4;i++)box(-.95+i*.646,.035,(divider+back)/2,.008,.006,length,0x998977);
 const v=divider+.856;
 // Dark porcelain courses turn around the vanity and behind the towel bar.
 const tile=[0x41535b,0x465e5a,0x49474a,0x65594d][index];
 for(let i=0;i<6;i++)for(let j=0;j<5;j++){
  box(R-.013,.261+j*.513,divider+.082+(i+.5)*(length-.082)/6,.033,.51,(length-.082)/6-.004,tile,'stone');
 }
 for(let i=0;i<2;i++){
  const d=v+.742+.34*i;
  beam([1.206,1.456,d-.161],[1.206,1.456,d+.161],.024,brass);
  beam([1.21,1.456,d],[1.397,1.456,d],.026,brass);
  box(1.173,1.168,d,.092,.626,.293,i?accent:linen,'fabric',.036);
  for(let j=0;j<2;j++)box(1.124,.94+j*.04,d,.012,.016,.288,i?linen:accent);
 }
 solid(.999,v,.76,1.04);
 box(1.06,.53,v,.692,.489,1.04,ash,'wood');
 box(1.06,.805,v,.72,.091,1.062,stone,'stone');
 post(1.01,v,.851,.965,.168,ivory,.227,'stone');
 post(1.01,v,.966,.968,.201,0x99938c);
 post(1.01,v,.969,.972,.143,0xcac5bd);
 post(1.01,v,.973,.976,.031,black);
 post(1.191,v+.347,.851,1.036,.053,accent);
 post(1.191,v+.347,1.033,1.077,.019,brass);
 box(1.182,1.081,v+.347,.087,.018,.021,brass);
 box(.695,.531,v,.025,.022,.992,walnut);
 box(.674,.613,v,.037,.018,.491,brass);
 post(1.308,v,.849,1.149,.023,brass);beam([1.31,1.149,v],[1.093,1.149,v],.023,brass);
 box(1.369,1.605,v,.041,.956,.976,brass);
 box(1.342,1.605,v,.022,.912,.894,0x97aaa9);
 for(const s of [-1,1])box(1.321,1.6,v+s*.451,.043,.93,.034,opal,'lit');
 solid(-.695,back-.498,.93,.976);
 box(-.695,.08,back-.498,.93,.112,.976,ivory,'stone');
 box(-.695,1.11,back-.978,.93,2.17,.018,0xb7d6d6,'glass');
 post(-.235,back-.978,.034,2.22,.019,brass);
 beam([-1.163,2.165,back-.52],[-.676,2.165,back-.52],.018,brass);
 post(-.676,back-.52,2.094,2.164,.152,brass);
 solid(.834,back-.42,.52,.774);
 box(.834,.47,back-.17,.485,.805,.29,ivory,'plain',.048);
post(.834,back-.463,.032,.368,.163,ivory,.22);
 orb(.834,.364,back-.463,.511,.277,.659,ivory);
 post(.834,back-.163,.873,.889,.041,brass);
 orb(.834,.522,back-.46,.518,.07,.657,linen);
 light(.02,back-1.25);
 if(level)stop('ensuite','En suite',.217,divider+.416,-.53,back-.61,1.176);
 else stop('bath','Bathroom',-.43,divider+.414,1.19,v+.55,1.02);
}
