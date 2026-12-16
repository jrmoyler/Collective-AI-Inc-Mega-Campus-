// Run against the production bundle. Optional CAMPUS_CAPTURE_DIR enables JPEG evidence.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
const shots=process.env.CAMPUS_CAPTURE_DIR;
const server=await preview({preview:{host:'127.0.0.1',port:0,open:false}});
const url='http://127.0.0.1:'+server.httpServer.address().port;
const failures=[];
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:402,height:874},hasTouch:true,isMobile:true,
  deviceScaleFactor:3,reducedMotion:'reduce'});
 page.setDefaultTimeout(120000);
 page.on('pageerror',error=>failures.push(String(error)));
 page.on('console',m=>{if(m.type()==='error')failures.push(m.text());});
 page.on('response',r=>{if(r.status()>=400)failures.push(r.url());});
 const tap=id=>page.locator('#'+id).tap();
 const stats=()=>page.evaluate(()=>window.__campus.operations.snapshot());
 async function inspect(label){
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
  const box=await page.locator('#field-panel').boundingBox();
  const viewport=page.viewportSize();
  assert.ok(box.x>=0&&box.x+box.width<=viewport.width&&box.y>=0&&box.y+box.height<=viewport.height);
  assert.ok(await page.locator('#field-panel').evaluate(el=>el.scrollWidth<=el.clientWidth));
  if(shots){
   await fs.mkdir(shots,{recursive:true});
   await page.screenshot({path:path.join(shots,label+'.jpg'),type:'jpeg',quality:91,scale:'css'});
  }
  console.log(label,await page.locator('#field-note').innerText());
 }
 await page.goto(url+'/?view=android&debug');
 await page.locator('#loading').waitFor({state:'hidden'});
 await page.getByRole('heading',{name:'Kinetic walkway'}).waitFor();
 assert.equal((await stats()).kinetics.contacts,0);
 await tap('field-step');
 await inspect('walkway');
 const s=await stats();
 assert.equal(s.fleetSeconds,5);
 assert.ok(s.kinetics.contacts>0&&s.kinetics.recoveredJ===3*s.kinetics.contacts);
 assert.ok(Math.abs(s.kinetics.storedJ+s.kinetics.localLightingAndSensorsJ-s.kinetics.recoveredJ)<1e-6);
 await tap('drone');
 assert.equal(new URL(page.url()).searchParams.get('view'),'drone');
 await inspect('cargo');
 await tap('field-handoff');
 await inspect('transfer');
 assert.equal((await stats()).logistics.trackedFlight.phase,'Unloading');
 await tap('field-handoff');
 const next=await stats();
 assert.equal(next.logistics.trackedFlight.phase,'Loading');
 assert.ok(next.logistics.campusDeliveries>s.logistics.campusDeliveries);
 await tap('water');
 await tap('field-rain');await tap('field-step');
 await inspect('rain');
 const rain=(await stats()).water;
 assert.ok(Math.abs(rain.grossLitres-15*5*rain.projectedBasinAreaM2/3600)<.001);
 await tap('field-rain');await tap('field-fountains');await tap('field-garden');
 await inspect('overlook');
 const download=page.waitForEvent('download');
 await tap('field-save');
 const file=await download;
 const saved=JSON.parse(await fs.readFile(await file.path(),'utf8'));
 assert.deepEqual(saved,await stats());
 assert.equal(saved.water.fountainsEnabled,false);
 assert.equal(saved.water.rateMmPerHour,0);
 assert.equal(saved.community.partner,null);
 await page.setViewportSize({width:874,height:402});
 await inspect('landscape');
 await tap('field-pause');
 await page.waitForFunction(t=>window.__campus.operations.time.seconds>t,next.elapsedSeconds+5);
 await tap('field-pause');
 await page.getByRole('button',{name:'Play',exact:true}).waitFor();
 const paused=await stats();
 await inspect('paused');
 assert.deepEqual(await stats(),paused);
 await tap('field-close');
 assert.equal(new URL(page.url()).searchParams.get('view'),null);
 assert.ok(await page.locator('#toolbar').isVisible());
 assert.deepEqual(failures,[]);
 console.log('Touch tracking, handoffs, energy, water, export, orientation, playback and return passed.');
} finally {
 await browser?.close();
 await server.close();
}
