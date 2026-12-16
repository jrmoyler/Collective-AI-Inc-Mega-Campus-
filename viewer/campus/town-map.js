import {homeLots,lotAt} from './town-map-lots.js';
import {districtPower} from './district-power.js';

// Registered to the same north-up NAIP tile and local metres as the 3D survey.
// No location is assigned to campus. The feeder terminates at a proposed meter.
const HALF_W=853, HALF_D=777;
const HOME_NAMES=['Court','Gallery','Terrace','Canopy'];
const PLACES=[
  ['homes','Smart homes',-122,433],
  ['market','Market Square',-322,282],
  ['rose','Rose Run',-216,60],
  ['arts','Arts district',-167,-48],
  ['library','Library',-435,129],
  ['west','Village shops',-425,251],
  ['street','Street level',-234,238],
  ['square','Roundabout',-327,329],
];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const el=id=>document.getElementById(id);
const tile='./new-albany/naip.jpg';

export function addTownInset(container){
  if(!container)return;
  const button=document.createElement('button');
  button.id=container.id==='map-fallback'?'fallback-town-map':'atlas-town-map';
  button.className='town-inset';
  button.dataset.townMap='';
  button.setAttribute('aria-haspopup','dialog');
  button.innerHTML=`<span class="town-thumbnail" aria-hidden="true"></span>
    <span><b>New Albany</b><small>Village Center · 4 proposed smart homes</small></span><strong>Open map</strong>`;
  const thumb=button.firstElementChild;
  // 560 × 560 m crop of the registered tile. Gold marks the proposed row.
  thumb.style.backgroundImage='url("'+tile+'")';
  container.append(button);
}

function dialogShell(){
  const dialog=document.createElement('dialog');
  dialog.id='town-map';
  dialog.setAttribute('aria-labelledby','town-map-title');
  dialog.innerHTML=`
  <div class="town-heading">
    <div><span class="eyebrow">VILLAGE CENTER · OHIO</span><h2 id="town-map-title">New Albany</h2></div>
    <button id="town-map-campus">Return to campus</button>
    <button id="town-map-close" aria-label="Close New Albany map">×</button>
  </div>
  <div class="town-layout">
    <div class="town-explorer">
      <div class="town-bar">
        <button data-area="village">Village</button><button data-area="block">Smart homes</button><button data-area="full">Full area</button>
      </div>
      <div class="town-viewport">
        <canvas tabindex="0" id="town-map-canvas" aria-label="New Albany street map" aria-describedby="town-instructions"></canvas>
        <div id="town-pins"></div>
        <div class="town-zoom"><button id="town-plus" aria-label="Zoom in">+</button><button id="town-minus" aria-label="Zoom out">−</button></div>
        <span id="town-scale"></span><span class="town-north" aria-label="North">N</span>
      </div>
      <div id="town-instructions"></div>
    </div>
    <div class="town-guide">
      <label for="town-destinations">Explore New Albany</label>
      <select id="town-destinations"></select>
      <h3>Smart homes</h3>
      <p id="town-scope"></p>
      <div id="town-house-list"></div>
      <p id="town-map-impact"></p>
      <p id="town-inspect" role="status"></p>
    </div>
  </div>
  <div class="town-credit">Franklin County building outlines, curbs and trails · USDA NAIP imagery · Proposed lots and electricity exchange</div>`;
  document.body.append(dialog);
  return dialog;
}

// Trace the county wall rings, including courtyards. Paths can be reused across
// pans and zooms without redrawing the full 80k-triangle roof survey.
function pathsFor(survey){
  const paths={trail:new Path2D(),creek:new Path2D(),curb:new Path2D(),roof:new Path2D()};
  for(const [kind,points] of survey.lines){
    const p=paths[kind];
    p.moveTo(points[0]/10,points[1]/10);
    for(let i=2;i<points.length;i+=2)p.lineTo(points[i]/10,points[i+1]/10);
  }
  for(const [,,,coords,,rings] of survey.buildings){
    for(const ring of rings){
      const start=ring[0]*3;
      paths.roof.moveTo(coords[start]/10,coords[start+1]/10);
      for(const i of ring)paths.roof.lineTo(coords[i*3]/10,coords[i*3+1]/10);
      paths.roof.closePath();
    }
  }
  return paths;
}

function flowReading(h){
  if(h.unservedKW>.001)return ['short',h.unservedKW.toFixed(2)+' kW unmet'];
  if(Math.abs(h.exchangeKW)<.001)return ['idle','No exchange'];
  return h.exchangeKW<0?['out',(-h.exchangeKW).toFixed(2)+' kW to campus']:['in',h.exchangeKW.toFixed(2)+' kW from campus'];
}

// Plan projection of scripts/blender_smart_homes.py. Width, frontage,
// PV columns and rows vary by design. Positive Blender Y points north.
const roofSpecs=[[7.76,3.72,6,3],[8.77,2.62,5,4],[9.45,4.12,6,4],[9.92,3.21,7,4]];
function drawLots(ctx,scale,dwellings){
  function wire(from,to,kw){
    ctx.beginPath();ctx.moveTo(...from);ctx.lineTo(...to);
    ctx.strokeStyle='#0a1722';ctx.lineWidth=4/scale;ctx.stroke();
    ctx.strokeStyle=Math.abs(kw)<.001?'#a1afb8':kw>0?'#f1c45a':'#32eec6';
    ctx.lineWidth=2/scale;ctx.stroke();
  }
  const taps=[];
  for(const [i,[x,z,yaw]] of homeLots.entries()){
    ctx.save();ctx.translate(x,z);ctx.rotate(-yaw);
    ctx.fillStyle=scale<1.3?'#14262e':'#496f54';ctx.fillRect(-11,-13,22,26);
    ctx.strokeStyle='#f0c973';ctx.lineWidth=1.5/scale;ctx.strokeRect(-11,-13,22,26);
    const [w,front,cols,rows]=roofSpecs[i];
    ctx.fillStyle='#e2d3aa';ctx.fillRect(1.62-w,front-9.3,w,9.3);
    ctx.fillStyle='#abb7bc';ctx.fillRect(1.62,-5.27,3.38,7.88);
    if(scale>1.3){
      ctx.fillStyle='#c6c4b7';ctx.fillRect(5.43,.04,4.1,12.96);
      ctx.fillRect(2.45,2.61,1.71,10.39);
      ctx.fillStyle='#c89b68';ctx.fillRect(1.62-w,front,w,2);
      if(i===1||i===3)for(let j=0;j<19;j++)ctx.fillRect(5.7,.44+j*.36,3.81,.149);
      ctx.fillStyle='#163e5c';
      for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
        ctx.fillRect(1.62-w/2+(c-(cols-1)/2)*1.12-.522,front-4.65+(r-(rows-1)/2)*1.96-.873,1.044,1.746);
      }
      wire([5,4],[5,11.6],dwellings[i].exchangeKW);
      const c=Math.cos(yaw),s=Math.sin(yaw);
      taps.push([x+5*c+11.6*s,z-5*s+11.6*c]);
    }
    ctx.restore();
  }
  // Each segment carries the signed sum of the homes downstream of it.
  let kw=0;
  for(let i=taps.length-1;i>=0;i--){
    kw+=dwellings[i].exchangeKW;
    wire(taps[i],taps[i-1]??[taps[0][0]-11,taps[0][1]-3],kw);
  }
}

export function bindTownMap({visit,getPower,getTarget}){
  addTownInset(document.querySelector('#visitor-atlas figure'));
  const dialog=dialogShell(), canvas=el('town-map-canvas'), ctx=canvas.getContext('2d');
  const destinations=el('town-destinations');
  destinations.add(new Option('Choose a destination',''));
  for(const [id,name] of [['city','Town center'],...PLACES])destinations.add(new Option(name,id));
  const areaButtons=dialog.querySelectorAll('[data-area]');
  const photo=new Image();
  let paths, pending, frame, state, flat, target;
  let x,z,scale,area,width,height;
  const viewport=canvas.parentElement;
  const labels=[...PLACES,...homeLots.map(([u,v],i)=>[String(i),'0'+(i+1),u,v])].map(([id,name,u,v])=>{
    const pin=document.createElement('button');
    pin.dataset.place=id;
    const home=HOME_NAMES[id];
    if(home)pin.setAttribute('aria-label',home+' smart home');
    pin.className='town-pin'+(home?' town-lot':'');
    pin.innerHTML='<span>'+name+'</span>';
    pin.onclick=()=>navigate(id);
    el('town-pins').append(pin);
    return {pin,u,v,home,id};
  });
  const homes=HOME_NAMES.map((name,i)=>{
    const button=document.createElement('button');
    button.dataset.home=i;
    button.innerHTML='<span>0'+(i+1)+'</span><b>'+name+'</b><small></small>';
    button.onclick=()=>navigate(String(i));
    el('town-house-list').append(button);
    return button;
  });
  function navigate(id,point){
    if(point){
      const home=lotAt(point);
      if(home!==-1){id=String(home);point=undefined;}
    }
    if(flat){
      const label=labels.find(l=>l.id===id);
      if(!label&&!point){fit('village');return;}
      x=point?.x??label.u;z=point?.z??label.v;
      scale=Math.min(width,height)/(label?.home?90:235);area=null;
      const d=state.homes.dwellings[id];
      el('town-inspect').textContent=d?
        HOME_NAMES[id]+' · '+d.solarKWp+' kWp solar · 13.5 kWh battery':
        (label?.pin.textContent||'Selected location')+' · '+(40.083-z*.007/HALF_D).toFixed(5)+'° N, '+(82.810-x*.010/HALF_W).toFixed(5)+'° W';
      schedule();return;
    }
    dialog.close();
    if(el('visitor-atlas')?.open)el('visitor-atlas').close();
    visit(id,point);
  }
  function fit(preset){
    area=preset;
    const [u,v,w,d]={
      village:[-275,185,590,685],full:[0,0,HALF_W*2,HALF_D*2],block:[-122,433,139,109],
    }[preset];
    x=u;z=v;scale=Math.min(width/w,height/d);
    schedule();
  }
  function resize(){
    if(!dialog.open)return;
    width=viewport.clientWidth;height=viewport.clientHeight;
    const ratio=Math.min(devicePixelRatio||1,2);
    canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
    if(area)fit(area);else schedule();
  }
  function schedule(){
    if(!frame&&dialog.open)frame=requestAnimationFrame(draw);
  }
  const minScale=()=>Math.min(width/(HALF_W*2),height/(HALF_D*2));
  function local(px,py){return {x:x+(px-width/2)/scale,z:z+(py-height/2)/scale};}
  function zoom(factor,px=width/2,py=height/2){
    const point=local(px,py);
    area=null;
    scale=clamp(scale*factor,minScale(),10);
    x=point.x-(px-width/2)/scale;z=point.z-(py-height/2)/scale;
    schedule();
  }
  function draw(){
    frame=null;
    if(!dialog.open||!width||!height)return;
    x=clamp(x,-HALF_W,HALF_W);z=clamp(z,-HALF_D,HALF_D);
    ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
    ctx.fillStyle='#0a1822';ctx.fillRect(0,0,width,height);
    ctx.save();ctx.translate(width/2,height/2);ctx.scale(scale,scale);ctx.translate(-x,-z);
    ctx.beginPath();ctx.rect(-HALF_W,-HALF_D,HALF_W*2,HALF_D*2);ctx.clip();
    ctx.fillStyle='#09232a';ctx.fillRect(-HALF_W,-HALF_D,HALF_W*2,HALF_D*2);
    if(photo.naturalWidth){
      ctx.globalAlpha=.62;
      ctx.drawImage(photo,-HALF_W,-HALF_D,HALF_W*2,HALF_D*2);
      ctx.globalAlpha=1;
    }
    if(paths){
      ctx.lineJoin='round';
      for(const [key,color,weight] of [['curb','#d6e2dabb',.65],['trail','#ecdba78c',.55],['creek','#58cce4',2.4]]){
        ctx.strokeStyle=color;ctx.lineWidth=Math.max(.5/scale,weight);ctx.stroke(paths[key]);
      }
      ctx.fillStyle='#a5b4b8ac';ctx.fill(paths.roof,'evenodd');
      ctx.strokeStyle='#eef2ec';ctx.lineWidth=.7/scale;ctx.stroke(paths.roof);
    }
    drawLots(ctx,scale,state.homes.dwellings);
    if(target){
      ctx.beginPath();ctx.arc(target.x,target.z,7/scale,0,Math.PI*2);
      ctx.strokeStyle='#0a1722';ctx.lineWidth=5/scale;ctx.stroke();
      ctx.strokeStyle='#fff';ctx.lineWidth=2/scale;ctx.stroke();
    }
    ctx.restore();
    // Choose the clearest set of map labels at this zoom. All stops are
    // always reachable through the destination menu, even near map edges.
    const disallow=[[width-65,0,width,113],[0,height-38,110,height],[0,0,43,50]];
    for(const {pin,u,v,id,home} of labels){
      const px=width/2+(u-x)*scale,py=height/2+(v-z)*scale-(home?14*scale+15:0);
      const w=home?44:pin.textContent.length*7+24;
      const left=px-w/2,right=px+w/2,top=py-(home?22:44),bottom=top+44;
      const visible=(!home||scale>=1.9)&&(id!=='homes'||scale<1.9)
        &&left>0&&right<width&&top>0&&bottom<height
        &&!disallow.some(([l,t,r,b])=>left<r&&right>l&&bottom>t&&top<b);
      pin.hidden=!visible;
      if(!visible)continue;
      disallow.push([left,top,right,bottom]);
      pin.style.left=px+'px';pin.style.top=py+'px';
    }
    const meters=[500,200,100,50,20,10,5].find(m=>m*scale<92)||5;
    el('town-scale').style.width=(meters*scale)+'px';el('town-scale').textContent=meters+' m';
    for(const b of areaButtons)b.setAttribute('aria-pressed',String(area===b.dataset.area));
    el('town-minus').disabled=scale<=minScale();
    el('town-plus').disabled=scale>=10;
  }
  const observer=new ResizeObserver(resize);
  function open(){
    if(dialog.open)return;
    flat=!!el('map-fallback');
    const inTown=el('new-albany')?.getAttribute('aria-pressed')==='true';
    el('town-map-campus').hidden=!inTown;
    el('town-inspect').textContent='';
    destinations.value='';
    state=getPower()??districtPower();
    const h=state.homes;
    for(const [i,button] of homes.entries()){
      const [flow,reading]=flowReading(h.dwellings[i]);
      button.dataset.flow=flow;button.lastElementChild.textContent=reading;
    }
    el('town-instructions').textContent=flat?'2D map · Select a place to inspect it. Drag to pan.':'Select a place or any point to explore in 3D. Drag to pan.';
    canvas.setAttribute('aria-description','Arrow keys pan. Plus and minus zoom. Enter selects the center.');
    el('town-scope').textContent='Simulated exchange for four proposed homes only.';
    el('town-map-impact').textContent=state.island?'The homes are disconnected from campus.':
      'Campus meter · '+(Math.abs(h.feederKW)<.001?'No exchange':
        Math.abs(h.feederKW).toFixed(2)+' kW '+(h.feederKW>0?'sent to homes':'received from homes'))+
      ' · '+h.feederLossKW.toFixed(2)+' kW line loss';
    target=getTarget?.();
    area=inTown&&HOME_NAMES[el('town-stop')?.value]&&(!target||lotAt(target)>=0)?'block':'village';
    if(target&&area==='village'&&(Math.abs(target.x+275)>290||Math.abs(target.z-185)>330))area='full';
    if(target)el('town-instructions').textContent+=' White ring marks the 3D view center.';
    dialog.showModal();resize();observer.observe(viewport);
    if(!photo.src){photo.onload=schedule;photo.src=tile;}
    if(!paths&&!pending){
      pending=import('./new-albany.json').then(({default:survey})=>{
        paths=pathsFor(survey);schedule();
      }).catch(()=>{pending=null;el('town-inspect').textContent='Street outlines unavailable. Reopen the map to retry.';});
    }
  }
  dialog.onclose=()=>{if(dialog.open)return;pointers.clear();observer.disconnect();cancelAnimationFrame(frame);frame=null;};
  el('town-map-close').onclick=()=>dialog.close();
  el('town-map-campus').onclick=()=>{dialog.close();el('field-close').click();};
  for(const b of areaButtons)b.onclick=()=>fit(b.dataset.area);
  destinations.onchange=()=>{if(destinations.value)navigate(destinations.value);destinations.value='';};
  el('town-plus').onclick=()=>zoom(1.7);
  el('town-minus').onclick=()=>zoom(1/1.7);
  // Panning and two-finger zoom share a geographic anchor. Lifting one
  // finger after a pinch must not dispatch an accidental point selection.
  const pointers=new Map();
  let gesture;
  function midpoint(){
    const [a,b]=pointers.values();
    if(!b)return {...a,span:1};
    return {u:(a.u+b.u)/2,v:(a.v+b.v)/2,span:Math.max(1,Math.hypot(a.u-b.u,a.v-b.v))};
  }
  function anchor(moved){
    const {u,v,span}=midpoint();
    gesture={u,v,span,point:local(u,v),scale,moved};
  }
  canvas.onpointerdown=e=>{
    if(e.button!==0||pointers.size>=2)return;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,{u:e.offsetX,v:e.offsetY});
    anchor(pointers.size>1);
  };
  canvas.onpointermove=e=>{
    if(!pointers.has(e.pointerId))return;
    pointers.set(e.pointerId,{u:e.offsetX,v:e.offsetY});
    const {u,v,span}=midpoint();
    if(!gesture.moved&&Math.hypot(u-gesture.u,v-gesture.v)<6)return;
    gesture.moved=true;area=null;
    scale=clamp(gesture.scale*span/gesture.span,minScale(),10);
    x=gesture.point.x-(u-width/2)/scale;z=gesture.point.z-(v-height/2)/scale;
    schedule();
  };
  canvas.onpointercancel=canvas.onlostpointercapture=canvas.onpointerup=e=>{
    if(!pointers.delete(e.pointerId))return;
    if(pointers.size){anchor(true);return;}
    if(e.type==='pointerup'&&!gesture.moved){
      const p=local(e.offsetX,e.offsetY);
      if(Math.abs(p.x)<=HALF_W&&Math.abs(p.z)<=HALF_D)navigate('custom',p);
    }
  };
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();zoom(Math.exp(-clamp(e.deltaY,-240,240)*.003),e.offsetX,e.offsetY);
  },{passive:false});
  dialog.onkeydown=e=>{
    e.stopPropagation();
    if(e.target!==canvas)return;
    const step=60/scale;
    switch(e.key){
      case 'ArrowUp':z-=step;break;
      case 'ArrowDown':z+=step;break;
      case 'ArrowRight':x+=step;break;
      case 'ArrowLeft':x-=step;break;
      case '+':case '=':zoom(1.7);break;
      case '-':zoom(1/1.7);break;
      case 'Enter':navigate('custom',{x,z});break;
      default:return;
    }
    e.preventDefault();area=null;schedule();
  };
  document.addEventListener('click',e=>{if(e.target.closest('[data-town-map]'))open();});
}
