import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright-core';
import {preview} from 'vite';

const server=await preview({preview:{host:'127.0.0.1',port:0,open:false}});
const base='http://127.0.0.1:'+server.httpServer.address().port;
const capture=process.env.CAMPUS_CAPTURE_DIR;
const errors=[];
let browser;
try{
 if(capture)await mkdir(capture,{recursive:true});
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,
  args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader']});
 const page=await browser.newPage({viewport:{width:402,height:874},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 page.setDefaultTimeout(150000);
 page.on('pageerror',e=>{errors.push(e.message);console.error(e);});
 page.on('response',r=>{if(r.status()>=400)errors.push(r.url());});
 page.on('console',m=>{if(m.type()==='error'||/detail unavailable|could not load|Neighborhood assets/.test(m.text())){
  errors.push(m.text());console.error(m.text());
 }});
 const tap=selector=>page.locator(selector).tap();
 const pose=()=>page.evaluate(()=>window.__campus.camera.position.toArray());
 const frame=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
 async function check(name){
  await frame();
  console.log(name,await pose());
  assert.deepEqual(errors,[]);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  if(capture)await page.screenshot({type:'jpeg',quality:92,path:join(capture,name+'.jpg')});
 }
 await page.goto(base+'/?debug');
 await page.waitForSelector('body.campus-ready',{state:'attached'});
 await check('arrival');
 await tap('#map-from-campus');
 await tap('[data-area="block"]');
 await check('map');
 await tap('#town-map [data-home="0"]');
 await page.waitForFunction(()=>window.__campus.operations.district.city);
 await check('court');
 await tap('#town-meter');
 await page.waitForSelector('#town-impact details[open]');
 await tap('#power-ev');
 await tap('#power-clouds');
 await check('impact');
 await tap('#town-meter');
 for(const id of ['0','1','2','3']){
  if(id!=='0'){
   await tap('#map-in-town');
   await tap('#town-map [data-home="'+id+'"]');
  }
  await frame();
  assert.equal(await page.locator('#town-stop').inputValue(),id);
  const before=await pose();
  await tap('#enter-home');
  await page.waitForSelector('#home-walk[open]');
  await check('living-'+id);
  assert.equal(new URL(page.url()).searchParams.get('walk'),'1');
  const count=await page.locator('#home-room option').count()-1;
  assert.ok(count>=(+id<2?5:10));
  const visited=new Set();
  for(let i=0;i<count;i++){
   await page.locator('#home-room').selectOption(String(i));
   const position=await pose();
   assert.ok(position.every(Number.isFinite));
   visited.add(position.join(','));
  }
  assert.equal(visited.size,count);
  await check('last-room-'+id);
  if(id==='0'){
   await page.keyboard.press('1');
   const from=await pose();
   await page.keyboard.down('w');await frame();await page.keyboard.up('w');
   assert.notDeepEqual(await pose(),from);
   await page.keyboard.press('Escape');
  }else await tap('#home-exit');
  await page.waitForSelector('#home-walk',{state:'detached'});
  await frame();
  const after=await pose();
  assert.ok(before.every((v,i)=>Math.abs(v-after[i])<.001));
  assert.equal(await page.locator('#town-stop').inputValue(),id);
  assert.equal(await page.locator('#field-step').isVisible(),false);
 }
 await page.setViewportSize({width:1180,height:740});
 await page.locator('#town-stop').selectOption('homes');
 await check('neighborhood');
 await tap('#home-pins button:first-child');
 await check('picked');
 // Tap the 3D house itself through the actual projection, away from DOM controls.
 const pt=await page.evaluate(()=>{
  const {scene,camera}=window.__campus;
  const lot=scene.getObjectByName('New Albany, Ohio · Village Center').children.find(c=>c.userData.panelCount===18);
  const v=lot.position.clone().set(0,2,0).applyMatrix4(lot.matrixWorld).project(camera);
  return [(1+v.x)*innerWidth/2,(1-v.y)*innerHeight/2];
 });
 await page.touchscreen.tap(...pt);
 await page.waitForSelector('#home-walk[open]');
 await check('desktop-home');
 await tap('#home-exit');
 await tap('#map-in-town');
 await tap('[data-area="full"]');await page.locator('#town-map-canvas').focus();
 await page.keyboard.press('ArrowUp');await page.keyboard.press('Enter');
 await check('point');
 assert.equal(await page.locator('#town-stop').inputValue(),'custom');
 await tap('#map-in-town');await tap('#town-map-campus');
 await check('return');
 assert.ok(Math.abs((await pose())[0])<2000);
 await tap('#atlas-open');await tap('#atlas-town-map');
 await page.locator('#town-destinations').selectOption('rose');
 await check('atlas-rose');
 await tap('#field-close');
 assert.deepEqual(errors,[]);
 console.log('New Albany, custom location, four interiors, energy, atlas and return passed.');
}finally{await browser?.close();await server.close();}
