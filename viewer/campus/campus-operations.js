// Simulated campus activity. Water is gross precipitation on the modelled plan
// area, including bridged portions. It cannot be counted as treated supply.
export function pondArea(geometry) {
  const p=geometry.getAttribute('position'), index=geometry.getIndex();
  let twice=0;
  for(let k=0;k<index.count;k+=3){
    const i=index.getX(k),j=index.getX(k+1),l=index.getX(k+2);
    twice+=Math.abs((p.getX(j)-p.getX(i))*(p.getZ(l)-p.getZ(i))-
                    (p.getZ(j)-p.getZ(i))*(p.getX(l)-p.getX(i)));
  }
  return twice/2;
}

export function simulationClock(area,reduced) {
  let elapsed=0,fleetSeconds=0,rain=0,litres=0,paused=reduced;
  function advance(dt,fleetVisible){
    if(!Number.isFinite(dt)||dt<=0)return;
    elapsed+=dt;
    if(fleetVisible)fleetSeconds+=dt;
    litres+=rain*area*dt/3600;
  }
  return {
    get seconds(){return elapsed;},
    get fleetSeconds(){return fleetSeconds;},
    get paused(){return paused;},
    get rain(){return rain;},
    setPaused(value){paused=!!value;},
    setRain(mmPerHour){rain=Number.isFinite(mmPerHour)?Math.max(0,mmPerHour):0;},
    tick(dt,visible){if(!paused)advance(dt,visible);},
    step(dt,visible){if(paused)advance(dt,visible);},
    rainfall(){return {projectedBasinAreaM2:area,rateMmPerHour:rain,grossLitres:litres};}
  };
}

// Export only scenario values. A receiving community would need independent
// metering of demand, transfer losses and service recipients to claim impact.
export function scenarioRecord(time,telemetry,counts,fountainsEnabled){
  const {steps,joules,joulesPerStep,watts,loadJoules,bufferJoules,tiles,
         deliveries,phase,destination,loaded}=telemetry;
  return {
    schema:'collective-campus/activity/v1',source:'simulation',
    elapsedSeconds:time.seconds,fleetSeconds:time.fleetSeconds,
    kinetics:{androids:counts.androids,tiles,contacts:steps,joulesPerContact:joulesPerStep,
      recoveredJ:joules,recoveredWh:joules/3600,meanWattsLast5s:watts,localLightingAndSensorsJ:loadJoules,
      storedJ:bufferJoules,scope:'Tile recovery only. Excludes android propulsion.'},
    logistics:{drones:counts.drones,campusDeliveries:deliveries,
      trackedFlight:{phase,loaded,destination:'CF-'+String(destination).padStart(2,'0')}},
    water:{...time.rainfall(),fountainsEnabled,scope:'Gross rainfall on basin footprints before losses or treatment.'},
    community:{partner:null,serviceTransfers:[],measuredPopulationOutcomes:null}
  };
}

export const GARDENS=[
  {name:'Prism basin',position:[-88.7,4.2,-213],target:[-75,2.5,-229]},
  {name:'West garden',position:[-315.7,2.4,75.96],target:[-353,2,61]},
  {name:'Central garden',position:[-104.08,2.4,144.05],target:[-66,2.2,153]}
];

// Project a stable three-quarter view. Look toward the walker's chest and
// include both soles even on a tall screen with controls above and below.
export function trackingShot(kind,subject,portrait,angle=0){
  const {position:[x,y,z],forward:[fx,,fz],roadSide}=subject;
  if(kind==='drone'&&subject.model==='SkyVector'){
    const back=portrait?3.45:2.13,side=portrait?1.18:1.22;
    return {position:[x-fx*back+fz*side,y+(portrait?1.87:1.1),z-fz*back-fx*side],
            target:[x,y-.10,z]};
  }
  if(kind==='drone'){
    const back=portrait?12:6.2,side=portrait?4.2:2.8;
    return {position:[x-fx*back+fz*side,y+(portrait?6.9:3.8),z-fz*back-fx*side],
            target:[x+fx*.6,y-.15,z+fz*.6]};
  }
  const size={shuttle:[12,1.35],freight:[18,1.75],rover:[2.82,.33],survey:[subject.model?1.55:5.6,-.025],terra:[subject.model?1.55:5.6,-.025]}[kind];
  if(size){
    const ring=kind==='shuttle'||kind==='freight';
    const [distance,height]=size,r=distance*(portrait?(ring&&angle!==2?1.48:1.58):1);
    const yaw=[.77,2.38,-1.14][angle];
    let a=r*Math.cos(yaw),b=r*Math.sin(yaw),rise=r*(angle===2?.56:.24);
    // Both tracked vehicles use the ring's +3 m lane. A radius-only
    // portrait zoom put the camera as far as 24 m off the centreline,
    // through trees, lamps and CF-26. Keep the eye above the carriageway.
    // Move the excess sideways reach along the lane for front/rear views
    // and upwards for the overhead shot, preserving the framing distance.
    if(ring&&angle===2){
      const lateral=Math.max(-10.5,b);
      rise=Math.sqrt(rise*rise+b*b-lateral*lateral);b=lateral;
    }else if(ring){
      b=Math.min(7.3,b);
      a=Math.sign(a)*Math.sqrt(r*r-b*b);
    }
    const length=Math.hypot(fx,fz)||1;
    return {position:[x+(a*fx-b*fz)/length,y+height+rise,z+(a*fz+b*fx)/length],
            target:[x,y+height,z]};
  }
  const [sx,,sz]=roadSide??[-fz,0,fx];
  const side=3.1,lead=portrait?4.2:5.2;
  return {position:[x+sz*lead+sx*side,y+1.55,z-sx*lead+sz*side],
          target:[x+fx*.18,y+.95,z+fz*.18]};
}
