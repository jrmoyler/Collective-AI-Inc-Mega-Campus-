// Metres east, metres south, yaw in radians in the Village Center frame.
// These four conceptual lots are shared by the map and 3D scene.
export const homeLots = [
  [-160,424,-.35], [-135,432,-.23], [-110,437,-.15], [-85,440,-.09],
];

// Inverse of the yaw used by Three's rotation about Y.
export function lotAt({x,z}){
  return homeLots.findIndex(([u,v,a])=>{
    const c=Math.cos(a),s=Math.sin(a);
    return Math.abs((x-u)*c-(z-v)*s)<=11 && Math.abs((x-u)*s+(z-v)*c)<=13;
  });
}
