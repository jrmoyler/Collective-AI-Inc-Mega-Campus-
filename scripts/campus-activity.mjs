// Reproduce a finite exterior-only scenario from the actual fleet and ponds.
// node scripts/campus-activity.mjs [seconds] [rainfall-mm-per-hour] > run.json
import {Vector3} from 'three';
import {createLandscape} from '../viewer/campus/landscape.js';
import {createFleets} from '../viewer/campus/fleets.js';
import {scenarioRecord,pondArea,simulationClock} from '../viewer/campus/campus-operations.js';

const duration=Number(process.argv[2]??3600),rain=Number(process.argv[3]??0);
if(!Number.isFinite(duration)||duration<=0||duration>86400||!Number.isFinite(rain)||rain<0){
 throw Error('Choose a duration above zero up to 86400 seconds and a nonnegative rainfall rate.');
}
const site=createLandscape(),fleet=createFleets(site.roads);
const surface=site.root.getObjectByName('lake').geometry;
const time=simulationClock(pondArea(surface),false);
time.setRain(rain);
const eye=new Vector3(40,680,970);
fleet.update(0,eye);
while(time.seconds<duration){
 time.tick(Math.min(duration-time.seconds,60),true);
 fleet.update(time.fleetSeconds,eye);
}
const log=scenarioRecord(time,fleet.telemetry(),fleet.counts,site.fountainsEnabled);
console.log(JSON.stringify(log,null,2));
