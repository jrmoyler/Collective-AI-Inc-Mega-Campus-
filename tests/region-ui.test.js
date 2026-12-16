import test from 'node:test';
import assert from 'node:assert/strict';
import {districtPower} from '../viewer/campus/district-power.js';
import {regionFlow,regionLabels} from '../viewer/campus/region-ui.js';

test('Regional power indicator follows the modeled campus end of the feeder',()=>{
 const day=districtPower(),evening=districtPower({phase:'dusk',ev:true});
 assert.deepEqual(regionFlow(day),{direction:'campus',text:(-day.homes.feederKW).toFixed(2)+' kW to campus'});
 assert.deepEqual(regionFlow(evening),{direction:'homes',text:evening.homes.feederKW.toFixed(2)+' kW to homes'});
 assert.equal(regionFlow(districtPower({island:true})).text,'Link offline');
 assert.equal(regionFlow({homes:{feederKW:-.0002}}).text,'No exchange');
});

const point=(x,y)=>({x,y,visible:true});
const phone={width:390,top:175,bottom:705,labelWidth:112};
test('Site labels leave the corridor clear in portrait and landscape',()=>{
 const [campus,town]=regionLabels([point(195,550),point(195,260)],phone);
 assert.ok(campus.y>550&&campus.y+22<=phone.bottom);
 assert.ok(town.y<260&&town.y-22>=phone.top);
 const landscape={width:844,top:128,bottom:320,labelWidth:112};
 const [left,right]=regionLabels([point(220,190),point(620,190)],landscape);
 assert.ok(left.y<190&&left.y-22>=landscape.top);
 assert.equal(left.y,right.y);
 assert.equal(left.x,220);
 assert.equal(right.x,620);
});

test('Orbiting end-on keeps touch targets separate and panning away hides labels',()=>{
 for(const y of [177,330,660]){
  const [a,b]=regionLabels([point(10,y),point(14,y+1)],phone);
  assert.ok(a.visible&&b.visible&&b.y-a.y>=52);
  assert.ok(a.x>phone.labelWidth/2&&a.y-22>=phone.top&&b.y+22<=phone.bottom);
 }
 const off=regionLabels([point(-500,400),{...point(10,450),visible:false}],phone);
 assert.ok(off.every(label=>!label.visible));
});
