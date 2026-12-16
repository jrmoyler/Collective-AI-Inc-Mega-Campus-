// Production-only smoke test. Use CHROMIUM_PATH to select a system installation.
import {strict as assert} from 'node:assert';
import {chromium} from 'playwright-core';
import {preview} from 'vite';

const server = await preview({preview:{host:'127.0.0.1',port:0,open:false}});
const url = 'http://127.0.0.1:' + server.httpServer.address().port;
const failures=[];
async function exercise(webgl) {
  const browser=await chromium.launch({
    executablePath:process.env.CHROMIUM_PATH || undefined,
    args:webgl?['--enable-unsafe-swiftshader']:['--disable-webgl'],
  });
  try {
    const page=await browser.newPage({
      viewport:webgl?{width:412,height:860}:{width:1280,height:800},
      hasTouch:webgl,isMobile:webgl,deviceScaleFactor:webgl?3:1,reducedMotion:'reduce'
    });
    page.setDefaultTimeout(120000);
    page.on('pageerror',error=>failures.push(String(error)));
    page.on('response',r=>{if(r.status()>=400)failures.push(r.url());});
    page.on('console',msg=>{if(webgl&&msg.type()==='error')failures.push(msg.text());});
    const el=selector=>page.locator(selector);
    await page.goto(url+'/?welcome=1&debug');
    await el('#loading').waitFor({state:'hidden'});
    if(webgl) {
      await el('#welcome-dismiss').tap();
      assert.equal(await el('[data-quick-travel]').count(),2);
      for (const toggle of await el('[data-quick-travel]').all()) {
        assert.ok(await toggle.isChecked());
        assert.ok(await toggle.isDisabled());
      }
      assert.equal(await el('#markers button').count(),35);
      assert.ok(await el('#app canvas').isVisible());
      const distance=()=>page.evaluate(()=>{
        const {camera,controls}=window.__campus;
        return camera.position.distanceTo(controls.target);
      });
      const aerialDistance=await distance();
      await el('#markers button[aria-label^="CF-01"]').tap();
      assert.equal(new URL(page.url()).searchParams.get('facility'),'CF-01');
      assert.ok(await distance()<aerialDistance,'one tap frames the selected building');
      await el('#detail-close').click();
      await el('#tour').click();
      await el('[data-tour=next]').click();
      assert.equal(new URL(page.url()).searchParams.get('facility'),'CF-22');
      await el('[data-tour=end]').click();
      console.log('WebGL tour advanced and stopped.');
    } else {
      assert.equal(await el('.map-facility').count(),35);
      assert.ok(await el('#retry-graphics').isVisible());
    }
    await el('#directory-toggle').click();
    await el('#search').fill('Prism observation gallery');
    await el('#facility-list button').click();
    assert.equal(await el('#destination-floor').inputValue(),'11');
    assert.equal(await el('#destination-room').inputValue(),'1');
    assert.equal(new URL(page.url()).searchParams.get('room'),'2');
    await el('#view-plan').click();
    assert.match(await el('#plan-room-info').innerText(),/Observation gallery/);
    if(!webgl) {
      assert.ok(await el('#plan-enter-room').isHidden());
      await el('#plan-floor').selectOption('0');
      await el('#plan-rooms button').last().click();
      assert.match(await el('#plan-room-info').innerText(),/Client support/);
      await page.keyboard.press('Escape');
      await page.reload();
      await el('#loading').waitFor({state:'hidden'});
      assert.equal(await el('#destination-room').inputValue(),'1');
      console.log('Fallback map, directory, floor plans and room link passed.');
      return;
    }
    await el('#plan-enter-room').click();
    await el('#room-status').filter({hasText:'Observation gallery'}).waitFor();
    await page.waitForFunction(()=>document.querySelector('#interior-canvas').width>0);
    assert.equal(new URL(page.url()).searchParams.get('inside'),'1');
    assert.ok(await el('#interior-plan').isVisible());
    await el('#floor-select').selectOption('0');
    await el('#rooms-toggle').click();
    const buttons=el('#room-list button');
    assert.equal(await buttons.count(),6);
    for (const button of await buttons.all()) {
      const rect=await button.boundingBox();
      assert.ok(rect && rect.x>=0 && rect.x+rect.width<=412 && rect.height>=44);
    }
    await buttons.first().tap();
    await el('#room-status').filter({hasText:'Arrival / client reception'}).waitFor();
    await el('#exit-interior').click();
    assert.ok(await el('#interior').isHidden());
    assert.equal(new URL(page.url()).searchParams.get('inside'),null);
    assert.equal(await el('#destination-room').inputValue(),'0');
    console.log('3D entry, floor change, room navigation and return passed.');
  } finally {
    await browser.close();
  }
}
try {
  await exercise(false);
  await exercise(true);
  assert.deepEqual(failures,[]);
} finally {
  await server.close();
}
