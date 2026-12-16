// Centre X/Z, width and depth in metres in the illustrated campus frame.
// The station pads are design studies, not engineering or parcel coordinates.
export const ENERGY_PADS = {
  grid: [412, 299, 57, 19],
  storage: [353, 381, 38, 23],
  solar: [-350, 374, 44, 11],
  backup: [161, -364, 48, 27],
  heat: [83, -359, 34, 23],
  cooling: [118, -359, 29, 23],
  geothermal: [213, 305, 62, 27],
  bio: [115, 382, 45, 31],
  water: [116, 360, 42, 11],
  charging: [-432, 193, 22, 35],
  nexus: [387, -123, 38, 23],
};
const clearances = [
  ...Object.values(ENERGY_PADS),
  [185,272,44,29], // PV road canopy. Keep the two verges free for its supports.
  [-432,228,10,35], // apron entrance from the southern cross street
  [-245,364,26,14], // sight line from the demonstration garden
];
export function inEnergyYard(x,z,r=0) {
  for (const [cx,cz,w,d] of clearances) {
    if (Math.abs(x-cx)<w/2+1+r && Math.abs(z-cz)<d/2+1+r) return true;
  }
  return false;
}
