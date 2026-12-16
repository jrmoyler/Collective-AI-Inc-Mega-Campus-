import * as T from 'three';
import {Batch, cylinder, line, materials} from './geometry.js';
import {ENERGY_PADS} from './energy-sites.js';

// Cameras use +Y up, north = -Z. Each note describes the role of the
// equipment in the proposed network, separate from the scenario readings.
function stop(id,title,note,position,target) {
  return {id,title,note,position,target};
}
export const ENERGY_STOPS = [
  stop('grid','Utility intertie','Two incoming feeds meet the transformer bank. CF-21 distributes power around the campus ring.',[381,29,270],[412,4,299]),
  stop('solar','Helios solar','Roof modules, canopies and ground arrays feed inverters. Output follows available sunlight.',[-329,20,397],[-350,2,374]),
  stop('storage','Battery reserve','The converters charge or discharge the battery bank. The strips on each enclosure show stored charge.',[328,14,404],[353,2,381]),
  stop('chp','Cogeneration','The gas turbines at CF-21 supply electricity and useful heat when dispatched. Exhaust heat can also drive absorption cooling.',[417,23,311],[432,5,333]),
  stop('heat','Heat recovery','Warm water from Neural Block reaches the plate exchangers. Heat pumps raise its temperature for district heating and hot water.',[88,17,-377],[83,3,-359]),
  stop('geothermal','Ground loop','Buried loops exchange heat with the ground. The manifold and thermal tanks buffer seasonal demand without generating electricity.',[187,25,327],[213,3,305]),
  stop('cooling','Dry cooling','Air-cooled coils reject heat left after recovery. Rotating fans indicate cooling demand.',[105,16,-381],[118,3,-359]),
  stop('water','Water reuse','Aqua Meridian tests filtration and water quality. The nonpotable reuse loop stays separate from drinking water and closed cooling circuits.',[96,17,376],[116,2.2,360]),
  stop('bio','Algae and biogas','Algae help remove nutrients. The digester combines biomass and organics to supply a small heat and power pilot beside CF-25.',[89,26,400],[115,3,382]),
  stop('kinetic','Android Energy Streets','Each footfall charges a local buffer for sensors and lights. Follow an android for step-by-step recovery.',[-85,4,-41],[-80.48,.8,-47.89]),
  stop('charging','Solar charging court','Solar shelters shade public EV bays. The utility network covers demand when the panels cannot.',[-444,13,210],[-432,2.6,193]),
  stop('nexus','Vector Hub docks','Inductive pads serve mobile robots. The overhead hoods illustrate heat and condensate recovery. Separate bays serve fleet batteries.',[376,4.4,-118],[382,1.7,-123]),
  stop('backup','Critical power','Local UPS equipment bridges brief interruptions. Standby generators serve priority loads in a simulated outage.',[185,15,-390],[161,2.4,-364]),
  stop('wind','Wind study','The perimeter turbines illustrate a possible resource. Wind capacity requires site measurements and a siting study.',[72,75,667],[0,43,580]),
  stop('farm','Eden Spire','Recovered heat can warm the growing halls. Lighting and nutrient circulation still draw electrical power.',[-210,53,99],[-265,29,33]),
  stop('commons','Energy Commons','Volta Grid demonstrates and evaluates equipment connected to the existing central plant at CF-21.',[286,45,385],[330,13,319]),
  stop('yard','Terra Axis','At the Living Systems Yard, a prototype home demonstrates solar generation and household energy controls.',[-238,11,365],[-245.74,2.5,351]),
];

const steelBlue = new T.MeshStandardMaterial({name:'equipment enamel',color:0x52747b,roughness:.34,metalness:.32});
const enamel = new T.MeshStandardMaterial({name:'insulated pipe',color:0x4787b1,roughness:.44,metalness:.26});
const green = new T.MeshStandardMaterial({name:'algae culture',color:0x538744,roughness:.24,metalness:.05});
const reuse = new T.MeshStandardMaterial({name:'reuse main',color:0x8266b0,roughness:.36,metalness:.2});

// One merged draw per finish for all stationary hardware. Only fan impellers
// and the inset status lamps are dynamic, with one instanced draw per type.
export function createEnergyInfrastructure() {
  const b=new Batch(), lights=[], rotors=[];
  const box=b.box.bind(b);
  const tube=(m,x,y,z,r,h,top=r,n=12)=>cylinder(b,m,x,y,z,r,h,top,n);
  const pipe=(m,a,c,r=.09)=>line(b,m,[a,c],r);
  const lamp=(key,x,y,z,w,h,d,threshold=0)=>lights.push({key,x,y,z,w,h,d,threshold});
  function cabinet(x,z,w,h,d,material='white',floor=.2) {
    box('dark',x,floor+.12,z,w+.16,.24,d+.16);
    box(material,x,floor+h*.5+.12,z,w,h-.24,d);
    box('steel',x,floor+h+.06,z,w+.12,.12,d+.12);
    box('dark',x,floor+h*.61,z+d*.5+.018,w*.76,h*.39,.05);
    for(let i=0;i<5;i++) box('steel',x,floor+h*(.47+i*.068),z+d*.5+.052,w*.75,.036,.038);
    box('dark',x+w*.35,floor+h*.31,z+d*.5+.055,.08,.25,.09);
  }
  function vessel(x,z,r,h,material='white',base=.2) {
    tube('dark',x,base+.17,z,r+.16,.34,r+.16,20);
    tube(material,x,base+h*.5,z,r,h,r,24);
    tube('steel',x,base+h+.13*r,z,r,.26*r,r*.42,24);
    tube('dark',x,base+h+.26*r,z,r*.25,.14);
    for(const k of [.18,.8]) tube('steel',x,base+h*k,z,r+.04,.11,r+.04,24);
  }
  function panelBank(x,y,z,w,d,nx,nz) {
    const sx=w/nx,sz=d/nz;
    box('steel',x,y-.11,z,w+.14,.21,d+.14);
    for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
      box('solar',x-w/2+(i+.5)*sx,y+.047,z-d/2+(j+.5)*sz,sx-.045,.10,sz-.045);
    }
    for(let i=0;i<nx;i++) box('steel',x-w/2+(i+.5)*sx,y+.103,z,.014,.014,d-.04);
  }
  function fan(x,y,z,r) {
    tube('steel',x,y-.32,z,r+.12,.5,r+.12,24);
    tube('night',x,y-.08,z,r,.06,r,24);
    tube('steel',x,y+.11,z,.14*r,.31);
    for(let i=0;i<4;i++) box('steel',x,y+.25,z,r*2,.04,.04,i*Math.PI/4);
    rotors.push([x,y+.07,z,r]);
  }

  for(const [x,z,w,d] of Object.values(ENERGY_PADS)){
    box('concrete',x,.085,z,w+.23,.17,d+.23);
    box('path',x,.18,z,w,.04,d);
    for(const s of [-1,1]) box('dark',x,.212,z+s*(d*.5-.35),w-.7,.035,.28);
  }

  // Steel service rails stop at transfer aisles. Low curb lights pick out
  // access points without turning the entire apparatus into a light source.
  for (const id of ['grid','storage','heat','cooling','bio','backup','water']) {
    const [x,z,w,d]=ENERGY_PADS[id];
    for(const side of [-1,1]){
      const px=x+side*(w*.5-.37);
      for(const dz of [0,d*.5-.46,.24*d,-.24*d,-d*.5+.46]){
        box('dark',px,.84,z+dz,.13,1.29,.13);
        box('warm',px,1.53,z+dz,.17,.1,.17);
      }
      for(const h of [.58,1.32]) box('steel',px,h,z,.08,.083,d-.81);
    }
  }

  // Two incoming lines, three transformer bays and a metered switchboard.
  for(const x of [391,433]){
    for(const side of [-1,1]) {
      const xx=x+side*4;
      for(const k of [-.32,.32]) box('steel',xx+k,4.8,292,.17,9.2,.42);
      for(let j=0;j<6;j++)pipe('dark',[xx-.32,1+j*1.33,292],[xx+.32,2.33+j*1.33,292],.07);
      tube('concrete',xx,.49,292,.78,.58);
    }
    box('dark',x,9.3,292,10,.46,.5);
    for(const dx of [-2.7,0,2.7]){
      const px=x+dx;
      tube('dark',px,8.1,292,.12,2.2);
      for(let j=0;j<6;j++) tube('white',px,7.4+j*.27,292,.25,.12,.13);
      pipe('copper',[px,7,292],[px,5.25,297],.06);
    }
    lamp('grid',x,9.6,292,1.4,.16,.55);
  }
  for(const x of [391,412,433]) {
    box('concrete',x,.48,299,10,.56,7);
    box(steelBlue,x,2.5,299,6.8,3.7,4.8);
    for(const s of [-1,1]){
      for(let i=0;i<15;i++) box('steel',x-3.1+i*.44,2.4,299+s*2.58,.16,2.92,.76);
      box('dark',x,4.2,299+s*2.56,6.9,.28,.24);
    }
    for(const dx of [-2.7,0,2.7]){
      tube('steel',x+dx,5.2,297,.19,1.85);
      for(let i=0;i<5;i++) tube('white',x+dx,4.55+i*.29,297,.42,.22,.26);
      pipe('copper',[x+dx,5.94,297],[x+dx,6.3,295],.07);
    }
    pipe('steel',[x-3.2,5.11,300],[x+3.2,5.11,300],.61);
    for(const side of [-1,1])box('dark',x+side*2.45,4.56,300,.27,.95,.64);
    for(const dx of [-3,0,3]) cabinet(x+dx,305,2.58,2.45,1.8);
  }
  box('copper',412,6.3,295,48,.12,.12);
  for(const x of [400,424]){
    box('dark',x,3.1,295,.31,5.89,.31);
    tube('white',x,6.12,295,.27,.38);
    box('concrete',x,.58,295,.84,.76,.84);
  }

  // Storage cabinets, PCS/inverter aisle and per-enclosure state of charge.
  for(const z of [374,384]) {
    for(const x of [340,348,356,364]){
      cabinet(x,z,5.85,3.46,3.2);
      for(const s of [-1,1])for(let j=0;j<6;j++) box('steel',x+2.95*s,2,z+j*.44-1.1,.11,2.93,.085);
      box('night',x,1.25,z+1.65,4.5,.39,.12);
      for(let i=0;i<10;i++) lamp('battery',x-1.89+i*.42,1.25,z+1.73,.34,.19,.055,i/10);
      for(const dx of [-1.65,1.65]) box('dark',x+dx,3.94,z,1.9,.35,2);
    }
    cabinet(369.5,z,2.3,2.6,3.2,steelBlue);
    pipe('dark',[337,.53,z-2.4],[370,.53,z-2.4],.23);
  }

  // Small ground array, solar street canopy and a public charging court.
  for(const x of [-366,-355.5,-345,-334.5]){
    for(const z of [371.5,376.5]){
      panelBank(x,2.57,z,9.75,4.13,8,2);
      for(const s of [-1,1])box('dark',x+s*3.3,1.34,z,.2,2.3,.2);
      box('steel',x,2.24,z,9.5,.23,.25);
    }
    cabinet(x,374,1.12,1.48,.67);
    lamp('solar',x,1.62,374.36,.81,.08,.055);
  }
  for(const x of [169,177,185,193,201]){
    for(const z of [259,285]){
      box('concrete',x,.58,z,1.05,1.15,1.05);
      box('dark',x,4,z,.36,6.6,.42);
      pipe('steel',[x,4.9,z],[x,7.23,z+(z<272?3:-3)],.13);
    }
    box('steel',x,7.25,272,.34,.48,27);
    box('warm',x,6.98,272,.09,.07,10);
    panelBank(x,7.75,272,7.72,26,4,12);
  }
  box('road',-432,.09,226,7,.16,33);
  box('road',-432,.22,193,7,.05,34.8);
  for(const x of [-439,-425]) {
    const side=x<-432?1:-1;
    panelBank(x,4.22,193,6.4,32,4,15);
    for(const z of [178,186,194,202,208]){
      box('dark',x,2,z,.22,3.7,.22);
      box('steel',x,3.86,z,6.4,.33,.2);
    }
    for(let i=0;i<7;i++){
      const z=181+i*4.1,px=x-2.15*side;
      box('white',x,.226,z+2.01,6,.036,.13);
      box('dark',px,1.32,z,.65,2.25,1);
      box('white',px+side*.34,1.5,z,.12,1.8,.89);
      box('glass',px+side*.41,1.81,z,.05,.42,.54);
      lamp('power',px+side*.42,2.15,z,.06,.06,.65);
      line(b,'night',[[px,1.65,z+.45],[px,.61,z+.94],[px+side*.45,1.14,z+.65]],.044);
      box('gold',px+side*.79,.31,z,.29,.22,1.53);
    }
  }

  // CF-02 warm-water return, plate heat exchangers, heat pumps and dry coolers.
  for(const x of [72,83,94]){
    box('dark',x,.55,-360,7,.7,8.5);
    for(let j=0;j<16;j++) box('steel',x,2.3,-362.6+j*.29,5.55,3.15,.15);
    for(const z of [-363,-357.8]) box(steelBlue,x,2.25,z,6.1,3.6,.54);
    for(const side of [-1,1]){
      const mat=side===1?'copper':enamel;
      const dx=x+side*1.96;
      const y=2+side*.73;
      pipe(mat,[dx,y,-362.9],[dx,y,-366.5],.35);
      pipe(mat,[dx,y,-366.5],[dx,.52,-366.5],.35);
      tube('steel',dx,y-.44,-366.5,.45,.13);
      pipe(mat,[dx,y,-357.8],[dx,y,-353.5],.29);
    }
    cabinet(x,-353.5,5.7,3.96,4,steelBlue);
    lamp('heat',x,3.7,-363.3,4.1,.11,.08);
  }
  for(const [z,m] of [[-366.5,'copper'],[-367.3,enamel]]) {
    pipe(m,[69,.53,z],[130,.53,z],.33);
    const cx=m==='copper'?70:71.4;
    pipe(m,[cx,.53,z],[cx,.53,-343],.3);
    tube(m,cx,.15,-343,.31,.84);
    tube('steel',cx,.32,-343,.4,.15);
  }
  for(const x of [109,118,127]){
    for(const s of [-1,1]){
      for(const z of [-365,-359,-353]) box('dark',x+s*2.6,1.7,z,.25,3.15,.31);
      box('steel',x+s*2.6,3.27,-359,.31,.34,16.65);
      const coil=new T.BoxGeometry(.16,2.63,15.88);
      coil.rotateZ(-s*.6);
      b.add(coil,'night',x+s*1.85,2.15,-359);
      coil.dispose();
      pipe(enamel,[x+s*2.55,.53,-367.3],[x+s*2.55,1.3,-366.5],.21);
      pipe(enamel,[x+s*2.55,1.3,-366.5],[x+s*2.55,1.3,-351.1],.21);
      for(let j=0;j<14;j++) pipe('steel',[x+s*1.1,1.1,-366.4+j*1.12],[x+s*2.62,3.2,-366.4+j*1.12],.12);
    }
    box(steelBlue,x,3.67,-359,5.55,.61,16.08);
    for(const z of [-364.25,-359,-353.75])fan(x,4.49,z,2.16);
  }

  // Local UPS, standby generators and isolated day tanks.
  for(const z of [-370,-358])for(let i=0;i<5;i++) {
    const x=142.5+i*7.8;
    cabinet(x,z,5.64,3.19,7.67,steelBlue);
    box('night',x,1.94,z-3.86,4.65,2.29,.08);
    for(let j=0;j<7;j++) box('steel',x,1.05+j*.29,z-3.91,4.63,.066,.096);
    tube('steel',x+1.72,4.52,z+.74,.31,2.35);
    tube('dark',x+1.72,5.76,z+.74,.45,.23);
    box('steel',x-.85,3.64,z,2.98,.44,5.7);
    lamp('backup',x,3.08,z-3.93,3.76,.16,.08);
  }
  for(const z of [-371,-365,-359,-353]){
    cabinet(181,z,4.56,2.76,3.6);
    lamp('power',181,2.65,z+1.84,3.7,.10,.09);
  }

  // Ground exchange wellheads over buried U-loops. Thermal plant is on the
  // west edge of the field. Hot and cold pipes stay visibly distinct.
  for(const x of [189,199]){
    vessel(x,304,4.08,8.9);
    for(let i=0;i<10;i++) box('steel',x,1.01+i*.83,308.16,1.1,.083,.14);
    for(const s of [-1,1]) box('dark',x+s*.52,4.88,308.19,.078,8.93,.12);
    const headerZ=x===189?295.35:296.65;
    pipe(x===189?'copper':enamel,[x,1.58,300.3],[x,1.58,headerZ],.49);
  }
  for(const x of [209,217,225,233,241]) {
    for(const z of [299,306,313]){
      tube('concrete',x,.44,z,1.44,.5,1.44,18);
      tube('dark',x,.74,z,1.19,.13,1.19,18);
      for(const s of [-1,1]){
        const m=s>0?'copper':enamel;
        tube(m,x+s*.61,.97,z,.16,1.42);
        tube('steel',x+s*.61,1.22,z,.29,.13);
        pipe(m,[x+s*.61,1.62,z],[x+s*.61,1.62,z-2+s*.3],.14);
      }
    }
  }
  for(const s of [-1,1]){
    const m=s>0?'copper':enamel;
    const x=205+s*.35;
    box(m,x,1.62,304,.35,.35,17.8);
    for(const z of [297,304,311]) pipe(m,[x,1.62,z+s*.3],[242,1.62,z+s*.3],.16);
    const tx=s>0?189:199;
    const headerZ=296-s*.65;
    pipe(m,[tx,1.58,headerZ],[x,1.58,headerZ],.36);
    lamp('geothermal',x,1.83,304,.15,.06,9);
  }
  for(const x of [207,214,221,228,235,242]) for(const z of [297,304,311]) box('dark',x,.82,z,.23,1.34,.68);

  // Polishing train at CF-28. The purple route represents nonpotable water.
  for(const x of [99,104,109,114]){
    vessel(x,360,1.96,4.37,steelBlue);
    pipe(reuse,[x,5.28,360],[x,5.28,356.5],.21);
  }
  pipe(reuse,[99,5.28,356.5],[130,5.28,356.5],.21);
  pipe(reuse,[130,5.28,356.5],[130,1.2,356.5],.21);
  for(const x of [99,115,130]){
    box('dark',x,2.78,356.5,.18,5.1,.18);
    box('steel',x,5,356.5,.48,.12,.62);
  }
  for(const x of [120,126,132]){
    box('concrete',x,.55,361,5.6,.7,7);
    for(let i=0;i<6;i++) {
      const u=x-1.87+i*.75;
      tube('white',u,2.35,361,.31,3.12);
      for(const y of [1.22,3.59])tube(reuse,u,y,361,.35,.18);
    }
    for(const y of [1.18,3.64])pipe(reuse,[x-2.45,y,360.56],[x+2.45,y,360.56],.14);
    pipe(reuse,[x,1.18,360.56],[x,1.18,356.5],.16);
  }
  pipe(reuse,[120,1.18,356.5],[132,1.18,356.5],.16);

  // Open raceways, baffled returns, anaerobic digester and pilot CHP skid.
  for(const x of [98,105,112]){
    box('concrete',x,.92,382,6.15,1.44,24);
    box(green,x,1.67,382,5.56,.08,23.32);
    box('concrete',x,1.76,382,.26,.46,19.7);
    for(const s of [-1,1]){
      box('steel',x+s*2.89,1.81,382,.20,.34,23.5);
      for(let i=0;i<5;i++)box('dark',x+s*2.89,2.21,372+i*5,.13,1.12,.13);
      box('steel',x+s*2.89,2.79,382,.09,.10,20.2);
    }
    pipe('steel',[x-3.28,2.23,382],[x+3.28,2.23,382],.13);
    box('dark',x,2.26,382,1.21,.83,.79);
    for(const s of [-1,1])box('white',x+s*1.52,2.25,382,1.67,1.24,.15);
    pipe(reuse,[x,2,371],[x,2,368],.19);
    tube(reuse,x,1.69,371,.19,.83);
    tube('steel',x,1.12,368,.1,1.85);
  }
  pipe(reuse,[98,2,368],[125,2,368],.2);
  pipe(reuse,[125,2,368],[125,2,374],.2);
  vessel(125,377,6.45,6,steelBlue);
  const membrane=new T.SphereGeometry(1,24,8,0,Math.PI*2,0,Math.PI/2);
  b.add(membrane,'white',125,6.25,377,6.49,3.7,6.49);membrane.dispose();
  for(const x of [121,129]) {
    cabinet(x,390,6.92,3.58,6);
    pipe('copper',[x,2.7,382],[x,2.7,388],.23);
    tube('steel',x,4.61,390,.36,2.47);
    lamp('bio',x,3.43,393.05,5,.13,.1);
  }

  // CF-09 conceptual inductive docks and overhead recovery hoods.
  // The standing android is owned by the fleet layer.
  for(const x of [374,379,384,389]){
    tube('dark',x,.216,-123,1.21,.032,1.21,24);
    tube('steel',x,.236,-123,1.075,.02,1.075,24);
    tube('night',x,.247,-123,.875,.006,.875,24);
    cabinet(x,-124.71,1.74,2.5,.91,steelBlue);
    box('steel',x,3.14,-124.78,.29,1.18,.32);
    box('dark',x,3.68,-123.64,.24,.24,2.65);
    tube('dark',x,3.15,-123,1.32,.46,.68,20);
    tube('steel',x,2.95,-123,1.38,.17,1.38,20);
    tube('night',x,2.85,-123,1.05,.07,1.05,20);
    tube('copper',x,3.9,-123,.18,1.25);
    lamp('power',x,2.59,-124.21,1.31,.09,.07);
    pipe(reuse,[x,2.45,-125],[x,2.45,-127],.098);
  }
  pipe('copper',[374,4.5,-123],[393,4.5,-123],.19);
  pipe('copper',[393,4.5,-123],[393,4.5,-130],.19);
  pipe(reuse,[374,2.45,-127],[393,2.45,-127],.12);
  pipe(reuse,[393,2.45,-127],[393,2.45,-130],.12);
  vessel(393,-130,1.76,4.16);
  for(const z of [-130,-123,-116]) {
    cabinet(401,z,6.25,3.38,4.75);
    for(let i=0;i<6;i++)box('dark',398.75+i*.9,2.13,z+2.53,.74,1.43,.37);
    lamp('power',401,3.35,z+2.46,5,.11,.10);
  }

  const root=b.finish('Campus energy systems');
  const board=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial({toneMapped:false}),lights.length);
  board.name='Energy status indicators';
  const dummy=new T.Object3D();
  lights.forEach(({x,y,z,w,h,d},i)=>{
    dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.updateMatrix();
    board.setMatrixAt(i,dummy.matrix);
  });
  root.add(board);
  const fanBody=new Batch();
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4;
    fanBody.box('steel',Math.sin(a)*.48,0,Math.cos(a)*.48,.23,.056,.83,a+.14);
  }
  const rotorGeo=fanBody.finish().children[0].geometry;
  const impellers=new T.InstancedMesh(rotorGeo,materials.steel,rotors.length);
  impellers.name='Air cooler impellers';impellers.instanceMatrix.setUsage(T.DynamicDrawUsage);
  root.add(impellers);
  const on=new T.Color(0x3dffcf),off=new T.Color(0x202d37),standby=new T.Color(0xffba43);
  let prev=-1,rotation=0,lastStatus='';
  function update(seconds,state={}){
    const {battery=.62,island=false,backup=false,solar=1,load=30,heat=1,geothermal=1,bio=1,unservedMW=0}=state;
    const power=load>unservedMW;
    const status={grid:!island,battery,backup,power,solar,heat,geothermal,bio};
    const mask=[!island,Math.ceil(battery*10),backup,power,solar>0,heat>0,geothermal>0,bio>0].join();
    if(mask!==lastStatus){
      lastStatus=mask;
      lights.forEach(({key,threshold},i)=>{
        board.setColorAt(i,status[key]>threshold?(key==='backup'?standby:on):off);
      });
      board.instanceColor.needsUpdate=true;
    }
    // A paused view can still change source, storage and lighting. Refresh
    // the indicators above but leave the stationary fan buffers on the GPU.
    if(seconds===prev)return;
    const dt=prev<0?0:Math.max(0,seconds-prev);prev=seconds;
    const speed=Math.min(1,Math.max(0,(load-unservedMW-heat)/45));
    rotation=(rotation+dt*speed*6)%(2*Math.PI);
    rotors.forEach(([x,y,z,r],i)=>{
      dummy.position.set(x,y,z);dummy.scale.setScalar(r);dummy.rotation.y=rotation+i*.35;
      dummy.updateMatrix();impellers.setMatrixAt(i,dummy.matrix);
    });
    impellers.instanceMatrix.needsUpdate=true;
  }
  update(0);
  return {root,update};
}
