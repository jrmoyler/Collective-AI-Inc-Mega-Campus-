import test from 'node:test';
import assert from 'node:assert/strict';
import {CASES,CONNECTED_KW,districtPower,initialStorage} from '../viewer/campus/district-power.js';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
test('35-facility screening case stays distinct from the earlier capacity study',()=>{
  assert.equal(CONNECTED_KW.length,35);
  near(CASES.campus.load,30.31275);
  assert.equal(CASES.dossier.pv,24);
  assert.equal(CASES.dossier.capacity,160);
  const day=districtPower(),night=districtPower({phase:'dusk',ev:true});
  assert.ok(day.homes.feederKW<0 && night.homes.feederKW>0);
  assert.equal(day.windMW,0);
  assert.equal(night.solar,0);
  assert.ok(districtPower({clouds:true}).solar<day.solar);
});
test('storage, meter losses and both sides of every interval reconcile',()=>{
  for(const profile of Object.keys(CASES))for(const island of [true,false]){
    let state=initialStorage();
    for(let t=0;t<200;t++){
      const s=districtPower({profile,island,phase:['dawn','day','golden','dusk'][Math.floor(t/24)%4],
        ev:t%3===0,clouds:t%5===0,windPilot:t%7===0,recharge:t%13===0},state);
      const h=s.homes;
      assert.ok(h.feederLossKW>=-1e-8);
      near(h.importKW-h.exportKW+h.feederLossKW,h.feederKW);
      if(island){ near(s.grid,0); near(h.feederKW,0); }
      near(s.grid+s.chp+s.solar+s.windMW+s.bio+s.batteryMW+s.backupMW+s.unservedMW,
        s.load+h.feederKW/1000+s.curtailedMW);
      near((state.soc-s.next.soc)*s.capacityMWh,s.batteryMW*.25*(s.batteryMW<0?.95:1/.95));
      for(const d of h.dwellings){
        near(d.pv+d.batteryKW+d.exchangeKW+d.unservedKW,d.demand+d.curtailedKW);
        near((d.soc-d.nextSoc)*13.5,d.batteryKW*.25*(d.batteryKW<0?.95:1/.95));
        assert.ok(d.nextSoc>=.049999 && d.nextSoc<=1);
      }
      state=s.next;
    }
  }
});
test('extended outage depletes storage and shows unmet demand',()=>{
  let s=districtPower({island:true,phase:'dusk',ev:true});
  for(let i=0;i<30;i++)s=districtPower({island:true,phase:'dusk',ev:true},s.next);
  near(s.batteryMW,0);
  assert.ok(s.unservedMW>0 && s.homes.unservedKW>0);
});

test('utility recharge raises stored energy, respects saturation and stops when isolated',()=>{
 const normal=districtPower(),options={recharge:true};
 let step=districtPower(options);
 assert.ok(step.grid>normal.grid && step.batteryMW<0);
 for(let k=0;k<20;k++)step=districtPower(options,step.next);
 near(step.battery,1);near(step.batteryMW,0);
 const island=districtPower({...options,island:true});
 near(island.grid,0);assert.ok(island.batteryMW>0);
});
