// Depth-buffer precision for the exterior camera.
//
// A perspective depth buffer spends its precision near the near plane. With the
// previous fixed 0.5 m near plane a 24-bit buffer resolved only ~0.17 m at the
// 1.2 km aerial, so every facade layer offset by a few centimetres (mullions,
// floor bands, copings, glazing on slab edges) flickered while orbiting.
// Two complementary measures are used:
//  1. reversed float depth (EXT_clip_control + DEPTH_COMPONENT32F) wherever the
//     scene renders through the HDR composer, and
//  2. a near plane that follows the orbit distance, which also protects the
//     default 24-bit framebuffer used on mobile and after an effects fallback.

export const NEAR_MIN=.4,NEAR_MAX=6;

// Nothing can be closer to an orbiting camera than a fraction of its orbit
// distance or its height above the terrain; clamp so street views keep 0.4 m.
export function nearPlaneFor(orbitDistance,cameraHeight){
 const byDistance=Number.isFinite(orbitDistance)?orbitDistance*.004:NEAR_MIN;
 const byHeight=Number.isFinite(cameraHeight)?Math.max(0,cameraHeight)*.1:NEAR_MIN;
 return Math.min(NEAR_MAX,Math.max(NEAR_MIN,Math.min(byDistance,byHeight)));
}

// Depth step (metres) of a fixed-point buffer at a view distance.
export function fixedDepthStep(distance,near,bits=24){return distance*distance/(near*2**bits);}

// Conservative depth separation (metres) that one polygonOffset depth-rank step
// creates at the default aerial view: 2 units of the 24-bit step (see geometry.js).
export const AERIAL_RANK_SEPARATION=2*fixedDepthStep(1200,nearPlaneFor(1200,680));

// Two faces with different depth ranks resolve deterministically when the rank
// step moves the winner in front of the loser by more than their separation.
// Equal ranks never resolve; the audit then needs geometry to separate the faces.
export function rankSeparation(rankA=0,rankB=0){return Math.abs(rankA-rankB)*AERIAL_RANK_SEPARATION;}
export function ranksResolve(rankA=0,rankB=0,gap=0){return rankA!==rankB&&rankSeparation(rankA,rankB)>=gap;}

// Updates the camera only when the near plane changes by more than 3%, so the
// projection is not rebuilt every frame and does not visibly breathe.
export function createDepthRange(){
 let current=null;
 return (camera,orbitDistance)=>{
  // Raise the near plane above the town and campus to retain centimetre
  // depth steps for the feeder, lane markings and roofs at the longest zoom.
  const altitude=camera.position.y;
  const next=Math.max(nearPlaneFor(orbitDistance,altitude),Math.max(0,altitude-1300)*.04);
  // A walkthrough can temporarily borrow this camera with a much closer
  // near plane. On return the cached orbit alone cannot validate the matrix.
  if(current!==null&&current===camera.near&&Math.abs(next-current)/current<.03)return false;
  current=next;camera.near=next;camera.updateProjectionMatrix();return true;
 };
}

// three's Sky pins the dome to the far plane with z=w. Under a reversed depth
// buffer z=w is the NEAR plane, so place it at z=0 (the reversed far plane).
export function skyDepthVertexShader(source){
 const pinned='gl_Position.z = gl_Position.w;';
 if(!source.includes(pinned)||source.includes('USE_REVERSED_DEPTH_BUFFER'))return source;
 return source.replace(pinned,'\n#ifdef USE_REVERSED_DEPTH_BUFFER\n\tgl_Position.z = 0.0;\n#else\n\tgl_Position.z = gl_Position.w;\n#endif\n');
}
