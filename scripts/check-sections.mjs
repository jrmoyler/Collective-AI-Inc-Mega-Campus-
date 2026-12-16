import {chromium} from 'playwright-core';
import {preview} from 'vite';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';

const server=await preview({preview:{host:'127.0.0.1',port:0,open:false}});
const capture=process.env.CAMPUS_CAPTURE_DIR,errors=[];
let browser;
try{
 if(capture)await mkdir(capture,{recursive:true});
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,
   args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
 const page=await browser.newPage({viewport:{width:1280,height:880},hasTouch:true,reducedMotion:'reduce'});
 page.setDefaultTimeout(90000);
 page.on('pageerror',e=>{console.error(e);errors.push(e.message);});
 page.on('console',m=>{if(m.type()==='error'||/Section unavailable/.test(m.text())){console.error(m.text());errors.push(m.text());}});
 const el=s=>page.locator(s);
 async function inspect(name){
  await el('#section-host[aria-busy=false] canvas').waitFor();
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  const overflow=await el('#plan-dialog').evaluate(d=>d.scrollWidth-d.clientWidth);
  assert.ok(overflow<2,'horizontal overflow '+overflow);
  assert.equal(await el('#section-host canvas').count(),1);
  if(capture)await page.screenshot({path:join(capture,name+'.jpg'),quality:94});
  console.log(name,await el('#section-tools output').textContent());
 }
 await page.goto('http://127.0.0.1:'+server.httpServer.address().port+'/?facility=CF-03&debug');
 await el('#loading').waitFor({state:'hidden'});
 await el('#view-plan').click();
 await el('[data-section=building]').click();
 await inspect('vault');
 await el('#section-depth').focus();await page.keyboard.press('End');
 assert.equal(await el('#section-tools output').textContent(),'100%');
 await el('#section-compare').click();await inspect('vault-compare');
 assert.match(await el('#section-status').textContent(),/Cut -6.8 m/);
 await el('#plan-floor').selectOption('1');await inspect('vault-compare-b2');
 assert.match(await el('#section-status').textContent(),/Cut -14.6 m/);
 await el('#section-depth').focus();await page.keyboard.press('Home');
 assert.equal(await el('#section-tools output').textContent(),'0%');
 await el('#section-compare').click();await inspect('vault-restored');
 await el('#plan-floor').selectOption('0');
 await el('[data-section=floor]').click();await inspect('basement');
 await el('#plan-floor').selectOption('1');
 await el('#plan-rooms button').nth(2).click();
 await el('#section-zoom').click();await inspect('room');
 await el('#section-reset').click();
 await el('[data-section=plan]').click();
 assert.equal(await el('#section-host canvas').count(),0);
 await el('#plan-close').click();
 for(const id of ['CF-08','CF-01']){
  if(await el('#directory').isHidden())await el('#directory-toggle').click();
  await el('#search').fill(id);await el('#facility-list button').first().click();
  await el('#view-plan').click();await el('[data-section=building]').click();await inspect(id);
  if(id==='CF-08'){
   await el('#section-compare').click();await inspect('titan-compare');
   assert.match(await el('#section-status').textContent(),/Excess/);
   await el('#section-size').click();await inspect('titan-sized');
   assert.match(await el('#section-status').textContent(),/Proposed span/);
   await el('#section-size').click();
   await el('#section-host[aria-busy=false] canvas').waitFor();
   assert.match(await el('#section-status').textContent(),/Excess/);
   await el('#plan-close').click();continue;
  }
  await el('[data-section=floor]').click();await inspect('prism');
  await page.setViewportSize({width:402,height:874});
  await el('#plan-floor').selectOption('11');await inspect('phone');
  await el('[data-section=building]').tap();await el('#section-compare').tap();await inspect('phone-compare');
  assert.match(await el('#section-status').textContent(),/Cut 88.6 m/);
  await el('[data-section=floor]').tap();await el('#section-host[aria-busy=false] canvas').waitFor();
  await el('#plan-rooms button').nth(1).tap();await el('#section-zoom').tap();await inspect('gallery');
  await el('#plan-enter-room').tap();await el('#room-status').filter({hasText:'Observation gallery'}).waitFor();
  assert.equal(await el('#section-host canvas').count(),0);
  await el('#exit-interior').tap();
 }
 assert.deepEqual(errors,[]);
 console.log('Cutaway, floor, selection, entry and disposal passed.');
}finally{await browser?.close();await server.close();}
