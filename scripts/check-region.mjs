// Exercise the built app with real browser input. CAMPUS_MOTION=1 checks
// animated travel on a separate desktop run. CAMPUS_CAPTURE_DIR saves frames.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {TOWN_X} from '../viewer/campus/region-layout.js';

const motion=process.env.CAMPUS_MOTION==='1';
const capture=process.env.CAMPUS_CAPTURE_DIR;
const build=process.env.CAMPUS_DIST?{outDir:process.env.CAMPUS_DIST}:undefined;
const server=await preview({build,preview:{host:'127.0.0.1',port:0,open:false}});
const url='http://127.0.0.1:'+server.httpServer.address().port+'/?debug'+(motion?'&view=region':'');
const errors=[];
let browser;
try{
 if(capture)await mkdir(capture,{recursive:true});
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,
  args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader']});
 const page=await browser.newPage(motion?
  {viewport:{width:860,height:560},reducedMotion:'no-preference'}:
  {viewport:{width:402,height:874},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 page.setDefaultTimeout(motion?300000:150000);
 page.on('pageerror',e=>{errors.push(e.message);console.error(e);});
 page.on('response',r=>{if(r.status()>=400)errors.push(r.url());});
 page.on('console',m=>{if(m.type()==='error'||/could not load|unavailable/i.test(m.text()))errors.push(m.text());});
 const press=id=>motion?page.locator(id).click():page.locator(id).tap();
 const settle=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
 const photographed=new Set();
 async function inspect(name,wide=false){
  await settle();
  const frame=await page.evaluate(townX=>{
   const {camera,scene,controls,renderer,region}=window.__campus;
   const at=(x,z)=>camera.position.clone().set(x,10,z).project(camera).toArray();
   const labels=['#region-campus','#region-town'].map(id=>{
    const el=document.querySelector(id);
    const {left,top,right,bottom}=el.getBoundingClientRect();
    return left>=0&&top>=0&&right<=innerWidth&&bottom<=innerHeight&&
     el.contains(document.elementFromPoint((left+right)/2,(top+bottom)/2));
   });
   const town=scene.getObjectByName('New Albany, Ohio · Village Center');
   return {
    mix:region.mix,orbit:camera.position.distanceTo(controls.target),target:controls.target.toArray(),
    triangles:renderer.info.render.triangles,contextLost:renderer.getContext().isContextLost(),
    campus:scene.getObjectByName('Campus grounds')?.visible,town:town?.visible,
    centers:[at(0,0),at(townX,0)],labels,overflow:document.documentElement.scrollWidth-innerWidth
   };
  },TOWN_X);
  console.log(name,JSON.stringify(frame));
  assert.deepEqual(errors,[]);
  assert.ok(frame.target.every(Number.isFinite)&&frame.orbit>0);
  assert.ok(frame.triangles>1000&&!frame.contextLost,'Expected a populated WebGL frame');
  assert.ok(frame.overflow<=1,'Controls overflow the viewport');
  if(wide){
   assert.ok(frame.mix>.8&&frame.campus&&frame.town,'Both districts must render together');
   assert.ok(frame.centers.every(v=>v.every(x=>Math.abs(x)<=1)),'Both centers must project inside the viewport');
   assert.ok(frame.labels.every(Boolean),'Both label centers must be tappable');
   assert.ok(await page.locator('#region-meter').isVisible());
  }
  // Only read the GPU surface once per layout. Animated runs verify each
  // frame's draw count separately and need no GPU readback by default.
  const width=page.viewportSize().width;
  if(wide&&photographed.has(width))return frame;
  if(wide)photographed.add(width);
  const image=(capture||(wide&&!motion))&&await page.screenshot({type:'jpeg',quality:92,
   path:capture?join(capture,name+'.jpg'):undefined});
  if(wide&&image){
   // Check the rendered world around the two site centers, away from UI.
   // A solid sky, fog or clear color can still have thousands of draw calls.
   const img=await loadImage(image);
   const ctx=createCanvas(64,42).getContext('2d');
   for(const [x,y] of frame.centers){
    ctx.drawImage(img,Math.round((x+1)*img.width/2)-32,Math.round((1-y)*img.height/2)-21,64,42,0,0,64,42);
    const pixels=ctx.getImageData(0,0,64,42).data;
    let sum=0,squares=0;
    for(let i=0;i<pixels.length;i+=4){
     const light=(pixels[i]+2*pixels[i+1]+pixels[i+2])/4;
     sum+=light;squares+=light*light;
    }
    const n=pixels.length/4;
    assert.ok(squares/n-(sum/n)**2>9,'The site center looks blank in '+name);
   }
  }
  return frame;
 }
 const waitWide=()=>page.waitForFunction(()=>{
  const r=window.__campus.region;
  return r.ready&&r.mix>.8&&!r.flying;
 });
 const waitCampus=()=>page.waitForFunction(()=>{
  const {controls,region,operations}=window.__campus;
  return !region.flying&&region.mix<.1&&!operations.active&&Math.abs(controls.target.x)<100;
 });
 await page.goto(url);
 await page.locator('#loading').waitFor({state:'hidden'});
 await page.waitForFunction(()=>window.__campus?.region?.ready);
 if(!motion){
  const before=await inspect('campus-start');
  // Start both fingers on the scene, clear of the numbered building pins.
  const y=await page.evaluate(()=>{
   const canvas=document.querySelector('#app canvas');
   for(let y=180;y<580;y+=10){
    if([50,352].every(x=>document.elementFromPoint(x,y)===canvas))return y;
   }
  });
  assert.ok(y,'Need an unobstructed pinch target');
  const session=await page.context().newCDPSession(page);
  const pinch=(type,distance)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:distance?
   [{x:201-distance,y,id:1},{x:201+distance,y,id:2}]:[]});
  await pinch('touchStart',151);
  for(const distance of [123,87,56,29])await pinch('touchMove',distance);
  await pinch('touchEnd');
  await waitWide();
  const both=await inspect('both-pinch',true);
  assert.ok(both.orbit>before.orbit);
 }else{
  await waitWide();
  await inspect('both-direct',true);
  await page.evaluate(()=>{
   window.flightFrames=[];
   const sample=()=>{
    const {region,camera,controls,renderer}=window.__campus;
    if(!window.flightFrames)return;
    if(region.flying)window.flightFrames.push([controls.target.x,camera.position.y,renderer.info.render.triangles]);
    requestAnimationFrame(sample);
   };
   sample();
  });
 }
 await press('#region-town');
 await page.waitForFunction(()=>{
  const {controls,region,operations}=window.__campus;
  return !region.flying&&operations.district.city&&controls.target.x>1100;
 });
 assert.equal(await page.locator('#town-stop').inputValue(),'city');
 await inspect(motion?'town-flight':'town-tap');
 if(motion){
  const frames=await page.evaluate(()=>{const frames=window.flightFrames;window.flightFrames=null;return frames;});
  console.log('Flight samples',frames.length);
  assert.ok(new Set(frames.map(f=>f[0])).size>=2,'Expected intermediate positions on the flight');
  assert.ok(frames.every(([x,y,count])=>Number.isFinite(x)&&y>0&&count>1000));
 }
 await press('#town-region-fit');
 await waitWide();
 await inspect(motion?'both-flight':'both-return',true);
 await press('#region-campus');
 await waitCampus();
 await inspect(motion?'campus-flight':'campus-tap');
 if(!motion){
  await page.setViewportSize({width:1180,height:740});
  await settle();
  const pointer=await page.evaluate(()=>{
   for(let x=72;x<innerWidth-72;x+=32){
    if(document.elementFromPoint(x,330)===document.querySelector('#app canvas'))return x;
   }
  });
  assert.ok(pointer);
  await page.mouse.move(pointer,330);
  await page.mouse.wheel(0,4000);
  await waitWide();
  const both=await inspect('both-wheel',true);
  // Zoom into the town geometry itself, clear of its projected label.
  const [x,y]=both.centers[1];
  const {width,height}=page.viewportSize();
  const townPoint=[(x+1)*width/2,(1-y)*height/2];
  await page.mouse.move(...townPoint);
  await page.mouse.wheel(0,-1450);
  await page.waitForFunction(()=>window.__campus.region.mix<.1);
  const town=await inspect('town-wheel');
  assert.ok(town.target[0]>1100&&town.orbit<both.orbit*.8,'Wheel must zoom into New Albany');
  await press('#region-fit');
  await waitWide();
  await inspect('both-button',true);
  await page.mouse.click(...townPoint);
  await page.waitForFunction(()=>window.__campus.operations.district.city);
  assert.equal(await page.locator('#town-stop').inputValue(),'custom');
  await inspect('town-point');
 }
 assert.deepEqual(errors,[]);
 console.log('Connected region passed',motion?'animated travel':'pinch, touch, wheel and fit');
} finally {
 await browser?.close();
 await server.close();
}
