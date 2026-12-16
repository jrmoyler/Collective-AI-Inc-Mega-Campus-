import {Vector3, Object3D, BoxGeometry, InstancedMesh, DynamicDrawUsage} from 'three';
import {FACILITIES} from './data.js';
import {Batch, cylinder, ring, materials} from './geometry.js';

// Metres and simulation seconds. Each freighter has an exclusive port on
// Vector Hub's existing horseshoe and a receiving bay on a clear roof deck.
// Roof heights include the structural slab (see facilities-01-12/25-35).
const hub = FACILITIES[8];
const TAU = 2 * Math.PI;
const SKIDS = 1.228;
const DECK = .96; // upper landing rails, .85 m above the fixed riser
const CONTACT = SKIDS - 1.03; // parcel underside relative to landing rails
const WELL = -.72; // leaves 10 cm above a stowed parcel
const DWELL = 4;
const LIFT = 7;
const DELAY = 3;
const RAMP = 5;
function dispatch(port, id, x, roof, z, altitude, bend, duration, offset) {
  const a = Math.PI / 2 + .78 + (TAU - 1.56) * port / 19;
  const from = new Vector3(hub.x + hub.w * .345 * Math.cos(a),
    hub.h * .78 + .78, hub.z + hub.d * (.325 * Math.sin(a) - .015));
  const f = FACILITIES[id - 1];
  const to = new Vector3(f.x + x, roof + .48, f.z + z);
  return {id, from, to, altitude, bend, duration, offset};
}
const dispatches = [
  dispatch(2, 27, 10.5, 24.4, -12.5, 40, 17, 22, 6),
  dispatch(7, 3, 0, 12.56, 1.5, 43, 18, 26, 22),
  dispatch(14, 26, 11, 24.4, 13.5, 36, 6, 19, 34),
  dispatch(19, 10, 31.5, 20.12, -6, 38, 10, 21, 18),
];

// Convert the older cargo cradle dimensions into the native Sky Vector
// coupler frame. Maintain the landing datum and roof clearances of all routes.
export const SKY_COUPLER=1/3.6;
export function createDronePads(scale=1) {
  const origin=(SKIDS+DECK)*(1-scale);
  const deckY=origin+DECK*scale;
  const batch = new Batch(), docks = [];
  for (const route of dispatches) {
    const {from,to} = route;
    const {x,y,z} = to;
    cylinder(batch, 'steel', x,y-.24,z, 3.38,.48,3.15,40);
    cylinder(batch, 'dark', x,y-.07,z, 3.16,.16,3.16,40);
    ring(batch, 'warm', x,y+.025,z, 2.95,.065);
    ring(batch, 'gold', x,y+.025,z, 1.94,.05);
    for (let j=0; j<8; j++) {
      const angle = j * TAU / 8;
      batch.box('white', x+2.44*Math.sin(angle),y+.024,z+2.44*Math.cos(angle),
        .16,.022,.56,angle);
    }
    // Align each cradle with the arrival tangent. Only the side rails
    // carry skid loads. The central shaft stays open down to the riser.
    const flight = cargoRoute(route);
    for (const p of [from,to]) {
      const home = p===from, forward = new Vector3();
      flight.sample(route.duration-route.offset+(home ? route.duration+DWELL : 0),
        new Vector3(),forward);
      const yaw = Math.atan2(forward.x,forward.z);
      docks.push({p,yaw,home,route});
      cylinder(batch,'steel',p.x,p.y+.006,p.z,1.43,.14,1.43,32);
      cylinder(batch,'dark',p.x,p.y+.093,p.z,1.3,.034,1.3,32);
      if(scale!==1){
        const top=origin+.11*scale;
        cylinder(batch,'steel',p.x,(top+.11)/2,p.z,.47,top-.11,.72,24);
        cylinder(batch,'dark',p.x,top-.036,p.z,.52,.072,.52,24);
        ring(batch,'cyan',p.x,top-.076,p.z,.495,.012);
      }
      const box = (mat,u,v,w,width,height,depth) => batch.box(mat,
        p.x+scale*(u*forward.z+w*forward.x),p.y+origin+scale*v,p.z+scale*(-u*forward.x+w*forward.z),
        width*scale,height*scale,depth*scale,yaw);
      for (const side of [-1,1]) {
        box('dark',side*.745,.50,0,.40,.78,2.08);
        box('steel',side*.745,.925,0,.40,.07,2.08);
        box('cyan',side*.86,.966,0,.042,.012,1.68);
        // The doors slide beneath these fixed end caps.
        box('steel',0,.948,side*.705,1.09,.024,.506);
        box('dark',0,.535,side*1.00,1.09,.85,.08);
        box('gold',0,.914,side*1.047,.86,.04,.016);
      }
    }
  }
  const pads = batch.finish('Rooftop parcel lifts');
  // One dynamic draw for all doors, trays and lift pistons.
  const hardware = new InstancedMesh(new BoxGeometry(),materials.steel,docks.length*4);
  hardware.name = 'Sliding doors and parcel lifts';
  hardware.instanceMatrix.setUsage(DynamicDrawUsage);
  hardware.castShadow = hardware.receiveShadow = true;
  pads.add(hardware);
  const part = new Object3D();
  pads.update = t => {
    let index = 0;
    for (const {p,yaw,home,route} of docks) {
      const elapsed = serviceTime(route,t,home);
      const opening = stroke(elapsed,0,.30) - stroke(elapsed,1.66,1.99);
      const tray = WELL + (CONTACT-WELL) * (stroke(elapsed,.31,.68)-descent(elapsed));
      part.rotation.y = yaw;
      const place = (y,z,w,h,d) => {
        part.position.set(0,y*scale+deckY,z*scale).applyQuaternion(part.quaternion).add(p);
        part.scale.set(w*scale,h*scale,d*scale);
        part.updateMatrix();
        hardware.setMatrixAt(index++,part.matrix);
      };
      for (const sign of [-1,1]) place(-.05,sign*(.232+.49*opening),1.075,.04,.464);
      place(tray-.035,0,.83,.07,.49);
      const piston = tray+.85-.07;
      place(-.85+piston/2,0,.23,piston,.23);
    }
    hardware.instanceMatrix.needsUpdate = true;
  };
  pads.update(0);
  return pads;
}

const clamp = x => Math.min(1,Math.max(0,x));
const smooth = t => t*t*(3-2*t);
const rampDistance = t => t*t*t*(1-.5*t);
const ease = t => t*t*t*(10 + t*(-15 + 6*t));
const easeRate = t => 30*t*t*(1-t)*(1-t);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// Run the receiving sequence backwards at the hub. The doors slide clear
// before the lift rises through the rails. The tray supports the box while
// the cradle retracts, then descends before the doors close over the parcel.
function serviceTime({duration,offset},t,home) {
  const leg = duration + DWELL;
  const cycle = (t+offset) % (2*leg);
  return home ? 2*leg-cycle : cycle-duration;
}
const stroke = (time,start,end) => smooth(clamp((time-start)/(end-start)));
const descent = time => stroke(time,.86,1.64);

function flightState() {
  return {pitch:0, bank:0, speed:0, phase:'Surveying', destination:null,
    deliveries:0, loaded:false, cargoHeight:0, railOpen:0};
}

// A sinusoidal offset makes the outbound and return arcs bend to opposite
// sides. Integrating smoothstep gives a continuous acceleration into cruise.
function cargoRoute(route) {
  const {id, from, to, bend, altitude, duration, offset} = route;
  const state = flightState();
  const leg = duration + DWELL;
  const period = leg * 2;
  const dx = to.x-from.x, dz = to.z-from.z;
  const distance = Math.hypot(dx,dz);
  const bx = bend*dz/distance, bz = -bend*dx/distance;
  const run = duration - 2*DELAY;
  const rate = 1/(run-RAMP);
  const turn = wrap(Math.atan2(-dx+Math.PI*bx,-dz+Math.PI*bz)
    - Math.atan2(dx+Math.PI*bx,dz+Math.PI*bz));

  function sample(t,pos,dir) {
    const clock = t+offset;
    const cycle = clock - Math.floor(clock/period)*period;
    const outbound = cycle < leg;
    const time = outbound ? cycle : cycle-leg;
    const start = outbound ? from : to, end = outbound ? to : from;
    const sign = outbound ? 1 : -1;
    const s = time-DELAY;
    const ramp = clamp(Math.min(s,run-s)/RAMP);
    const eased = rampDistance(ramp)*RAMP*rate;
    const u = s<RAMP ? eased : s>run-RAMP ? 1-eased : (s-.5*RAMP)*rate;
    const velocity = smooth(ramp)*rate;
    const accel = 6*ramp*(1-ramp)*rate/RAMP*(s<run/2 ? 1 : -1);
    const arc = Math.sin(Math.PI*u), slope = Math.PI*Math.cos(Math.PI*u);
    const tx = dx+bx*slope, tz = dz+bz*slope;
    const climb = clamp(time/LIFT), land = clamp((duration-time)/LIFT);
    const height = altitude-(altitude-start.y)*(1-ease(climb))-(altitude-end.y)*(1-ease(land));
    const vertical = ((altitude-start.y)*easeRate(climb)-(altitude-end.y)*easeRate(land))/LIFT;
    pos.set(start.x+sign*(dx*u+bx*arc),height+SKIDS+DECK,start.z+sign*(dz*u+bz*arc));

    // Yaw around the vertical axis after lifting clear of the dock. Keep
    // the flight camera and nose pointed along the tangent in transit.
    const yaw = Math.atan2(sign*tx,sign*tz) + turn*(1-ease(clamp(time/4.5)));
    dir.set(Math.sin(yaw),0,Math.cos(yaw));
    const horizontal = Math.hypot(tx,tz)*velocity;
    const curve = -Math.PI*Math.PI*arc*velocity*velocity;
    const ax = sign*(tx*accel+bx*curve), az = sign*(tz*accel+bz*curve);
    state.bank = Math.atan((ax*dir.z-az*dir.x)/9.81);
    state.pitch = Math.atan((ax*dir.x+az*dir.z+.06*horizontal)/9.81);
    state.speed = Math.hypot(horizontal,vertical);
    state.destination = outbound ? id : hub.id;
    state.phase = time >= duration ? (outbound ? 'Unloading' : 'Loading')
      : time < LIFT ? 'Climbing' : time >= duration-LIFT ? 'Descending'
      : outbound ? 'Cruising' : 'Returning';
    // Derive service counts from the clock so a skipped frame, pause or
    // repeated pose for a new camera never loses or duplicates a handoff.
    const service = serviceTime(route,t,!outbound);
    state.deliveries = Math.floor((clock+DWELL/2+leg)/period)
      - Math.floor((offset+DWELL/2+leg)/period);
    // Integrate a smooth spin-down, a stationary handoff and spin-up.
    // Absolute phase keeps rotors continuous on reverse seeks and long frames.
    const spin = .6;
    const dwell = Math.max(0,time-duration);
    const down = clamp(dwell/spin), up = clamp((dwell-DWELL+spin)/spin);
    state.rotorTime = Math.floor(clock/leg)*(duration+spin)+Math.min(time,duration)
      + spin*(down-rampDistance(down)+rampDistance(up));
    state.rotorSpeed = 1-smooth(down)+smooth(up);
    state.loaded = outbound ? service < DWELL/2 : service <= DWELL/2;
    state.railOpen = stroke(service,.69,.85)-stroke(service,1.4,1.65);
    state.cargoHeight = state.loaded ? (WELL-CONTACT)*descent(service) : 0;
    return state;
  }
  return {sample,period};
}

// Three equally spaced surveyors on each district circuit. Separate height
// bands clear the network links and prevent conflicts at projected crossings.
const sectors = [
  [-340,-115,130,145,73],
  [-212,188,175,188,81],
  [84,-50,145,152,89],
  [272,200,130,155,65],
];
function surveyRoute([x,z,rx,rz,y],slot) {
  const state = flightState();
  const omega = (x<0 ? -1 : 1)*14/Math.max(rx,rz);
  function sample(t,pos,dir) {
    const a = t*omega + slot*TAU/3;
    const c = Math.cos(a), s = Math.sin(a);
    pos.set(x+rx*s,y+1.2*Math.sin(2*a),z+rz*c);
    dir.set(rx*c*omega,0,-rz*s*omega);
    const speed = dir.length();
    dir.normalize();
    state.speed = Math.hypot(speed,2.4*omega*Math.cos(2*a));
    state.bank = Math.atan(rx*rz*omega**3/(speed*9.81));
    state.pitch = .006*speed;
    return state;
  }
  return {sample,period:TAU/Math.abs(omega)};
}

export function createDroneRoutes() {
  return dispatches.flatMap((route,i) => [
    cargoRoute(route), ...[0,1,2].map(slot => surveyRoute(sectors[i],slot)),
  ]);
}

// Stop on the visible tray stroke, alternating unload and reload. This is a
// forward seek on the same fleet clock, so all concurrent routes advance too.
export function secondsToTransfer(t) {
  const {duration,offset}=dispatches[0];
  const leg=duration+DWELL;
  const cycle=(t+offset)%(2*leg);
  const unload=duration+1.25,load=2*leg-1.25;
  return (cycle<unload-1e-6?unload:cycle<load-1e-6?load:2*leg+unload)-cycle;
}
