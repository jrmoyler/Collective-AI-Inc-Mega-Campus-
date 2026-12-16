// In metres. The campus has no surveyed parcel. Only the town's local geometry
// is georeferenced. The east-west separation is an exhibit layout.
export const TOWN_X=1820;
export const CAMPUS_EDGE=680;
export const TOWN_WEST=TOWN_X-853;
export const TOWN_EAST=TOWN_X+853;
export const JOIN_X=(CAMPUS_EDGE+TOWN_WEST)/2;
export const REGIONAL_START=1910;
export const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
export function smooth(v){
 const u=clamp(v,0,1);
 return u*u*(3-2*u);
}
export const zoomMix=(distance,fit)=>smooth((distance-REGIONAL_START)/(fit-REGIONAL_START));

// Solve the perspective inequalities for both footprints, including the height
// of the campus towers. Portrait looks east along the route, so the two sites
// use the long dimension of a phone without reducing them to dots.
export function regionShot(width,height,fov=42){
 const aspect=width/height,portrait=aspect<.89;
 const yaw=portrait?-Math.PI/2:0;
 const elevation=(portrait?61:aspect>1.95?39:51)*Math.PI/180;
 const sin=Math.sin(elevation),cos=Math.cos(elevation);
 const sx=Math.sin(yaw),sz=Math.cos(yaw);
 const target=portrait?[760,8,0]:[TOWN_X/2+88,8,65];
 const tan=Math.tan(fov*Math.PI/360);
 const top=Math.min(height*.29,height<510?127:163);
 const bottom=Math.min(height*.225,width<=760?151:106);
 const bounds=[[-645,645,565,175],[TOWN_WEST,TOWN_EAST,777,50]];
 let distance=2650;
 for(const [west,east,halfZ,roof] of bounds){
  for(const x of [west,east])for(const z of [-halfZ,halfZ])for(const y of [0,roof]){
   const dx=x-target[0],dy=y-target[1],dz=z-target[2];
   const right=sz*dx-sx*dz,along=sx*dx+sz*dz;
   const up=cos*dy-sin*along,depth=sin*dy+cos*along;
   const freeY=1-2*(up>0?top:bottom)/height;
   distance=Math.max(distance,depth+Math.max(Math.abs(right)/(aspect*.92),Math.abs(up)/freeY)/tan);
  }
 }
 distance=Math.min(8100,Math.ceil(distance));
 const position=[target[0]+distance*cos*sx,target[1]+distance*sin,target[2]+distance*cos*sz];
 return {position,target,distance,yaw,elevation};
}
