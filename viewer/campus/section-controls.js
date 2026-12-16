export function sectionControls(dialog,pick){
 const q=s=>dialog.querySelector(s);
 const toggle=document.createElement('div');
 toggle.id='plan-views';toggle.hidden=true;
 toggle.setAttribute('role','group');toggle.setAttribute('aria-label','Drawing type');
 toggle.innerHTML='<button data-section="plan" aria-pressed="true">Plan</button><button data-section="floor" aria-pressed="false">Furnished floor</button><button data-section="building" aria-pressed="false">Building cutaway</button>';
 q('.plan-controls').after(toggle);
 const panel=document.createElement('div');panel.id='section-panel';panel.hidden=true;
 panel.innerHTML=`<div id="section-host"></div><div id="section-tools">
   <label><span id="section-label">Wall height</span><input id="section-depth" type="range" min="0" max="100"><output for="section-depth"></output></label>
   <button id="section-size" hidden>Size to plan</button><button id="section-compare" hidden>Compare floor</button><button id="section-zoom">Frame room</button><button id="section-reset">Reset view</button>
   </div><small id="section-status" role="status"></small>`;
 q('#floor-drawing').after(panel);
 const status=q('#section-status'),slider=q('#section-depth'),zoom=q('#section-zoom');
 const compare=q('#section-compare'),size=q('#section-size');
 const note=q('.plan-note'),planNote=note.textContent;
 let view,mode='plan',facility,level,room,version=0,ready=false;
 function teardown(){
  version++;ready=false;view?.dispose();view=null;
 }
 function failure(){
  change('plan');
  note.textContent='The 3D view could not load. The plan and room list are still available.';
 }
 function updateReading(value){
  q('#section-tools output').textContent=mode==='floor'?value.toFixed(1)+' m':slider.value+'%';
  slider.setAttribute('aria-valuetext',q('#section-tools output').textContent);
 }
 async function change(next){
  const ticket=++version;
  mode=next;
  const plan=mode==='plan',sized=mode==='sized',comparing=sized||mode==='compare',building=mode==='building'||comparing;
  for(const button of toggle.children)button.setAttribute('aria-pressed',String((building?'building':mode)===button.dataset.section));
  panel.hidden=plan;q('#floor-drawing').hidden=!plan;
  note.textContent=plan?planNote:sized?
   'Proposed sizing only. All levels share one horizontal scale. The plan is centered on this cut. Matching outer spans cannot verify clearance around corners or columns.':comparing?
   'The plan is shown at full scale. The cut elevation is inferred. Outer spans include projections and do not establish usable space.'+
    (facility.id===3?' The Vault section has an open front.':''):building?
   'The section follows the illustrated exterior. Select Furnished floor for the room layout used by the tour.':
   'This view uses the tour’s furniture and partitions. Room dimensions follow the proposed floor schedule.';
  if(plan){teardown();return;}
  ready=false;status.textContent='Assembling model…';
  const host=q('#section-host');
  host.setAttribute('aria-busy','true');
  size.hidden=true;size.textContent=sized?'Original size':'Size to plan';
  compare.hidden=!building;compare.textContent=comparing?'Show cutaway':'Compare floor';
  zoom.hidden=building;q('#section-label').textContent=comparing?'Plan opacity':building?'Cut depth':'Wall height';
  slider.value=comparing?82:building?(facility.id===3?0:20):17;
  try{
   const [{createSectionView}]=await Promise.all([import('./section-view.js'),
    building?null:import('./occupant-source.js').then(m=>m.loadOccupants())]);
   if(ticket!==version||!dialog.open)return;
   view??=createSectionView(host,pick,failure);
   updateReading(view.show(facility,level,mode,room,Number(slider.value)));
   size.hidden=!(sized||comparing&&view.exceeds());
   ready=true;host.setAttribute('aria-busy','false');
   status.textContent=comparing?view.readout():building?'Drag to orbit. Adjust cut depth to reveal the structure.':'Drag to orbit. Select a room on the model or in the list.';
  }catch(error){if(ticket===version){console.warn('Section unavailable',error);failure();}}
 }
 for(const button of toggle.children)button.onclick=()=>change(button.dataset.section);
 size.onclick=()=>change(mode==='sized'?'compare':'sized');
 compare.onclick=()=>change(mode==='building'?'compare':'building');
 slider.oninput=()=>{if(ready)updateReading(view.slice(Number(slider.value)));};
 zoom.onclick=()=>{if(ready)view.frame(true);};
 q('#section-reset').onclick=()=>{if(ready)view.frame(false);};
 dialog.addEventListener('close',()=>change('plan'));
 return {
  available(show){toggle.hidden=!show;if(!show)change('plan');},
  floor(f,index){facility=f;level=index;if(mode==='floor'||mode==='compare'||mode==='sized')change(mode);},
  room(index){room=index;if(ready&&(mode==='floor'||mode==='compare'||mode==='sized'))view.choose(index);},
 };
}
