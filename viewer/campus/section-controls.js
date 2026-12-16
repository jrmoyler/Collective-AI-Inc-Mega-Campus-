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
   <button id="section-zoom">Frame room</button><button id="section-reset">Reset view</button>
   </div><small id="section-status" role="status"></small>`;
 q('#floor-drawing').after(panel);
 const status=q('#section-status'),slider=q('#section-depth'),zoom=q('#section-zoom');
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
  const plan=mode==='plan',building=mode==='building';
  for(const button of toggle.children)button.setAttribute('aria-pressed',String(mode===button.dataset.section));
  panel.hidden=plan;q('#floor-drawing').hidden=!plan;
  note.textContent=plan?planNote:building?
   'The section follows the illustrated exterior. Select Furnished floor for the room layout used by the tour.':
   'This view uses the tour’s furniture and partitions. Room dimensions follow the proposed floor schedule.';
  if(plan){teardown();return;}
  ready=false;status.textContent='Assembling model…';
  const host=q('#section-host');
  host.setAttribute('aria-busy','true');
  zoom.hidden=building;q('#section-label').textContent=building?'Cut depth':'Wall height';
  slider.value=building?(facility.id===3?0:20):17;
  try{
   const [{createSectionView}]=await Promise.all([import('./section-view.js'),
    building?null:import('./occupant-source.js').then(m=>m.loadOccupants())]);
   if(ticket!==version||!dialog.open)return;
   view??=createSectionView(host,pick,failure);
   updateReading(view.show(facility,level,mode,room,Number(slider.value)));
   ready=true;host.setAttribute('aria-busy','false');
   status.textContent=building?'Drag to orbit. Adjust cut depth to reveal the structure.':'Drag to orbit. Select a room on the model or in the list.';
  }catch(error){if(ticket===version){console.warn('Section unavailable',error);failure();}}
 }
 for(const button of toggle.children)button.onclick=()=>change(button.dataset.section);
 slider.oninput=()=>{if(ready)updateReading(view.slice(Number(slider.value)));};
 zoom.onclick=()=>{if(ready)view.frame(true);};
 q('#section-reset').onclick=()=>{if(ready)view.frame(false);};
 dialog.addEventListener('close',()=>change('plan'));
 return {
  available(show){toggle.hidden=!show;if(!show)change('plan');},
  floor(f,index){facility=f;level=index;if(mode==='floor')change(mode);},
  room(index){room=index;if(ready&&mode==='floor')view.choose(index);},
 };
}
