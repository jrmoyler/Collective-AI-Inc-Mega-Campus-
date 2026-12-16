import test from 'node:test';
import assert from 'node:assert/strict';
import {compareHomeLink, districtPower} from '../viewer/campus/district-power.js';

const near = (a,b) => assert.ok(Math.abs(a-b) < 1e-8, a+' != '+b);

test('proposed feeder impact matches quarter-hour household readings before line losses', () => {
  const day = districtPower();
  const report = compareHomeLink(day);
  assert.deepEqual(report.exports, [1,2,3]);
  assert.deepEqual(report.imports, []);
  near(report.offGrid.unusedSolarKWh, day.homes.exportKW*.25);
  near(report.offGrid.servedKWh, report.linked.servedKWh);
  assert.equal(report.linked.unusedSolarKWh, 0);
  const court = compareHomeLink(day, 0);
  assert.deepEqual(court.exports, []);
  near(court.linked.servedKWh, day.homes.dwellings[0].demand*.25);
  near(court.nextSoc, day.next.homeSoc[0]);
});

test('linked households cover EV demand and an outage switches to the off-grid column', () => {
  for (const island of [false,true]) {
    let s = districtPower({phase:'dusk', ev:true, island});
    for (let t=0;t<12;t++) {
      const before = structuredClone(s);
      const report = compareHomeLink(s);
      assert.deepEqual(report.imports, island ? [] : [0,1,2,3]);
      assert.equal(report.exports.length, 0);
      const active = island ? report.offGrid : report.linked;
      near(active.servedKWh,(s.homes.demandKW-s.homes.unservedKW)*.25);
      near(active.unusedSolarKWh, s.homes.curtailedKW*.25);
      near(report.linked.servedKWh-report.offGrid.servedKWh,
        (s.homes.importKW+s.homes.unservedKW)*.25);
      near(report.nextSoc, s.next.homeSoc.reduce((sum,n)=>sum+n,0)/4);
      assert.deepEqual(s,before);
      s = districtPower({phase:'dusk', ev:true, island},s.next);
    }
  }
});

test('simultaneous imports and exports remain separate when homes disconnect', () => {
  const s = districtPower();
  const evening = districtPower({phase:'dusk', ev:true});
  s.homes.dwellings[0] = evening.homes.dwellings[0];
  const report = compareHomeLink(s);
  assert.deepEqual(report.imports,[0]);
  assert.deepEqual(report.exports,[1,2,3]);
  near(report.offGrid.unusedSolarKWh,s.homes.exportKW*.25);
  near(report.linked.servedKWh-report.offGrid.servedKWh,s.homes.dwellings[0].exchangeKW*.25);
});
