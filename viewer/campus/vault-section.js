import * as T from 'three';
import {Batch,cylinder,line,ring} from './geometry.js';

// CF-03 atlas section. The radial cut through the illustrated basement is
// separate from the rectangular room schedule. The street stays at y = 0.
export function vaultSection(){
 const b=new Batch();
 function radial(mat,a,r,y,w,h,d){
  b.box(mat,Math.sin(a)*r,y,Math.cos(a)*r,w,h,d,a);
 }
 function arc(mat,from,to,r,y,thickness,h){
  const steps=Math.ceil((to-from)*r/1.2);
  for(let j=0;j<steps;j++)radial(mat,from+(j+.5)*(to-from)/steps,r,y,
   2*(r+thickness/2)*Math.tan((to-from)/(2*steps)),h,thickness);
 }
 // Retaining ring, exposed strata and a stepped lower foundation.
 cylinder(b,'dark',0,-16.65,0,25,1.3,25.6,96);
 cylinder(b,'stone',0,-15.95,0,24.3,.18,24.3,96);
 for(let j=0;j<12;j++)arc(j%3===1?'concrete':'dark',1.38,Math.PI*2-1.38,
  25+(j%3)*.18,-15.42+j*1.34,2.4,1.34);
 for(const [floor,start] of [[-15.8,.37],[-8,1.45]]){
  const end=Math.PI*2-start;
  arc('concrete',Math.max(start,1.36),Math.min(end,Math.PI*2-1.36),23.7,floor+3.6,.65,7.25);
  arc('dark',Math.max(start,1.36),Math.min(end,Math.PI*2-1.36),23.25,floor+6.96,.65,.74);
  arc('warm',Math.max(start,1.36),Math.min(end,Math.PI*2-1.36),22.91,floor+6.65,.06,.09);
  arc('gold',start,end,10.25,floor+.04,.08,.06);
  if(floor===-8){
   const slab=new T.RingGeometry(9.4,24,96,1,start-Math.PI/2,end-start);
   slab.rotateX(-Math.PI/2);b.add(slab,'stone',0,floor,0);slab.dispose();
   arc('dark',start,end,9.4,floor-.35,.38,.7);
   arc('steel',start,end,9.4,floor+.87,.08,.08);
   for(let j=0;j<=32;j++)radial('steel',start+(end-start)*j/32,9.4,floor+.44,.055,.9,.055);
  }
  for(let i=0;i<=6;i++){
   const a=start+(end-start)*i/6;
   radial('dark',a,17.4,floor+2.35,.6,4.7,12.8);
   radial('steel',a,17.4,floor+4.74,.75,.12,12.8);
   radial('warm',a,10.97,floor+2.3,.08,3.9,.08);
   if(i===6)continue;
   const center=a+(end-start)/12;
   if(floor===-8 && i===3){
    // Glazed lift with a circular lintel and brass stiles.
    const x=16*Math.sin(center),z=16*Math.cos(center);
    cylinder(b,'steel',x,-1,z,3,1,3,36);
    cylinder(b,'glazing',x,-4.6,z,2.8,6.2,2.8,36);
    ring(b,'warm',x,-1.65,z,2.84,.07);
    for(let j=0;j<10;j++)cylinder(b,'gold',x+2.84*Math.sin(j*.628),-4.6,z+2.84*Math.cos(j*.628),.08,6.2);
   }else if(floor===-8){
    for(let k=-2;k<=2;k++){
     const t=center+k*.084;
     radial('night',t,22.5,floor+3.3,1.82,3.8,.22);
     radial('blueGlass',t,22.32,floor+3.3,1.74,3.58,.14);
     radial('cyan',t,22.235,floor+2.1,1.5,.055,.04);
     radial('dark',t,17.8,floor+.65,1.34,1.3,.72);
     radial('steel',t,17.8,floor+1.33,1.42,.09,1);
     radial('night',t,17.9,floor+1.8,1.08,.62,.12);
     radial('gold',t,16.3,floor+.44,.14,.88,.14);
     radial('dark',t,16.3,floor+.9,.82,.16,.86);
     radial('dark',t,15.92,floor+1.33,.82,.88,.14);
    }
   }else{
    for(const row of [15,19])for(let k=-2;k<=2;k++){
     const t=center+k*.095;
     radial('dark',t,row,floor+1.85,1.26,3.7,1.55);
     for(let u=0;u<9;u++){
      radial('steel',t,row-.80,floor+.38+u*.37,1.13,.26,.08);
      radial('steel',t,row+.80,floor+.38+u*.37,1.13,.26,.08);
      radial(i%2?'cyan':'warm',t,row+.85,floor+.38+u*.37,.38,.065,.05);
      radial(i%2?'cyan':'warm',t,row-.85,floor+.38+u*.37,.12,.08,.05);
     }
    }
   }
  }
 }
 // Ribbed cylindrical strongroom inside the opening between levels.
 cylinder(b,'dark',0,-10,0,7,11.6,7,64);
 for(const y of [-15.65,-13.8,-5.1,-4.2])ring(b,'steel',0,y,0,7.12,.21);
 for(const y of [-13.45,-4.65,-4.03])ring(b,'warm',0,y,0,7.04,.05);
 for(let i=0;i<24;i++){
  const a=i*Math.PI/12;
  radial('steel',a,7,-9.4,1.76,8,.25);
  radial(i%3?'dark':'gold',a+.127,7.18,-9.4,.13,8,.24);
 }
 b.box('dark',0,-9.2,7.28,5.8,7.9,.57);
 for(const side of [-1,1]){
  line(b,'gold',[[0,-7.1,7.66],[side*1.9,-10.55,7.66]],.2);
  line(b,'gold',[[0,-8.55,7.66],[side*.98,-10.55,7.66]],.11);
 }
 const root=b.finish('CF-03 radial vault section');
 root.userData.interpretation='Atlas basement cutaway, inferred dimensions';
 return root;
}
