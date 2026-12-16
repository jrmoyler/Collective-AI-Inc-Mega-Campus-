import {chromium} from 'playwright-core';
import {preview} from 'vite';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';

const server=await preview({preview:{host:'127.0.0.1',port:0,open:false}});
const capture=process.env.CAMPUS_CAPTURE_DIR;
const errors=[];
let browser;
try{
 if(capture)await mkdir(capture,{recursive:true});
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 const page=await browser.newPage({viewport:{width:1000,height:680},hasTouch:true,reducedMotion:'reduce'});
 page.setDefaultTimeout(150000);
 page.on('pageerror',e=>{console.error(e);errors.push(e.message);});
 page.on('response',r=>{if(r.status()>=400)errors.push(r.url());});
 page.on('console',m=>{if(m.type()==='error'||/detail unavailable|could not load|Neighborhood assets/.test(m.text()))errors.push(m.text());});
 let housingRequests=0;
 page.on('request',r=>{if(r.url().endsWith('/models/terra-axis.glb'))housingRequests++;});
 const click=key=>page.locator('#'+key).click();
 const choose=(key,id)=>page.locator('#'+key).selectOption(id);
 const snapshot=()=>page.evaluate(()=>window.__campus.operations.snapshot());
 async function inspect(name){
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
  const notes=await page.locator('#field-note').innerText();
  const canvas=await page.locator('#app canvas').boundingBox();
  assert.ok(canvas.y===0 && canvas.height===page.viewportSize().height,JSON.stringify(canvas));
  console.log(name,notes,await page.evaluate(()=>window.__campus.renderer.info.render.triangles));
  assert.ok(await page.locator('#field-panel').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  assert.ok(await page.locator('#field-tabs').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  if(capture)await page.screenshot({type:'jpeg',quality:93,path:join(capture,name+'.jpg')});
 }
 await page.goto('http://127.0.0.1:'+server.httpServer.address().port+'/?debug&view=new-albany');
 await page.locator('#loading').waitFor({state:'hidden'});
 await page.waitForFunction(()=>document.getElementById('field-note').textContent.includes('Simulated street activity'));
 await page.waitForFunction(()=>window.__campus.scene.getObjectByName('USGS ground surface · USDA NAIP land cover')?.material.map);
 await page.waitForFunction(()=>window.__campus.scene.getObjectByName('Extrapolated terrain rim')?.material.map);
 await inspect('town-street');
 const traffic=()=>page.evaluate(()=>{
  const root=window.__campus.scene.getObjectByName('Village Center · moving traffic, walkers and bicycles');
  const m=root.getObjectByName('Contact shadows');
  return [m.count,...m.instanceMatrix.array.slice(12,15)];
 });
 const before=await traffic();
 assert.ok(before[0]>100);
 await click('field-step');await inspect('street-later');
 assert.notDeepEqual(await traffic(),before);
 await choose('town-stop','homes');await inspect('neighborhood');
 const villageVisible=()=>page.evaluate(()=>{
  const scene=window.__campus.scene;
  const village=scene.getObjectByName('CF-17-village');
  const fallback=scene.getObjectByName('CF-17-court-placeholder');
  return [village?.children.length,village?.visible,fallback?.visible];
 });
 assert.deepEqual(await villageVisible(),[5,false,true]);
 assert.ok((await snapshot()).energy.homes.feederKW<0);
 for(const id of ['0','west','square','city','market','rose','library','arts','2','3']){
  await choose('town-stop',id);await inspect('town-'+id);
 }
 await click('power-ev'); await click('power-clouds');await click('power-next');
 const e=(await snapshot()).energy;
 assert.equal(e.elapsedHours,.25);assert.ok(e.homes.feederKW>0);
 await click('power-island');
 assert.equal((await snapshot()).energy.grid,0);
 await click('grid');await inspect('outage');
 await click('power-island');
 await choose('grid-stop','storage');await inspect('storage');
 await page.locator('#power-ledger summary').click();
 await choose('power-profile','dossier');assert.equal((await snapshot()).energy.capacityMWh,160);
 await click('power-reset');await click('power-recharge');
 assert.ok((await snapshot()).energy.batteryMW<0);
 await click('power-reset');await page.locator('#power-ledger summary').click();
 if(process.env.CAMPUS_ALL_STOPS)for(const id of await page.locator('#grid-stop option').evaluateAll(os=>os.map(o=>o.value))){
  await choose('grid-stop',id);await inspect('plant-'+id);
 }
 await choose('grid-stop','yard');await inspect('terra-axis');
 assert.deepEqual(await villageVisible(),[5,true,false]);
 assert.equal(housingRequests,1,'The yard and district should reuse the same model request.');
 await click('fleet');
 for(const id of ['shuttle','freight','rover']){
  await choose('vehicle-class',id);await inspect('fleet-'+id);
 }
 await click('drone');
 for(const id of ['drone','survey','terra']){
  await choose('aircraft',id);await inspect('air-'+id);
 }
 await choose('aircraft','drone');await click('field-handoff');await inspect('sky-dock');
 await click('android');await inspect('walker');
 await page.setViewportSize({width:390,height:844});
 await click('new-albany');await choose('town-stop','street');await inspect('phone-street');
 await choose('town-stop','1');await inspect('phone-home');
 assert.deepEqual(await villageVisible(),[5,false,true]);
 await click('grid');await choose('grid-stop','solar');await inspect('phone-solar');
 await click('field-close');assert.ok(await page.locator('#toolbar').isVisible());
 assert.ok(await page.evaluate(()=>Math.abs(window.__campus.camera.position.x)<2000));
 assert.deepEqual(errors,[]);
 console.log('District, homes, power balance, fleet, phone layout and return passed.');
}finally{await browser?.close();await server.close();}
