import {Vector3,MathUtils} from 'three';
import {TOWN_X} from './region-layout.js';

const byId=id=>document.getElementById(id);
const clamp=MathUtils.clamp;

// Use the campus end of the feeder so this number agrees with the city
// map's meter, including modeled line loss. It can reverse during EV charging.
export function regionFlow({island,homes}){
 const kw=homes.feederKW;
 if(island)return {direction:'off',text:'Link offline'};
 if(Math.abs(kw)<.005)return {direction:'off',text:'No exchange'};
 const direction=kw>0?'homes':'campus';
 return {direction,text:Math.abs(kw).toFixed(2)+' kW to '+direction};
}

// Push labels towards the outer edge of each site to leave the link visible.
// Keep the two touch targets separated even from nearly end-on views.
export function regionLabels(points,{width,top,bottom,labelWidth}){
 const [a,b]=points;
 const dx=b.x-a.x,dy=b.y-a.y;
 const extent=Math.max(1,Math.hypot(dx,dy));
 const side=labelWidth/2+7;
 const lift=clamp(extent*(.29+.14*Math.abs(dy)/extent),32,Math.min(132,(bottom-top)*.29));
 const result=points.map(({x,y,visible},i)=>{
  const normal=(i?1:-1)*dy/extent;
  const screenX=clamp(x,side,width-side);
  const screenY=clamp(y+lift*(normal-Math.abs(dx)/extent),top+22,bottom-22);
  return {x:screenX,y:screenY,visible:visible&&Math.abs(x-screenX)<labelWidth&&y>=top-24&&y<=bottom+24};
 });
 const [left,right]=result;
 if(left.visible&&right.visible&&Math.abs(left.x-right.x)<labelWidth+8&&Math.abs(left.y-right.y)<52){
  const mid=clamp((left.y+right.y)*.5,top+48,bottom-48);
  left.y=mid-(dy>=0?26:-26);
  right.y=2*mid-left.y;
 }
 return result;
}

export function bindRegionUI({onCampus,onTown,onFit}){
 const fit=id=>{
  const b=document.createElement('button');
  b.id=id;
  b.type='button';
  b.textContent='Both sites';
  b.title='Show the campus and New Albany together';
  b.onclick=onFit;
  return b;
 };
 byId('map-from-campus').before(fit('region-fit'));
 byId('place-reset').after(fit('town-region-fit'));
 const root=document.createElement('nav');
 root.id='region-guide';
 root.setAttribute('aria-label','Connected sites');
 root.hidden=true;
 root.innerHTML=`
  <div id="region-meter"><span>Concept layout</span><strong></strong></div>
  <button type="button" id="region-campus">Mega Campus</button>
  <button type="button" id="region-town">New Albany</button>`;
 document.body.append(root);
 const labels=[byId('region-campus'),byId('region-town')];
 const transforms=[];
 labels[0].onclick=onCampus;labels[1].onclick=onTown;
 const meter=byId('region-meter'),readout=meter.lastElementChild;
 meter.title='Simulated exchange between the campus and four proposed smart homes. Relative site positions are illustrative.';
 const v=new Vector3();
 const project=(camera,x)=>{
  v.set(x,16,0).applyMatrix4(camera.matrixWorldInverse);
  const visible=v.z<-camera.near&&v.z>-camera.far;
  v.applyMatrix4(camera.projectionMatrix);
  return {x:(1+v.x)*innerWidth/2,y:(1-v.y)*innerHeight/2,visible};
 };
 const toolbar=byId('toolbar'),tabs=byId('field-tabs'),panel=byId('field-panel');
 let lastPower,layout;
 const measure=()=>{layout=null;};
 const resize=new ResizeObserver(measure);
 for(const node of [toolbar,tabs,meter,panel,document.documentElement])resize.observe(node);
 function bounds(){
  const bar=toolbar.getBoundingClientRect(),card=panel.getBoundingClientRect();
  const bottom=bar.height?bar.top:card.width>innerWidth/2?card.top:innerHeight;
  return {width:innerWidth,height:innerHeight,top:Math.max(tabs.getBoundingClientRect().bottom,meter.getBoundingClientRect().bottom)+7,
   bottom:bottom-7,labelWidth:parseFloat(getComputedStyle(root).getPropertyValue('--label-width'))};
 }
 function update(camera,state,mix){
  const wide=mix>.55;
  if(root.hidden===wide){
   root.hidden=!wide;
   document.body.classList.toggle('regional-view',wide);
   measure();
  }
  if(!wide)return;
  if(state!==lastPower){
   const {direction,text}=regionFlow(state);
   readout.textContent=text;
   meter.dataset.direction=direction;
   lastPower=state;
  }
  if(!layout||layout.width!==innerWidth||layout.height!==innerHeight)layout=bounds();
  const points=[project(camera,0),project(camera,TOWN_X)];
  const positions=regionLabels(points,layout);
  labels.forEach((button,i)=>{
   const {x,y,visible}=positions[i];
   if(button.hidden===visible)button.hidden=!visible;
   if(!visible)return;
   const transform='translate3d('+x.toFixed(1)+'px,'+y.toFixed(1)+'px,0) translate(-50%,-50%)';
   const edge=points[i].y-y;
   const length=clamp(Math.abs(edge)-25,0,36).toFixed(1)+'px';
   if(transforms[i]!==transform)button.style.transform=transforms[i]=transform;
   if(button.style.getPropertyValue('--stem')!==length)button.style.setProperty('--stem',length);
   button.toggleAttribute('data-below',edge<0);
  });
 }
 return {update};
}
