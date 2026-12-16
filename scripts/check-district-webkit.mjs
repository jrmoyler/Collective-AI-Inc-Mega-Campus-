import {webkit} from 'playwright-core';
import {preview} from 'vite';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const server=await preview({preview:{host:'127.0.0.1',port:0,open:false}});
const output=process.env.CAMPUS_CAPTURE_DIR;
let browser;
try{
 if(output)await mkdir(output,{recursive:true});
 browser=await webkit.launch({executablePath:webkit.executablePath(),headless:true});
 const page=await browser.newPage({viewport:{width:402,height:874},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
 const errors=[];
 page.setDefaultTimeout(150000);
 page.on('console',m=>{if(m.type()==='error'||/unavailable/.test(m.text()))console.log(m.text().slice(0,260));});
 page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)});
 await page.goto('http://127.0.0.1:'+server.httpServer.address().port+'/?debug&view=new-albany&place=square');
 await page.locator('#loading').waitFor({state:'hidden'});
 console.log('loaded',await page.evaluate(()=>[navigator.userAgent,innerWidth,innerHeight,window.__campus?.renderer?.getContext().getParameter(7938)]));
 await page.waitForFunction(()=>document.getElementById('field-note').textContent.includes('Simulated street activity'));
 assert.equal(await page.locator('#town-stop').inputValue(),'square');
 for (const id of ['square','street','rose','0']){
   await page.locator('#town-stop').selectOption(id);
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
   assert.ok(await page.locator('#field-panel').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
   assert.equal(await page.locator('#town-stop').evaluate(el=>getComputedStyle(el).appearance),'none');
   if(output)await page.screenshot({type:'jpeg',quality:91,path:join(output,'webkit-'+id+'.jpg')});
   console.log(id,await page.evaluate(()=>window.__campus.renderer.info.render.triangles));
 }
 await page.locator('#field-close').tap();
 await page.locator('#toolbar').waitFor();
 assert.deepEqual(errors,[]);
 console.log('WebKit phone viewport, deep linking, district stops, touch return passed.');
}finally{await browser?.close();await server.close()}
