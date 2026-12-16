// E-103 / E-104 screening loads, kW by facility ID. CF-24/25 use provisional
// area allowances. No measured load, address, service agreement or real dispatch.
export const CONNECTED_KW = Object.freeze([
  640,13000,400,800,900,112,1080,3600,1200,225,1500,880,396,120,480,300,1350,96,
  120,200,600,250,900,720,2288,1170,1870,1100,1080,350,320,550,400,720,700,
]);
const coincident = CONNECTED_KW.reduce((sum,kw)=>sum+kw,0)*.75/1000;
const STEP=.25, EFF=.95, FEEDER=.97;
const homes=[7.2,8,9.6,11.2];
export const CASES={
  // Dispatch envelopes in the 220 acre case are illustrative only.
  campus:{load:coincident,it:10,pv:12,power:10,capacity:40,peak:20},
  dossier:{load:102.5,it:96,pv:24,power:40,capacity:160,peak:90},
};
export const initialStorage=()=>({elapsedHours:0,soc:.62,homeSoc:homes.map(()=>.58)});

// Positive is discharge. Both sides of the storage balance are AC bus power.
function dispatch(net,capacity,power,soc,reserve,peak){
  const discharge=Math.min(power, Math.max(0,soc-reserve)*capacity*EFF/STEP);
  const charge=Math.min(power,(1-soc)*capacity/(EFF*STEP));
  const kw=net<0?-Math.min(-net,charge):Math.min(Math.max(0,net-peak),discharge);
  return {kw,next:Math.max(0,Math.min(1,soc-kw*(kw<0?EFF:1/EFF)*STEP/capacity))};
}

export function districtPower({phase='day',profile='campus',island=false,clouds=false,
  ev=false,windPilot=false,recharge=false}={},storage=initialStorage()){
  const spec=CASES[profile];
  const sun=({dawn:.18,day:1,golden:.36,dusk:0})[phase]*(clouds?.24:1);
  const dwellings=homes.map((solarKWp,i)=>{
    const demand=[1.3,1.6,1.8,2.1][i]+(phase==='dusk'?1.9:0)+(ev?7.2:0);
    const pv=solarKWp*sun*.84;
    const cell=dispatch(demand-pv,13.5,5,storage.homeSoc[i],island?.05:.25,0);
    const net=demand-pv-cell.kw;
    return {solarKWp,demand,pv,soc:storage.homeSoc[i],batteryKW:cell.kw,nextSoc:cell.next,
      exchangeKW:island?0:net,unservedKW:island?Math.max(0,net):0,
      curtailedKW:island?Math.max(0,-net):0};
  });
  const sum=key=>dwellings.reduce((n,h)=>n+h[key],0);
  // Explicit counterfactual feeder. Each spur is metered at both ends.
  const importKW=dwellings.reduce((n,h)=>n+Math.max(0,h.exchangeKW),0);
  const exportKW=importKW-sum('exchangeKW');
  const feederKW=importKW/FEEDER-exportKW*FEEDER;
  const feederLossKW=feederKW-sum('exchangeKW');
  const solar=spec.pv*.84*sun;
  const wind=windPilot?.72:0, windMW=wind**3*.6;
  const bio=.17;
  // Thermal demand drives turbine operation. Ground exchange reduces cooling
  // electricity. Neither thermal output nor stored energy is a generator.
  const thermalDemand=spec.it*(.25-.09*sun);
  const chp=Math.min(3,thermalDemand*.4);
  const geothermal=spec.it*.009*(.6+.4*sun);
  const load=spec.load-geothermal;
  const net=load+feederKW/1000-solar-windMW-bio-chp;
  // Reserve restoration is a metered utility load when the tie is available.
  const charging=!island&&recharge;
  const cell=dispatch(charging?-spec.power:net,spec.capacity,spec.power,storage.soc,island?.05:.25,island?0:spec.peak);
  const remaining=net-cell.kw;
  const backupMW=island?Math.min(5,Math.max(0,remaining)):0;
  const grid=island?0:remaining;
  const unservedMW=Math.max(0,remaining-grid-backupMW);
  const curtailedMW=Math.max(0,grid+backupMW-remaining);
  const heat=Math.min(thermalDemand,spec.it*.13*(1-unservedMW/load)+chp*.9+bio*2);
  return {
    profile,phase,clouds,ev,island,recharge:charging,sun,wind,windMW,solar,bio,chp,heat,geothermal,load,grid,
    battery:storage.soc,batteryMW:cell.kw,backup:backupMW>0,backupMW,unservedMW,curtailedMW,
    capacityMWh:spec.capacity,elapsedHours:storage.elapsedHours,
    homes:{dwellings,importKW,exportKW,feederKW,feederLossKW,pvKW:sum('pv'),
      demandKW:sum('demand'),unservedKW:sum('unservedKW'),curtailedKW:sum('curtailedKW')},
    next:{elapsedHours:storage.elapsedHours+STEP,soc:cell.next,homeSoc:dwellings.map(h=>h.nextSoc)},
  };
}

// Compare the same interval at each household meter before line losses. Hold
// dispatch fixed so the outage reserve rule cannot masquerade as a link benefit.
// Sum deficits and surpluses separately: off grid, one home's surplus cannot
// cover a neighbor's shortfall.
export function compareHomeLink(state, selected = null) {
  const all = state.homes.dwellings;
  const ids = selected == null ? all.map((_, i) => i) : [selected];
  const imports = [], exports = [];
  let demand = 0, shortfall = 0, spill = 0, nextSoc = 0;
  for (const id of ids) {
    const home = all[id];
    const net = home.demand - home.pv - home.batteryKW;
    demand += home.demand * STEP;
    shortfall += Math.max(0, net) * STEP;
    spill += Math.max(0, -net) * STEP;
    nextSoc += home.nextSoc / ids.length;
    // Use the same threshold as the animated feeder indicators.
    if (home.exchangeKW > .001) imports.push(id);
    if (home.exchangeKW < -.001) exports.push(id);
  }
  return {
    imports, exports, nextSoc,
    linked: {servedKWh:demand, unusedSolarKWh:0},
    offGrid: {servedKWh:demand-shortfall, unusedSolarKWh:spill}
  };
}
