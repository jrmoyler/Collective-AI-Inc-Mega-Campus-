import {FACILITIES, LAKES, SPIRES, SITE} from './data.js';
import {roadDefs} from './road-layout.js';

// Oblique architectural plate. Use the exterior's metre coordinates and
// envelope heights so a circuit preview has the same orientation throughout.
const project = (x,z,h=0) => [530 + .78*x - .29*z, 324 + .20*x + .52*z - .88*h];
function shoreScale(index, angle) {
  const phase = index * 1.618, frequency = 2 + index % 3;
  return .91 + .065 * Math.sin(angle * frequency + phase) + .035 * Math.cos(angle * (5 + index % 2) - phase);
}

export function drawPlate(canvas, circuit, {currentFacility = null, hoverStop = -1} = {}) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = 1060*ratio;
  canvas.height = 655*ratio;
  ctx.scale(ratio,ratio);
  const path = (points, fill, stroke, width=1) => {
    ctx.beginPath();
    points.forEach(([x,y],i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
    if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
  };
  path([[-520,-455],[520,-455],[520,455],[-520,455]].map(([x,z])=>project(x,z)), '#14272f','#466068');
  for(let x=-500;x<=500;x+=50)path([project(x,-450),project(x,450)],null,'#1d353c');
  for(let z=-400;z<=400;z+=50)path([project(-515,z),project(515,z)],null,'#1d353c');

  // 220-acre oval campus boundary datum.
  const oval = Array.from({length: 72}, (_, i) => {
    const a = i / 72 * Math.PI * 2;
    return project(Math.cos(a) * SITE.width * .51, Math.sin(a) * SITE.depth * .51);
  });
  path(oval, '#182f36', '#3d5e64', 1.2);

  // Reproducible stipple for planting beds. Leave building lots and water clear.
  let seed=9813;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let i=0;i<1350;i++){
    const x=(random()-.5)*944,z=(random()-.5)*790;
    if(Math.sin(x*.033)+Math.cos(z*.046)<-.25)continue;
    if(FACILITIES.some(f=>Math.abs(f.x-x)<f.w/2+7 && Math.abs(f.z-z)<f.d/2+7))continue;
    const [u,v]=project(x,z);
    ctx.fillStyle=i%7===0?'#6e5964':i%5===0?'#53675c':'#38584d';
    ctx.beginPath();ctx.ellipse(u,v,3+random()*2,2.4,0,0,Math.PI*2);ctx.fill();
  }
  for(const [li,[x,z,w,d]] of LAKES.entries()){
    const shore=Array.from({length:56},(_,i)=>{
      const a=i*Math.PI/28, s=shoreScale(li,a);
      return project(x+w*s*Math.cos(a),z-d*s*Math.sin(a));
    });
    path(shore,'#134656','#5b8f9e',1.4);
  }
  for(const [nodes,width,closed] of roadDefs){
    const points=nodes.map(([x,z])=>project(x,z));
    if(closed)points.push(points[0]);
    path(points,null,closed?'#7d6d4b':'#354e54',width*.43);
  }

  // Mesh spire nodes & aerial links.
  ctx.setLineDash([2, 4]);
  for(let i=0;i<SPIRES.length;i++){
    const a=SPIRES[i];
    for(let j=i+1;j<SPIRES.length;j++){
      const b=SPIRES[j];
      if(Math.hypot(a[0]-b[0],a[1]-b[1])<340){
        path([project(a[0],a[1],48),project(b[0],b[1],48)],null,'rgba(176,142,238,0.28)',1);
      }
    }
  }
  ctx.setLineDash([]);
  for(const [sx,sz] of SPIRES){
    const [u0,v0]=project(sx,sz,0),[u1,v1]=project(sx,sz,56);
    path([[u0,v0],[u1,v1]],null,'#8d7bb8',1.4);
    ctx.fillStyle='#c9aef8';ctx.beginPath();ctx.arc(u1,v1,2.5,0,Math.PI*2);ctx.fill();
  }

  const featured = new Set(circuit.stops.map(([id])=>id));
  const sorted = [...FACILITIES].sort((a,b)=>project(a.x,a.z)[1]-project(b.x,b.z)[1]);
  for(const f of sorted){
    const isCurrent = f.id === currentFacility;
    if(isCurrent){
      const pad = [[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>project(f.x+a*(f.w*.5+5),f.z+b*(f.d*.5+5),0));
      path(pad, null, '#d4a843', 2);
    }
    const round=['round','ring','dome','stadium','spire'].includes(f.form);
    const corners=round?Array.from({length:24},(_,i)=>[Math.cos(i*Math.PI/12),Math.sin(i*Math.PI/12)]):[[-1,-1],[1,-1],[1,1],[-1,1]];
    const level=(h,scale)=>corners.map(([a,b])=>project(f.x+a*f.w*.5*scale,f.z+b*f.d*.5*scale,h));
    const bottom=level(0,1),top=level(f.h,f.form==='prism'?.23:f.form==='dome'?.55:f.form==='spire'?.18:1);
    for(let i=0;i<top.length;i++){
      const j=(i+1)%top.length;
      if (bottom[j][0]>bottom[i][0])continue;
      path([bottom[i],bottom[j],top[j],top[i]],featured.has(f.id)?'#826d48':isCurrent?'#4d6870':'#31464d','#172d35');
    }
    const bands=Math.min(6,Math.max(1,Math.floor(f.h/9)));
    for(let band=1;band<=bands;band++){
      const t=band/(bands+1);
      const edge=bottom.map(([x,y],i)=>[x+(top[i][0]-x)*t,y+(top[i][1]-y)*t]);
      for(let i=0;i<edge.length;i++){
        const j=(i+1)%edge.length;
        if(bottom[j][0]<bottom[i][0])path([edge[i],edge[j]],null,'#55717a',.85);
      }
    }
    path(top, featured.has(f.id)?circuit.color:isCurrent?'#d4a843':'#749294','#21353b');
    if(f.form==='ring'||f.form==='stadium'){
      path(level(f.h,.58),'#263e43','#a5b1a3');
    }else if(!round && f.form!=='prism'){
      for(let i=-1;i<=1;i++){
        const x=f.x+i*f.w*.20;
        path([project(x-2,f.z-f.d*.29,f.h+.3),project(x-2,f.z+f.d*.29,f.h+.3)],null,'#47646b',2);
      }
    }
  }
  const stops=circuit.stops.map(([id])=>FACILITIES.find(f=>f.id===id));
  const pins=stops.map(f=>project(f.x,f.z,f.h+25));
  ctx.setLineDash([5,6]);path(pins,null,circuit.color,2.2);ctx.setLineDash([]);
  pins.forEach(([x,y],i)=>{
    const hovered = i === hoverStop;
    const rad = hovered ? 16.5 : 14;
    path([[x,y+12],project(stops[i].x,stops[i].z,stops[i].h)],null,circuit.color,hovered?2.6:2);
    ctx.beginPath();ctx.arc(x,y,rad,0,2*Math.PI);ctx.fillStyle=hovered?circuit.color:'#081520';ctx.fill();
    ctx.strokeStyle=circuit.color;ctx.lineWidth=2.2;ctx.stroke();
    ctx.fillStyle=hovered?'#081520':'#fff';ctx.font='bold 16px monospace';ctx.textAlign='center';ctx.fillText(String(i+1),x,y+5);
  });

  // Architectural north arrow & 200 m graphic scale bar.
  const [nx0, ny0] = [52, 608], [nx1, ny1] = [64, 582];
  path([[nx0, ny0], [nx1, ny1]], null, '#d4a843', 2);
  ctx.fillStyle = '#d4a843'; ctx.font = '600 11px monospace'; ctx.textAlign = 'center';
  ctx.fillText('N', nx1 + 3, ny1 - 6);
  const [sx0, sy0] = [900, 622], barPx = Math.hypot(project(200,0)[0]-project(0,0)[0], project(200,0)[1]-project(0,0)[1]);
  ctx.strokeStyle = '#9bb4bc'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(sx0 - barPx, sy0); ctx.lineTo(sx0, sy0);
  ctx.moveTo(sx0 - barPx, sy0 - 4); ctx.lineTo(sx0 - barPx, sy0 + 4);
  ctx.moveTo(sx0, sy0 - 4); ctx.lineTo(sx0, sy0 + 4); ctx.stroke();
  ctx.fillStyle = '#9bb4bc'; ctx.font = '11px monospace'; ctx.textAlign = 'right';
  ctx.fillText('200 m', sx0, sy0 - 8);

  return pins;
}
